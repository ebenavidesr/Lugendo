import { useEffect, useRef, useState } from "react";
import { Hotel, ChevronRight, X, Plus, Pencil, Trash2, Loader2, ChevronDown, Check } from "lucide-react";
import type { TripDay, TripDayActivityItem, DayActivity } from "@workspace/api-client-react";
import { useRemoveTripDayActivity, COUNTRIES } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { getTransportOption, TRANSPORT_OPTIONS } from "@/components/transport-select";
import { FreeActivitySheet } from "@/components/free-activity-sheet";
import { ActivityDetailSheet } from "@/components/activity-detail-sheet";
import { DayHotelPanel, TransitNightBadge, getNightLabel, NightLabelBadge } from "@/components/day-hotel-panel";
import { DayPhotoZone } from "@/components/day-photo-editor";
import { LugendoCompass } from "@/components/logo";
import { nowHHMM, tripDayDate } from "@/lib/trip-dates";
import { cn } from "@/lib/utils";

function dayTitle(day: TripDay): string {
  if (day.cityFrom && day.cityTo) return `${day.cityFrom} → ${day.cityTo}`;
  return day.cityTo ?? day.cityFrom ?? `Día ${day.dayNumber}`;
}

function formatTimeRange(startTime: string | null | undefined, endTime: string | null | undefined): string {
  if (!startTime) return "";
  if (endTime) return `${startTime} – ${endTime}`;
  return startTime;
}

function formatDayDate(startDate: string | null | undefined, dayNumber: number): string | null {
  if (!startDate) return null;
  return tripDayDate(startDate, dayNumber).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
}

type StopState = "done" | "next" | "ahead";

/**
 * Situación de cada parada: hecha, la siguiente (la que marca la brújula) o por venir.
 * Sin `today` (viaje aún no empezado, o ya terminado) no hay "siguiente".
 */
function stopStates(activities: TripDayActivityItem[], dayNumber: number, today: number | null, finished: boolean): StopState[] {
  if (finished || (today != null && dayNumber < today)) return activities.map(() => "done");
  if (today == null || dayNumber > today) return activities.map(() => "ahead");
  const now = nowHHMM();
  const states = activities.map((a): StopState => {
    const until = a.endTime ?? a.startTime;
    return until && until.slice(0, 5) < now ? "done" : "ahead";
  });
  // Una parada sin hora queda hecha si alguna posterior ya lo está.
  states.fill("done", 0, states.lastIndexOf("done") + 1);
  const next = states.indexOf("ahead");
  if (next >= 0) states[next] = "next";
  return states;
}

export interface DayEditData {
  cityFrom: string | null;
  cityTo: string | null;
  cityFromCountry: string | null;
  cityToCountry: string | null;
  transport: string | null;
  description: string | null;
}

interface TripDayCardProps {
  day: TripDay;
  dayIndex: number;
  allDays: TripDay[];
  expanded: boolean;
  onToggle: () => void;
  tripId?: number;
  canEditDay?: boolean;
  canEditHotels?: boolean;
  startDate?: string | null;
  /** Número del día de hoy si el viaje está en curso. */
  today?: number | null;
  /** El viaje ya terminó: todo el recorrido se pinta como hecho. */
  finished?: boolean;
  onSaveDay?: (data: DayEditData) => Promise<void>;
  onDeleteDay?: () => void;
  onSavePhoto?: (photoUrl: string | null) => Promise<void>;
}

