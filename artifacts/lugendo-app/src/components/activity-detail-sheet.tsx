import { useState, useEffect } from "react";
import { Clock, MapPin, Timer, StickyNote, Pencil, Building2, AlarmClock, Euro, Users, Check, ChevronsUpDown, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  useUpdateTripDayActivity, useUpdateItineraryDayActivity, useUpdateActivity,
  useListTripMembers, useAddActivityParticipant, useRemoveActivityParticipant,
  useAddActivityParticipants, getListTripMembersQueryKey,
} from "@workspace/api-client-react";
import type { DayActivity } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { categoryMeta } from "@/components/activity-meta";
import { TransportSelect } from "@/components/transport-select";
import { cn } from "@/lib/utils";

interface ActivityDetailSheetProps {
  entityType?: "trip" | "itinerary";
  entityId: number;
  dayId: number;
  days?: { id: number; dayNumber: number }[];
  activity: DayActivity | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queryKey: string;
}

function ReadOnlyField({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-[11px] font-medium mb-0.5" style={{ color: "var(--text-ter)" }}>{label}</p>
      <p className="text-[13px]" style={{ color: "var(--noche)" }}>{value}</p>
    </div>
  );
}

export function ActivityDetailSheet({
  entityType = "trip",
  entityId,
  dayId,
  days = [],
  activity,
  open,
  onOpenChange,
  queryKey,
}: ActivityDetailSheetProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const updateTripLink = useUpdateTripDayActivity();
  const updateItinLink = useUpdateItineraryDayActivity();
  const updateActivity = useUpdateActivity();
  const addParticipant = useAddActivityParticipant();
  const addParticipants = useAddActivityParticipants();
  const removeParticipant = useRemoveActivityParticipant();

  const isItinerary = entityType === "itinerary";

  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [notes, setNotes] = useState("");
  const [companyContact, setCompanyContact] = useState("");
  const [addressOverride, setAddressOverride] = useState("");
  const [included, setIncluded] = useState(true);
  const [transportMode, setTransportMode] = useState("");
  const [costAmount, setCostAmount] = useState("");
  const [participants, setParticipants] = useState<{ id: number; name: string }[]>([]);
  const [participantPickerOpen, setParticipantPickerOpen] = useState(false);
  const [sharedWithAll, setSharedWithAll] = useState(false);

  const [address, setAddress] = useState("");
  const [durationHours, setDurationHours] = useState("");
  const [selectedDayId, setSelectedDayId] = useState(dayId);
  const [name, setName] = useState("");

  useEffect(() => {
    if (open && activity) {
      setName(activity.activityName ?? "");
      setStartTime(activity.startTime ?? "");
      setEndTime(activity.endTime ?? "");
      setNotes(activity.notes ?? "");
      setCompanyContact(activity.companyContact ?? "");
      setAddressOverride(activity.addressOverride ?? "");
      setIncluded(activity.included !== false);
      setTransportMode((activity.transportMode as string) ?? "");
      setAddress(activity.address ?? "");
      setDurationHours(activity.durationHours != null ? String(activity.durationHours) : "");
      setSelectedDayId(dayId);
      setCostAmount(activity.costAmount != null ? String(activity.costAmount) : "");
      setParticipants(activity.participants ?? []);
      setSharedWithAll(activity.sharedWithAll ?? false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activity?.id]);

  const { user } = useAuth();
  const isPorLibre = !isItinerary && !included;
  const membersQuery = useListTripMembers(entityId, { query: { queryKey: getListTripMembersQueryKey(entityId), enabled: open && isPorLibre } });
  const availableMembers = (membersQuery.data?.members ?? []).filter(
    m => m.id !== user?.id && !participants.some(p => p.id === m.id),
  );

  if (!activity) return null;

  const meta = categoryMeta[activity.activityCategory ?? ""] ?? categoryMeta.other;
  const canEdit = activity.canEdit !== false;
  const isPending = updateTripLink.isPending || updateItinLink.isPending || updateActivity.isPending;
  const isAdHoc = activity.activityId == null;

  const invalidateActivities = () => qc.invalidateQueries({ queryKey: [queryKey] });

  const handleAddParticipant = (travelerId: number) => {
    addParticipant.mutate(
      { tripId: entityId, dayId, linkId: activity.id, data: { travelerId } },
      {
        onSuccess: (res) => { setParticipants(res.participants); invalidateActivities(); },
        onError: () => toast({ variant: "destructive", title: "No se pudo añadir el participante" }),
      },
    );
  };

  const handleAddAllParticipants = () => {
    addParticipants.mutate(
      { tripId: entityId, dayId, linkId: activity.id, data: { travelerIds: availableMembers.map(m => m.id), shareWithAll: true } },
      {
        onSuccess: (res) => {
          setParticipants(res.participants);
          setSharedWithAll(res.sharedWithAll ?? true);
          invalidateActivities();
        },
        onError: () => toast({ variant: "destructive", title: "No se pudo compartir con todos" }),
      },
    );
  };

  const handleRemoveParticipant = (travelerId: number) => {
    removeParticipant.mutate(
      { tripId: entityId, dayId, linkId: activity.id, travelerId },
      {
        onSuccess: (res) => { setParticipants(res.participants); invalidateActivities(); },
        onError: () => toast({ variant: "destructive", title: "No se pudo quitar el participante" }),
      },
    );
  };

  const handleSave = async () => {
    const catalogChanged = !isAdHoc && (
      name.trim() !== (activity.activityName ?? "") ||
      address !== (activity.address ?? "") ||
      durationHours !== (activity.durationHours != null ? String(activity.durationHours) : "")
    );

    try {
      if (catalogChanged && activity.activityId != null) {
        await new Promise<void>((resolve, reject) => {
          updateActivity.mutate(
            {
              activityId: activity.activityId!,
              data: {
                ...(name.trim() !== (activity.activityName ?? "") ? { name: name.trim() || undefined } : {}),
                ...(address !== (activity.address ?? "") ? { address: address || undefined } : {}),
                ...(durationHours !== (activity.durationHours != null ? String(activity.durationHours) : "")
                  ? { durationHours: durationHours ? parseFloat(durationHours) : undefined }
                  : {}),
              },
            },
            { onSuccess: () => resolve(), onError: reject }
          );
        });
        qc.invalidateQueries({ queryKey: ["/api/activities"] });
      }

      const dayChanged = selectedDayId !== dayId;
      let timeWarning: string | null | undefined;

      if (isItinerary) {
        await new Promise<void>((resolve, reject) => {
          updateItinLink.mutate(
            {
              itineraryId: entityId,
              dayId,
              linkId: activity.id,
              data: {
                ...(dayChanged ? { dayId: selectedDayId } : {}),
                startTime: startTime || null,
                notes: notes || null,
              },
            },
            { onSuccess: () => resolve(), onError: reject }
          );
        });
      } else {
        await new Promise<void>((resolve, reject) => {
          updateTripLink.mutate(
            {
              tripId: entityId,
              dayId,
              linkId: activity.id,
              data: {
                ...(dayChanged ? { dayId: selectedDayId } : {}),
                startTime: startTime || null,
                endTime: endTime || null,
                notes: notes || null,
                companyContact: companyContact || null,
                addressOverride: addressOverride || null,
                included,
                transportMode: (transportMode || null) as import("@workspace/api-client-react").DayActivityInput["transportMode"],
                ...(isAdHoc && name.trim() !== (activity.activityName ?? "") ? { activityTitle: name.trim() || undefined } : {}),
                ...(isPorLibre ? { costAmount: costAmount ? parseFloat(costAmount) : null } : {}),
              },
            },
            { onSuccess: (res) => { timeWarning = res.warning; resolve(); }, onError: reject }
          );
        });
      }

      qc.invalidateQueries({ queryKey: [queryKey] });
      if (dayChanged) {
        const entityPath = isItinerary ? "itineraries" : "trips";
        qc.invalidateQueries({ queryKey: [`/api/${entityPath}/${entityId}/days/${selectedDayId}/activities`] });
      }
      toast({ title: dayChanged ? "Actividad movida de día" : "Actividad actualizada" });
      if (timeWarning) toast({ title: "Aviso", description: timeWarning });
      onOpenChange(false);
    } catch {
      toast({ variant: "destructive", title: "Error al guardar" });
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-[420px] p-0 flex flex-col">
        <SheetHeader className="px-5 pt-5 pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{meta.emoji}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <SheetTitle className="text-[15px] font-semibold leading-tight truncate" style={{ color: "var(--noche)" }}>
                  {activity.activityName}
                </SheetTitle>
                {!activity.included && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                    style={{ background: "#F0F4F0", color: "#4A6A4A" }}>
                    Por libre
                  </span>
                )}
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-ter)" }}>
                {meta.label}
                {!canEdit && " · Solo lectura"}
                {isItinerary && canEdit && " · Itinerario"}
              </p>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {!canEdit ? (
            <div className="space-y-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider opacity-50" style={{ color: "var(--noche)" }}>
                Detalles de la actividad
              </p>
              <ReadOnlyField label="Hora de inicio" value={activity.startTime} />
              <ReadOnlyField label="Hora de fin" value={activity.endTime} />
              <ReadOnlyField label="Empresa / Contacto" value={activity.companyContact} />
              <ReadOnlyField label="Dirección" value={activity.addressOverride ?? activity.address} />
              <ReadOnlyField label="Notas" value={activity.notes} />
              {!activity.included && (
                <>
                  <div>
                    <p className="text-[11px] font-medium mb-0.5" style={{ color: "var(--text-ter)" }}>Tipo</p>
                    <p className="text-[13px]" style={{ color: "var(--noche)" }}>Por libre (no incluida)</p>
                  </div>
                  {activity.costAmount != null && (
                    <ReadOnlyField label="Coste por persona" value={`${activity.costAmount.toFixed(2)} ${activity.costCurrency ?? "EUR"}`} />
                  )}
                  <div>
                    <p className="text-[11px] font-medium mb-0.5" style={{ color: "var(--text-ter)" }}>Participantes</p>
                    <p className="text-[13px]" style={{ color: "var(--noche)" }}>
                      {participants.length > 0 ? participants.map(p => p.name).join(", ") : "Ninguno"}
                    </p>
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              {/* Catalog-level editable fields (only for catalog-linked activities) */}
              {!isAdHoc && (
                <div className="space-y-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider opacity-50" style={{ color: "var(--noche)" }}>
                    Datos generales de la actividad
                  </p>
                  <div>
                    <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                      <Pencil className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                      Nombre
                    </label>
                    <Input
                      placeholder="Nombre de la actividad"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="h-9 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                      <MapPin className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                      Dirección (catálogo)
                    </label>
                    <Input
                      placeholder="Calle, número, ciudad…"
                      value={address}
                      onChange={e => setAddress(e.target.value)}
                      className="h-9 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                      <Timer className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                      Duración (horas)
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.5"
                      placeholder="2"
                      value={durationHours}
                      onChange={e => setDurationHours(e.target.value)}
                      className="h-9 text-[13px] w-32"
                    />
                  </div>
                </div>
              )}

              {/* Per-link editable fields */}
              <div className="space-y-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider opacity-50" style={{ color: "var(--noche)" }}>
                  Detalles para este día
                </p>

                {isAdHoc && (
                  <div>
                    <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                      <Pencil className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                      Nombre
                    </label>
                    <Input
                      placeholder="Nombre de la actividad"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="h-9 text-[13px]"
                    />
                  </div>
                )}

                {days.length > 1 && (
                  <div>
                    <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                      Día
                    </label>
                    <Select value={String(selectedDayId)} onValueChange={v => setSelectedDayId(Number(v))}>
                      <SelectTrigger className="h-9 text-[13px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[...days].sort((a, b) => a.dayNumber - b.dayNumber).map(d => (
                          <SelectItem key={d.id} value={String(d.id)}>Día {d.dayNumber}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className={isItinerary ? "" : "grid grid-cols-1 sm:grid-cols-2 gap-3"}>
                  <div>
                    <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                      <Clock className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                      Hora de inicio
                    </label>
                    <Input
                      type="time"
                      value={startTime}
                      onChange={e => setStartTime(e.target.value)}
                      className="h-9 text-[13px]"
                    />
                  </div>
                  {!isItinerary && (
                    <div>
                      <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                        <AlarmClock className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                        Hora de fin
                      </label>
                      <Input
                        type="time"
                        value={endTime}
                        onChange={e => setEndTime(e.target.value)}
                        className="h-9 text-[13px]"
                      />
                    </div>
                  )}
                </div>

                {!isItinerary && (
                  <>
                    <div>
                      <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                        <Building2 className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                        Empresa / Contacto
                      </label>
                      <Input
                        placeholder="Nombre del tour, empresa, teléfono…"
                        value={companyContact}
                        onChange={e => setCompanyContact(e.target.value)}
                        className="h-9 text-[13px]"
                      />
                    </div>

                    <div>
                      <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                        <MapPin className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                        Dirección (para este día)
                      </label>
                      <Input
                        placeholder="Sobreescribe la dirección del catálogo…"
                        value={addressOverride}
                        onChange={e => setAddressOverride(e.target.value)}
                        className="h-9 text-[13px]"
                      />
                    </div>

                    <div>
                      <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                        Transporte para llegar
                      </label>
                      <TransportSelect
                        value={transportMode}
                        onChange={setTransportMode}
                        placeholder="Sin transporte definido"
                        className="h-9 text-[13px]"
                      />
                    </div>

                    <div>
                      <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                        Tipo de actividad
                      </label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setIncluded(true)}
                          className="flex-1 h-9 rounded-[8px] text-[12px] font-medium border transition-colors"
                          style={{
                            background: included ? "var(--indigo)" : "transparent",
                            color: included ? "var(--arena)" : "var(--noche)",
                            borderColor: included ? "var(--indigo)" : "var(--border)",
                          }}
                        >
                          Incluida
                        </button>
                        <button
                          onClick={() => setIncluded(false)}
                          className="flex-1 h-9 rounded-[8px] text-[12px] font-medium border transition-colors"
                          style={{
                            background: !included ? "#4A6A4A" : "transparent",
                            color: !included ? "#fff" : "var(--noche)",
                            borderColor: !included ? "#4A6A4A" : "var(--border)",
                          }}
                        >
                          Por libre
                        </button>
                      </div>
                    </div>

                    {isPorLibre && (
                      <div className="space-y-4 p-3 rounded-[8px]" style={{ background: "#F5F8F5", border: "1px solid #E0E8E0" }}>
                        <div>
                          <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                            <Euro className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                            Coste por persona (€)
                          </label>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={costAmount}
                            onChange={e => setCostAmount(e.target.value)}
                            className="h-9 text-[13px] w-32"
                          />
                        </div>

                        <div>
                          <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                            <Users className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                            Participantes
                          </label>
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {sharedWithAll && (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-medium pl-2 pr-2 py-1 rounded-full"
                                style={{ background: "var(--indigo-light)", color: "var(--indigo)" }}
                                title="Compartido con todos los viajeros del viaje, incluidos quienes se unan más adelante"
                              >
                                <Users className="w-3 h-3" />
                                Todos (futuros incl.)
                              </span>
                            )}
                            {participants.length === 0 && !sharedWithAll && (
                              <p className="text-[12px]" style={{ color: "var(--text-ter)" }}>Nadie más, de momento</p>
                            )}
                            {participants.map(p => (
                              <span key={p.id} className="inline-flex items-center gap-1 text-[11px] font-medium pl-2 pr-1 py-1 rounded-full"
                                style={{ background: "var(--indigo-light)", color: "var(--indigo)" }}>
                                {p.name}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveParticipant(p.id)}
                                  disabled={removeParticipant.isPending}
                                  className="rounded-full hover:bg-black/10 p-0.5"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                          <Popover open={participantPickerOpen} onOpenChange={setParticipantPickerOpen}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                role="combobox"
                                aria-expanded={participantPickerOpen}
                                className="w-full justify-between font-normal h-9 px-3 text-[13px] text-muted-foreground"
                              >
                                <span>Añadir participante…</span>
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[280px] p-0" align="start">
                              <Command>
                                <CommandList>
                                  <CommandEmpty>
                                    {membersQuery.isLoading ? "Cargando…" : "No hay más viajeros disponibles."}
                                  </CommandEmpty>
                                  {availableMembers.length > 0 && (
                                    <>
                                      <CommandGroup>
                                        <CommandItem
                                          value="__share_with_all__"
                                          onSelect={() => { handleAddAllParticipants(); setParticipantPickerOpen(false); }}
                                          className="font-medium"
                                        >
                                          <Users className="mr-2 h-3.5 w-3.5" style={{ color: "var(--terra)" }} />
                                          Compartir con todos ({availableMembers.length})
                                        </CommandItem>
                                      </CommandGroup>
                                      <CommandSeparator />
                                    </>
                                  )}
                                  <CommandGroup>
                                    {availableMembers.map(m => (
                                      <CommandItem
                                        key={m.id}
                                        value={m.name}
                                        onSelect={() => { handleAddParticipant(m.id); setParticipantPickerOpen(false); }}
                                      >
                                        <Check className={cn("mr-2 h-3.5 w-3.5 opacity-0")} />
                                        {m.name}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>
                    )}
                  </>
                )}

                <div>
                  <label className="text-[12px] font-medium flex items-center gap-1.5 mb-1.5" style={{ color: "var(--noche)" }}>
                    <StickyNote className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                    Notas del día
                  </label>
                  <Textarea
                    placeholder="Punto de encuentro, indicaciones especiales, código de reserva…"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    rows={4}
                    className="text-[13px] resize-none"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {canEdit && (
          <div className="px-5 py-4 border-t border-border/60 flex gap-2">
            <button
              onClick={handleSave}
              disabled={isPending}
              className="flex-1 h-9 rounded-[8px] text-[13px] font-medium disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
              style={{ background: "var(--indigo)", color: "var(--arena)" }}
            >
              <Pencil className="w-3.5 h-3.5" />
              {isPending ? "Guardando…" : "Guardar cambios"}
            </button>
            <button
              onClick={() => onOpenChange(false)}
              className="h-9 px-4 rounded-[8px] text-[13px] font-medium border border-border/60"
              style={{ color: "var(--noche)" }}
            >
              Cancelar
            </button>
          </div>
        )}
        {!canEdit && (
          <div className="px-5 py-4 border-t border-border/60">
            <button
              onClick={() => onOpenChange(false)}
              className="w-full h-9 rounded-[8px] text-[13px] font-medium border border-border/60"
              style={{ color: "var(--noche)" }}
            >
              Cerrar
            </button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
