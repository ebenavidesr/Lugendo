import { Router, type IRouter } from "express";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  itinerariesTable, itineraryDaysTable, itineraryDayHotelsTable, itineraryDayActivitiesTable,
  hotelsTable, tripsTable, activitiesTable, usersTable, agenciesTable,
} from "@workspace/db";
import { requireAuth, requireRoles } from "../middlewares/auth";
import { requireItineraryAccess } from "../lib/access";
import { validate } from "../middlewares/validate";
import { closeDayGap, repositionDay } from "../lib/day-renumbering";
import { getTripStatsForItineraries, summarizeTripStats, revenueModeForRole } from "../lib/itinerary-stats";
import {
  ItineraryInputSchema, ItineraryUpdateSchema,
  ItineraryDayInputSchema, ItineraryDayUpdateSchema,
  DayHotelInputSchema, ItineraryDayActivityInputSchema, ItineraryDayActivityUpdateSchema,
} from "../lib/schemas";
import { sql } from "drizzle-orm";
import { openai } from "@workspace/integrations-openai-ai-server";
import { parseItineraryDocument } from "../lib/itinerary-document";

const router: IRouter = Router();

function serializeItinerary(i: typeof itinerariesTable.$inferSelect, tripCount = 0, createdByName: string | null = null, agencyName: string | null = null) {
  return { ...i, createdAt: i.createdAt.toISOString(), tripCount, createdByName, agencyName };
}

function serializeDayHotel(r: {
  id: number; hotelId: number; hotelName: string; hotelCity: string | null;
  hotelAddress: string | null; hotelPhone: string | null; hotelWebsite: string | null;
  segment: string | null; guaranteed: boolean; alternatives: string[]; reviewManually: boolean; createdAt: Date;
}) {
  return { id: r.id, hotelId: r.hotelId, hotelName: r.hotelName, hotelCity: r.hotelCity, hotelAddress: r.hotelAddress, hotelPhone: r.hotelPhone, hotelWebsite: r.hotelWebsite, segment: r.segment, guaranteed: r.guaranteed, alternatives: r.alternatives, reviewManually: r.reviewManually, createdAt: r.createdAt.toISOString() };
}

async function getDayHotelMap(dayIds: number[]) {
  if (dayIds.length === 0) return {} as Record<number, ReturnType<typeof serializeDayHotel>[]>;
  const rows = await db
    .select({
      id: itineraryDayHotelsTable.id,
      dayId: itineraryDayHotelsTable.itineraryDayId,
      hotelId: itineraryDayHotelsTable.hotelId,
      hotelName: hotelsTable.name,
      hotelCity: hotelsTable.city,
      hotelAddress: hotelsTable.address,
      hotelPhone: hotelsTable.phone,
      hotelWebsite: hotelsTable.website,
      segment: itineraryDayHotelsTable.segment,
      guaranteed: itineraryDayHotelsTable.guaranteed,
      alternatives: itineraryDayHotelsTable.alternatives,
      reviewManually: itineraryDayHotelsTable.reviewManually,
      createdAt: itineraryDayHotelsTable.createdAt,
    })
    .from(itineraryDayHotelsTable)
    .innerJoin(hotelsTable, eq(itineraryDayHotelsTable.hotelId, hotelsTable.id))
    .where(inArray(itineraryDayHotelsTable.itineraryDayId, dayIds))
    .orderBy(itineraryDayHotelsTable.createdAt);
  const map: Record<number, ReturnType<typeof serializeDayHotel>[]> = {};
  for (const r of rows) {
    if (!map[r.dayId]) map[r.dayId] = [];
    map[r.dayId].push(serializeDayHotel({ ...r, hotelCity: r.hotelCity ?? null }));
  }
  return map;
}