export function TripDayCard({ day, dayIndex, allDays, expanded, onToggle, tripId, canEditDay = false, canEditHotels = false, startDate, today = null, finished = false, onSaveDay, onDeleteDay, onSavePhoto }: TripDayCardProps) {
  const hotel = day.hotels?.[0] ?? null;
  const activities: TripDayActivityItem[] = day.activities ?? [];
  const states = stopStates(activities, day.dayNumber, today, finished);
  const hotelNightLabel = getNightLabel(dayIndex, allDays);
  const dayDateStr = formatDayDate(startDate, day.dayNumber);
  const qc = useQueryClient();
  const { toast } = useToast();
  const removeActivity = useRemoveTripDayActivity();
  const [freeSheetOpen, setFreeSheetOpen] = useState(false);
  const [editActivity, setEditActivity] = useState<TripDayActivityItem | null>(null);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [openActivityIds, setOpenActivityIds] = useState<Set<number>>(new Set());
  const toggleActivity = (id: number) => {
    setOpenActivityIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const [dayEditOpen, setDayEditOpen] = useState(false);
  const [editCityFrom, setEditCityFrom] = useState(day.cityFrom ?? "");
  const [editCityTo, setEditCityTo] = useState(day.cityTo ?? "");
  const [editCityFromCountry, setEditCityFromCountry] = useState(day.cityFromCountry ?? "");
  const [editCityToCountry, setEditCityToCountry] = useState(day.cityToCountry ?? "");
  const isValidTransport = (v: string | null | undefined) => TRANSPORT_OPTIONS.some(o => o.value === v);
  const [editTransport, setEditTransport] = useState(isValidTransport(day.transport) ? (day.transport ?? "") : "");
  const [editDescription, setEditDescription] = useState(day.description ?? "");
  const [savingDay, setSavingDay] = useState(false);
  const dayEditFormRef = useRef<HTMLDivElement>(null);

  const openDayEdit = () => {
    setEditCityFrom(day.cityFrom ?? "");
    setEditCityTo(day.cityTo ?? "");
    setEditCityFromCountry(day.cityFromCountry ?? "");
    setEditCityToCountry(day.cityToCountry ?? "");
    setEditTransport(isValidTransport(day.transport) ? (day.transport ?? "") : "");
    setEditDescription(day.description ?? "");
    setDayEditOpen(true);
  };

  // The form renders after the day's full activity list, which can push it well off-screen on
  // mobile -- tapping the edit pencil near the photo otherwise looks like it does nothing.
  useEffect(() => {
    if (dayEditOpen) dayEditFormRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [dayEditOpen]);

  const handleSaveDay = async () => {
    if (!onSaveDay) return;
    setSavingDay(true);
    try {
      await onSaveDay({
        cityFrom: editCityFrom.trim() || null,
        cityTo: editCityTo.trim() || null,
        cityFromCountry: editCityFromCountry || null,
        cityToCountry: editCityToCountry || null,
        transport: editTransport || null,
        description: editDescription.trim() || null,
      });
      setDayEditOpen(false);
    } catch {
      toast({ variant: "destructive", title: "Error al guardar el día" });
    } finally {
      setSavingDay(false);
    }
  };

  const handleRemoveActivity = (linkId: number) => {
    if (!tripId) return;
    removeActivity.mutate(
      { tripId, dayId: day.id, linkId },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: [`/api/me/trips/${tripId}`] });
          toast({ title: "Actividad eliminada" });
        },
        onError: () => toast({ variant: "destructive", title: "Error al eliminar actividad" }),
      }
    );
  };

  if (!expanded) {
    const isToday = today === day.dayNumber;
    const isDone = finished || (today != null && day.dayNumber < today);
    return (
      <button onClick={onToggle} className="w-full flex items-center gap-3.5 min-h-[64px] px-4 py-3 rounded-[22px] bg-card text-left hover:bg-secondary transition-colors">
        <span
          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-[16px] font-medium"
          style={isDone || isToday
            ? { background: "var(--indigo)", color: "#fff" }
            : { background: "transparent", color: "var(--terra)", border: "2px dotted var(--terra)" }}
        >
          {isDone ? <Check className="w-5 h-5" aria-label="Día hecho" /> : day.dayNumber}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[17px] leading-[22px] font-medium">{dayTitle(day)}</span>
          <span className="block text-[15px] leading-5 first-letter:uppercase" style={{ color: "var(--text-sec)" }}>
            {[isToday ? "Hoy" : dayDateStr, activities.length > 0 && `${activities.length} ${activities.length === 1 ? "actividad" : "actividades"}`].filter(Boolean).join(" · ")}
          </span>
          {day.isTransitNight ? (
            <span className="block mt-1"><TransitNightBadge /></span>
          ) : hotel && (
            <span className="flex items-center gap-1.5 text-[15px] leading-5" style={{ color: "var(--text-sec)" }}>
              <Hotel className="w-4 h-4 shrink-0" /> <span className="truncate">{hotel.hotelName}</span>
            </span>
          )}
        </span>
        <ChevronRight className="w-5 h-5 shrink-0" style={{ color: "var(--text-sec)" }} />
      </button>
    );
  }

  const photoEditable = canEditDay && !!onSavePhoto;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-4">
        {(day.photoUrl || photoEditable) && (
          <DayPhotoZone
            photoUrl={day.photoUrl}
            editable={photoEditable}
            onSave={photoUrl => onSavePhoto!(photoUrl)}
            square={96}
            className="rounded-[18px] shrink-0"
          />
        )}
        <div className="flex-1 min-w-0">
          <p className="text-[15px] leading-5" style={{ color: "var(--text-sec)" }}>
            Día {day.dayNumber}{dayDateStr && ` · ${dayDateStr}`}
          </p>
          <h2 className="text-[22px] leading-[28px] font-medium">{dayTitle(day)}</h2>
          {day.description && <p className="text-[16px] leading-[23px] mt-1.5 whitespace-pre-line">{day.description}</p>}
        </div>
        {canEditDay && (
          <button onClick={openDayEdit} aria-label={`Editar el día ${day.dayNumber}`} className="w-11 h-11 shrink-0 rounded-full bg-secondary flex items-center justify-center">
            <Pencil className="w-[18px] h-[18px]" />
          </button>
        )}
      </div>

      {/* Inline day edit form */}
      {canEditDay && dayEditOpen && (
        <div ref={dayEditFormRef} className="rounded-[22px] bg-card overflow-hidden scroll-mt-4">
          <button
            onClick={() => setDayEditOpen(false)}
            className="w-full flex items-center justify-between px-5 min-h-12 text-[16px] font-medium"
            style={{ background: "var(--indigo-light)", color: "var(--indigo)" }}
          >
            <span>Editar información del día</span>
            <ChevronDown className="w-5 h-5" />
          </button>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[15px] font-medium">Ciudad origen</label>
                <input
                  className="w-full h-12 px-3 text-[16px] border border-input rounded-[14px] outline-none focus:ring-2 focus:ring-[var(--indigo)]"
                  placeholder="Madrid"
                  value={editCityFrom}
                  onChange={e => setEditCityFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[15px] font-medium">Ciudad destino</label>
                <input
                  className="w-full h-12 px-3 text-[16px] border border-input rounded-[14px] outline-none focus:ring-2 focus:ring-[var(--indigo)]"
                  placeholder="Tokio"
                  value={editCityTo}
                  onChange={e => setEditCityTo(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[15px] font-medium">País origen</label>
                <select
                  className="w-full h-12 px-3 text-[16px] border border-input rounded-[14px] outline-none focus:ring-2 focus:ring-[var(--indigo)] bg-white"
                  value={editCityFromCountry}
                  onChange={e => setEditCityFromCountry(e.target.value)}
                >
                  <option value="">— País —</option>
                  {COUNTRIES.map(c => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[15px] font-medium">País destino</label>
                <select
                  className="w-full h-12 px-3 text-[16px] border border-input rounded-[14px] outline-none focus:ring-2 focus:ring-[var(--indigo)] bg-white"
                  value={editCityToCountry}
                  onChange={e => setEditCityToCountry(e.target.value)}
                >
                  <option value="">— País —</option>
                  {COUNTRIES.map(c => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[15px] font-medium">Transporte</label>
              <select
                className="w-full h-12 px-3 text-[16px] border border-input rounded-[14px] outline-none focus:ring-2 focus:ring-[var(--indigo)] bg-white"
                value={editTransport}
                onChange={e => setEditTransport(e.target.value)}
              >
                <option value="">— Transporte —</option>
                {TRANSPORT_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[15px] font-medium">Descripción</label>
              <textarea
                className="w-full px-3 py-2.5 text-[16px] border border-input rounded-[14px] outline-none focus:ring-2 focus:ring-[var(--indigo)] resize-none"
                rows={2}
                placeholder="Notas sobre este día…"
                value={editDescription}
                onChange={e => setEditDescription(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={handleSaveDay}
                disabled={savingDay}
                className="inline-flex items-center gap-1.5 min-h-11 px-5 rounded-full text-[16px] font-medium disabled:opacity-50"
                style={{ background: "var(--terra)", color: "#fff" }}
              >
                {savingDay ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {savingDay ? "Guardando…" : "Guardar día"}
              </button>
              {onDeleteDay && (
                <button
                  onClick={onDeleteDay}
                  className="inline-flex items-center gap-1.5 min-h-11 px-5 rounded-full text-[16px] font-medium text-destructive hover:bg-secondary"
                >
                  <Trash2 className="w-4 h-4" />
                  Eliminar día
                </button>
              )}
              <button
                onClick={() => setDayEditOpen(false)}
                className="min-h-11 px-5 rounded-full text-[16px] text-muted-foreground hover:bg-muted/40"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recorrido: índigo continuo lo hecho, terracota punteado lo que viene, y la brújula en lo siguiente */}
      {activities.length > 0 && (
        <ol className="rounded-[22px] bg-card px-3 sm:px-5 py-2 list-none">
          {activities.map((activity, idx) => {
            const state = states[idx];
            const timeRange = formatTimeRange(activity.startTime, activity.endTime);
            const isFree = !activity.included;
            const transportOpt = getTransportOption(activity.transportMode);
            const canChange = activity.canEdit && tripId != null;
            const isOpen = openActivityIds.has(activity.id);
            const address = activity.addressOverride ?? activity.address;
            const hasDetail = !!(activity.description || activity.companyContact || address || activity.notes || (isFree && activity.costAmount != null));
            const isLast = idx === activities.length - 1;
            const lineDone = states[idx + 1] === "done" || states[idx + 1] === "next";
            const body = (
              <>
                <span className="block text-[15px] leading-5 tabular-nums" style={{ color: "var(--text-sec)" }}>
                  {timeRange || "Sin hora"}
                  {state === "next" && <span className="font-medium" style={{ color: "var(--terra)" }}> · Siguiente</span>}
                  {state === "done" && <span className="sr-only"> · Hecho</span>}
                </span>
                <span className="block text-[17px] leading-[23px] font-medium">{activity.activityName}</span>
                {isFree && (
                  <span className="block text-[15px] leading-5" style={{ color: "var(--text-sec)" }}>
                    {activity.isMine ? "Añadida por ti" : "Por libre, no incluida"}
                  </span>
                )}
              </>
            );

            return (
              <li key={activity.id} className="relative flex gap-3 sm:gap-4">
                <div className="relative w-9 shrink-0 flex justify-center" aria-hidden="true">
                  {!isLast && (
                    <span
                      className="absolute top-8 -bottom-3.5"
                      style={lineDone
                        ? { width: 4, borderRadius: 2, background: "var(--indigo)" }
                        : { width: 0, borderLeft: "4px dotted var(--terra)" }}
                    />
                  )}
                  <span className="relative mt-3.5 h-9 flex items-center">
                    {state === "next" ? (
                      <LugendoCompass size={36} variant="light" />
                    ) : state === "done" ? (
                      <span className="w-5 h-5 rounded-full" style={{ background: "var(--indigo)" }} />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-card" style={{ border: "3px solid var(--terra)" }} />
                    )}
                  </span>
                </div>

                <div className={cn("flex-1 min-w-0 py-3", !isLast && "border-b border-border")}>
                  {idx > 0 && transportOpt && (
                    <p className="text-[14px] leading-5 mb-1" style={{ color: "var(--text-sec)" }}>
                      <transportOpt.icon aria-hidden="true" className="inline w-4 h-4 align-[-3px]" /> {transportOpt.label}
                    </p>
                  )}
                  <div className="flex items-start gap-1">
                    {hasDetail ? (
                      <button onClick={() => toggleActivity(activity.id)} aria-expanded={isOpen} className="flex-1 min-w-0 flex items-center gap-2 text-left min-h-11">
                        <span className="flex-1 min-w-0">{body}</span>
                        <ChevronDown className={cn("w-5 h-5 shrink-0 transition-transform", isOpen && "rotate-180")} style={{ color: "var(--text-sec)" }} />
                      </button>
                    ) : (
                      <div className="flex-1 min-w-0 min-h-11">{body}</div>
                    )}
                    {canChange && (
                      <>
                        <button
                          onClick={() => { setEditActivity(activity); setEditSheetOpen(true); }}
                          aria-label={`Editar ${activity.activityName}`}
                          className="w-10 h-11 shrink-0 rounded-full flex items-center justify-center hover:bg-secondary"
                          style={{ color: "var(--text-sec)" }}
                        >
                          <Pencil className="w-[18px] h-[18px]" />
                        </button>
                        <button
                          onClick={() => handleRemoveActivity(activity.id)}
                          aria-label={`Eliminar ${activity.activityName}`}
                          className="w-10 h-11 shrink-0 rounded-full flex items-center justify-center hover:bg-secondary"
                          style={{ color: "var(--text-sec)" }}
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {isOpen && hasDetail && (
                    <div className="pt-2 pb-1 space-y-2.5 text-[16px] leading-[23px] animate-in fade-in duration-150">
                      {activity.description && <p>{activity.description}</p>}
                      <dl className="space-y-2">
                        {address && (
                          <div>
                            <dt className="text-[14px]" style={{ color: "var(--text-sec)" }}>Dirección</dt>
                            <dd className="m-0">{address}</dd>
                          </div>
                        )}
                        {isFree && activity.costAmount != null && (
                          <div>
                            <dt className="text-[14px]" style={{ color: "var(--text-sec)" }}>Coste</dt>
                            <dd className="m-0">{activity.costAmount.toFixed(2)} {activity.costCurrency ?? "EUR"} por persona</dd>
                          </div>
                        )}
                        {activity.companyContact && (
                          <div>
                            <dt className="text-[14px]" style={{ color: "var(--text-sec)" }}>Contacto</dt>
                            <dd className="m-0">{activity.companyContact}</dd>
                          </div>
                        )}
                      </dl>
                      {activity.notes && <p className="px-3.5 py-2.5 rounded-[14px]" style={{ background: "var(--soft)" }}>{activity.notes}</p>}
                      {address && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center min-h-11 font-medium text-primary"
                        >
                          Cómo llegar
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {activities.length === 0 && (
        <p className="rounded-[22px] bg-card px-5 py-6 text-center text-[16px]" style={{ color: "var(--text-sec)" }}>
          No hay actividades para este día.
        </p>
      )}

      {tripId && (
        <button onClick={() => setFreeSheetOpen(true)} className="w-full flex items-center justify-center gap-2 min-h-11 rounded-full bg-secondary text-[16px] font-medium">
          <Plus className="w-[18px] h-[18px]" /> Añadir actividad
        </button>
      )}

      {tripId && (
        <div className="rounded-[22px] bg-card p-4 sm:px-5">
          {hotelNightLabel && <div className="mb-2"><NightLabelBadge label={hotelNightLabel} /></div>}
          <DayHotelPanel
            entityType="trip"
            entityId={tripId}
            day={day}
            allDays={allDays}
            compact={true}
            readOnly={!canEditHotels}
            transitReadOnly={!canEditHotels}
            travelerTrip
            invalidateKey={`/api/me/trips/${tripId}`}
          />
        </div>
      )}

      {/* Free activity sheet (create) */}
      {tripId && (
        <FreeActivitySheet
          tripId={tripId}
          dayId={day.id}
          open={freeSheetOpen}
          onOpenChange={setFreeSheetOpen}
        />
      )}

      {/* Edit sheet for canEdit activities */}
      {tripId && editActivity && (
        <ActivityDetailSheet
          entityId={tripId}
          dayId={day.id}
          days={allDays.map(d => ({ id: d.id, dayNumber: d.dayNumber }))}
          activity={editActivity as unknown as DayActivity}
          open={editSheetOpen}
          onOpenChange={(open) => {
            setEditSheetOpen(open);
            if (!open) setEditActivity(null);
          }}
          queryKey={`/api/me/trips/${tripId}`}
        />
      )}
    </div>
  );
}
