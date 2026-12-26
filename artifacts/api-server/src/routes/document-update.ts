import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { and, eq, inArray } from "drizzle-orm";
import {
  db, tripsTable, tripDaysTable, tripDayActivitiesTable,
  itinerariesTable, itineraryDaysTable, itineraryDayActivitiesTable, activitiesTable, type FlightLeg,
} from "@workspace/db";
import { requireAuth, requireRoles } from "../middlewares/auth";
import { validate } from "../middlewares/validate";
import { paramId, requireItineraryAccess } from "../lib/access";
import { DocumentUpdateApplySchema, DocumentUpdatePreviewSchema } from "../lib/schemas";
import { parseItineraryDocument } from "../lib/itinerary-document";
import { applyDocumentChanges, diffDocument, type CurrentDay, type CurrentProgram, type DocumentUpdateOp } from "../lib/document-update";
import { reclassifyTripByDates } from "../lib/trip-classification";
import { isTripCreator, notifyTripUpdated } from "./trips";
import { copyItineraryDaysToTrip, getTravelerDayHotelMap, mergeItineraryFallbacks } from "./traveler";

// Actualizar un viaje o un itinerario ya creado con un documento nuevo (#183): primero se
// proponen los cambios (no guarda nada) y después se aplican los que elija la persona.

const router: IRouter = Router();
const STAFF = ["admin", "manager", "agent", "advisor"] as const;

// Lo mismo que para tocar las actividades incluidas (#151): el personal de la agencia del
// viaje, o quien creó un viaje personal. Ni invitados ni compartidos.
async function requireTripCreator(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tripId = paramId(req, "tripId");
  const [trip] = Number.isNaN(tripId) ? [] : await db.select({ agencyId: tripsTable.agencyId, ownerId: tripsTable.ownerId }).from(tripsTable).where(eq(tripsTable.id, tripId));
  if (!trip) { res.status(404).json({ error: "Not found" }); return; }
  if (!isTripCreator(trip, { userId: req.session.userId!, role: req.session.role, agencyId: req.session.agencyId })) {
    res.status(403).json({ error: "No tienes permisos para editar este viaje" });
    return;
  }
  next();
}

async function loadItineraryDays(itineraryId: number): Promise<CurrentDay[]> {
  const days = await db.select().from(itineraryDaysTable).where(eq(itineraryDaysTable.itineraryId, itineraryId)).orderBy(itineraryDaysTable.dayNumber);
  if (days.length === 0) return [];
  const ids = days.map(d => d.id);
  const hotels = await getTravelerDayHotelMap(ids, "itinerary");
  const activities = await db
    .select({ dayId: itineraryDayActivitiesTable.dayId, name: activitiesTable.name, startTime: itineraryDayActivitiesTable.startTime, notes: itineraryDayActivitiesTable.notes, description: activitiesTable.description })
    .from(itineraryDayActivitiesTable)
    .innerJoin(activitiesTable, eq(itineraryDayActivitiesTable.activityId, activitiesTable.id))
    .where(inArray(itineraryDayActivitiesTable.dayId, ids))
    .orderBy(itineraryDayActivitiesTable.sortOrder, itineraryDayActivitiesTable.id);
  return days.map(d => ({
    dayNumber: d.dayNumber, cityFrom: d.cityFrom, cityTo: d.cityTo, transport: d.transport, description: d.description, meals: d.meals,
    hotels: (hotels[d.id] ?? []).map(h => ({ name: h.hotelName, address: h.hotelAddress, phone: h.hotelPhone })),
    activities: activities.filter(a => a.dayId === d.id).map(a => ({ name: a.name, startTime: a.startTime, notes: a.notes, hasDescription: !!a.description })),
  }));
}

