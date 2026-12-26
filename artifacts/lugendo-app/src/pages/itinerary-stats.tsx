import { useParams, Link } from "wouter";
import { Plane } from "lucide-react";
import { useGetItinerary, useGetItineraryStats } from "@workspace/api-client-react";
import type { ItineraryStatsTrip } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { BoBack, BoCard, BoColumns, BoEmpty, BoFigures, BoHeader, BoLoading, BoPage, BoRowTitle, BoTable, TripStatusBadge, fmtEur } from "@/components/back-office";
import { formatTripRange } from "@/lib/trip-dates";
import { useAuth } from "@/hooks/use-auth";

export default function ItineraryStats() {
  const { id } = useParams<{ id: string }>();
  const itineraryId = parseInt(id, 10);
  const { data: itinerary } = useGetItinerary(itineraryId);
  const { data: stats, isLoading } = useGetItineraryStats(itineraryId);
  const { user } = useAuth();
  const revenueNote = user?.role === "admin"
    ? "Estimación a 10 € por viajero."
    : "Estimación: viajeros por el precio desde del itinerario.";

  return (
    <BoPage>
      <BoBack href={`/itineraries/${itineraryId}`}>{itinerary?.name ?? "Itinerario"}</BoBack>
      <BoHeader title="Resultados" sub="Viajes creados a partir de este itinerario" />

      {isLoading ? <BoLoading label="Cargando resultados" /> : (
        <BoColumns aside={
          <BoCard title="En cifras">
            <BoFigures items={[
              ["Viajes creados", stats?.tripCount ?? 0],
              ["Viajeros", stats?.totalTravelers ?? 0],
              ["Viajeros por viaje", (stats?.avgTravelersPerTrip ?? 0).toLocaleString("es-ES", { maximumFractionDigits: 1 })],
              ["Ingresos estimados", fmtEur(stats?.totalRevenue ?? 0)],
              ["Ingresos por viaje", fmtEur(stats?.avgRevenuePerTrip ?? 0)],
            ]} />
            <p className="text-[14px] leading-[19px] text-muted-foreground">{revenueNote}</p>
          </BoCard>
        }>
          {!stats?.trips?.length ? (
            <BoEmpty icon={Plane} title="Aún no hay viajes" action={<Button asChild><Link href="/trips/new">Crear viaje</Link></Button>}>
              Cuando crees un viaje desde este itinerario, lo verás aquí.
            </BoEmpty>
          ) : (
            <BoTable label="Viajes de este itinerario" minWidth={560} columns={["Viaje", "Fechas", "Estado", "Viajeros"]}>
              {stats.trips.map((trip: ItineraryStatsTrip) => (
                <tr key={trip.id}>
                  <th scope="row"><BoRowTitle href={`/trips/${trip.id}`} title={trip.name} /></th>
                  <td className="whitespace-nowrap">{formatTripRange(trip.startDate, trip.endDate)}</td>
                  <td><TripStatusBadge status={trip.status} /></td>
                  <td>{trip.travelerCount}</td>
                </tr>
              ))}
            </BoTable>
          )}
        </BoColumns>
      )}
    </BoPage>
  );
}