router.get("/itineraries", requireAuth, async (req, res): Promise<void> => {
  const { agencyId, role } = req.session;
  const rows = role === "admin"
    ? await db.select().from(itinerariesTable).orderBy(itinerariesTable.name)
    : agencyId
      ? await db.select().from(itinerariesTable).where(eq(itinerariesTable.agencyId, agencyId)).orderBy(itinerariesTable.name)
      : [];

  const [tripCounts, creators, agencies] = await Promise.all([
    db.select({ itineraryId: tripsTable.itineraryId, count: sql<number>`count(*)::int` })
      .from(tripsTable)
      .groupBy(tripsTable.itineraryId),
    db.select({ id: usersTable.id, name: usersTable.name })
      .from(usersTable)
      .where(inArray(usersTable.id, [...new Set(rows.map(r => r.createdBy).filter((id): id is number => id != null))])),
    // Only needed for admin (the only role that sees itineraries across multiple agencies at
    // once) — non-admins already know it's their own agency from context.
    role === "admin"
      ? db.select({ id: agenciesTable.id, name: agenciesTable.name }).from(agenciesTable)
      : Promise.resolve([]),
  ]);
  const countMap = Object.fromEntries(tripCounts.map(t => [t.itineraryId, t.count]));
  const creatorMap = Object.fromEntries(creators.map(u => [u.id, u.name]));
  const agencyMap = Object.fromEntries(agencies.map(a => [a.id, a.name]));

  res.json(rows.map(i => serializeItinerary(
    i,
    countMap[i.id] ?? 0,
    i.createdBy != null ? (creatorMap[i.createdBy] ?? null) : null,
    i.agencyId != null ? (agencyMap[i.agencyId] ?? null) : null,
  )));
});

// ─── PARSE PDF (must come before /:itineraryId to avoid routing conflicts) ───
router.post("/itineraries/parse-pdf", requireRoles("admin", "manager", "agent", "advisor", "traveler"), async (req, res): Promise<void> => {
  const { fileBase64, fileName } = req.body as { fileBase64: string; fileName: string };
  if (!fileBase64 || !fileName) {
    res.status(400).json({ error: "fileBase64 and fileName are required" });
    return;
  }

  const result = await parseItineraryDocument(fileBase64, fileName, req.log);
  if (!result.ok) { res.status(result.status).json({ error: result.error }); return; }
  res.json(result.parsed);
});

router.post("/itineraries", requireAuth, validate(ItineraryInputSchema), async (req, res): Promise<void> => {
  const { name, countries, region, numDays, difficulty, description, videoUrl, recommendedMonths, priceRange, tags, tripNotes, recommendations, checklist, publishedInSearch, tripTypes, priceFrom } = req.body;
  const agencyId = req.session.agencyId ?? null;
  const createdBy = req.session.userId ?? null;
  const [itinerary] = await db
    .insert(itinerariesTable)
    .values({ agencyId, createdBy, name, countries: countries ?? [], region, numDays, difficulty, description, videoUrl, recommendedMonths: recommendedMonths ?? [], priceRange: priceRange ?? null, tags: tags ?? [], tripNotes: tripNotes ?? [], recommendations: recommendations ?? [], checklist: (checklist ?? []).map((c: { item: string; category?: string | null }) => ({ item: c.item, category: c.category ?? null })), publishedInSearch: publishedInSearch ?? true, tripTypes: tripTypes ?? [], priceFrom: priceFrom ?? null })
    .returning();
  res.status(201).json(serializeItinerary(itinerary));
});

router.get("/itineraries/:itineraryId", requireAuth, requireItineraryAccess, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const [itinerary] = await db.select().from(itinerariesTable).where(eq(itinerariesTable.id, id));
  if (!itinerary) { res.status(404).json({ error: "Not found" }); return; }

  const [days, [{ count: tripCount }]] = await Promise.all([
    db
      .select()
      .from(itineraryDaysTable)
      .where(eq(itineraryDaysTable.itineraryId, id))
      .orderBy(itineraryDaysTable.dayNumber),
    db.select({ count: sql<number>`count(*)::int` }).from(tripsTable).where(eq(tripsTable.itineraryId, id)),
  ]);

  const hotelMap = await getDayHotelMap(days.map(d => d.id));

  res.json({
    ...serializeItinerary(itinerary, tripCount),
    days: days.map(d => ({ ...d, createdAt: d.createdAt.toISOString(), hotels: hotelMap[d.id] ?? [] })),
  });
});

