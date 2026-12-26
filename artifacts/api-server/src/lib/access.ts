import type { Request, Response, NextFunction } from "express";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  itinerariesTable, itineraryDaysTable, itineraryDayHotelsTable, itineraryDayActivitiesTable,
} from "@workspace/db";

// Comprobaciones de propiedad compartidas por las rutas. requireAuth/requireRoles solo dicen
// QUIÉN es la persona; esto dice si el recurso concreto que pide es suyo o de su agencia.

type SessionLike = { userId?: number; role?: string; agencyId?: number | null };

const STAFF_ROLES = new Set(["manager", "agent", "advisor"]);

export function paramId(req: Request, name: string): number {
  const raw = req.params[name];
  return parseInt(Array.isArray(raw) ? raw[0] : raw, 10);
}

/** Personal de la agencia dueña del recurso, o admin. Un recurso sin agencia solo lo gestiona el admin. */
export function managesAgency(session: SessionLike, agencyId: number | null | undefined): boolean {
  if (session.role === "admin") return true;
  return STAFF_ROLES.has(session.role ?? "") && session.agencyId != null && agencyId === session.agencyId;
}

/** Catálogo (hoteles, actividades): lo de la propia agencia y lo compartido, que no tiene agencia. */
export function canSeeCatalogItem(session: SessionLike, agencyId: number | null): boolean {
  return agencyId == null || managesAgency(session, agencyId);
}

export function canAccessItinerary(
  session: SessionLike,
  itinerary: { agencyId: number | null; createdBy: number | null },
): boolean {
  if (managesAgency(session, itinerary.agencyId)) return true;
  // Itinerarios personales: el asistente del viajero crea uno sin agencia y le añade los días.
  return itinerary.agencyId == null && itinerary.createdBy != null && itinerary.createdBy === session.userId;
}

/** Para /agencies/:agencyId/...: el admin, o alguien del personal de esa misma agencia. */
export function requireOwnAgency(req: Request, res: Response, next: NextFunction): void {
  if (!managesAgency(req.session, paramId(req, "agencyId"))) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  next();
}

/**
 * Para /itineraries/:itineraryId/...: comprueba el itinerario y, si la ruta los lleva, que el
 * día sea de ese itinerario y que el hotel o la actividad asignados sean de ese día. Sin lo
 * segundo bastaría con poner un itinerario propio en la URL para tocar un día ajeno.
 */
export async function requireItineraryAccess(req: Request, res: Response, next: NextFunction): Promise<void> {
  const itineraryId = paramId(req, "itineraryId");
  const notFound = () => { res.status(404).json({ error: "Not found" }); };
  if (Number.isNaN(itineraryId)) { notFound(); return; }

  const [itinerary] = await db
    .select({ agencyId: itinerariesTable.agencyId, createdBy: itinerariesTable.createdBy })
    .from(itinerariesTable)
    .where(eq(itinerariesTable.id, itineraryId));
  if (!itinerary) { notFound(); return; }
  if (!canAccessItinerary(req.session, itinerary)) { res.status(403).json({ error: "Forbidden" }); return; }

  if (req.params.dayId !== undefined) {
    const dayId = paramId(req, "dayId");
    if (Number.isNaN(dayId)) { notFound(); return; }
    const [day] = await db
      .select({ id: itineraryDaysTable.id })
      .from(itineraryDaysTable)
      .where(and(eq(itineraryDaysTable.id, dayId), eq(itineraryDaysTable.itineraryId, itineraryId)));
    if (!day) { notFound(); return; }

    if (req.params.assignmentId !== undefined) {
      const [assignment] = await db
        .select({ id: itineraryDayHotelsTable.id })
        .from(itineraryDayHotelsTable)
        .where(and(eq(itineraryDayHotelsTable.id, paramId(req, "assignmentId")), eq(itineraryDayHotelsTable.itineraryDayId, dayId)));
      if (!assignment) { notFound(); return; }
    }
    if (req.params.linkId !== undefined) {
      const [link] = await db
        .select({ id: itineraryDayActivitiesTable.id })
        .from(itineraryDayActivitiesTable)
        .where(and(eq(itineraryDayActivitiesTable.id, paramId(req, "linkId")), eq(itineraryDayActivitiesTable.dayId, dayId)));
      if (!link) { notFound(); return; }
    }
  }
  next();
}

/**
 * Un viajero edita nombre, dirección o duración de una actividad desde la ficha de su viaje, y
 * eso cambia la entrada del catálogo compartido. Solo puede si esa entrada la usa él y nadie más.
 */
export async function isActivityOnlyUsedBy(activityId: number, userId: number): Promise<boolean> {
  const result = await db.execute(sql`
    SELECT CASE WHEN COALESCE(t.owner_id = ${userId}, false) OR COALESCE(tda.created_by_user_id = ${userId}, false) THEN 1 ELSE 0 END AS mine
    FROM trip_day_activities tda
    JOIN trip_days td ON td.id = tda.day_id
    JOIN trips t ON t.id = td.trip_id
    WHERE tda.activity_id = ${activityId}
    UNION ALL
    SELECT CASE WHEN COALESCE(i.created_by = ${userId}, false) THEN 1 ELSE 0 END AS mine
    FROM itinerary_day_activities ida
    JOIN itinerary_days idy ON idy.id = ida.day_id
    JOIN itineraries i ON i.id = idy.itinerary_id
    WHERE ida.activity_id = ${activityId}
  `);
  const rows = result.rows as { mine: number }[];
  return rows.length > 0 && rows.every(r => Number(r.mine) === 1);
}
