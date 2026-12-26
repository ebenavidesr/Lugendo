import type { EstadoTone } from "@/components/estado-badge";
import { daysUntil } from "@/lib/trip-dates";

const STATUS: Record<string, { tone: EstadoTone; label: string }> = {
  draft:     { tone: "duna", label: "Próximamente" },
  scheduled: { tone: "indigo", label: "Programado" },
  active:    { tone: "green", label: "En curso" },
  finished:  { tone: "duna", label: "Finalizado" },
  cancelled: { tone: "red", label: "Cancelado" },
};

/**
 * Etiqueta de estado que ve el viajero. El estado guardado no cambia solo al pasar las fechas,
 * así que un viaje ya terminado se muestra como finalizado aunque siga guardado como próximo.
 */
export function travelerTripStatus(trip: { status: string; startDate: string; endDate?: string | null }) {
  const isOver = trip.status !== "cancelled" && daysUntil(trip.endDate ?? trip.startDate) < 0;
  return isOver ? STATUS.finished : STATUS[trip.status] ?? STATUS.draft;
}