router.patch("/itineraries/:itineraryId", requireRoles("admin", "manager", "agent", "advisor"), requireItineraryAccess, validate(ItineraryUpdateSchema), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const fields = req.body;
  const [itinerary] = await db.update(itinerariesTable).set(fields).where(eq(itinerariesTable.id, id)).returning();
  if (!itinerary) { res.status(404).json({ error: "Not found" }); return; }
  res.json(serializeItinerary(itinerary));
});

router.get("/itineraries/:itineraryId/usage", requireAuth, requireItineraryAccess, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const trips = await db
    .select({ id: tripsTable.id, name: tripsTable.name })
    .from(tripsTable)
    .where(eq(tripsTable.itineraryId, id));
  res.json({ trips });
});

router.get("/itineraries/:itineraryId/stats", requireRoles("admin", "manager", "agent", "advisor"), requireItineraryAccess, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const trips = await getTripStatsForItineraries([id], revenueModeForRole(req.session.role ?? ""));
  const summary = summarizeTripStats(trips);
  res.json({
    ...summary,
    trips: trips.map(({ itineraryId: _itineraryId, ...t }) => t),
  });
});

router.delete("/itineraries/:itineraryId", requireRoles("admin", "manager", "agent", "advisor"), requireItineraryAccess, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const [{ count: linkedTrips }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tripsTable)
    .where(eq(tripsTable.itineraryId, id));
  if (linkedTrips > 0) {
    res.status(409).json({ error: `No se puede borrar: tiene ${linkedTrips} viaje(s) vinculado(s)`, linkedTrips });
    return;
  }
  await db.delete(itinerariesTable).where(eq(itinerariesTable.id, id));
  res.sendStatus(204);
});

router.get("/itineraries/:itineraryId/days", requireAuth, requireItineraryAccess, async (req, res): Promise<void> => {
  const itineraryId = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const days = await db
    .select()
    .from(itineraryDaysTable)
    .where(eq(itineraryDaysTable.itineraryId, itineraryId))
    .orderBy(itineraryDaysTable.dayNumber);

  const hotelMap = await getDayHotelMap(days.map(d => d.id));
  res.json(days.map(d => ({ ...d, createdAt: d.createdAt.toISOString(), hotels: hotelMap[d.id] ?? [] })));
});

router.post("/itineraries/:itineraryId/days", requireAuth, requireItineraryAccess, validate(ItineraryDayInputSchema), async (req, res): Promise<void> => {
  const itineraryId = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const { dayNumber, cityFrom, cityTo, cityFromCountry, cityToCountry, transport, description, meals, isTransitNight } = req.body;
  const [day] = await db
    .insert(itineraryDaysTable)
    .values({ itineraryId, dayNumber, cityFrom, cityTo, cityFromCountry, cityToCountry, transport, description, meals, ...(isTransitNight !== undefined ? { isTransitNight } : {}) })
    .returning();
  res.status(201).json({ ...day, createdAt: day.createdAt.toISOString(), hotels: [] });
});

