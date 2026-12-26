import { useGetDashboardSummary, useGetDashboardItineraries } from "@workspace/api-client-react";
import { Link } from "wouter";
import { MapPin, Users, Plane, CalendarDays, ArrowRight, TrendingUp, Map, Trophy, CheckCircle2 } from "lucide-react";
import type { Trip, Invitation, TripStatus } from "@workspace/api-client-react";
import { StatCard } from "@/components/stat-card";
import { useAuth } from "@/hooks/use-auth";

const statusBadge: Record<TripStatus, { bg: string; color: string; label: string }> = {
  draft:     { bg: "var(--duna)", color: "var(--text-sec)", label: "Borrador" },
  scheduled: { bg: "var(--indigo-light)", color: "var(--indigo)", label: "Programado" },
  active:    { bg: "var(--green-light)", color: "var(--green)", label: "Activo" },
  finished:  { bg: "var(--lg-border)", color: "var(--text-ter)", label: "Finalizado" },
  cancelled: { bg: "var(--red-light)", color: "var(--red)", label: "Cancelado" },
};

function StatusBadge({ status }: { status: TripStatus }) {
  const s = statusBadge[status] ?? statusBadge.draft;
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium"
      style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

function fmt(date: string) {
  return new Date(date).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtEur(n: number) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
}

export default function Dashboard() {
  const { data, isLoading } = useGetDashboardSummary();
  const { data: itinStats } = useGetDashboardItineraries();
  const { user } = useAuth();
  const revenueSub = user?.role === "admin" ? "Estimación a 10€/viajero" : "Estimación: viajeros × precio desde";

  if (isLoading) {
    return (
      <div className="p-8 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-card border border-border rounded-[14px] p-5 h-28 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const s = data?.tripsByStatus;

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div>
        <h1 className="text-xl font-medium" style={{ color: "var(--noche)" }}>Centro de Control</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Resumen de operaciones de la agencia</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Viajes activos" value={s?.active ?? 0} icon={Plane} accent="var(--green-light)" />
        <StatCard label="Programados" value={s?.scheduled ?? 0} icon={CalendarDays} accent="var(--indigo-light)" />
        <StatCard label="Total viajeros" value={data?.totalTravelers ?? 0} icon={Users} accent="var(--terra-light)" />
        <StatCard label="Próximos viajes" value={data?.upcomingTrips?.length ?? 0} icon={TrendingUp} accent="var(--duna)" />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-card border border-border rounded-[14px] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
            <span className="text-[13px] font-medium" style={{ color: "var(--noche)" }}>Próximos viajes</span>
            <Link href="/trips" className="text-[12px] font-medium flex items-center gap-1" style={{ color: "var(--terra)" }}>
              Ver todos <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {!data?.upcomingTrips?.length ? (
            <div className="px-5 py-10 text-center text-sm text-muted-foreground">No hay viajes próximos</div>
          ) : (
            <table className="w-full text-[13px]">
              <thead>
                <tr>
                  {["Nombre", "Inicio", "Estado", "Viajeros"].map(h => (
                    <th key={h} className="text-left px-5 py-2.5 text-[11px] font-medium uppercase tracking-wider border-b border-border"
                      style={{ color: "var(--text-ter)", background: "var(--arena)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.upcomingTrips.map((trip: Trip) => (
                  <tr key={trip.id} className="border-b border-border/60 hover:bg-[var(--duna)]/20 transition-colors">
                    <td className="px-5 py-3">
                      <Link href={`/trips/${trip.id}`} className="font-medium hover:underline" style={{ color: "var(--noche)" }}>
                        {trip.name}
                      </Link>
                      {trip.itineraryName && <div className="text-[11px] text-muted-foreground mt-0.5">{trip.itineraryName}</div>}
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{fmt(trip.startDate)}</td>
                    <td className="px-5 py-3"><StatusBadge status={trip.status} /></td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {trip.acceptedCount ?? 0}{trip.maxCapacity ? `/${trip.maxCapacity}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-card border border-border rounded-[14px] shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border">
            <span className="text-[13px] font-medium" style={{ color: "var(--noche)" }}>Últimas invitaciones</span>
          </div>
          {!data?.recentInvitations?.length ? (
            <div className="px-5 py-10 text-center text-sm text-muted-foreground">Sin invitaciones recientes</div>
          ) : (
            <ul className="divide-y divide-border/60">
              {data.recentInvitations.slice(0, 8).map((inv: Invitation) => (
                <li key={inv.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium truncate" style={{ color: "var(--noche)" }}>
                      {inv.travelerName ?? inv.email}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">{inv.email}</p>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                    inv.status === "accepted"
                      ? "text-[var(--green)]"
                      : inv.status === "rejected"
                      ? "text-[var(--red)]"
                      : "text-[var(--indigo)]"
                  }`} style={{
                    background: inv.status === "accepted" ? "var(--green-light)" : inv.status === "rejected" ? "var(--red-light)" : "var(--indigo-light)"
                  }}>
                    {inv.status === "accepted" ? "Aceptada" : inv.status === "rejected" ? "Rechazada" : "Pendiente"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-[15px] font-medium" style={{ color: "var(--noche)" }}>Itinerarios</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Rendimiento agregado de los itinerarios de la agencia</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Itinerarios activos" value={itinStats?.activeItineraries ?? 0} icon={CheckCircle2} accent="var(--duna)" />
          <StatCard label="Viajes creados" value={itinStats?.tripCount ?? 0} icon={Map} accent="var(--indigo-light)" />
          <StatCard label="Total viajeros" value={itinStats?.totalTravelers ?? 0} icon={Users} accent="var(--terra-light)" />
          <StatCard label="Ingresos totales" value={fmtEur(itinStats?.totalRevenue ?? 0)}
            sub={revenueSub} icon={Trophy} accent="var(--green-light)" />
        </div>

        {!itinStats?.tripCount ? (
          <div className="bg-card border border-border rounded-[14px] shadow-sm px-5 py-10 text-center text-sm text-muted-foreground">
            Todavía no hay viajes creados a partir de itinerarios
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="bg-card border border-border rounded-[14px] shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border">
                <span className="text-[13px] font-medium" style={{ color: "var(--noche)" }}>Top itinerarios por ingresos</span>
              </div>
              <ul className="divide-y divide-border/60">
                {itinStats.topByRevenue.map((it, i) => (
                  <li key={it.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[11px] text-muted-foreground w-4 shrink-0">{i + 1}</span>
                      <Link href={`/itineraries/${it.id}`} className="text-[13px] font-medium truncate hover:underline"
                        style={{ color: "var(--noche)" }}>{it.name}</Link>
                    </div>
                    <span className="text-[13px] font-medium shrink-0" style={{ color: "var(--terra)" }}>{fmtEur(it.revenue)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-card border border-border rounded-[14px] shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border">
                <span className="text-[13px] font-medium" style={{ color: "var(--noche)" }}>Top itinerarios por viajeros</span>
              </div>
              <ul className="divide-y divide-border/60">
                {itinStats.topByTravelers.map((it, i) => (
                  <li key={it.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[11px] text-muted-foreground w-4 shrink-0">{i + 1}</span>
                      <Link href={`/itineraries/${it.id}`} className="text-[13px] font-medium truncate hover:underline"
                        style={{ color: "var(--noche)" }}>{it.name}</Link>
                    </div>
                    <span className="text-[13px] font-medium shrink-0" style={{ color: "var(--indigo)" }}>{it.travelerCount}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
