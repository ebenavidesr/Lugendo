import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { z } from "zod/v4";
import {
  db, tripsTable, tripDaysTable, tripDayHotelsTable, tripDayActivitiesTable,
  itinerariesTable, itineraryDaysTable, itineraryDayHotelsTable, itineraryDayActivitiesTable,
  hotelsTable, activitiesTable, type FlightLeg,
} from "@workspace/db";
import type { ParsedDocument, ParsedDocumentDay, ParsedDocumentFlight } from "./itinerary-document";
import type { DocumentUpdateOpSchema } from "./schemas";

// Actualizar un viaje o un itinerario con un documento nuevo (#183). `diffDocument` compara lo
// leído con lo guardado y propone cambios; `applyDocumentChanges` guarda solo los elegidos.
// Los cambios se refieren a días por número y a hoteles y actividades por nombre, para que
// sirvan también cuando el viaje aún lee los días de su itinerario y no tiene filas propias.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DocumentUpdateOp = z.infer<typeof DocumentUpdateOpSchema>;

export interface CurrentDay {
  dayNumber: number;
  cityFrom: string | null; cityTo: string | null;
  transport: string | null; description: string | null; meals: string | null;
  hotels: { name: string; address: string | null; phone: string | null }[];
  // Solo las incluidas en el viaje: las que alguien añade por su cuenta no se comparan ni se tocan.
  activities: { name: string; startTime: string | null; notes: string | null; hasDescription: boolean }[];
}

export interface CurrentProgram {
  kind: "trip" | "itinerary";
  startDate: string | null; endDate: string | null;
  outboundFlights: Partial<FlightLeg>[]; returnFlights: Partial<FlightLeg>[];
  days: CurrentDay[];
}

export interface DocumentChange {
  id: string;
  dayNumber: number | null;
  title: string;
  before: string | null;
  after: string | null;
  /** Propuesto como marcado. Lo que quita algo o la IA no ve claro sale sin marcar. */
  selected: boolean;
  change: DocumentUpdateOp;
}

const TRANSPORT_LABELS: Record<string, string> = {
  plane: "Avión", ship: "Barco", ferry: "Ferry", train: "Tren", self_drive: "Coche propio",
  car_driver: "Coche con conductor", bus: "Autobús", motorcycle: "Moto", bicycle: "Bicicleta", walking: "A pie",
};

const ACTIVITY_CATEGORY: Record<string, "excursion" | "gastronomic"> = { Visita: "excursion", Gastronomía: "gastronomic" };