router.patch("/itineraries/:itineraryId/days/:dayId", requireAuth, requireItineraryAccess, validate(ItineraryDayUpdateSchema), async (req, res): Promise<void> => {
  const itineraryId = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const dayId = parseInt(Array.isArray(req.params.dayId) ? req.params.dayId[0] : req.params.dayId, 10);
  const { dayNumber, cityFrom, cityTo, cityFromCountry, cityToCountry, transport, description, meals, isTransitNight, photoUrl } = req.body;
  const patch: Record<string, unknown> = {};
  if (cityFrom !== undefined) patch.cityFrom = cityFrom;
  if (cityTo !== undefined) patch.cityTo = cityTo;
  if (cityFromCountry !== undefined) patch.cityFromCountry = cityFromCountry;
  if (cityToCountry !== undefined) patch.cityToCountry = cityToCountry;
  if (transport !== undefined) patch.transport = transport;
  if (description !== undefined) patch.description = description;
  if (meals !== undefined) patch.meals = meals;
  if (isTransitNight !== undefined) patch.isTransitNight = isTransitNight;
  if (photoUrl !== undefined) patch.photoUrl = photoUrl;

  const day = await db.transaction(async (tx) => {
    if (dayNumber !== undefined) {
      const [current] = await tx.select({ dayNumber: itineraryDaysTable.dayNumber }).from(itineraryDaysTable).where(eq(itineraryDaysTable.id, dayId));
      if (current && current.dayNumber !== dayNumber) {
        await repositionDay(tx, "itinerary_days", "itinerary_id", itineraryId, dayId, current.dayNumber, dayNumber);
      }
    }
    const [updated] = Object.keys(patch).length > 0
      ? await tx.update(itineraryDaysTable).set(patch).where(eq(itineraryDaysTable.id, dayId)).returning()
      : await tx.select().from(itineraryDaysTable).where(eq(itineraryDaysTable.id, dayId));
    return updated;
  });

  if (!day) { res.status(404).json({ error: "Not found" }); return; }
  const hotelMap = await getDayHotelMap([day.id]);
  res.json({ ...day, createdAt: day.createdAt.toISOString(), hotels: hotelMap[day.id] ?? [] });
});

router.delete("/itineraries/:itineraryId/days/:dayId", requireRoles("admin", "manager", "agent", "advisor"), requireItineraryAccess, async (req, res): Promise<void> => {
  const itineraryId = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const dayId = parseInt(Array.isArray(req.params.dayId) ? req.params.dayId[0] : req.params.dayId, 10);

  await db.transaction(async (tx) => {
    const [removed] = await tx.delete(itineraryDaysTable).where(eq(itineraryDaysTable.id, dayId)).returning({ dayNumber: itineraryDaysTable.dayNumber });
    if (removed) {
      await closeDayGap(tx, "itinerary_days", "itinerary_id", itineraryId, removed.dayNumber);
    }
  });

  res.sendStatus(204);
});

// ─── DAY HOTELS ───────────────────────────────────────────────────────────────
router.get("/itineraries/:itineraryId/days/:dayId/hotels", requireAuth, requireItineraryAccess, async (req, res): Promise<void> => {
  const dayId = parseInt(Array.isArray(req.params.dayId) ? req.params.dayId[0] : req.params.dayId, 10);
  const hotelMap = await getDayHotelMap([dayId]);
  res.json(hotelMap[dayId] ?? []);
});

router.post("/itineraries/:itineraryId/days/:dayId/hotels", requireRoles("admin", "manager", "agent", "advisor", "traveler"), requireItineraryAccess, validate(DayHotelInputSchema), async (req, res): Promise<void> => {
  const dayId = parseInt(Array.isArray(req.params.dayId) ? req.params.dayId[0] : req.params.dayId, 10);
  const { hotelId, segment, guaranteed, alternatives, reviewManually } = req.body as { hotelId: number; segment: "basic" | "standard" | "premium"; guaranteed?: boolean; alternatives?: string[]; reviewManually?: boolean };
  if (!hotelId) { res.status(400).json({ error: "hotelId is required" }); return; }

  const [hotel] = await db.select().from(hotelsTable).where(eq(hotelsTable.id, hotelId));
  if (!hotel) { res.status(404).json({ error: "Hotel not found" }); return; }

  const [assignment] = await db
    .insert(itineraryDayHotelsTable)
    .values({ itineraryDayId: dayId, hotelId, segment, guaranteed: guaranteed ?? true, alternatives: alternatives ?? [], reviewManually: reviewManually ?? false })
    .returning();

  res.status(201).json(serializeDayHotel({ id: assignment.id, hotelId: assignment.hotelId, hotelName: hotel.name, hotelCity: hotel.city ?? null, hotelAddress: hotel.address ?? null, hotelPhone: hotel.phone ?? null, hotelWebsite: hotel.website ?? null, segment: assignment.segment, guaranteed: assignment.guaranteed, alternatives: assignment.alternatives, reviewManually: assignment.reviewManually, createdAt: assignment.createdAt }));
});

