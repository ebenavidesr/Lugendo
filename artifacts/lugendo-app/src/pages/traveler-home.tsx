import { useEffect, useState } from "react";
import { useLocation, Link } from "wouter";
import {
  useListMyTrips, useGetMyTrip, getGetMyTripQueryKey,
  useDeleteTrip, useLeaveTrip, useDismissTrip,
} from "@workspace/api-client-react";
import type { TravelerTrip } from "@workspace/api-client-react";
import { AlertTriangle, BedDouble, ChevronDown, ChevronRight, LogOut, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LugendoCompass } from "@/components/logo";
import { EstadoBadge } from "@/components/estado-badge";
import { CoverScrim, DayProgress, TripCover } from "@/components/trip-scene";
import { currentDayNumber, daysUntil, formatTripRange, isTripUnderway, nowHHMM, tripLength } from "@/lib/trip-dates";
import { travelerTripStatus } from "@/lib/trip-status";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { saveTripData } from "@/lib/offline";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type TripAction =
  | { type: "delete"; trip: TravelerTrip }
  | { type: "leave"; trip: TravelerTrip }
  | { type: "dismiss"; trip: TravelerTrip };

/** Acción que corresponde a cada persona: quien lo creó lo elimina; el resto se da de baja. */
function TripMenu({ trip, isOwner, onAction, onCover = false }: { trip: TravelerTrip; isOwner: boolean; onAction: (action: TripAction) => void; onCover?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`Más opciones de ${trip.name}`}
          className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-colors ${onCover ? "bg-[rgba(30,21,56,0.55)] hover:bg-[rgba(30,21,56,0.75)] text-white" : "hover:bg-muted text-muted-foreground"}`}
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-[16px] p-1.5">
        {isOwner ? (
          <DropdownMenuItem className="min-h-11 px-3 text-[15px] gap-2.5 rounded-[12px]" onSelect={() => onAction({ type: "delete", trip })}>
            <Trash2 className="w-4 h-4" /> Eliminar viaje
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem className="min-h-11 px-3 text-[15px] gap-2.5 rounded-[12px]" onSelect={() => onAction({ type: "leave", trip })}>
            <LogOut className="w-4 h-4" /> Darme de baja del viaje
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Viaje en curso: siempre lo primero, con lo siguiente del día a la vista. */
function CurrentTripCard({ trip, isOwner, onAction }: { trip: TravelerTrip; isOwner: boolean; onAction: (action: TripAction) => void }) {
  const { data: detail } = useGetMyTrip(trip.id, { query: { queryKey: getGetMyTripQueryKey(trip.id) } });
  const dayNumber = currentDayNumber(trip.startDate);
  const total = tripLength(trip);
  const today = detail?.days.find(d => d.dayNumber === dayNumber);
  const now = nowHHMM();
  const next = (today?.activities ?? [])
    .filter(a => a.startTime && a.startTime.slice(0, 5) >= now)
    .sort((a, b) => a.startTime!.localeCompare(b.startTime!))[0];
  const hotel = today?.hotels?.[0];
  const photo = today?.photoUrl ?? detail?.days.find(d => d.photoUrl)?.photoUrl;
  const city = today?.cityTo ?? today?.cityFrom;

  return (
    <div className="relative rounded-[28px] overflow-hidden bg-card shadow-[0_10px_30px_rgba(45,31,14,0.10)] flex flex-col md:flex-row">
      <div className="relative md:flex-[2] min-h-[260px] md:min-h-[330px]">
        <div className="absolute inset-0"><TripCover photoUrl={photo} seed={trip.id} /></div>
        <CoverScrim />
        <div className="on-indigo absolute top-4 right-4 z-10"><TripMenu trip={trip} isOwner={isOwner} onAction={onAction} onCover /></div>
        <div className="absolute inset-x-6 bottom-6 text-white space-y-3">
          <div>
            <h2 className="text-[30px] leading-[36px] md:text-[40px] md:leading-[46px] font-medium tracking-[-0.02em]">
              <Link href={`/traveler/trips/${trip.id}`} className="after:absolute after:inset-0 after:content-['']">{trip.name}</Link>
            </h2>
            <p className="text-[17px]">Día {dayNumber} de {total}{city ? ` · ${city}` : ""}</p>
          </div>
          {total > 1 && total <= 31 && <DayProgress current={dayNumber} total={total} />}
        </div>
      </div>
      <div className="md:flex-1 p-6 flex flex-col justify-center gap-5">
        <div className="flex items-center gap-4">
          <LugendoCompass size={56} variant="light" className="shrink-0" />
          <div className="min-w-0">
            <p style={{ color: "var(--text-sec)" }}>{next ? `Siguiente, a las ${next.startTime!.slice(0, 5)}` : "Hoy"}</p>
            <p className="text-[20px] leading-[26px] font-medium">{next ? next.activityName : detail ? "Sin más actividades con hora" : "Cargando el día…"}</p>
          </div>
        </div>
        {hotel && (
          <div className="flex items-center gap-4 pt-5 border-t border-border">
            <span className="w-14 flex justify-center shrink-0"><BedDouble className="w-7 h-7" strokeWidth={1.7} style={{ color: "var(--text-sec)" }} /></span>
            <div className="min-w-0">
              <p style={{ color: "var(--text-sec)" }}>Esta noche</p>
              <p className="font-medium">{hotel.hotelName}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function TripCard({ trip, isOwner, onAction }: { trip: TravelerTrip; isOwner: boolean; onAction: (action: TripAction) => void }) {
  const isCancelled = trip.status === "cancelled";
  // Un viaje cancelado por quien lo organiza ya no se abre: solo se puede quitar de la lista.
  const isClosed = isCancelled && !isOwner;
  const s = travelerTripStatus(trip);
  const wait = daysUntil(trip.startDate);
  const soon = !isCancelled && trip.status !== "finished" && wait > 0 && wait <= 120;

  return (
    <div className="relative rounded-[22px] bg-card p-3.5">
      <div className="flex items-center gap-4">
        <div className="w-[92px] h-[88px] sm:w-[110px] shrink-0 rounded-[14px] overflow-hidden" style={isClosed ? { filter: "grayscale(1)", opacity: 0.6 } : undefined}>
          <TripCover seed={trip.id} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] leading-[22px] font-medium">
            {isClosed
              ? trip.name
              : <Link href={`/traveler/trips/${trip.id}`} className="after:absolute after:inset-0 after:content-['']">{trip.name}</Link>}
          </h3>
          <p className="text-[15px] leading-5 mt-0.5" style={{ color: "var(--text-sec)" }}>{formatTripRange(trip.startDate, trip.endDate)}</p>
          <p className="text-[15px] leading-5 truncate" style={{ color: "var(--text-sec)" }}>
            {[trip.agencyName ?? (isOwner ? "Viaje propio" : null), trip.countries?.join(", ")].filter(Boolean).join(" · ")}
          </p>
          <div className="flex items-center flex-wrap gap-2 mt-1.5">
            <EstadoBadge tone={s.tone} label={s.label} />
            {soon && <span className="text-[14px] font-medium" style={{ color: "var(--terra)" }}>{wait === 1 ? "Falta 1 día" : `Faltan ${wait} días`}</span>}
          </div>
        </div>
        {!isCancelled && <div className="relative z-10 self-start -mr-1.5 -mt-1.5"><TripMenu trip={trip} isOwner={isOwner} onAction={onAction} /></div>}
      </div>
      {isClosed && (
        <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t border-border">
          <p className="flex items-center gap-2 text-[15px]" style={{ color: "var(--red)" }}>
            <AlertTriangle className="w-4 h-4 shrink-0" /> Cancelado por quien lo organiza
          </p>
          <Button variant="secondary" className="min-h-11" onClick={() => onAction({ type: "dismiss", trip })}>Eliminar de mi lista</Button>
        </div>
      )}
    </div>
  );
}

// ── Página ────────────────────────────────────────────────────────────────────

export default function TravelerHome() {
  const [, navigate] = useLocation();
  const { data: trips, isLoading, isError, refetch } = useListMyTrips();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();

  const deleteTrip = useDeleteTrip();
  const leaveTrip = useLeaveTrip();
  const dismissTrip = useDismissTrip();

  const [pendingAction, setPendingAction] = useState<TripAction | null>(null);

  const underway = trips?.filter(t => t.classification === "programado" && isTripUnderway(t)) ?? [];
  const upcoming = (trips?.filter(t => t.classification === "programado" && !isTripUnderway(t)) ?? [])
    // Por fecha; los cancelados, al final.
    .sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled") || a.startDate.localeCompare(b.startDate));
  const shared = trips?.filter(t => t.classification === "compartido") ?? [];
  const done = (trips?.filter(t => t.classification === "realizado") ?? [])
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const [showDone, setShowDone] = useState(false);

  // Los viajes en curso y los que salen en 30 días se guardan solos para verlos sin red (#184).
  useEffect(() => {
    for (const t of trips ?? []) {
      const soon = isTripUnderway(t) || (daysUntil(t.startDate) > 0 && daysUntil(t.startDate) <= 30);
      if (t.classification !== "realizado" && t.status !== "cancelled" && soon) void saveTripData(t.id);
    }
  }, [trips]);

  const handleAction = (action: TripAction) => {
    setPendingAction(action);
  };

  const handleConfirm = () => {
    if (!pendingAction) return;
    const { type, trip } = pendingAction;

    if (type === "delete") {
      deleteTrip.mutate({ tripId: trip.id }, {
        onSuccess: (result) => {
          qc.invalidateQueries({ queryKey: ["/api/me/trips"] });
          toast({ title: result.cancelled ? "Viaje cancelado (tenía viajeros)" : "Viaje eliminado" });
          setPendingAction(null);
        },
        onError: () => toast({ variant: "destructive", title: "Error al eliminar el viaje" }),
      });
    } else if (type === "leave") {
      leaveTrip.mutate({ tripId: trip.id }, {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["/api/me/trips"] });
          toast({ title: "Te has dado de baja del viaje" });
          setPendingAction(null);
        },
        onError: () => toast({ variant: "destructive", title: "Error al darse de baja" }),
      });
    } else if (type === "dismiss") {
      dismissTrip.mutate({ tripId: trip.id }, {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["/api/me/trips"] });
          toast({ title: "Viaje eliminado de tu lista" });
          setPendingAction(null);
        },
        onError: () => toast({ variant: "destructive", title: "Error al eliminar el viaje de tu lista" }),
      });
    }
  };

  const isPending = deleteTrip.isPending || leaveTrip.isPending || dismissTrip.isPending;

  const dialogContent = pendingAction ? (() => {
    const { type, trip } = pendingAction;
    if (type === "delete") return {
      title: "Eliminar viaje",
      description: `¿Seguro que quieres eliminar "${trip.name}"? Si hay otros viajeros en el viaje, este se marcará como cancelado y ellos lo verán como tal hasta que lo descarten.`,
      confirmText: "Eliminar viaje",
      confirmStyle: { background: "var(--red)", color: "white" } as React.CSSProperties,
    };
    if (type === "leave") return {
      title: "Darse de baja del viaje",
      description: `¿Seguro que quieres salir del viaje "${trip.name}"? Ya no aparecerá en tu lista. El viaje seguirá existiendo para los demás participantes.`,
      confirmText: "Darse de baja",
      confirmStyle: { background: "var(--indigo)", color: "white" } as React.CSSProperties,
    };
    return {
      title: "Eliminar de mi lista",
      description: `¿Quieres eliminar "${trip.name}" de tu lista? Quien lo organiza lo ha cancelado.`,
      confirmText: "Eliminar de mi lista",
      confirmStyle: { background: "var(--red)", color: "white" } as React.CSSProperties,
    };
  })() : null;

  const ownsTrip = (trip: TravelerTrip) => user != null && trip.ownerId === user.id;
  const cards = (list: TravelerTrip[]) => (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
      {list.map(trip => <TripCard key={trip.id} trip={trip} isOwner={ownsTrip(trip)} onAction={handleAction} />)}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="text-[34px] leading-[41px] font-medium tracking-[-0.02em]">Viajes</h1>
        {!!trips?.length && (
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" className="min-h-11 text-[16px]" onClick={() => navigate("/traveler/trips/new?origen=codigo")}>
              Tengo un código
            </Button>
            <Button className="min-h-11 text-[16px]" onClick={() => navigate("/traveler/trips/new")} data-testid="button-new-trip">
              <Plus /> Nuevo viaje
            </Button>
          </div>
        )}
      </div>

      {isLoading && (
        <div className="space-y-4" role="status" aria-label="Cargando tus viajes">
          <div className="bg-card rounded-[28px] h-64 animate-pulse" />
          <div className="bg-card rounded-[22px] h-28 animate-pulse" />
        </div>
      )}

      {isError && (
        <div className="rounded-[22px] bg-card p-6 text-center space-y-4">
          <p className="text-[17px]">No hemos podido cargar tus viajes. Comprueba tu conexión.</p>
          <Button className="min-h-11" onClick={() => void refetch()}>Volver a intentarlo</Button>
        </div>
      )}

      {trips?.length === 0 && (
        <div className="rounded-[28px] bg-card overflow-hidden">
          <div className="h-48"><TripCover seed={0} /></div>
          <div className="p-6 sm:p-8 text-center max-w-lg mx-auto">
            <h2 className="text-[24px] leading-[30px] font-medium">¿A dónde vas?</h2>
            <p className="text-[17px] leading-6 mt-2 mb-6" style={{ color: "var(--text-sec)" }}>
              Crea tu viaje o usa el que alguien ha compartido contigo. Si tu agencia te ha invitado, aparecerá aquí.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3">
              <Button size="lg" onClick={() => navigate("/traveler/trips/new")} data-testid="button-new-trip"><Plus /> Nuevo viaje</Button>
              <Button size="lg" variant="secondary" onClick={() => navigate("/traveler/trips/new?origen=codigo")}>Tengo un código</Button>
            </div>
            <Link href="/buscar" className="inline-flex items-center gap-1 min-h-11 mt-3 font-medium text-primary">
              Explorar viajes de agencias <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}

      {underway.map(trip => <CurrentTripCard key={trip.id} trip={trip} isOwner={ownsTrip(trip)} onAction={handleAction} />)}

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[20px] leading-[25px] font-medium">Próximos</h2>
          {cards(upcoming)}
        </section>
      )}

      {shared.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[20px] leading-[25px] font-medium">Compartidos contigo</h2>
          {cards(shared)}
        </section>
      )}

      {done.length > 0 && (
        <section className="space-y-3">
          <button onClick={() => setShowDone(v => !v)} aria-expanded={showDone} className="inline-flex items-center gap-1.5 min-h-11 font-medium text-primary">
            Viajes realizados ({done.length})
            <ChevronDown className={`w-4 h-4 transition-transform ${showDone ? "rotate-180" : ""}`} />
          </button>
          {showDone && cards(done)}
        </section>
      )}

      {pendingAction && dialogContent && (
        <AlertDialog open onOpenChange={open => !open && setPendingAction(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: "var(--terra)" }} />
                {dialogContent.title}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {dialogContent.description}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirm}
                disabled={isPending}
                style={dialogContent.confirmStyle}
              >
                {isPending ? "Procesando…" : dialogContent.confirmText}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
