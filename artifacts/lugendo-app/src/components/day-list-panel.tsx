import { useState, type ReactNode } from "react";
import { ChevronDown, Hotel, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import {
  useCreateItineraryDay,
  useUpdateItineraryDay,
  useDeleteItineraryDay,
  useCreateTripDayAdmin,
  useUpdateTripDayAdmin,
  useDeleteTripDayAdmin,
  useListDayActivities,
  useListTripDayActivities,
  COUNTRIES,
} from "@workspace/api-client-react";
import type { DayHotel, TransportMode } from "@workspace/api-client-react";
import { DayActivitiesPanel } from "@/components/day-activities-panel";
import { DayHotelPanel, TransitNightBadge, getNightLabel, NightLabelBadge } from "@/components/day-hotel-panel";
import { DayPhotoZone } from "@/components/day-photo-editor";
import { getTransportOption, TRANSPORT_OPTIONS } from "@/components/transport-select";
import { BoCard } from "@/components/back-office";
import { LugendoCompass } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { currentDayNumber, tripDayDate } from "@/lib/trip-dates";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

export type DayListMode = "trip" | "itinerary";

type DayEditData = {
  cityFrom: string | null;
  cityTo: string | null;
  cityFromCountry: string | null;
  cityToCountry: string | null;
  transport: TransportMode | null;
  description: string | null;
};

/** Fields common to ItineraryDay and TripDay — enough to render/edit a day regardless of which entity it belongs to. */
export type DayListItem = {
  id: number;
  dayNumber: number;
  cityFrom?: string | null;
  cityTo?: string | null;
  cityFromCountry?: string | null;
  cityToCountry?: string | null;
  transport?: TransportMode | null;
  description?: string | null;
  isTransitNight?: boolean;
  photoUrl?: string | null;
  hotels?: DayHotel[];
};

function dayTitle(day: DayListItem): string {
  if (day.cityFrom && day.cityTo && day.cityFrom !== day.cityTo) return `${day.cityFrom} → ${day.cityTo}`;
  return day.cityTo ?? day.cityFrom ?? `Día ${day.dayNumber}`;
}

function formatDayDate(startDate: string | null | undefined, dayNumber: number): string | null {
  if (!startDate) return null;
  return tripDayDate(startDate, dayNumber).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "long" });
}

function useActivityCount(mode: DayListMode, entityId: number, dayId: number): number {
  const itinActivities = useListDayActivities(mode === "itinerary" ? entityId : 0, dayId);
  const tripActivities = useListTripDayActivities(mode === "trip" ? entityId : 0, dayId);
  return (mode === "itinerary" ? itinActivities.data : tripActivities.data)?.length ?? 0;
}