router.delete("/itineraries/:itineraryId/days/:dayId/hotels/:assignmentId", requireRoles("admin", "manager", "agent", "advisor", "traveler"), requireItineraryAccess, async (req, res): Promise<void> => {
  const assignmentId = parseInt(Array.isArray(req.params.assignmentId) ? req.params.assignmentId[0] : req.params.assignmentId, 10);
  await db.delete(itineraryDayHotelsTable).where(eq(itineraryDayHotelsTable.id, assignmentId));
  res.sendStatus(204);
});

// ─── DAY ACTIVITIES ──────────────────────────────────────────────────────────
router.get("/itineraries/:itineraryId/days/:dayId/activities", requireAuth, requireItineraryAccess, async (req, res): Promise<void> => {
  const dayId = parseInt(Array.isArray(req.params.dayId) ? req.params.dayId[0] : req.params.dayId, 10);
  const rows = await db.execute(sql`
    SELECT ida.id, ida.day_id, ida.activity_id, a.name as activity_name, a.category as activity_category,
           ida.sort_order, ida.start_time, ida.time_of_day, ida.notes, ida.created_at
    FROM itinerary_day_activities ida
    JOIN activities a ON a.id = ida.activity_id
    WHERE ida.day_id = ${dayId}
    ORDER BY ida.sort_order, ida.created_at, ida.id
  `);
  res.json((rows.rows as Array<Record<string, unknown>>).map(r => ({
    id: r.id,
    dayId: r.day_id,
    activityId: r.activity_id,
    activityName: r.activity_name,
    activityCategory: r.activity_category,
    sortOrder: r.sort_order,
    startTime: r.start_time ?? null,
    endTime: null,
    timeOfDay: r.time_of_day ?? null,
    notes: r.notes ?? null,
    included: true,
    canEdit: true,
    createdAt: String(r.created_at),
  })));
});

router.post("/itineraries/:itineraryId/days/:dayId/activities", requireAuth, requireItineraryAccess, validate(ItineraryDayActivityInputSchema), async (req, res): Promise<void> => {
  const dayId = parseInt(Array.isArray(req.params.dayId) ? req.params.dayId[0] : req.params.dayId, 10);
  const { activityId, sortOrder = 0, notes, startTime, timeOfDay } = req.body;

  const insertResult = await db.execute(sql`
    INSERT INTO itinerary_day_activities (day_id, activity_id, sort_order, notes, start_time, time_of_day)
    VALUES (${dayId}, ${activityId}, ${sortOrder}, ${notes ?? null}, ${startTime ?? null}, ${timeOfDay ?? null})
    RETURNING id, day_id, activity_id, sort_order, notes, start_time, time_of_day, created_at
  `);
  const link = insertResult.rows[0] as Record<string, unknown>;
  const [act] = await db.select().from(activitiesTable).where(eq(activitiesTable.id, activityId));
  res.status(201).json({
    id: link.id,
    dayId: link.day_id,
    activityId: link.activity_id,
    activityName: act?.name ?? "",
    activityCategory: act?.category ?? null,
    sortOrder: link.sort_order,
    startTime: link.start_time ?? null,
    timeOfDay: link.time_of_day ?? null,
    notes: link.notes,
    createdAt: String(link.created_at),
  });
});

