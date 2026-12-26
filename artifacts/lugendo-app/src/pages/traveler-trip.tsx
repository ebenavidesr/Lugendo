import { useState, useEffect, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import { MapPin, Plus } from "lucide-react";
import {
  useGetMyTrip, useUpdateMyTrip, useUpdateTripDay, useCreateTripDay, useDeleteTripDay,
  useGetMyTripChecklist, useListTripDocuments, useUpdateMyTripClassification, useUseSharedTripAsTemplate,
} from "@workspace/api-client-react";
import type { TravelerTripDetailStatus, TransportMode, TravelerTripClassification } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { TripDetailHeader, type Tab as ActiveTab } from "@/components/trip-detail-header";
import { TripDayCard, type DayEditData } from "@/components/trip-day-card";
import { TripTravelersTab, TripPhotoSharesSection } from "@/components/trip-travelers-tab";
import { TripCompanionsList } from "@/components/trip-companions-list";
import { TripSafetyTab } from "@/components/trip-safety-tab";
import { TripDocumentsTab } from "@/components/trip-documents-tab";
import { TripChecklistTab } from "@/components/trip-checklist-tab";
import { TripPackingListTab } from "@/components/trip-packing-list-tab";
import { TripNotesTab } from "@/components/trip-notes-tab";
import { TripMapTab } from "@/components/trip-map-tab";
import { TripKpiRow } from "@/components/trip-kpi-row";
import { InlineField } from "@/components/inline-field";
import { FlightEditPanel } from "@/components/flight-edit-panel";
import type { FlightLeg } from "@/components/flight-edit-panel";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/utils";

function computeDefaultExpanded(days: { dayNumber: number }[], startDate: string): Set<number> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);

  const msPerDay = 86400000;
  const daysElapsed = Math.max(0, Math.floor((today.getTime() - start.getTime()) / msPerDay));
  const currentDayNumber = daysElapsed + 1;

  const expanded = new Set<number>();
  for (const d of days) {
    if (d.dayNumber === currentDayNumber || d.dayNumber === currentDayNumber + 1) {
      expanded.add(d.dayNumber);
    }
  }

  if (expanded.size === 0 && days.length > 0) {
    expanded.add(days[0].dayNumber);
    if (days.length > 1) expanded.add(days[1].dayNumber);
  }

  return expanded;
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
  const [activeTab, setActiveTab] = useState<ActiveTab>("itinerary");
  const [editMode, setEditMode] = useState(false);

  const isOwner = !!(trip && user && trip.ownerId === user.id);
  // Un viaje de agencia solo lo edita la agencia, aunque la invitación lleve permiso completo.
  const hasFullPermission = trip?.myPermission === "full";
  const canEdit = isOwner || (hasFullPermission && !!trip?.isPersonal);
  const canEditPersonal = canEdit && !!trip?.isPersonal;

  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set<number>());

  useEffect(() => {
    if (!trip?.days || !trip.startDate) return;
    setExpandedDays(computeDefaultExpanded(trip.days, trip.startDate));
  }, [trip?.id, trip?.days?.length, trip?.startDate]);

  // Deep link from a map pin: switch to Itinerario, expand the target day, then scroll to it
  // once its DOM node exists (the itinerary tab content only mounts after the tab switch commits).
  const [scrollToDayNumber, setScrollToDayNumber] = useState<number | null>(null);
  useEffect(() => {
    if (scrollToDayNumber == null || activeTab !== "itinerary") return;
    const el = document.getElementById(`day-${scrollToDayNumber}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setScrollToDayNumber(null);
    }
  }, [scrollToDayNumber, activeTab]);

  const handleNavigateToDay = useCallback((dayNumber: number) => {
    setExpandedDays(prev => new Set(prev).add(dayNumber));
    setActiveTab("itinerary");
    setScrollToDayNumber(dayNumber);
  }, []);

  const toggleDay = (dayNumber: number) => {
    setExpandedDays(prev => {
      const next = new Set(prev);
      if (next.has(dayNumber)) next.delete(dayNumber);
      else next.add(dayNumber);
      return next;
    });
  };

  const updateMyTrip = useUpdateMyTrip();
  const updateDay = useUpdateTripDay();
  const createDay = useCreateTripDay();
  const deleteDay = useDeleteTripDay();
  const updateClassification = useUpdateMyTripClassification();
  const useAsTemplate = useUseSharedTripAsTemplate();

  const { data: checklistItems } = useGetMyTripChecklist(tripId);
  const { data: tripDocuments } = useListTripDocuments(tripId);

  const totalDays = trip?.days?.length ?? 0;
  const daysWithHotel = (trip?.days ?? []).filter(d => (d.hotels?.length ?? 0) > 0).length;
  const daysWithActivity = (trip?.days ?? []).filter(d => (d.activities?.length ?? 0) > 0).length;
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
    await invalidateTrip();
    toast({ title: "Día eliminado" });
  };

  const handleAddDay = async () => {
    const days = trip?.days ?? [];
    const nextNum = days.length > 0 ? Math.max(...days.map(d => d.dayNumber)) + 1 : 1;
    await createDay.mutateAsync({
      tripId,
      data: { dayNumber: nextNum },
    });
    await invalidateTrip();
    toast({ title: `Día ${nextNum} añadido` });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-56 bg-card border border-border rounded-[18px] animate-pulse" />
        <div className="h-20 bg-card border border-border rounded-[14px] animate-pulse" />
        <div className="h-20 bg-card border border-border rounded-[14px] animate-pulse" />
      </div>
    );
  }

  if (!trip) {
    return (
      <div>
        <p className="text-muted-foreground">Viaje no encontrado</p>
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

  return (
    <div className="space-y-4">
      <TripKpiRow
        daysWithHotel={daysWithHotel}
        daysWithActivity={daysWithActivity}
        totalDays={totalDays}
        checklistCompleted={checklistCompleted}
        checklistTotal={checklistTotal}
        documentCount={documentCount}
        travelerCount={travelerCount}
      />

      <div className="-mx-4">
        <TripDetailHeader
          trip={trip}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          canEdit={canEdit}
          isOwner={isOwner}
          editMode={editMode}
          onEditClick={() => setEditMode(v => !v)}
          onShareClick={() => setActiveTab("travelers")}
          onClassificationChange={handleClassificationChange}
        />
      </div>

      {/* #152: only shown when access to this trip came via an accepted trip_shares row --
          owners and agency-invited travelers already have their own real trip. */}
      {!isOwner && trip.myMemberType && (
        <div
          className="rounded-[14px] border border-border/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ background: "#FAEEE4" }}
        >
          <p className="text-[13px]" style={{ color: "#2D1F0E" }}>
            {trip.myMemberType === "guest"
              ? "¿Te inspira este viaje? Puedes usarlo como base para crear el tuyo propio, totalmente editable."
              : "Puedes duplicar este viaje para tener tu propia copia editable."}
          </p>
          <button
            onClick={handleUseAsTemplate}
            disabled={useAsTemplate.isPending}
            className="shrink-0 h-9 px-4 rounded-[10px] text-[13px] font-medium text-white disabled:opacity-60"
            style={{ background: "var(--terra)" }}
            data-testid="button-use-shared-trip-as-template"
          >
            {useAsTemplate.isPending
              ? "Creando…"
              : trip.myMemberType === "guest" ? "Usar como base para un viaje mío" : "Duplicar viaje"}
          </button>
        </div>
      )}

      {/* Inline edit panel for personal trips */}
      {canEditPersonal && editMode && (
        <div className="bg-card border border-border rounded-[14px] p-5 space-y-4">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">Información del viaje</p>

          <div className="space-y-3">
            <div>
              <p className="text-[11px] text-muted-foreground mb-1">Nombre</p>
              <InlineField
                value={trip.name}
                onSave={v => saveTripField({ name: v })}
                displayClassName="text-[14px] font-medium"
                placeholder="Nombre del viaje"
              />
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground mb-1">Estado</p>
              <Select
                value={trip.status}
                onValueChange={v => void saveTripField({ status: v })}
              >
                <SelectTrigger className="h-8 text-[13px] w-44">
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
                <p className="text-[11px] text-muted-foreground mb-1">Fecha de salida</p>
                <InlineField
                  value={trip.startDate}
                  onSave={v => saveTripField({ startDate: v })}
                  type="date"
                  displayClassName="text-[13px]"
                />
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground mb-1">Fecha de regreso</p>
                <InlineField
                  value={trip.endDate ?? ""}
                  onSave={v => saveTripField({ endDate: v || null })}
                  type="date"
                  emptyPlaceholder="Sin fecha"
                  displayClassName="text-[13px]"
                />
              </div>
            </div>
          </div>

        </div>
      )}

      {activeTab === "itinerary" && (
        <>
          {/* Flight panel — editable for personal trip owners, read-only for agency trips */}
          <FlightEditPanel
            outboundFlights={outboundFlights}
            returnFlights={returnFlights}
            onSave={handleSaveFlights}
            readOnly={!canEditPersonal}
          />

          {trip.days && trip.days.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-end">
                <button
                  onClick={() => {
                    const allExpanded = trip.days!.every(d => expandedDays.has(d.dayNumber));
                    if (allExpanded) setExpandedDays(new Set());
                    else setExpandedDays(new Set(trip.days!.map(d => d.dayNumber)));
                  }}
                  className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                >
                  {trip.days.every(d => expandedDays.has(d.dayNumber)) ? "Colapsar todos" : "Expandir todos"}
                </button>
              </div>
              {canEditPersonal && editMode && (
                <button
                  onClick={handleAddDay}
                  className="w-full flex items-center justify-center gap-1.5 h-9 rounded-[10px] text-[13px] font-medium border border-dashed border-border/80 hover:bg-muted/30 transition-colors"
                  style={{ color: "var(--indigo)" }}
                >
                  <Plus className="w-4 h-4" />
                  Añadir día al itinerario
                </button>
              )}
              {trip.days.map((day, idx) => (
                <div key={day.id} id={`day-${day.dayNumber}`}>
                  <TripDayCard
                    day={day}
                    dayIndex={idx}
                    allDays={trip.days}
                    expanded={expandedDays.has(day.dayNumber)}
                    onToggle={() => toggleDay(day.dayNumber)}
                    tripId={tripId}
                    canEditDay={canEditPersonal && editMode}
                    canEditHotels={canEdit}
                    startDate={trip.startDate}
                    onSaveDay={canEditPersonal && editMode ? (data) => handleSaveDay(day.id, day.dayNumber, data) : undefined}
                    onDeleteDay={canEditPersonal && editMode ? () => void handleDeleteDay(day.id) : undefined}
                    onSavePhoto={canEditPersonal && editMode ? (photoUrl) => handleSavePhoto(day.id, photoUrl) : undefined}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {canEditPersonal && editMode && (
                <button
                  onClick={handleAddDay}
                  className="w-full flex items-center justify-center gap-1.5 h-9 rounded-[10px] text-[13px] font-medium border border-dashed border-border/80 hover:bg-muted/30 transition-colors"
                  style={{ color: "var(--indigo)" }}
                >
                  <Plus className="w-4 h-4" />
                  Añadir primer día
                </button>
              )}
              <div className="bg-card border border-border rounded-[14px] p-8 text-center">
                <MapPin className="w-8 h-8 mx-auto mb-3" style={{ color: "var(--terra)" }} />
                <p className="text-sm text-muted-foreground">
                  El itinerario detallado estará disponible próximamente
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === "travelers" && (
        <div className="space-y-4">
          <TripCompanionsList tripId={tripId} />
          {isOwner || trip.isPersonal
            ? <TripTravelersTab tripId={tripId} isOwner={isOwner} canEdit={canEdit} />
            : hasFullPermission && <TripPhotoSharesSection tripId={tripId} />}
        </div>
      )}

      {activeTab === "safety" && (
        <TripSafetyTab tripId={tripId} />
      )}

      {activeTab === "documents" && (
        <TripDocumentsTab tripId={tripId} trip={trip} />
      )}

      {activeTab === "checklist" && (
        <TripChecklistTab tripId={tripId} />
      )}

      {activeTab === "packing" && (
        <TripPackingListTab tripId={tripId} />
      )}

      {activeTab === "notes" && (
        <TripNotesTab tripId={tripId} trip={trip} />
      )}

      {activeTab === "map" && (
        <TripMapTab tripId={tripId} onNavigateToDay={handleNavigateToDay} />
      )}

    </div>
  );
}
