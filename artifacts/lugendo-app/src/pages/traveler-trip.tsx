import { useEffect, useState, useCallback, type ReactNode } from "react";
import { Link, useParams, useLocation, useSearch } from "wouter";
import { BedDouble, ChevronLeft, ChevronRight, FileText, FileUp, ListChecks, Luggage, Plus, ShieldCheck, Sparkles, StickyNote, Users, type LucideIcon } from "lucide-react";
import {
  useGetMyTrip, useUpdateMyTrip, useUpdateTripDay, useCreateTripDay, useDeleteTripDay,
  useGetMyTripChecklist, useListTripDocuments, useUpdateMyTripClassification, useUseSharedTripAsTemplate,
} from "@workspace/api-client-react";
import type { TravelerTripDetailStatus, TransportMode, TravelerTripClassification } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { saveTripData, useOffline } from "@/lib/offline";
import { TripDetailHeader } from "@/components/trip-detail-header";
import { DocumentUpdateDialog } from "@/components/document-update-dialog";
import { TripDayCard, type DayEditData } from "@/components/trip-day-card";
import { TripTravelersTab, TripPhotoSharesSection } from "@/components/trip-travelers-tab";
import { TripCompanionsList } from "@/components/trip-companions-list";
import { TripSafetyTab } from "@/components/trip-safety-tab";
import { TripDocumentsTab } from "@/components/trip-documents-tab";
import { TripChecklistTab } from "@/components/trip-checklist-tab";
import { TripPackingListTab } from "@/components/trip-packing-list-tab";
import { TripNotesTab } from "@/components/trip-notes-tab";
import { TripMapTab } from "@/components/trip-map-tab";
import { TripDayStrip } from "@/components/trip-day-strip";
import { LugendoCompass } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { currentDayNumber, daysUntil, isTripUnderway, nowHHMM } from "@/lib/trip-dates";
import { InlineField } from "@/components/inline-field";
import { FlightEditPanel } from "@/components/flight-edit-panel";
import type { FlightLeg } from "@/components/flight-edit-panel";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/utils";

/**
 * Tres secciones a la vista (Ruta, Documentos, Preparar) y el resto un nivel más adentro.
 * La vista vive en la URL (?ver=…) para que "Atrás" del navegador funcione y se pueda enlazar.
 */
type View = "ruta" | "documentos" | "preparar" | "viajeros" | "mapa" | "seguro" | "equipaje" | "notas";

const TABS: { id: View; label: string }[] = [
  { id: "ruta", label: "Ruta" },
  { id: "documentos", label: "Documentos" },
  { id: "preparar", label: "Preparar" },
];

const PANELS: Partial<Record<View, { title: string; parent: View }>> = {
  viajeros: { title: "Viajeros", parent: "ruta" },
  mapa: { title: "Mapa", parent: "ruta" },
  seguro: { title: "Viaja Seguro", parent: "preparar" },
  equipaje: { title: "Equipaje", parent: "preparar" },
  notas: { title: "Notas", parent: "preparar" },
};

function parseView(search: string): View {
  const v = new URLSearchParams(search).get("ver");
  return TABS.some(t => t.id === v) || (v != null && v in PANELS) ? (v as View) : "ruta";
}

function InfoRow({ icon: Icon, title, detail, onClick }: { icon: LucideIcon; title: string; detail: string; onClick?: () => void }) {
  const content = (
    <>
      <Icon className="w-[22px] h-[22px] shrink-0" strokeWidth={1.7} style={{ color: "var(--text-sec)" }} />
      <span className="flex-1 min-w-0">
        <span className="block text-[17px] leading-[22px] font-medium">{title}</span>
        <span className="block text-[15px] leading-5" style={{ color: "var(--text-sec)" }}>{detail}</span>
      </span>
      {onClick && <ChevronRight className="w-5 h-5 shrink-0" style={{ color: "var(--text-sec)" }} />}
    </>
  );
  const cls = "w-full flex items-center gap-3.5 min-h-[60px] px-4 py-2.5 text-left border-b border-border last:border-b-0";
  return onClick
    ? <button onClick={onClick} className={`${cls} hover:bg-secondary transition-colors`}>{content}</button>
    : <div className={cls}>{content}</div>;
}

function InfoGroup({ children }: { children: ReactNode }) {
  return <div className="rounded-[22px] bg-card overflow-hidden">{children}</div>;
}