router.patch("/itineraries/:itineraryId/days/:dayId/activities/:linkId", requireRoles("admin", "manager", "agent", "advisor"), requireItineraryAccess, validate(ItineraryDayActivityUpdateSchema), async (req, res): Promise<void> => {
  const itineraryId = parseInt(Array.isArray(req.params.itineraryId) ? req.params.itineraryId[0] : req.params.itineraryId, 10);
  const linkId = parseInt(Array.isArray(req.params.linkId) ? req.params.linkId[0] : req.params.linkId, 10);
  const body = req.body as { dayId?: number; startTime?: string | null; notes?: string | null };

  const setValues: { dayId?: number; startTime?: string | null; notes?: string | null } = {};
  if (body.dayId !== undefined) {
    // Moving to another day: the target day must belong to the same itinerary.
    const [targetDay] = await db
      .select({ id: itineraryDaysTable.id })
      .from(itineraryDaysTable)
      .where(and(eq(itineraryDaysTable.id, body.dayId), eq(itineraryDaysTable.itineraryId, itineraryId)));
    if (!targetDay) { res.status(404).json({ error: "Target day not found in this itinerary" }); return; }
    setValues.dayId = body.dayId;
  }
  if ("startTime" in body) setValues.startTime = body.startTime ?? null;
  if ("notes" in body) setValues.notes = body.notes ?? null;

  const [updated] = await db
    .update(itineraryDayActivitiesTable)
    .set(setValues)
    .where(eq(itineraryDayActivitiesTable.id, linkId))
    .returning();

  if (!updated) { res.status(404).json({ error: "Link not found" }); return; }

  const [act] = await db.select({ name: activitiesTable.name, category: activitiesTable.category })
    .from(activitiesTable)
    .where(eq(activitiesTable.id, updated.activityId));

  res.json({
    id: updated.id,
    dayId: updated.dayId,
    activityId: updated.activityId,
    activityName: act?.name ?? "",
    activityCategory: act?.category ?? null,
    sortOrder: updated.sortOrder,
    startTime: updated.startTime ?? null,
    endTime: null,
    notes: updated.notes ?? null,
    included: true,
    canEdit: true,
    createdAt: String(updated.createdAt),
  });
});

router.delete("/itineraries/:itineraryId/days/:dayId/activities/:linkId", requireRoles("admin", "manager", "agent", "advisor"), requireItineraryAccess, async (req, res): Promise<void> => {
  const linkId = parseInt(Array.isArray(req.params.linkId) ? req.params.linkId[0] : req.params.linkId, 10);
  await db.execute(sql`DELETE FROM itinerary_day_activities WHERE id = ${linkId}`);
  res.sendStatus(204);
});

// ─── AI: SUGGEST DAY DESCRIPTION ─────────────────────────────────────────────
router.post("/itineraries/suggest-day-description", requireRoles("admin", "manager", "agent", "advisor"), async (req, res): Promise<void> => {
  const { dayNumber, cityFrom, cityTo, activities = [], writingTone = "friendly" } = req.body as {
    dayNumber: number;
    cityFrom?: string;
    cityTo?: string;
    activities?: string[];
    writingTone?: string;
  };

  const toneMap: Record<string, string> = {
    informative: "informativo y claro, con datos prácticos",
    friendly: "cercano y entusiasta, como un amigo experto",
    adventurous: "emocionante y aventurero, con energía y dinamismo",
    luxury: "elegante y sofisticado, con atención al detalle exclusivo",
    professional: "profesional y preciso, orientado al detalle",
  };
  const toneDesc = toneMap[writingTone] ?? toneMap["friendly"];

  const locationParts: string[] = [];
  if (cityFrom && cityTo && cityFrom !== cityTo) locationParts.push(`salida desde ${cityFrom} y llegada a ${cityTo}`);
  else if (cityTo) locationParts.push(`en ${cityTo}`);
  else if (cityFrom) locationParts.push(`salida desde ${cityFrom}`);

  const activitiesDesc = activities.length > 0
    ? `Actividades del día: ${activities.join(", ")}.`
    : "No hay actividades específicas definidas.";

  const prompt = `Eres un copywriter de agencias de viajes. Escribe una descripción atractiva para el Día ${dayNumber} de un itinerario de viaje.
Ubicación: ${locationParts.length > 0 ? locationParts.join(". ") : "Sin especificar"}.
${activitiesDesc}
Estilo de escritura: ${toneDesc}.
Escribe en español. La descripción debe tener entre 60 y 120 palabras. Solo devuelve el texto, sin títulos ni formateo adicional.`;

  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [{ role: "user", content: prompt }],
    max_tokens: 200,
    temperature: 0.75,
  });

  const description = completion.choices[0]?.message?.content?.trim() ?? "";
  res.json({ description });
});

export default router;