export function norm(value: string | null | undefined): string {
  return (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const FILLER = new Set(["a", "al", "de", "del", "el", "la", "los", "las", "un", "una", "en", "por", "con", "y", "o", "e", "hacia", "desde", "hasta", "para"]);
const keywords = (name: string) => [...new Set(norm(name).split(/[^a-z0-9]+/).filter(w => w && !FILLER.has(w)))];

// Parecido entre dos nombres de actividad (0 si no son la misma). La IA puede escribir de otra
// forma algo que ya estaba: "Visita del Lago Rosa en todo terreno" / "…en vehículo todo terreno".
function sameActivityScore(a: string, b: string): number {
  const x = keywords(a), y = keywords(b);
  const shared = x.filter(w => y.includes(w));
  const identical = shared.length === x.length && shared.length === y.length;
  if (shared.length === 0 || (!identical && shared.length < 3)) return 0;
  // En un trayecto el orden importa: del hotel al aeropuerto no es del aeropuerto al hotel.
  if (/^(traslado|vuelo|ruta|salida|regreso|viaje|tren|trayecto|travesia)$/.test(x[0]) && shared.join() !== y.filter(w => x.includes(w)).join()) return 0;
  const score = shared.length / Math.min(x.length, y.length);
  return score >= 0.75 ? score + shared.length / 100 : 0;
}

function text(value: unknown, max = 300): string | null {
  if (typeof value !== "string") return null;
  return value.trim().slice(0, max) || null;
}

function time(value: unknown): string | null {
  const m = typeof value === "string" ? /^(\d{1,2}):(\d{2})/.exec(value.trim()) : null;
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

function isoDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : null;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDate(date: string): string {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

const route = (from: string | null, to: string | null) => (from && to && norm(from) !== norm(to) ? `${from} → ${to}` : to ?? from);

function describeLegs(legs: Partial<FlightLeg>[]): string | null {
  const lines = legs.map(l => [
    [l.airline, l.flightNumber].filter(Boolean).join(" "),
    route(l.cityFrom || null, l.cityTo || null),
    [l.date && isoDate(l.date) ? formatDate(l.date) : l.date, [l.departureTime, l.arrivalTime].filter(Boolean).join("–")].filter(Boolean).join(", "),
    l.reservationCode ? `localizador ${l.reservationCode}` : null,
  ].filter(Boolean).join(" · "));
  return lines.filter(Boolean).join("\n") || null;
}

const LEG_FIELDS = ["airline", "flightNumber", "cityFrom", "cityTo", "date", "departureTime", "arrivalTime", "reservationCode"] as const;
const flightKey = (l: { flightNumber?: string | null }) => norm(l.flightNumber).replace(/\s/g, "");

function diffFlights(direction: "outbound" | "return", current: Partial<FlightLeg>[], doc: ParsedDocumentFlight[] | null | undefined): DocumentChange | null {
  const read = (Array.isArray(doc) ? doc : []).slice(0, 20).map(l => {
    const leg: Partial<FlightLeg> = {};
    for (const f of LEG_FIELDS) {
      const v = f === "date" ? isoDate(l?.[f]) : f === "departureTime" || f === "arrivalTime" ? time(l?.[f]) : text(l?.[f]);
      if (v) leg[f] = v;
    }
    return leg;
  }).filter(l => l.flightNumber || (l.cityFrom && l.cityTo));
  if (read.length === 0) return null;

  // Lo que el documento no dice (p. ej. el localizador) se conserva del vuelo que ya había.
  const kept = new Set<number>();
  const legs = read.map((leg, i) => {
    let match = current.findIndex((c, n) => !kept.has(n) && flightKey(c) !== "" && flightKey(c) === flightKey(leg));
    // Sin número con el que emparejar, vale la posición si son los mismos vuelos en cantidad.
    if (match < 0 && current.length === read.length && current[i] && !kept.has(i) && (!flightKey(current[i]) || !flightKey(leg))) match = i;
    if (match < 0) return leg;
    kept.add(match);
    const base = Object.fromEntries(Object.entries(current[match]).filter(([, v]) => v)) as Partial<FlightLeg>;
    return { ...base, ...leg };
  });
  const same = legs.length === current.length && legs.every((l, i) => LEG_FIELDS.every(f => norm(l[f]) === norm(current[i][f])));
  if (same) return null;
  return {
    id: `flights-${direction}`, dayNumber: null, title: direction === "outbound" ? "Vuelos de ida" : "Vuelos de vuelta",
    before: describeLegs(current), after: describeLegs(legs),
    selected: kept.size === current.length,
    change: { type: "flights", direction, legs },
  };
}

function readActivities(day: ParsedDocumentDay) {
  const source = Array.isArray(day.parsedActivities) && day.parsedActivities.length > 0
    ? day.parsedActivities
    : (Array.isArray(day.activities) ? day.activities : []).map(title => ({ title, description: null, type: null, startTime: null }));
  const seen = new Set<string>();
  const result: { name: string; startTime: string | null; notes: string | null; activityType: string | null }[] = [];
  for (const a of source.slice(0, 50)) {
    const name = text(a?.title);
    if (!name || seen.has(norm(name))) continue;
    seen.add(norm(name));
    result.push({ name, startTime: time(a.startTime), notes: text(a.description, 5000), activityType: text(a.type) });
  }
  return result;
}

function readHotel(day: ParsedDocumentDay) {
  const name = text(day.hotel?.name);
  if (!name) return null;
  return {
    name, address: text(day.hotel?.address), phone: text(day.hotel?.phone),
    guaranteed: day.hotel?.guaranteed !== false,
    alternatives: (Array.isArray(day.hotel?.alternatives) ? day.hotel.alternatives : []).map(a => text(a)).filter((a): a is string => !!a).slice(0, 20),
    reviewManually: day.hotel?.reviewManually === true,
  };
}

const withDetails = (h: { name: string; address?: string | null; phone?: string | null }) => [h.name, h.address, h.phone].filter(Boolean).join(" · ");
const withTime = (a: { name: string; startTime?: string | null }) => (a.startTime ? `${a.startTime.slice(0, 5)} · ${a.name}` : a.name);

export function diffDocument(current: CurrentProgram, doc: ParsedDocument): { changes: DocumentChange[]; missingDays: number[]; documentDays: number } {
  const changes: DocumentChange[] = [];
  const isTrip = current.kind === "trip";

  const docDays = new Map<number, ParsedDocumentDay>();
  for (const day of Array.isArray(doc.days) ? doc.days : []) {
    const n = Number(day?.dayNumber);
    if (Number.isInteger(n) && n >= 1 && n <= 366 && !docDays.has(n)) docDays.set(n, day);
  }
  const numbers = [...docDays.keys()].sort((a, b) => a - b);
  const currentDays = new Map<number, CurrentDay>();
  for (const day of current.days) if (!currentDays.has(day.dayNumber)) currentDays.set(day.dayNumber, day);

  if (isTrip && current.startDate && numbers.length > 0) {
    const currentStart = current.startDate.slice(0, 10);
    const currentEnd = current.endDate?.slice(0, 10) ?? null;
    const start = isoDate(doc.startDate) ?? currentStart;
    const lastDay = addDays(start, numbers[numbers.length - 1] - 1);
    // Sin fecha de vuelta en el documento, solo se recalcula si cambia la salida o no caben los días.
    // Una vuelta anterior a la salida es una errata (p. ej. el año): como si no viniera.
    const docEnd = isoDate(doc.endDate);
    const end = (docEnd && docEnd >= start ? docEnd : null) ?? (start !== currentStart || (currentEnd && lastDay > currentEnd) ? lastDay : currentEnd);
    if (end && end >= start && (start !== currentStart || end !== currentEnd)) {
      const range = (s: string, e: string | null) => (e ? `${formatDate(s)} – ${formatDate(e)}` : formatDate(s));
      changes.push({
        id: "dates", dayNumber: null, title: "Fechas del viaje", before: range(currentStart, currentEnd), after: range(start, end),
        selected: true, change: { type: "dates", startDate: start, endDate: end },
      });
    }
  }
  if (isTrip) {
    for (const change of [diffFlights("outbound", current.outboundFlights, doc.outboundFlights), diffFlights("return", current.returnFlights, doc.returnFlights)]) {
      if (change) changes.push(change);
    }
  }

  // Dónde está hoy cada actividad y en qué días la pone el documento, para reconocer las que
  // cambian de día en vez de proponer quitarlas de uno y añadirlas a otro.
  const placedIn = new Map<string, number[]>();
  for (const day of currentDays.values()) for (const a of day.activities) placedIn.set(norm(a.name), [...(placedIn.get(norm(a.name)) ?? []), day.dayNumber]);
  const wantedIn = new Map<string, number[]>();
  for (const n of numbers) for (const a of readActivities(docDays.get(n)!)) wantedIn.set(norm(a.name), [...(wantedIn.get(norm(a.name)) ?? []), n]);
  const movesFrom = (name: string, to: number): number | null => {
    const from = placedIn.get(norm(name)) ?? [];
    const wanted = wantedIn.get(norm(name)) ?? [];
    // El destino tiene que existir ya: en un día nuevo la actividad va dentro de ese día.
    return from.length === 1 && wanted.length === 1 && wanted[0] === to && from[0] !== to && docDays.has(from[0]) && currentDays.has(to) ? from[0] : null;
  };

  for (const n of numbers) {
    const day = docDays.get(n)!;
    const now = currentDays.get(n);
    const cityFrom = text(day.cityFrom);
    const cityTo = text(day.cityTo);
    const places = { cityFrom, cityTo, cityFromCountry: text(day.cityFromCountry), cityToCountry: text(day.cityToCountry) };
    const transport = typeof day.transport === "string" && day.transport in TRANSPORT_LABELS
      ? day.transport as Extract<DocumentUpdateOp, { type: "transport" }>["value"] : null;
    const description = text(day.description, 10000);
    const meals = isTrip ? null : text(day.meals);
    const hotel = readHotel(day);
    const activities = readActivities(day);
    const push = (key: string, title: string, before: string | null, after: string | null, selected: boolean, change: DocumentUpdateOp) =>
      changes.push({ id: `${n}-${key}`, dayNumber: n, title, before, after, selected, change });

    if (!now) {
      push("day", "Día nuevo", null, [
        route(cityFrom, cityTo), description, hotel && `Hotel: ${withDetails(hotel)}`,
        activities.length > 0 && `Actividades: ${activities.map(withTime).join(", ")}`,
      ].filter(Boolean).join("\n") || "Día sin detalles", true, {
        type: "addDay", dayNumber: n, ...places, transport, description, meals,
        // Un hotel dudoso no se asigna solo: queda para elegirlo a mano.
        hotel: hotel && !hotel.reviewManually ? hotel : null, activities,
      });
      continue;
    }

    if ((cityFrom && norm(cityFrom) !== norm(now.cityFrom)) || (cityTo && norm(cityTo) !== norm(now.cityTo))) {
      push("route", "Ciudades", route(now.cityFrom, now.cityTo), route(cityFrom ?? now.cityFrom, cityTo ?? now.cityTo), true, { type: "route", dayNumber: n, ...places });
    }
    if (transport && transport !== now.transport) {
      push("transport", "Transporte", now.transport ? TRANSPORT_LABELS[now.transport] ?? now.transport : null, TRANSPORT_LABELS[transport], true, { type: "transport", dayNumber: n, value: transport });
    }
    if (description && norm(description) !== norm(now.description)) {
      push("description", "Descripción", now.description, description, true, { type: "description", dayNumber: n, value: description });
    }
    if (meals && norm(meals) !== norm(now.meals)) {
      push("meals", "Comidas", now.meals, meals, true, { type: "meals", dayNumber: n, value: meals });
    }

    if (hotel) {
      const same = now.hotels.find(h => norm(h.name) === norm(hotel.name));
      if (!same) {
        // Con varios hoteles en el día (p. ej. por categoría) no se sabe a cuál sustituye: se añade.
        const replaces = now.hotels.length === 1 ? [now.hotels[0].name] : [];
        push("hotel", now.hotels.length > 1 ? "Hotel añadido" : "Hotel", now.hotels.length > 0 ? now.hotels.map(h => h.name).join(", ") : null, withDetails(hotel),
          now.hotels.length <= 1 && !hotel.reviewManually, { type: "hotel", dayNumber: n, ...hotel, replaces });
      } else if ((hotel.address && !same.address) || (hotel.phone && !same.phone)) {
        const full = { ...hotel, name: same.name, address: same.address ?? hotel.address, phone: same.phone ?? hotel.phone };
        push("hotel", "Datos del hotel", withDetails(same), withDetails(full), true, { type: "hotel", dayNumber: n, ...full, replaces: [same.name] });
      }
    }

    // Las que siguen sin pareja a los dos lados y se parecen mucho: solo cambian de nombre.
    const renamed = new Map<string, CurrentDay["activities"][number]>();
    const unmatched = now.activities.filter(c => c.name && !activities.some(a => norm(a.name) === norm(c.name)) && !wantedIn.has(norm(c.name)));
    const pairs = activities
      .filter(a => !placedIn.has(norm(a.name)))
      .flatMap(a => unmatched.map(c => ({ a, c, score: sameActivityScore(c.name, a.name) })))
      .filter(p => p.score > 0)
      .sort((p, q) => q.score - p.score);
    for (const { a, c } of pairs) if (!renamed.has(a.name) && ![...renamed.values()].includes(c)) renamed.set(a.name, c);
    // Con el nombre anterior al lado, por si ese cambio se deja sin marcar.
    const order = activities.flatMap(a => [a.name, ...(renamed.has(a.name) ? [renamed.get(a.name)!.name] : [])]);

    activities.forEach((a, i) => {
      const old = renamed.get(a.name);
      if (old) {
        const startTime = a.startTime && a.startTime !== old.startTime?.slice(0, 5) ? a.startTime : null;
        const notes = a.notes && !old.notes && !old.hasDescription ? a.notes : null;
        push(`activity-${i}`, "Nombre de la actividad", withTime(old), [withTime({ name: a.name, startTime: startTime ?? old.startTime }), notes].filter(Boolean).join("\n"), true,
          { type: "updateActivity", dayNumber: n, name: old.name, newName: a.name, ...(startTime ? { startTime } : {}), ...(notes ? { notes } : {}) });
        return;
      }
      const same = now.activities.find(c => norm(c.name) === norm(a.name));
      if (same) {
        const startTime = a.startTime && a.startTime !== same.startTime?.slice(0, 5) ? a.startTime : null;
        const notes = a.notes && !same.notes && !same.hasDescription ? a.notes : null;
        if (!startTime && !notes) return;
        push(`activity-${i}`, startTime ? "Hora de la actividad" : "Detalles de la actividad", withTime(same),
          [withTime({ name: same.name, startTime: startTime ?? same.startTime }), notes].filter(Boolean).join("\n"), true,
          { type: "updateActivity", dayNumber: n, name: same.name, ...(startTime ? { startTime } : {}), ...(notes ? { notes } : {}) });
        return;
      }
      const from = movesFrom(a.name, n);
      if (from != null) {
        push(`activity-${i}`, "Actividad que cambia de día", `Día ${from} · ${a.name}`, `Día ${n} · ${withTime(a)}`, true,
          { type: "moveActivity", dayNumber: n, fromDay: from, name: a.name, ...(a.startTime ? { startTime: a.startTime } : {}), order });
        return;
      }
      push(`activity-${i}`, "Actividad nueva", null, [withTime(a), a.notes].filter(Boolean).join("\n"), true, { type: "addActivity", dayNumber: n, ...a, order });
    });
    now.activities.forEach((a, i) => {
      if (activities.some(d => norm(d.name) === norm(a.name)) || [...renamed.values()].includes(a)) return;
      const wanted = wantedIn.get(norm(a.name)) ?? [];
      if (wanted.length === 1 && movesFrom(a.name, wanted[0]) === n) return;
      push(`remove-${i}`, "Actividad que ya no aparece", withTime(a), null, false, { type: "removeActivity", dayNumber: n, name: a.name });
    });
  }

  return { changes, missingDays: [...currentDays.keys()].filter(n => !docDays.has(n)).sort((a, b) => a - b), documentDays: numbers.length };
}

export interface UpdateTarget { kind: "trip" | "itinerary"; id: number; agencyId: number | null; userId: number }

type HotelOp = Omit<Extract<DocumentUpdateOp, { type: "hotel" }>, "type" | "dayNumber" | "replaces">;
type ActivityOp = Omit<Extract<DocumentUpdateOp, { type: "addActivity" }>, "type" | "dayNumber" | "order">;

export async function applyDocumentChanges(target: UpdateTarget, ops: DocumentUpdateOp[]): Promise<number> {
  const isTrip = target.kind === "trip";
  return db.transaction(async tx => {
    let applied = 0;
    // Lo añadido a días que ya existían, para colocarlo al final donde lo pone el documento.
    const toPlace = new Map<number, { order: string[]; names: string[] }>();
    const days = new Map<number, number>();
    const rows = isTrip
      ? await tx.select({ id: tripDaysTable.id, n: tripDaysTable.dayNumber }).from(tripDaysTable).where(eq(tripDaysTable.tripId, target.id)).orderBy(tripDaysTable.id)
      : await tx.select({ id: itineraryDaysTable.id, n: itineraryDaysTable.dayNumber }).from(itineraryDaysTable).where(eq(itineraryDaysTable.itineraryId, target.id)).orderBy(itineraryDaysTable.id);
    for (const r of rows) if (!days.has(r.n)) days.set(r.n, r.id);

    const patchDay = async (dayId: number, patch: Record<string, unknown>) => {
      if (isTrip) await tx.update(tripDaysTable).set(patch).where(eq(tripDaysTable.id, dayId));
      else await tx.update(itineraryDaysTable).set(patch).where(eq(itineraryDaysTable.id, dayId));
    };

    for (const op of ops) {
      if (op.type === "dates") {
        if (!isTrip || op.endDate < op.startDate) continue;
        await tx.update(tripsTable).set({ startDate: op.startDate, endDate: op.endDate }).where(eq(tripsTable.id, target.id));
        applied++;
        continue;
      }
      if (op.type === "flights") {
        if (!isTrip) continue;
        const legs = op.legs as FlightLeg[];
        await tx.update(tripsTable).set(op.direction === "outbound" ? { outboundFlights: legs } : { returnFlights: legs }).where(eq(tripsTable.id, target.id));
        applied++;
        continue;
      }
      if (op.type === "addDay") {
        // Ya existe: es una petición repetida.
        if (days.has(op.dayNumber)) continue;
        const values = {
          dayNumber: op.dayNumber, cityFrom: op.cityFrom ?? null, cityTo: op.cityTo ?? null,
          cityFromCountry: op.cityFromCountry ?? null, cityToCountry: op.cityToCountry ?? null,
          transport: op.transport ?? null, description: op.description ?? null,
        };
        const [created] = isTrip
          ? await tx.insert(tripDaysTable).values({ tripId: target.id, ...values }).returning({ id: tripDaysTable.id })
          : await tx.insert(itineraryDaysTable).values({ itineraryId: target.id, ...values, meals: op.meals ?? null }).returning({ id: itineraryDaysTable.id });
        days.set(op.dayNumber, created.id);
        const city = { city: op.cityTo ?? op.cityFrom ?? null, country: op.cityToCountry ?? op.cityFromCountry ?? null };
        if (op.hotel) await setHotel(tx, target, created.id, op.hotel, [], city);
        for (const a of op.activities) await addActivity(tx, target, created.id, a);
        applied++;
        continue;
      }

      const dayId = days.get(op.dayNumber);
      if (dayId === undefined) continue;
      switch (op.type) {
        case "route":
          // Sin coordenadas: el mapa las busca la próxima vez que se abra.
          await patchDay(dayId, {
            ...(op.cityFrom ? { cityFrom: op.cityFrom, ...(op.cityFromCountry ? { cityFromCountry: op.cityFromCountry } : {}), ...(isTrip ? { cityFromLat: null, cityFromLng: null } : {}) } : {}),
            ...(op.cityTo ? { cityTo: op.cityTo, ...(op.cityToCountry ? { cityToCountry: op.cityToCountry } : {}), ...(isTrip ? { cityToLat: null, cityToLng: null } : {}) } : {}),
            updatedAt: new Date(),
          });
          break;
        case "transport": await patchDay(dayId, { transport: op.value }); break;
        case "description": await patchDay(dayId, { description: op.value }); break;
        case "meals":
          if (isTrip) continue;
          await patchDay(dayId, { meals: op.value });
          break;
        case "hotel": await setHotel(tx, target, dayId, op, op.replaces); break;
        case "addActivity":
          if (!await addActivity(tx, target, dayId, op)) continue;
          if (op.order) toPlace.set(dayId, { order: op.order, names: [...(toPlace.get(dayId)?.names ?? []), op.name] });
          break;
        case "updateActivity":
        case "moveActivity":
        case "removeActivity": {
          const sourceDay = op.type === "moveActivity" ? days.get(op.fromDay) : dayId;
          const link = sourceDay === undefined ? undefined : (await dayActivities(tx, target, sourceDay)).find(a => norm(a.name) === norm(op.name));
          if (!link) continue;
          if (op.type === "removeActivity") {
            if (isTrip) await tx.delete(tripDayActivitiesTable).where(eq(tripDayActivitiesTable.id, link.id));
            else await tx.delete(itineraryDayActivitiesTable).where(eq(itineraryDayActivitiesTable.id, link.id));
            break;
          }
          const newName = op.type === "updateActivity" ? op.newName : undefined;
          if (newName && (await dayActivities(tx, target, dayId)).some(a => a.id !== link.id && norm(a.name) === norm(newName))) continue;
          const patch = {
            // En un viaje basta con el título propio: conserva la ficha, las notas y los participantes.
            ...(newName ? (isTrip ? { activityTitle: newName } : { activityId: await findOrCreateActivity(tx, target, { name: newName }) }) : {}),
            ...(op.type === "moveActivity" ? { dayId } : op.notes ? { notes: op.notes } : {}),
            ...(op.startTime ? { startTime: op.startTime } : {}),
          };
          if (Object.keys(patch).length === 0) continue;
          if (isTrip) await tx.update(tripDayActivitiesTable).set(patch).where(eq(tripDayActivitiesTable.id, link.id));
          else await tx.update(itineraryDayActivitiesTable).set(patch).where(eq(itineraryDayActivitiesTable.id, link.id));
          if (op.type === "moveActivity" && op.order) toPlace.set(dayId, { order: op.order, names: [...(toPlace.get(dayId)?.names ?? []), op.name] });
          break;
        }
      }
      applied++;
    }

    for (const [dayId, { order, names }] of toPlace) await placeActivities(tx, target, dayId, order, names);

    if (!isTrip && days.size > 0) {
      const last = Math.max(...days.keys());
      await tx.update(itinerariesTable).set({ numDays: sql`GREATEST(${itinerariesTable.numDays}, ${last})` }).where(eq(itinerariesTable.id, target.id));
    }
    return applied;
  });
}

async function dayActivities(tx: Tx, target: UpdateTarget, dayId: number): Promise<{ id: number; name: string; sortOrder: number }[]> {
  if (target.kind === "trip") {
    const rows = await tx
      .select({ id: tripDayActivitiesTable.id, title: tripDayActivitiesTable.activityTitle, name: activitiesTable.name, sortOrder: tripDayActivitiesTable.sortOrder })
      .from(tripDayActivitiesTable)
      .leftJoin(activitiesTable, eq(tripDayActivitiesTable.activityId, activitiesTable.id))
      .where(and(eq(tripDayActivitiesTable.dayId, dayId), eq(tripDayActivitiesTable.included, true)));
    return rows.map(r => ({ id: r.id, name: r.title ?? r.name ?? "", sortOrder: r.sortOrder }));
  }
  return tx
    .select({ id: itineraryDayActivitiesTable.id, name: activitiesTable.name, sortOrder: itineraryDayActivitiesTable.sortOrder })
    .from(itineraryDayActivitiesTable)
    .innerJoin(activitiesTable, eq(itineraryDayActivitiesTable.activityId, activitiesTable.id))
    .where(eq(itineraryDayActivitiesTable.dayId, dayId));
}

// Coloca las actividades recién llegadas junto a su vecina en el documento. Las demás, también
// las que alguien añadió por su cuenta, conservan su orden entre ellas.
async function placeActivities(tx: Tx, target: UpdateTarget, dayId: number, order: string[], added: string[]): Promise<void> {
  const isTrip = target.kind === "trip";
  const included = new Map((await dayActivities(tx, target, dayId)).map(a => [a.id, norm(a.name)]));
  const all = isTrip
    ? await tx.select({ id: tripDayActivitiesTable.id, sortOrder: tripDayActivitiesTable.sortOrder }).from(tripDayActivitiesTable).where(eq(tripDayActivitiesTable.dayId, dayId)).orderBy(tripDayActivitiesTable.sortOrder, tripDayActivitiesTable.id)
    : await tx.select({ id: itineraryDayActivitiesTable.id, sortOrder: itineraryDayActivitiesTable.sortOrder }).from(itineraryDayActivitiesTable).where(eq(itineraryDayActivitiesTable.dayId, dayId)).orderBy(itineraryDayActivitiesTable.sortOrder, itineraryDayActivitiesTable.id);
  const wanted = order.map(norm);
  const pending = new Set(added.map(norm));
  const isNew = (id: number) => pending.has(included.get(id) ?? "");
  const list = all.filter(a => !isNew(a.id));
  const incoming = all.filter(a => isNew(a.id)).sort((a, b) => wanted.indexOf(included.get(a.id)!) - wanted.indexOf(included.get(b.id)!));
  for (const item of incoming) {
    const at = wanted.indexOf(included.get(item.id)!);
    const positionOf = (name: string) => list.findIndex(a => included.get(a.id) === name);
    const before = wanted.slice(0, Math.max(at, 0)).reverse().map(positionOf).find(i => i >= 0);
    const after = wanted.slice(at + 1).map(positionOf).find(i => i >= 0);
    list.splice(before !== undefined ? before + 1 : after ?? list.length, 0, item);
  }
  for (const [sortOrder, item] of list.entries()) {
    if (item.sortOrder === sortOrder) continue;
    if (isTrip) await tx.update(tripDayActivitiesTable).set({ sortOrder }).where(eq(tripDayActivitiesTable.id, item.id));
    else await tx.update(itineraryDayActivitiesTable).set({ sortOrder }).where(eq(itineraryDayActivitiesTable.id, item.id));
  }
}

async function addActivity(tx: Tx, target: UpdateTarget, dayId: number, op: ActivityOp): Promise<boolean> {
  const existing = await dayActivities(tx, target, dayId);
  if (existing.some(a => norm(a.name) === norm(op.name))) return false;

  const activityId = await findOrCreateActivity(tx, target, op);
  const link = {
    dayId, activityId, sortOrder: Math.max(-1, ...existing.map(a => a.sortOrder)) + 1,
    startTime: op.startTime ?? null, notes: op.notes ?? null,
  };
  if (target.kind === "trip") await tx.insert(tripDayActivitiesTable).values({ ...link, createdByUserId: target.userId });
  else await tx.insert(itineraryDayActivitiesTable).values(link);
  return true;
}

async function findOrCreateActivity(tx: Tx, target: UpdateTarget, op: { name: string; activityType?: string | null }): Promise<number> {
  const catalogue = await tx
    .select({ id: activitiesTable.id, agencyId: activitiesTable.agencyId })
    .from(activitiesTable)
    .where(and(
      sql`lower(${activitiesTable.name}) = ${op.name.toLowerCase()}`,
      target.agencyId == null ? isNull(activitiesTable.agencyId) : or(isNull(activitiesTable.agencyId), eq(activitiesTable.agencyId, target.agencyId)),
    ));
  let activityId = (catalogue.find(a => a.agencyId != null) ?? catalogue[0])?.id;
  if (activityId === undefined) {
    const category = op.activityType ? ACTIVITY_CATEGORY[op.activityType] ?? "other" : null;
    [{ id: activityId }] = await tx.insert(activitiesTable).values({ agencyId: target.agencyId, name: op.name, category }).returning({ id: activitiesTable.id });
  }
  return activityId;
}

async function setHotel(
  tx: Tx, target: UpdateTarget, dayId: number, op: HotelOp, replaces: string[], place?: { city: string | null; country: string | null },
): Promise<void> {
  const isTrip = target.kind === "trip";
  const assigned = isTrip
    ? await tx.select({ linkId: tripDayHotelsTable.id, segment: tripDayHotelsTable.segment, hotel: hotelsTable })
      .from(tripDayHotelsTable).innerJoin(hotelsTable, eq(tripDayHotelsTable.hotelId, hotelsTable.id)).where(eq(tripDayHotelsTable.tripDayId, dayId))
    : await tx.select({ linkId: itineraryDayHotelsTable.id, segment: itineraryDayHotelsTable.segment, hotel: hotelsTable })
      .from(itineraryDayHotelsTable).innerJoin(hotelsTable, eq(itineraryDayHotelsTable.hotelId, hotelsTable.id)).where(eq(itineraryDayHotelsTable.itineraryDayId, dayId));

  let where = place;
  if (!where) {
    const [day] = isTrip
      ? await tx.select({ from: tripDaysTable.cityFrom, to: tripDaysTable.cityTo, fromCountry: tripDaysTable.cityFromCountry, toCountry: tripDaysTable.cityToCountry }).from(tripDaysTable).where(eq(tripDaysTable.id, dayId))
      : await tx.select({ from: itineraryDaysTable.cityFrom, to: itineraryDaysTable.cityTo, fromCountry: itineraryDaysTable.cityFromCountry, toCountry: itineraryDaysTable.cityToCountry }).from(itineraryDaysTable).where(eq(itineraryDaysTable.id, dayId));
    where = { city: day?.to ?? day?.from ?? null, country: day?.toCountry ?? day?.fromCountry ?? null };
  }

  const same = assigned.find(a => norm(a.hotel.name) === norm(op.name));
  const hotelId = await findOrCreateHotel(tx, target, op, where, same?.hotel);
  const outgoing = assigned.filter(a => replaces.some(r => norm(r) === norm(a.hotel.name)) || a === same);
  if (same && same.hotel.id === hotelId && outgoing.length === 1) return;

  const linkIds = outgoing.map(a => a.linkId);
  const segment = outgoing[0]?.segment ?? null;
  if (isTrip) {
    if (linkIds.length > 0) await tx.delete(tripDayHotelsTable).where(inArray(tripDayHotelsTable.id, linkIds));
    await tx.insert(tripDayHotelsTable).values({ tripDayId: dayId, hotelId, segment });
  } else {
    if (linkIds.length > 0) await tx.delete(itineraryDayHotelsTable).where(inArray(itineraryDayHotelsTable.id, linkIds));
    await tx.insert(itineraryDayHotelsTable).values({
      itineraryDayId: dayId, hotelId, segment,
      guaranteed: op.guaranteed ?? true, alternatives: op.alternatives ?? [], reviewManually: op.reviewManually ?? false,
    });
  }
}

type HotelRow = typeof hotelsTable.$inferSelect;

async function findOrCreateHotel(
  tx: Tx, target: UpdateTarget, op: HotelOp, place: { city: string | null; country: string | null }, assigned: HotelRow | undefined,
): Promise<number> {
  const named = await tx.select().from(hotelsTable).where(and(
    sql`lower(${hotelsTable.name}) = ${op.name.toLowerCase()}`,
    target.agencyId == null ? isNull(hotelsTable.agencyId) : or(isNull(hotelsTable.agencyId), eq(hotelsTable.agencyId, target.agencyId)),
  ));
  // El mismo nombre en otra ciudad es otro hotel.
  const sameCity = named.filter(h => !h.city || !place.city || norm(h.city) === norm(place.city));
  const candidates = [...(assigned ? [assigned] : []), ...sameCity.filter(h => h.agencyId != null), ...sameCity.filter(h => h.agencyId == null)];

  const addsDetails = (h: HotelRow) => (!!op.address && !h.address) || (!!op.phone && !h.phone);
  const complete = candidates.find(h => !addsDetails(h));
  if (complete) return complete.id;

  const base = candidates[0];
  // La ficha es de la propia agencia: se completa. Si es del catálogo común, la usan otros
  // viajes, así que se guarda una copia con los datos nuevos en vez de cambiársela a todos.
  if (base && base.agencyId != null && base.agencyId === target.agencyId) {
    await tx.update(hotelsTable).set({ address: base.address ?? op.address, phone: base.phone ?? op.phone }).where(eq(hotelsTable.id, base.id));
    return base.id;
  }
  const [created] = await tx.insert(hotelsTable).values({
    agencyId: target.agencyId, name: base?.name ?? op.name,
    city: base?.city || place.city || "", country: base?.country || place.country || "",
    address: base?.address ?? op.address ?? null, phone: base?.phone ?? op.phone ?? null,
    website: base?.website ?? null, type: base?.type ?? null, stars: base?.stars ?? null, description: base?.description ?? null,
  }).returning({ id: hotelsTable.id });
  return created.id;
}
