import { useState } from "react";
import { Link } from "wouter";
import { CalendarClock, Plus, UserPlus, Users, type LucideIcon } from "lucide-react";
import {
  getListAgencyInquiriesQueryKey, getListUsersQueryKey,
  useGetDashboardItineraries, useListAgencyInquiries, useListTrips, useListUsers,
} from "@workspace/api-client-react";
import type { Trip } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { LugendoCompass } from "@/components/logo";
import {
  BoAvatar, BoCard, BoColumns, BoFigures, BoHeader, BoLink, BoLoading, BoPage, BoSegmented, Occupancy, fmtEur,
} from "@/components/back-office";
import { currentDayNumber, daysBetween, daysUntil, formatTripRange, isTripUnderway, parseTripDay, todayAtMidnight, tripLength } from "@/lib/trip-dates";

const MONTHS_SHOWN = 6;
/** Con cuánta antelación avisamos de un viaje con plazas libres. */
const OCCUPANCY_ALERT_DAYS = 120;

function endOf(trip: Trip) {
  return parseTripDay(trip.endDate ?? trip.startDate);
}

function dayMonth(value: string) {
  return parseTripDay(value).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
}

interface TodayAlert { key: string; icon: LucideIcon; title: string; detail: string; href: string; action: string }

/** Avisos calculados con los datos de los viajes: solo cosas que se pueden comprobar en su ficha. */
function tripAlerts(trips: Trip[]): TodayAlert[] {
  const today = todayAtMidnight();
  const late = trips
    .filter(t => (t.status === "draft" || t.status === "scheduled") && isTripUnderway(t))
    .map(t => ({
      key: `late-${t.id}`, icon: CalendarClock, href: `/trips/${t.id}`, action: "Revisar estado",
      title: `${t.name} ya ha empezado`,
      detail: `Salió el ${dayMonth(t.startDate)} y sigue como ${t.status === "draft" ? "borrador" : "programado"}`,
    }));
  const ended = trips
    .filter(t => t.status === "active" && endOf(t) < today)
    .map(t => ({
      key: `ended-${t.id}`, icon: CalendarClock, href: `/trips/${t.id}`, action: "Revisar estado",
      title: `${t.name} ya ha terminado`,
      detail: `Acabó el ${dayMonth(t.endDate ?? t.startDate)} y sigue en curso`,
    }));
  const seats = trips
    .filter(t => {
      const wait = daysUntil(t.startDate);
      return t.status === "scheduled" && wait > 0 && wait <= OCCUPANCY_ALERT_DAYS && !!t.maxCapacity && (t.acceptedCount ?? 0) / t.maxCapacity < 0.7;
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map(t => {
      const wait = daysUntil(t.startDate);
      return {
        key: `seats-${t.id}`, icon: Users, href: `/trips/${t.id}`, action: "Ver el viaje",
        title: `${t.name}: ${t.acceptedCount ?? 0} de ${t.maxCapacity} plazas`,
        detail: `Sale el ${dayMonth(t.startDate)}, ${wait === 1 ? "mañana" : `en ${wait} días`}`,
      };
    });
  return [...late, ...ended, ...seats];
}

function Timeline({ trips }: { trips: Trip[] }) {
  const today = todayAtMidnight();
  const from = new Date(today.getFullYear(), today.getMonth(), 1);
  const to = new Date(today.getFullYear(), today.getMonth() + MONTHS_SHOWN, 1);
  const total = daysBetween(from, to);
  const pos = (d: Date) => Math.min(100, Math.max(0, (daysBetween(from, d) / total) * 100));
  const now = pos(today);

  const visible = trips
    .filter(t => t.status !== "cancelled" && t.status !== "finished" && endOf(t) >= today && parseTripDay(t.startDate) < to)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 8);

  if (!visible.length) {
    return <p className="pt-3 text-muted-foreground">No hay viajes en los próximos {MONTHS_SHOWN} meses.</p>;
  }

  const grid = "sm:grid sm:grid-cols-[minmax(130px,170px)_minmax(0,1fr)_112px] sm:gap-3.5";
  return (
    <div className="mt-2">
      <div aria-hidden="true" className={`hidden ${grid} text-[14px] text-muted-foreground`}>
        <span />
        <span className="relative h-[34px]">
          {Array.from({ length: MONTHS_SHOWN }, (_, i) => new Date(from.getFullYear(), from.getMonth() + i, 1)).map((m, i) => {
            const x = pos(m);
            return Math.abs(x - now) < 7 && i > 0 ? null : (
              <span key={i} className="absolute top-2 first-letter:uppercase" style={{ left: `${x}%`, visibility: Math.abs(x - now) < 7 ? "hidden" : undefined }}>
                {m.toLocaleDateString("es-ES", { month: "short" })}
              </span>
            );
          })}
          <span className="absolute top-0.5 -ml-[15px]" style={{ left: `${now}%` }}><LugendoCompass size={30} variant="light" /></span>
        </span>
        <span className="pt-2">Ocupación</span>
      </div>
      {visible.map(t => {
        const start = parseTripDay(t.startDate);
        const x = pos(start);
        const end = endOf(t);
        end.setDate(end.getDate() + 1);
        const width = Math.max(pos(end) - x, 1.5);
        const underway = isTripUnderway(t);
        return (
          <Link key={t.id} href={`/trips/${t.id}`} className={`group flex items-center justify-between gap-4 py-2.5 sm:py-0 sm:min-h-[56px] border-t border-border ${grid} sm:items-center`}>
            <span className="min-w-0">
              <span className="block font-medium underline-offset-4 group-hover:underline">{t.name}</span>
              <span className="block text-[14px] leading-[19px] text-muted-foreground">
                {underway ? `Día ${currentDayNumber(t.startDate)} de ${tripLength(t)}` : formatTripRange(t.startDate, t.endDate)}
              </span>
            </span>
            <span aria-hidden="true" className="relative hidden sm:block h-[56px]">
              <span className="absolute inset-y-0 border-l-2" style={{ left: `${now}%`, borderColor: "var(--indigo)" }} />
              <span className="absolute top-[21px] h-3.5 rounded-full overflow-hidden border-2" style={{ left: `${x}%`, width: `${width}%`, background: "#E3B184", borderColor: "var(--terra)" }} />
              {underway && now > x && (
                <span className="absolute top-[21px] h-3.5 rounded-l-full" style={{ left: `${x}%`, width: `${now - x}%`, background: "var(--indigo)" }} />
              )}
            </span>
            <span className="shrink-0 w-[112px]"><Occupancy accepted={t.acceptedCount ?? 0} capacity={t.maxCapacity} /></span>
          </Link>
        );
      })}
    </div>
  );
}

function inquiryWhen(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

export default function Dashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  // Las solicitudes de acceso solo las resuelve el admin (ver Equipo).
  const canManage = isAdmin || user?.role === "manager" || user?.role === "advisor";
  const { data: trips, isLoading, isError } = useListTrips();
  const { data: itinStats } = useGetDashboardItineraries();
  const { data: inquiries } = useListAgencyInquiries({ query: { queryKey: getListAgencyInquiriesQueryKey(), enabled: canManage } });
  const { data: users } = useListUsers({ query: { queryKey: getListUsersQueryKey(), enabled: isAdmin } });
  const [ranking, setRanking] = useState<"revenue" | "travelers">("revenue");

  const list = trips ?? [];
  const waiting = (users ?? []).filter(u => u.status === "pending").length;
  const alerts: TodayAlert[] = [
    ...(waiting ? [{
      key: "team", icon: UserPlus, href: "/team", action: "Ver solicitudes",
      title: waiting === 1 ? "1 persona espera aprobación" : `${waiting} personas esperan aprobación`,
      detail: "No pueden entrar hasta que alguien las apruebe",
    }] : []),
    ...tripAlerts(list),
  ];
  const shownAlerts = alerts.slice(0, 5);
  const unread = (inquiries ?? []).filter(i => i.status === "pending");
  const top = (ranking === "revenue" ? itinStats?.topByRevenue : itinStats?.topByTravelers)
    ?.filter(it => (ranking === "revenue" ? it.revenue : it.travelerCount) > 0) ?? [];
  const seatsTaken = list.filter(t => t.status !== "cancelled").reduce((n, t) => n + (t.acceptedCount ?? 0), 0);
  const today = new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });

  return (
    <BoPage>
      <BoHeader
        title="Centro de control"
        sub={<span className="inline-block first-letter:uppercase">{today}</span>}
        actions={<Button asChild className="hidden lg:inline-flex"><Link href="/trips/new"><Plus /> Nuevo viaje</Link></Button>}
      />

      {isLoading ? <BoLoading label="Cargando el centro de control" /> : isError ? (
        <BoCard title="No hemos podido cargar los viajes">
          <p className="mt-1 text-muted-foreground">Revisa la conexión y vuelve a cargar la página.</p>
        </BoCard>
      ) : (
        <BoColumns
          aside={<>
            {canManage && (
              <BoCard title="Consultas nuevas" action={<BoLink href="/inquiries">Ver todas</BoLink>}>
                {!unread.length ? <p className="pt-2 text-muted-foreground">No hay consultas sin leer.</p> : (
                  <ul className="mt-1">
                    {unread.slice(0, 4).map(i => (
                      <li key={i.id} className="border-t border-border first:border-t-0">
                        <Link href="/inquiries" className="group flex items-center gap-3 py-2.5">
                          <BoAvatar name={i.travelerName ?? "?"} />
                          <span className="flex-1 min-w-0">
                            <span className="block font-medium truncate underline-offset-4 group-hover:underline">{i.travelerName}</span>
                            <span className="block text-[14px] leading-[19px] text-muted-foreground truncate">{i.itineraryName ?? "Consulta general"}</span>
                          </span>
                          <span className="text-[14px] text-muted-foreground">{inquiryWhen(i.createdAt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </BoCard>
            )}
            <BoCard title="En cifras">
              <BoFigures items={[
                ["Viajes en curso", list.filter(t => t.status === "active").length],
                ["Viajes programados", list.filter(t => t.status === "scheduled").length],
                ["Plazas confirmadas", seatsTaken],
                ["Itinerarios activos", itinStats?.activeItineraries ?? "—"],
                ["Ingresos estimados", itinStats ? fmtEur(itinStats.totalRevenue) : "—"],
              ]} />
              <p className="text-[14px] leading-[19px] text-muted-foreground">
                {isAdmin ? "Ingresos calculados a 10 € por viajero." : "Ingresos calculados como viajeros por precio desde de cada itinerario."}
              </p>
            </BoCard>
          </>}
        >
          <BoCard title="Para hoy">
            {!shownAlerts.length ? (
              <p className="pt-2 text-muted-foreground">Nada pendiente. Aquí verás los viajes con plazas libres y los que necesitan un cambio de estado.</p>
            ) : (
              <ul>
                {shownAlerts.map(({ key, icon: Icon, title, detail, href, action }) => (
                  <li key={key} className="flex flex-wrap items-center gap-3 py-3 border-t border-border first:border-t-0">
                    <span className="w-[38px] h-[38px] shrink-0 rounded-full flex items-center justify-center" style={{ background: "var(--amber-light)", color: "var(--amber)" }}>
                      <Icon className="w-5 h-5" strokeWidth={1.7} />
                    </span>
                    <div className="flex-1 basis-[200px] min-w-0">
                      <p className="font-medium">{title}</p>
                      <p className="text-[14px] leading-[19px] text-muted-foreground">{detail}</p>
                    </div>
                    <Button asChild variant="secondary"><Link href={href}>{action}</Link></Button>
                  </li>
                ))}
              </ul>
            )}
            {alerts.length > shownAlerts.length && <p className="pt-1 text-[14px] text-muted-foreground">Y {alerts.length - shownAlerts.length} más en Viajes.</p>}
          </BoCard>

          <BoCard title="Próximos meses" action={<BoLink href="/trips">Todos los viajes</BoLink>}>
            <Timeline trips={list} />
          </BoCard>

          {!!itinStats?.tripCount && (
            <BoCard
              title="Itinerarios que mejor funcionan"
              action={<BoSegmented label="Ordenar itinerarios" value={ranking} onChange={setRanking}
                options={[{ value: "revenue", label: "Ingresos" }, { value: "travelers", label: "Viajeros" }]} />}
            >
              {!top.length ? <p className="pt-2 text-muted-foreground">Todavía no hay datos.</p> : (
                <ol className="mt-2">
                  {top.map((it, i) => (
                    <li key={it.id} className="flex items-center gap-3 py-2.5 border-t border-border">
                      <span className="w-5 text-muted-foreground tabular-nums">{i + 1}</span>
                      <Link href={`/itineraries/${it.id}`} className="flex-1 min-w-0 font-medium underline-offset-4 hover:underline">{it.name}</Link>
                      <span className="tabular-nums">{ranking === "revenue" ? fmtEur(it.revenue) : it.travelerCount}</span>
                    </li>
                  ))}
                </ol>
              )}
            </BoCard>
          )}
        </BoColumns>
      )}
    </BoPage>
  );
}
