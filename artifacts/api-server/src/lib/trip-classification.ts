import { eq, and, inArray, sql } from "drizzle-orm";
import { db, tripClassificationsTable, tripsTable, type TripClassificationValue } from "@workspace/db";

// Default classification for a trip the user owns or was invited to by an agency:
// past trips (retroactive entries included) default to "realizado", everything
// else defaults to "programado". The user can always override this manually.
export function defaultDateBasedClassification(startDate: string, endDate: string | null): "programado" | "realizado" {
  const today = new Date().toISOString().slice(0, 10);
  const reference = endDate ?? startDate;
  return reference < today ? "realizado" : "programado";
}

export async function ensureTripClassification(userId: number, tripId: number, classification: TripClassificationValue): Promise<void> {
  await db
    .insert(tripClassificationsTable)
    .values({ userId, tripId, classification })
    .onConflictDoNothing({ target: [tripClassificationsTable.userId, tripClassificationsTable.tripId] });
}

// Convenience for the "own trip" / "agency invitation" / "member share" access paths,
// where the default is derived from the trip's dates rather than being fixed (unlike
// guest shares, which always default to "compartido" — see task #140 decisions).
//
// Unlike ensureTripClassification, this upserts: an official membership (agency invite,
// or a "member" trip_shares row — task #141's Miembro/Invitado distinction) must be able
// to correct a "compartido" row left over from an earlier guest-share accept for the
// same (userId, tripId) pair (task #140 bug). It never overwrites an existing
// "programado"/"realizado" — membership is never downgraded by anything here.
export async function ensureTripClassificationByDates(userId: number, tripId: number): Promise<void> {
  const [trip] = await db
    .select({ startDate: tripsTable.startDate, endDate: tripsTable.endDate })
    .from(tripsTable)
    .where(eq(tripsTable.id, tripId));
  if (!trip) return;
  const classification = defaultDateBasedClassification(trip.startDate, trip.endDate);
  await db
    .insert(tripClassificationsTable)
    .values({ userId, tripId, classification })
    .onConflictDoUpdate({
      target: [tripClassificationsTable.userId, tripClassificationsTable.tripId],
      set: { classification, updatedAt: new Date() },
      setWhere: sql`${tripClassificationsTable.classification} = 'compartido'`,
    });
}

// Unconditional overwrite — unlike the two helpers above, this always sets the value,
// even downgrading an existing "programado"/"realizado". Only safe to call when the
// caller has just deliberately revoked the specific membership that justified the
// previous classification (e.g. the trip owner demotes a "member" share back to
// "guest") — never call this from a generic access-grant path.
export async function setTripClassification(userId: number, tripId: number, classification: TripClassificationValue): Promise<void> {
  await db
    .insert(tripClassificationsTable)
    .values({ userId, tripId, classification })
    .onConflictDoUpdate({
      target: [tripClassificationsTable.userId, tripClassificationsTable.tripId],
      set: { classification, updatedAt: new Date() },
    });
}

// Al cambiar las fechas de un viaje, lo que cada persona tuviera guardado como programado o
// realizado puede haber dejado de ser verdad. "compartido" no depende de las fechas.
export async function reclassifyTripByDates(tripId: number): Promise<void> {
  const [trip] = await db
    .select({ startDate: tripsTable.startDate, endDate: tripsTable.endDate })
    .from(tripsTable)
    .where(eq(tripsTable.id, tripId));
  if (!trip) return;
  await db
    .update(tripClassificationsTable)
    .set({ classification: defaultDateBasedClassification(trip.startDate, trip.endDate), updatedAt: new Date() })
    .where(and(
      eq(tripClassificationsTable.tripId, tripId),
      inArray(tripClassificationsTable.classification, ["programado", "realizado"]),
    ));
}

export interface StoredClassification { classification: TripClassificationValue; updatedAt: Date }

// Lo guardado como "programado" caduca cuando el viaje termina. Si alguien lo eligió después de
// esa fecha, lo hizo a propósito desde "Guardar este viaje en", y se respeta.
export function currentClassification(
  stored: StoredClassification | null | undefined, startDate: string, endDate: string | null,
): TripClassificationValue | null {
  if (!stored) return null;
  if (stored.classification !== "programado") return stored.classification;
  const chosenAfterEnd = stored.updatedAt.toISOString().slice(0, 10) > (endDate ?? startDate).slice(0, 10);
  return chosenAfterEnd ? "programado" : defaultDateBasedClassification(startDate, endDate);
}

export async function getTripClassification(userId: number, tripId: number): Promise<StoredClassification | null> {
  const [row] = await db
    .select({ classification: tripClassificationsTable.classification, updatedAt: tripClassificationsTable.updatedAt })
    .from(tripClassificationsTable)
    .where(and(eq(tripClassificationsTable.userId, userId), eq(tripClassificationsTable.tripId, tripId)));
  return row ?? null;
}