async function loadTrip(tripId: number): Promise<CurrentProgram> {
  const [trip] = await db.select().from(tripsTable).where(eq(tripsTable.id, tripId));
  const rows = await db.select().from(tripDaysTable).where(eq(tripDaysTable.tripId, tripId)).orderBy(tripDaysTable.dayNumber);

  let days: CurrentDay[] = [];
  if (rows.length > 0) {
    const ids = rows.map(d => d.id);
    const hotels = await getTravelerDayHotelMap(ids, "trip");
    const links = await db
      .select({
        dayId: tripDayActivitiesTable.dayId, activityId: tripDayActivitiesTable.activityId, title: tripDayActivitiesTable.activityTitle,
        name: activitiesTable.name, startTime: tripDayActivitiesTable.startTime, notes: tripDayActivitiesTable.notes, description: activitiesTable.description,
      })
      .from(tripDayActivitiesTable)
      .leftJoin(activitiesTable, eq(tripDayActivitiesTable.activityId, activitiesTable.id))
      .where(and(inArray(tripDayActivitiesTable.dayId, ids), eq(tripDayActivitiesTable.included, true)))
      .orderBy(tripDayActivitiesTable.sortOrder, tripDayActivitiesTable.id);
    const activities: Record<number, typeof links> = {};
    for (const link of links) (activities[link.dayId] ??= []).push(link);
    // Se compara con lo mismo que ve la persona, que incluye lo que se toma del itinerario.
    await mergeItineraryFallbacks(trip.itineraryId, rows, hotels, activities);
    days = rows.map(d => ({
      dayNumber: d.dayNumber, cityFrom: d.cityFrom, cityTo: d.cityTo, transport: d.transport, description: d.description, meals: null,
      hotels: (hotels[d.id] ?? []).map(h => ({ name: h.hotelName, address: h.hotelAddress, phone: h.hotelPhone })),
      activities: (activities[d.id] ?? []).map(a => ({ name: a.title ?? a.name ?? "", startTime: a.startTime, notes: a.notes, hasDescription: !!a.description })),
    }));
  } else if (trip.itineraryId) {
    days = await loadItineraryDays(trip.itineraryId);
  }

  const legacy = (airline: string | null, flightNumber: string | null, departureTime: string | null, reservationCode: string | null): Partial<FlightLeg>[] =>
    airline || flightNumber ? [{ airline: airline ?? "", flightNumber: flightNumber ?? "", departureTime: departureTime ?? "", reservationCode: reservationCode ?? "" }] : [];
  return {
    kind: "trip", startDate: trip.startDate, endDate: trip.endDate, days,
    outboundFlights: trip.outboundFlights?.length ? trip.outboundFlights : legacy(trip.airline, trip.flightNumber, trip.flightTime, trip.reservationCode),
    returnFlights: trip.returnFlights?.length ? trip.returnFlights : legacy(trip.returnAirline, trip.returnFlightNumber, trip.returnFlightTime, trip.returnReservationCode),
  };
}

async function preview(req: Request, res: Response, current: CurrentProgram): Promise<void> {
  const { fileBase64, fileName } = req.body as { fileBase64: string; fileName: string };
  const existing = current.days.map(d => ({
    dayNumber: d.dayNumber, cityFrom: d.cityFrom, cityTo: d.cityTo, transport: d.transport, description: d.description,
    hotels: d.hotels.map(h => h.name), activities: d.activities.map(a => a.name),
  }));
  const result = await parseItineraryDocument(fileBase64, fileName, req.log, existing);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  const diff = diffDocument(current, result.parsed);
  if (diff.documentDays === 0) {
    res.status(422).json({ error: "No hemos encontrado ningún día de viaje en este documento." });
    return;
  }
  res.json(diff);
}

router.post("/trips/:tripId/document-update/preview", requireAuth, requireTripCreator, validate(DocumentUpdatePreviewSchema), async (req, res): Promise<void> => {
  await preview(req, res, await loadTrip(paramId(req, "tripId")));
});

router.post("/trips/:tripId/document-update/apply", requireAuth, requireTripCreator, validate(DocumentUpdateApplySchema), async (req, res): Promise<void> => {
  const tripId = paramId(req, "tripId");
  const userId = req.session.userId!;
  const { changes } = req.body as { changes: DocumentUpdateOp[] };

  const [trip] = await db.select({ agencyId: tripsTable.agencyId, itineraryId: tripsTable.itineraryId }).from(tripsTable).where(eq(tripsTable.id, tripId));
  // Un viaje recién creado puede leer aún los días de su itinerario: se copian antes de tocarlos.
  if (trip.itineraryId) await copyItineraryDaysToTrip(tripId, trip.itineraryId, userId);

  const applied = await applyDocumentChanges({ kind: "trip", id: tripId, agencyId: trip.agencyId, userId }, changes);
  if (changes.some(c => c.type === "dates")) await reclassifyTripByDates(tripId);
  res.json({ applied });

  // Un solo aviso, no uno por cambio. No hace nada en viajes sin agencia.
  if (applied > 0) {
    void notifyTripUpdated(
      tripId,
      `<p style="margin:0">Se ha actualizado el programa del viaje (${applied === 1 ? "1 cambio" : `${applied} cambios`}).</p>`,
      (err) => req.log.error({ err }, "Failed to send trip updated notifications"),
    );
  }
});

router.post("/itineraries/:itineraryId/document-update/preview", requireRoles(...STAFF), requireItineraryAccess, validate(DocumentUpdatePreviewSchema), async (req, res): Promise<void> => {
  const days = await loadItineraryDays(paramId(req, "itineraryId"));
  await preview(req, res, { kind: "itinerary", startDate: null, endDate: null, outboundFlights: [], returnFlights: [], days });
});

router.post("/itineraries/:itineraryId/document-update/apply", requireRoles(...STAFF), requireItineraryAccess, validate(DocumentUpdateApplySchema), async (req, res): Promise<void> => {
  const id = paramId(req, "itineraryId");
  const { changes } = req.body as { changes: DocumentUpdateOp[] };
  const [itinerary] = await db.select({ agencyId: itinerariesTable.agencyId }).from(itinerariesTable).where(eq(itinerariesTable.id, id));
  res.json({ applied: await applyDocumentChanges({ kind: "itinerary", id, agencyId: itinerary.agencyId, userId: req.session.userId! }, changes) });
});

export default router;