// ── Inline day edit form ─────────────────────────────────────────────────────
function DayEditForm({ mode, entityId, day, allDays, onSave, onSavePhoto, onDelete, onDone }: {
  mode: DayListMode;
  entityId: number;
  day: DayListItem;
  allDays?: DayListItem[];
  onSave: (data: DayEditData) => Promise<void>;
  onSavePhoto: (photoUrl: string | null) => Promise<void>;
  onDelete: () => void;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [cityFrom, setCityFrom] = useState(day.cityFrom ?? "");
  const [cityTo, setCityTo] = useState(day.cityTo ?? "");
  const [cityFromCountry, setCityFromCountry] = useState(day.cityFromCountry ?? "");
  const [cityToCountry, setCityToCountry] = useState(day.cityToCountry ?? "");
  const [transport, setTransport] = useState(day.transport ?? "");
  const [description, setDescription] = useState(day.description ?? "");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        cityFrom: cityFrom.trim() || null,
        cityTo: cityTo.trim() || null,
        cityFromCountry: cityFromCountry || null,
        cityToCountry: cityToCountry || null,
        transport: (transport || null) as TransportMode | null,
        description: description.trim() || null,
      });
      toast({ title: "Día actualizado" });
      onDone();
    } catch {
      toast({ variant: "destructive", title: "Error al actualizar el día" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!confirm("¿Eliminar este día?")) return;
    onDelete();
  };

  return (
    <div className="rounded-[16px] p-4 space-y-3" style={{ background: "var(--soft)" }}>
      <h4 className="text-[17px] font-medium">Editar día {day.dayNumber}</h4>
      <div className="space-y-1">
        <span className="text-[14px] text-muted-foreground">Foto de portada</span>
        <DayPhotoZone
          photoUrl={day.photoUrl}
          editable
          onSave={onSavePhoto}
          height={120}
          className="rounded-[14px]"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label htmlFor={`day-${day.id}-from`} className="text-[14px] text-muted-foreground">Ciudad origen</label>
          <input
            id={`day-${day.id}-from`}
            className="w-full h-11 px-3.5 text-[15px] rounded-[14px] border border-input bg-card"
            placeholder="Madrid"
            value={cityFrom}
            onChange={e => setCityFrom(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`day-${day.id}-to`} className="text-[14px] text-muted-foreground">Ciudad destino</label>
          <input
            id={`day-${day.id}-to`}
            className="w-full h-11 px-3.5 text-[15px] rounded-[14px] border border-input bg-card"
            placeholder="Tokio"
            value={cityTo}
            onChange={e => setCityTo(e.target.value)}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label htmlFor={`day-${day.id}-from-country`} className="text-[14px] text-muted-foreground">País origen</label>
          <select
            id={`day-${day.id}-from-country`}
            className="w-full h-11 px-3.5 text-[15px] rounded-[14px] border border-input bg-card"
            value={cityFromCountry}
            onChange={e => setCityFromCountry(e.target.value)}
          >
            <option value="">— País —</option>
            {COUNTRIES.map(c => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor={`day-${day.id}-to-country`} className="text-[14px] text-muted-foreground">País destino</label>
          <select
            id={`day-${day.id}-to-country`}
            className="w-full h-11 px-3.5 text-[15px] rounded-[14px] border border-input bg-card"
            value={cityToCountry}
            onChange={e => setCityToCountry(e.target.value)}
          >
            <option value="">— País —</option>
            {COUNTRIES.map(c => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor={`day-${day.id}-transport`} className="text-[14px] text-muted-foreground">Transporte</label>
        <select
            id={`day-${day.id}-transport`}
          className="w-full h-11 px-3.5 text-[15px] rounded-[14px] border border-input bg-card"
          value={transport}
          onChange={e => setTransport(e.target.value)}
        >
          <option value="">— Transporte —</option>
          {TRANSPORT_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={`day-${day.id}-description`} className="text-[14px] text-muted-foreground">Descripción</label>
        <textarea
            id={`day-${day.id}-description`}
          className="w-full px-3.5 py-2.5 text-[15px] rounded-[14px] border border-input bg-card resize-y"
          rows={3}
          placeholder="Notas sobre este día…"
          value={description}
          onChange={e => setDescription(e.target.value)}
        />
      </div>
      <div className="rounded-[14px] bg-card px-3.5 py-3">
        <DayHotelPanel entityType={mode} entityId={entityId} day={day} allDays={allDays} compact />
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="button" onClick={handleSave} disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}{saving ? "Guardando…" : "Guardar día"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>Cancelar</Button>
        <Button type="button" variant="ghost" className="ml-auto text-[var(--red)]" onClick={handleDelete}><Trash2 /> Eliminar día</Button>
      </div>
    </div>
  );
}

// ── Un día de la lista ───────────────────────────────────────────────────────
// Plegado es el resumen del programa; abierto, hotel y actividades editables.
function DayRow({ mode, entityId, day, days, startDate, state, isLast, isExpanded, isEditing, onToggle, onEdit, onEditDone, onSave, onSavePhoto, onDelete }: {
  mode: DayListMode;
  entityId: number;
  day: DayListItem;
  days: DayListItem[];
  startDate?: string | null;
  /** Dónde queda el día respecto a hoy; las plantillas, sin fechas, van siempre "ahead". */
  state: "done" | "today" | "ahead";
  isLast: boolean;
  isExpanded: boolean;
  isEditing: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onEditDone: () => void;
  onSave: (data: DayEditData) => Promise<void>;
  onSavePhoto: (photoUrl: string | null) => Promise<void>;
  onDelete: () => void;
}) {
  const activityCount = useActivityCount(mode, entityId, day.id);
  const hotelNames = (day.hotels ?? []).map(h => h.hotelName).join(", ");
  const nightLabel = getNightLabel(days.findIndex(d => d.id === day.id), days);
  const panelId = `day-panel-${day.id}`;
  const detail = [
    formatDayDate(startDate, day.dayNumber),
    getTransportOption(day.transport)?.label,
    activityCount ? `${activityCount} ${activityCount === 1 ? "actividad" : "actividades"}` : null,
  ].filter(Boolean).join(" · ");

  return (
    <li className="relative grid grid-cols-[34px_minmax(0,1fr)] gap-x-3.5">
      {!isLast && (
        <span aria-hidden="true" className="absolute left-[15.5px] top-[50px] bottom-[-10px] border-l-[3px]"
          style={{ borderLeftStyle: state === "done" ? "solid" : "dotted", borderColor: state === "done" ? "var(--indigo)" : "var(--terra)" }} />
      )}
      <span className="pt-3">
        {state === "today" ? (
          <><LugendoCompass size={34} variant="light" /><span className="sr-only">Hoy, día {day.dayNumber}</span></>
        ) : (
          <span className="w-[34px] h-[34px] rounded-full flex items-center justify-center font-medium tabular-nums"
            style={state === "done" ? { background: "var(--indigo)", color: "#fff" } : { background: "var(--duna)" }}>
            <span className="sr-only">Día </span>{day.dayNumber}
          </span>
        )}
      </span>
      <div className={cn("min-w-0", !isLast && "border-b border-border")}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-[60px] py-2.5">
          <button type="button" onClick={onToggle} aria-expanded={isExpanded} aria-controls={panelId} className="group flex-1 min-w-0 text-left">
            <span className="block font-medium underline-offset-4 group-hover:underline">{dayTitle(day)}</span>
            {detail && <span className="block text-[14px] leading-[19px] text-muted-foreground">{detail}</span>}
          </button>
          <span className="order-last basis-full sm:order-none sm:basis-auto empty:hidden">
          {day.isTransitNight ? <TransitNightBadge /> : hotelNames ? (
            <span className="text-[14px] text-muted-foreground sm:max-w-[240px] flex items-center gap-1.5">
              <Hotel aria-hidden="true" className="w-4 h-4 shrink-0" /><span className="truncate">{hotelNames}</span>
              {nightLabel && <NightLabelBadge label={nightLabel} />}
            </span>
          ) : !isExpanded && (
            <button type="button" onClick={onToggle} className="min-h-9 px-3 rounded-full text-[14px] font-medium" style={{ background: "var(--amber-light)", color: "var(--amber)" }}>Asignar hotel</button>
          )}
          </span>
          <span className="flex items-center">
            <button type="button" onClick={onEdit} aria-label={`Editar día ${day.dayNumber}`} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-secondary transition-colors"><Pencil className="w-[18px] h-[18px]" /></button>
            <button type="button" onClick={onToggle} aria-label={`${isExpanded ? "Cerrar" : "Abrir"} día ${day.dayNumber}`} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-secondary transition-colors">
              <ChevronDown className={cn("w-5 h-5 transition-transform", isExpanded && "rotate-180")} />
            </button>
          </span>
        </div>
        {isExpanded && (
          <div id={panelId} className="pb-5 space-y-4">
            {isEditing ? (
              <DayEditForm mode={mode} entityId={entityId} day={day} allDays={days} onSave={onSave} onSavePhoto={onSavePhoto} onDelete={onDelete} onDone={onEditDone} />
            ) : (
              <>
                {day.photoUrl && <DayPhotoZone photoUrl={day.photoUrl} editable={false} onSave={async () => {}} height={160} className="rounded-[14px]" />}
                {day.description && <p className="max-w-[640px] whitespace-pre-wrap">{day.description}</p>}
                <div className="grid grid-cols-1 gap-4">
                  <DayHotelPanel entityType={mode} entityId={entityId} day={day} allDays={days} />
                  <DayActivitiesPanel entityType={mode} entityId={entityId} dayId={day.id} day={day} days={days} />
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────
export interface DayListPanelProps {
  mode: DayListMode;
  entityId: number;
  days: DayListItem[] | undefined;
  isLoading?: boolean;
  /** Absolute trip dates ("Día N · 14 marzo"); omit for itinerary templates, which have no real dates. */
  startDate?: string | null;
  headerLabel: string;
  emptyMessage?: string;
  /** Page-specific controls rendered next to "Añadir día" (e.g. "Desde PDF" for itineraries, "Hoteles" bulk toggle for trips). */
  extraHeaderActions?: ReactNode;
  /** Page-specific panel rendered between the header bar and the day cards (e.g. the trip's bulk hotel manager). */
  belowHeaderContent?: ReactNode;
}

export function DayListPanel({ mode, entityId, days, isLoading, startDate, headerLabel, emptyMessage = "No hay días definidos todavía.", extraHeaderActions, belowHeaderContent }: DayListPanelProps) {
  const isItinerary = mode === "itinerary";
  const qc = useQueryClient();
  const { toast } = useToast();

  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set());
  const [editingDayId, setEditingDayId] = useState<number | null>(null);

  const createItinDay = useCreateItineraryDay();
  const updateItinDay = useUpdateItineraryDay();
  const deleteItinDay = useDeleteItineraryDay();
  const createTripDay = useCreateTripDayAdmin();
  const updateTripDay = useUpdateTripDayAdmin();
  const deleteTripDay = useDeleteTripDayAdmin();

  const invalidate = () => {
    if (isItinerary) {
      qc.invalidateQueries({ queryKey: [`/api/itineraries/${entityId}/days`] });
      qc.invalidateQueries({ queryKey: [`/api/itineraries/${entityId}`] });
    } else {
      qc.invalidateQueries({ queryKey: [`/api/trips/${entityId}`] });
    }
  };

  const toggleDay = (dayId: number) => {
    setExpandedDays(prev => {
      const next = new Set(prev);
      if (next.has(dayId)) next.delete(dayId);
      else next.add(dayId);
      return next;
    });
  };

  const [addingDay, setAddingDay] = useState(false);
  const handleAddDay = async () => {
    const nextNum = days && days.length > 0 ? Math.max(...days.map(d => d.dayNumber)) + 1 : 1;
    setAddingDay(true);
    try {
      const created = isItinerary
        ? await createItinDay.mutateAsync({ itineraryId: entityId, data: { dayNumber: nextNum } })
        : await createTripDay.mutateAsync({ tripId: entityId, data: { dayNumber: nextNum, cityFrom: null, cityTo: null, cityFromCountry: null, cityToCountry: null, transport: null, description: null } });
      invalidate();
      toast({ title: `Día ${nextNum} añadido` });
      setExpandedDays(prev => new Set(prev).add(created.id));
      setEditingDayId(created.id);
    } catch {
      toast({ variant: "destructive", title: "Error al añadir el día" });
    } finally {
      setAddingDay(false);
    }
  };

  const handleSaveDay = async (dayId: number, data: DayEditData) => {
    if (isItinerary) {
      await updateItinDay.mutateAsync({ itineraryId: entityId, dayId, data });
    } else {
      await updateTripDay.mutateAsync({ tripId: entityId, dayId, data });
    }
    invalidate();
  };

  const handleDeleteDay = (dayId: number) => {
    const callbacks = {
      onSuccess: () => { invalidate(); toast({ title: "Día eliminado" }); setEditingDayId(null); },
      onError: () => toast({ variant: "destructive", title: "Error al eliminar el día" }),
    };
    if (isItinerary) deleteItinDay.mutate({ itineraryId: entityId, dayId }, callbacks);
    else deleteTripDay.mutate({ tripId: entityId, dayId }, callbacks);
  };

  const handleSavePhoto = async (dayId: number, photoUrl: string | null) => {
    if (isItinerary) await updateItinDay.mutateAsync({ itineraryId: entityId, dayId, data: { photoUrl } });
    else await updateTripDay.mutateAsync({ tripId: entityId, dayId, data: { photoUrl } });
    invalidate();
  };

  const allExpanded = !!days?.length && days.every(d => expandedDays.has(d.id));
  // Solo los viajes tienen fechas: hoy marca el día actual y los ya hechos.
  const todayNumber = startDate ? currentDayNumber(startDate) : null;
  const stateOf = (dayNumber: number) =>
    todayNumber == null || dayNumber > todayNumber ? "ahead" : dayNumber === todayNumber ? "today" : "done";

  return (
    <BoCard
      title={headerLabel}
      action={
        <div className="flex flex-wrap items-center gap-1.5">
          {!!days?.length && (
            <Button type="button" variant="ghost" className="px-3" onClick={() => setExpandedDays(allExpanded ? new Set() : new Set(days.map(d => d.id)))}>
              {allExpanded ? "Cerrar todos" : "Abrir todos"}
            </Button>
          )}
          {extraHeaderActions}
          <Button type="button" variant="secondary" onClick={handleAddDay} disabled={addingDay}>
            {addingDay ? <Loader2 className="animate-spin" /> : <Plus />} Añadir día
          </Button>
        </div>
      }
    >
      {belowHeaderContent}
      {isLoading ? <p role="status" className="py-6 text-muted-foreground">Cargando días…</p>
        : !days?.length ? <p className="py-6 text-muted-foreground">{emptyMessage}</p> : (
        <ol className="mt-1.5">
          {days.map((day, i) => (
            <DayRow
              key={day.id} mode={mode} entityId={entityId} day={day} days={days} startDate={startDate}
              state={stateOf(day.dayNumber)} isLast={i === days.length - 1}
              isExpanded={expandedDays.has(day.id)} isEditing={editingDayId === day.id}
              onToggle={() => { if (editingDayId === day.id) setEditingDayId(null); toggleDay(day.id); }}
              onEdit={() => { setEditingDayId(editingDayId === day.id ? null : day.id); if (!expandedDays.has(day.id)) toggleDay(day.id); }}
              onEditDone={() => setEditingDayId(null)}
              onSave={data => handleSaveDay(day.id, data)}
              onSavePhoto={photoUrl => handleSavePhoto(day.id, photoUrl)}
              onDelete={() => handleDeleteDay(day.id)}
            />
          ))}
        </ol>
      )}
    </BoCard>
  );
}