function toApiLeg(l: FlightLeg) {
  return {
    airline: l.airline || undefined,
    flightNumber: l.flightNumber || undefined,
    cityFrom: l.cityFrom || undefined,
    cityTo: l.cityTo || undefined,
    date: l.date || undefined,
    departureTime: l.departureTime || undefined,
    arrivalTime: l.arrivalTime || undefined,
    reservationCode: l.reservationCode || undefined,
  };
}

function fromApiLeg(l: { airline?: string; flightNumber?: string; cityFrom?: string; cityTo?: string; date?: string; departureTime?: string; arrivalTime?: string; reservationCode?: string; } | null | undefined): FlightLeg {
  return {
    airline: l?.airline ?? "",
    flightNumber: l?.flightNumber ?? "",
    cityFrom: l?.cityFrom ?? "",
    cityTo: l?.cityTo ?? "",
    date: l?.date ?? "",
    departureTime: l?.departureTime ?? "",
    arrivalTime: l?.arrivalTime ?? "",
    reservationCode: l?.reservationCode ?? "",
  };
}

export default function TravelerTrip() {
  const params = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const tripId = parseInt(params.id ?? "0");
  const { data: trip, isLoading } = useGetMyTrip(tripId);
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const search = useSearch();
  const view = parseView(search);
  const setView = useCallback((next: View, options?: { replace?: boolean }) => {
    navigate(`/traveler/trips/${tripId}${next === "ruta" ? "" : `?ver=${next}`}`, options);
    // Al entrar en una sección interior se empieza por arriba.
    if (!options?.replace) window.scrollTo(0, 0);
  }, [navigate, tripId]);
  const [editMode, setEditMode] = useState(false);
  const [documentUpdateOpen, setDocumentUpdateOpen] = useState(false);

  const isOwner = !!(trip && user && trip.ownerId === user.id);
  // Un viaje de agencia solo lo edita la agencia, aunque la invitación lleve permiso completo.
  const hasFullPermission = trip?.myPermission === "full";
  const offline = useOffline();
  // Sin red el viaje se consulta, pero no se cambia.
  const canEdit = !offline && (isOwner || (hasFullPermission && !!trip?.isPersonal));
  const loadedTripId = trip?.id;
  useEffect(() => { if (loadedTripId) void saveTripData(loadedTripId); }, [loadedTripId]);
  const canEditPersonal = canEdit && !!trip?.isPersonal;

  // Con el viaje en curso se abre en el día de hoy; antes y después, con todos los días a la vista.
  const underway = !!trip && isTripUnderway(trip);
  const today = trip && underway ? currentDayNumber(trip.startDate) : null;
  const defaultDay = today != null && trip?.days.some(d => d.dayNumber === today) ? today : null;
  // undefined = todavía no se ha elegido nada; null = todos los días.
  const [pickedDay, setSelectedDay] = useState<number | null | undefined>(undefined);
  const selectedDay = pickedDay === undefined ? defaultDay : pickedDay;

  // Desde un punto del mapa se vuelve a la Ruta con ese día abierto.
  const handleNavigateToDay = useCallback((dayNumber: number) => {
    setSelectedDay(dayNumber);
    setView("ruta");
  }, [setView]);

  const updateMyTrip = useUpdateMyTrip();
  const updateDay = useUpdateTripDay();
  const createDay = useCreateTripDay();
  const deleteDay = useDeleteTripDay();
  const updateClassification = useUpdateMyTripClassification();
  const useAsTemplate = useUseSharedTripAsTemplate();

  const { data: checklistItems } = useGetMyTripChecklist(tripId);
  const { data: tripDocuments } = useListTripDocuments(tripId);

  const days = trip?.days ?? [];
  const totalDays = days.length;
  const daysWithHotel = days.filter(d => (d.hotels?.length ?? 0) > 0).length;
  const daysWithActivity = days.filter(d => (d.activities?.length ?? 0) > 0).length;
  const checklistTotal = checklistItems?.length ?? 0;
  const checklistCompleted = (checklistItems ?? []).filter(i => i.completed).length;
  const documentCount = tripDocuments?.length ?? 0;
  // Viajeros = personas con acceso al viaje, incluyendo al propietario.
  // trip.travelerCount is computed role-safely on the backend (GET /me/trips/:id, the same
  // endpoint every viewer already calls to load the trip): owner + accepted shares for
  // personal trips, accepted invitations for agency trips. See traveler-role-scoped-endpoints
  // memory — don't recompute this client-side from permission-gated endpoints like /shares.
  const travelerCount = trip?.travelerCount ?? 1;

  const invalidateTrip = async () => {
    await qc.invalidateQueries({ queryKey: [`/api/me/trips/${tripId}`] });
    await qc.invalidateQueries({ queryKey: ["/api/me/trips"] });
  };

  const saveTripField = async (patch: Record<string, unknown>) => {
    await updateMyTrip.mutateAsync({ tripId, data: patch as Parameters<typeof updateMyTrip.mutateAsync>[0]["data"] });
    await invalidateTrip();
  };

  const handleClassificationChange = async (classification: TravelerTripClassification) => {
    await updateClassification.mutateAsync({ tripId, data: { classification } });
    await invalidateTrip();
    await qc.invalidateQueries({ queryKey: ["/api/me/trips"] });
    toast({ title: "Clasificación actualizada" });
  };

  const handleUseAsTemplate = () => {
    useAsTemplate.mutate({ tripId }, {
      onSuccess: (res) => {
        toast({
          title: trip?.myMemberType === "guest" ? "¡Viaje creado!" : "¡Viaje duplicado!",
          description: "Ya puedes editarlo a tu gusto.",
        });
        navigate(`/traveler/trips/${res.tripId}`);
      },
      onError: (err) => {
        toast({ variant: "destructive", title: getApiErrorMessage(err, "No se pudo copiar este viaje") });
      },
    });
  };

  const handleSaveFlights = async (data: { outboundFlights: FlightLeg[]; returnFlights: FlightLeg[] }) => {
    await updateMyTrip.mutateAsync({
      tripId,
      data: {
        outboundFlights: data.outboundFlights.map(toApiLeg),
        returnFlights: data.returnFlights.map(toApiLeg),
      },
    });
    await invalidateTrip();
    toast({ title: "Vuelos guardados" });
  };

  const handleSaveDay = async (dayId: number, dayNumber: number, data: DayEditData) => {
    await updateDay.mutateAsync({
      tripId,
      dayId,
      data: {
        dayNumber,
        cityFrom: data.cityFrom,
        cityTo: data.cityTo,
        cityFromCountry: data.cityFromCountry,
        cityToCountry: data.cityToCountry,
        transport: (data.transport ?? null) as TransportMode | null,
        description: data.description,
      },
    });
    await invalidateTrip();
    toast({ title: "Día actualizado" });
  };

  const handleSavePhoto = async (dayId: number, photoUrl: string | null) => {
    await updateDay.mutateAsync({ tripId, dayId, data: { photoUrl } });
    await invalidateTrip();
  };

  const handleDeleteDay = async (dayId: number) => {
    if (!confirm("¿Eliminar este día del itinerario?")) return;
    await deleteDay.mutateAsync({ tripId, dayId });
    setSelectedDay(null);
    await invalidateTrip();
    toast({ title: "Día eliminado" });
  };

  const handleAddDay = async () => {
    const nextNum = days.length > 0 ? Math.max(...days.map(d => d.dayNumber)) + 1 : 1;
    await createDay.mutateAsync({
      tripId,
      data: { dayNumber: nextNum },
    });
    await invalidateTrip();
    setSelectedDay(nextNum);
    toast({ title: `Día ${nextNum} añadido` });
  };

  if (isLoading) {
    return (
      <div role="status" aria-label="Cargando el viaje">
        <div className="h-[250px] lg:h-[280px] animate-pulse" style={{ background: "var(--duna)" }} />
        <div className="px-4 py-5 lg:px-8 space-y-4 max-w-[1080px]">
          <div className="h-11 max-w-[420px] rounded-full bg-secondary animate-pulse" />
          <div className="h-48 rounded-[22px] bg-card animate-pulse" />
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-5 p-6 text-center">
        <LugendoCompass size={64} variant="light" />
        <div className="space-y-2">
          <h1 className="text-[24px] leading-[30px] font-medium">{offline ? "Este viaje no está guardado aquí" : "No encontramos este viaje"}</h1>
          <p className="text-[17px]" style={{ color: "var(--text-sec)" }}>{offline ? "Ábrelo una vez con conexión para poder verlo después sin red." : "Puede que se haya eliminado o que ya no tengas acceso."}</p>
        </div>
        <Button asChild size="lg"><Link href="/traveler">Ver mis viajes</Link></Button>
      </div>
    );
  }

  const outboundFlights: FlightLeg[] = trip.outboundFlights && trip.outboundFlights.length > 0
    ? trip.outboundFlights.map(fromApiLeg)
    : (trip.airline || trip.flightNumber)
      ? [fromApiLeg({ airline: trip.airline ?? "", flightNumber: trip.flightNumber ?? "", departureTime: trip.flightTime ?? "", reservationCode: trip.reservationCode ?? "" })]
      : [];

  const returnFlights: FlightLeg[] = trip.returnFlights && trip.returnFlights.length > 0
    ? trip.returnFlights.map(fromApiLeg)
    : [];

  const panel = PANELS[view];
  const activeTab = panel?.parent ?? view;
  const finished = trip.status === "finished" || (!underway && trip.status !== "cancelled" && daysUntil(trip.endDate ?? trip.startDate) < 0);
  const wait = daysUntil(trip.startDate);
  const canEditDays = canEditPersonal && editMode;

  const todayDay = days.find(d => d.dayNumber === today);
  const now = nowHHMM();
  const nextStop = (todayDay?.activities ?? [])
    .filter(a => a.startTime && a.startTime.slice(0, 5) >= now)
    .sort((a, b) => a.startTime!.localeCompare(b.startTime!))[0];
  const nextPlace = nextStop && (nextStop.addressOverride ?? nextStop.address);
  const tonight = todayDay?.hotels?.[0];

  const addDayButton = canEditDays && (
    <button onClick={handleAddDay} disabled={createDay.isPending} className="w-full flex items-center justify-center gap-2 min-h-11 rounded-full bg-secondary text-[16px] font-medium disabled:opacity-60">
      <Plus className="w-[18px] h-[18px]" /> {days.length ? "Añadir un día" : "Añadir el primer día"}
    </button>
  );

  return (
    <div>
      <TripDetailHeader
        trip={trip}
        canEdit={canEdit}
        isOwner={isOwner}
        editMode={editMode}
        onEditClick={() => { setEditMode(v => !v); if (view !== "ruta") setView("ruta"); }}
        onOpenTravelers={() => setView("viajeros")}
        onOpenMap={() => setView("mapa")}
        onUpdateFromDocument={isOwner && trip.isPersonal ? () => setDocumentUpdateOpen(true) : undefined}
        onClassificationChange={handleClassificationChange}
      />
      {documentUpdateOpen && <DocumentUpdateDialog target={{ type: "trip", id: tripId }} onClose={() => setDocumentUpdateOpen(false)} />}

      <div className="px-4 py-5 lg:px-8 lg:pb-10 max-w-[1080px] space-y-5">
        <nav aria-label="Secciones del viaje" className="flex w-full sm:max-w-[420px] p-1 rounded-full" style={{ background: "var(--duna)" }}>
          {TABS.map(tab => {
            const on = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                aria-current={on ? "page" : undefined}
                onClick={() => setView(tab.id, { replace: true })}
                className={`flex-1 min-h-10 rounded-full text-[15px] font-medium transition-colors ${on ? "bg-card shadow-[0_1px_3px_rgba(45,31,14,0.18)]" : ""}`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* #152: solo cuando el acceso llegó por un viaje compartido aceptado; quien lo creó o fue
            invitado por la agencia ya tiene su propio viaje. */}
        {!isOwner && trip.myMemberType && view === "ruta" && (
          <div className="rounded-[22px] p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ background: "var(--soft)" }}>
            <p className="text-[16px] leading-[23px]">
              {trip.myMemberType === "guest"
                ? "¿Te inspira este viaje? Úsalo como base para crear el tuyo."
                : "Puedes duplicar este viaje y editar tu propia copia."}
            </p>
            <Button onClick={handleUseAsTemplate} disabled={useAsTemplate.isPending} className="shrink-0 min-h-11 text-[16px]" data-testid="button-use-shared-trip-as-template">
              {useAsTemplate.isPending ? "Creando…" : trip.myMemberType === "guest" ? "Crear mi viaje" : "Duplicar viaje"}
            </Button>
          </div>
        )}

        {panel && (
          <div>
            <button onClick={() => setView(panel.parent, { replace: true })} className="inline-flex items-center gap-1 min-h-11 -ml-1 text-[16px] font-medium text-primary">
              <ChevronLeft className="w-5 h-5" /> {TABS.find(t => t.id === panel.parent)?.label}
            </button>
            <h2 className="text-[24px] leading-[30px] font-medium">{panel.title}</h2>
          </div>
        )}

        {view === "ruta" && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
            <div className="min-w-0 space-y-4">
        {/* Inline edit panel for personal trips */}
        {canEditPersonal && editMode && (
          <div className="rounded-[22px] bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[20px] leading-[25px] font-medium">Datos del viaje</h2>
              {isOwner && (
                <Button variant="secondary" className="min-h-11" onClick={() => setDocumentUpdateOpen(true)}><FileUp /> Actualizar con un documento</Button>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <p className="text-[15px] text-muted-foreground mb-1">Nombre</p>
                <InlineField
                  value={trip.name}
                  onSave={v => saveTripField({ name: v })}
                  displayClassName="text-[17px] font-medium"
                  placeholder="Nombre del viaje"
                />
              </div>

              <div>
                <p className="text-[15px] text-muted-foreground mb-1">Estado</p>
                <Select
                  value={trip.status}
                  onValueChange={v => void saveTripField({ status: v })}
                >
                  <SelectTrigger className="h-12 text-[16px] w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Próximamente</SelectItem>
                    <SelectItem value="scheduled">Programado</SelectItem>
                    <SelectItem value="active">En curso</SelectItem>
                    <SelectItem value="finished">Finalizado</SelectItem>
                    <SelectItem value="cancelled">Cancelado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[15px] text-muted-foreground mb-1">Fecha de salida</p>
                  <InlineField
                    value={trip.startDate}
                    onSave={v => saveTripField({ startDate: v })}
                    type="date"
                    displayClassName="text-[17px]"
                  />
                </div>
                <div>
                  <p className="text-[15px] text-muted-foreground mb-1">Fecha de regreso</p>
                  <InlineField
                    value={trip.endDate ?? ""}
                    onSave={v => saveTripField({ endDate: v || null })}
                    type="date"
                    emptyPlaceholder="Sin fecha"
                    displayClassName="text-[17px]"
                  />
                </div>
              </div>
            </div>

          </div>
        )}

              {days.length > 0 ? (
                <>
                  <TripDayStrip days={days} startDate={trip.startDate} selected={selectedDay} today={today} onSelect={setSelectedDay} />
                  <div className={selectedDay === null ? "space-y-2.5" : undefined}>
                    {days.map((day, idx) => (selectedDay === null || selectedDay === day.dayNumber) && (
                      <TripDayCard
                        key={day.id}
                        day={day}
                        dayIndex={idx}
                        allDays={days}
                        expanded={selectedDay !== null}
                        onToggle={() => setSelectedDay(day.dayNumber)}
                        tripId={tripId}
                        canEditDay={canEditDays}
                        canEditHotels={canEdit}
                        startDate={trip.startDate}
                        today={today}
                        finished={finished}
                        onSaveDay={canEditDays ? (data) => handleSaveDay(day.id, day.dayNumber, data) : undefined}
                        onDeleteDay={canEditDays ? () => void handleDeleteDay(day.id) : undefined}
                        onSavePhoto={canEditDays ? (photoUrl) => handleSavePhoto(day.id, photoUrl) : undefined}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <div className="rounded-[22px] bg-card px-6 py-10 text-center space-y-2">
                  <h2 className="text-[20px] leading-[25px] font-medium">Todavía no hay días</h2>
                  <p className="text-[16px]" style={{ color: "var(--text-sec)" }}>
                    {canEditPersonal ? "Pulsa Editar y añade el primer día de tu ruta." : "Aquí verás la ruta en cuanto esté lista."}
                  </p>
                </div>
              )}
              {addDayButton}
            </div>

            <aside className="space-y-4 min-w-0">
              {todayDay && (
                <div className="rounded-[22px] bg-card p-5 space-y-4">
                  <div className="flex items-center gap-3.5">
                    <LugendoCompass size={52} variant="light" className="shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[15px]" style={{ color: "var(--text-sec)" }}>{nextStop ? `Siguiente, a las ${nextStop.startTime!.slice(0, 5)}` : "Hoy"}</p>
                      <p className="text-[17px] leading-[22px] font-medium">{nextStop ? nextStop.activityName : "Sin más actividades con hora"}</p>
                    </div>
                  </div>
                  {nextPlace && (
                    <Button asChild className="w-full min-h-11 text-[16px]">
                      <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(nextPlace)}`} target="_blank" rel="noopener noreferrer">Cómo llegar</a>
                    </Button>
                  )}
                </div>
              )}
              {wait > 0 && trip.status !== "cancelled" && (
                <div className="rounded-[22px] bg-card p-5 flex items-center gap-3.5">
                  <LugendoCompass size={52} variant="light" className="shrink-0" />
                  <div>
                    <p className="text-[20px] leading-[25px] font-medium">{wait === 1 ? "Falta 1 día" : `Faltan ${wait} días`}</p>
                    {checklistTotal > checklistCompleted && (
                      <button onClick={() => setView("preparar")} className="min-h-11 -mb-2 text-[16px] font-medium text-primary text-left">
                        {checklistTotal - checklistCompleted === 1 ? "Queda 1 cosa" : `Quedan ${checklistTotal - checklistCompleted} cosas`} por preparar
                      </button>
                    )}
                  </div>
                </div>
              )}

              <InfoGroup>
                {tonight && <InfoRow icon={BedDouble} title={tonight.hotelName} detail="Esta noche" />}
                <InfoRow icon={FileText} title={documentCount === 1 ? "1 documento" : `${documentCount} documentos`} detail="Reservas, billetes y seguros" onClick={() => setView("documentos")} />
                <InfoRow icon={Users} title={travelerCount === 1 ? "1 viajero" : `${travelerCount} viajeros`} detail="Ver el grupo" onClick={() => setView("viajeros")} />
                {checklistTotal > 0 && <InfoRow icon={ListChecks} title={`${checklistCompleted} de ${checklistTotal}`} detail="Preparativos hechos" onClick={() => setView("preparar")} />}
                {totalDays > 0 && !finished && (
                  <>
                    <InfoRow icon={BedDouble} title={`${daysWithHotel} de ${totalDays} días`} detail="Con hotel" />
                    <InfoRow icon={Sparkles} title={`${daysWithActivity} de ${totalDays} días`} detail="Con actividades" />
                  </>
                )}
              </InfoGroup>

              {/* Editable en los viajes personales; solo lectura en los de agencia */}
              <FlightEditPanel outboundFlights={outboundFlights} returnFlights={returnFlights} onSave={handleSaveFlights} readOnly={!canEditPersonal} />
            </aside>
          </div>
        )}

        {view === "documentos" && <div className="max-w-[720px]"><TripDocumentsTab tripId={tripId} trip={trip} /></div>}

        {view === "preparar" && (
          <div className="max-w-[720px] space-y-5">
            <button onClick={() => setView("seguro")} className="on-indigo w-full flex items-center gap-3.5 min-h-[68px] px-4 py-3 rounded-[22px] text-left text-white" style={{ background: "var(--indigo)" }}>
              <ShieldCheck className="w-7 h-7 shrink-0" strokeWidth={1.7} />
              <span className="flex-1 min-w-0">
                <span className="block text-[17px] leading-[22px] font-medium">Viaja Seguro</span>
                <span className="block text-[15px] leading-5" style={{ color: "var(--indigo-sub)" }}>Requisitos y consejos para tu destino</span>
              </span>
              <ChevronRight className="w-5 h-5 shrink-0" />
            </button>
            <section className="space-y-3">
              <h2 className="text-[20px] leading-[25px] font-medium">Antes de salir</h2>
              <TripChecklistTab tripId={tripId} />
            </section>
            <InfoGroup>
              <InfoRow icon={Luggage} title="Equipaje" detail="Lo que va en la maleta" onClick={() => setView("equipaje")} />
              <InfoRow icon={StickyNote} title="Notas" detail="Apuntes y enlaces del viaje" onClick={() => setView("notas")} />
            </InfoGroup>
          </div>
        )}

        {view === "viajeros" && (
          <div className="max-w-[720px] space-y-4">
            <TripCompanionsList tripId={tripId} />
            {isOwner || trip.isPersonal
              ? <TripTravelersTab tripId={tripId} isOwner={isOwner} canEdit={canEdit} />
              : hasFullPermission && <TripPhotoSharesSection tripId={tripId} />}
          </div>
        )}
        {view === "mapa" && <TripMapTab tripId={tripId} onNavigateToDay={handleNavigateToDay} />}
        {view === "seguro" && <div className="max-w-[720px]"><TripSafetyTab tripId={tripId} /></div>}
        {view === "equipaje" && <div className="max-w-[720px]"><TripPackingListTab tripId={tripId} /></div>}
        {view === "notas" && <div className="max-w-[720px]"><TripNotesTab tripId={tripId} trip={trip} /></div>}
      </div>
    </div>
  );
}
