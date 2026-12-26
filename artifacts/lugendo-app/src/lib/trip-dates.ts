/** Fechas de viaje ("2026-06-05" o ISO) leídas como día local, sin desfase de zona horaria. */
export function parseTripDay(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayAtMidnight(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Días naturales de `from` a `to` (Math.round absorbe los cambios de hora). */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function tripDayDate(startDate: string, dayNumber: number): Date {
  const d = parseTripDay(startDate);
  d.setDate(d.getDate() + dayNumber - 1);
  return d;
}

interface DatedTrip {
  status: string;
  startDate: string;
  endDate?: string | null;
}

/** El viaje está ocurriendo hoy según sus fechas (y no está cancelado ni finalizado). */
export function isTripUnderway(trip: DatedTrip): boolean {
  if (trip.status === "cancelled" || trip.status === "finished") return false;
  const today = todayAtMidnight();
  const start = parseTripDay(trip.startDate);
  const end = trip.endDate ? parseTripDay(trip.endDate) : start;
  return start <= today && today <= end;
}

/** Número de día de hoy dentro del viaje (1 = primer día). Puede salirse del rango. */
export function currentDayNumber(startDate: string): number {
  return daysBetween(parseTripDay(startDate), todayAtMidnight()) + 1;
}

export function tripLength(trip: DatedTrip): number {
  return trip.endDate ? daysBetween(parseTripDay(trip.startDate), parseTripDay(trip.endDate)) + 1 : 1;
}

export function daysUntil(startDate: string): number {
  return daysBetween(todayAtMidnight(), parseTripDay(startDate));
}

export function formatTripRange(startDate: string, endDate?: string | null): string {
  const start = parseTripDay(startDate);
  const thisYear = new Date().getFullYear();
  // Un viaje que cruza de año siempre lleva los dos: "28 dic 2025 – 6 ene 2026".
  const crossesYear = !!endDate && startDate.slice(0, 4) !== endDate.slice(0, 4);
  const full = (d: Date) =>
    d.toLocaleDateString("es-ES", {
      day: "numeric",
      month: "short",
      ...(crossesYear || d.getFullYear() !== thisYear ? { year: "numeric" } : {}),
    });
  if (!endDate || endDate.slice(0, 10) === startDate.slice(0, 10)) return full(start);
  const end = parseTripDay(endDate);
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const sameYear = start.getFullYear() === end.getFullYear();
  const from = sameMonth
    ? String(start.getDate())
    : sameYear
      ? start.toLocaleDateString("es-ES", { day: "numeric", month: "short" })
      : full(start);
  return `${from} – ${full(end)}`;
}

/** Hora actual como "HH:MM", comparable con las horas de las actividades. */
export function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
