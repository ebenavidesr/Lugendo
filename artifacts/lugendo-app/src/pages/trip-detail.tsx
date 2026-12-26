import { useState } from "react";
import { useParams } from "wouter";
import { FileUp, Hotel, UserPlus, Users } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  useGetTrip, useSendInvitations, useUpdateTrip,
  useGetTripTravelAdvisories,
} from "@workspace/api-client-react";
import type { TripDetailStatus, InvitationStatus } from "@workspace/api-client-react";
import { DocumentUpdateDialog } from "@/components/document-update-dialog";
import { DayListPanel } from "@/components/day-list-panel";
import { DayHotelPanel } from "@/components/day-hotel-panel";
import { AgencyTripDocuments } from "@/components/agency-trip-documents";
import { AgencyTripNotes } from "@/components/agency-trip-notes";
import { TripSafetyAdvisories } from "@/components/trip-safety-advisories";
import { AgencyTravelerTagsBadge } from "@/components/agency-traveler-tags-badge";
import { InlineField } from "@/components/inline-field";
import { FlightEditPanel } from "@/components/flight-edit-panel";
import type { FlightLeg } from "@/components/flight-edit-panel";
import { useQueryClient } from "@tanstack/react-query";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { EstadoBadge, type EstadoTone } from "@/components/estado-badge";
import {
  BoAvatar, BoBack, BoCard, BoColumns, BoEmpty, BoHeader, BoLink, BoLoading, BoPage, BoRowTitle, BoSegmented, BoTable, Occupancy, TRIP_STATUS_OPTIONS,
} from "@/components/back-office";
import { currentDayNumber, formatTripRange, isTripUnderway, parseTripDay, tripDayDate, tripLength } from "@/lib/trip-dates";

const INVITATION_STATUS: Record<InvitationStatus, { tone: EstadoTone; label: string }> = {
  pending:  { tone: "amber", label: "Invitación enviada" },
  accepted: { tone: "green", label: "Confirmado" },
  rejected: { tone: "red", label: "Rechazada" },
};

function fmtDay(date: string) {
  return parseTripDay(date).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
}

type Tab = "program" | "travelers" | "documents" | "notes" | "safety";
const TABS: { value: Tab; label: string }[] = [
  { value: "program", label: "Programa" },
  { value: "travelers", label: "Viajeros" },
  { value: "documents", label: "Documentos" },
  { value: "notes", label: "Notas" },
  { value: "safety", label: "Viaja Seguro" },
];

const emailLine = z.string().email("Formato de email inválido");

const inviteSchema = z.object({
  emails: z.string().min(1, "Introduce al menos un email"),
}).superRefine((val, ctx) => {
  const lines = val.emails.split(/[\n,]+/).map(e => e.trim()).filter(Boolean);
  if (lines.length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Introduce al menos un email", path: ["emails"] });
    return;
  }
  const invalid = lines.filter(e => emailLine.safeParse(e).success === false);
  if (invalid.length > 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Email${invalid.length > 1 ? "s" : ""} no válido${invalid.length > 1 ? "s" : ""}: ${invalid.join(", ")}`, path: ["emails"] });
  }
});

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

export default function TripDetail() {
  const params = useParams<{ id: string }>();
  const tripId = parseInt(params.id ?? "0");
  const [tab, setTab] = useState<Tab>("program");
  const [documentUpdateOpen, setDocumentUpdateOpen] = useState(false);
  const [hotelBulkOpen, setHotelBulkOpen] = useState(false);
  const { data: trip, isLoading } = useGetTrip(tripId);
  const { data: advisories, isLoading: isLoadingAdvisories } = useGetTripTravelAdvisories(tripId);

  const sendInv = useSendInvitations();
  const updateTrip = useUpdateTrip();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const canEditDocuments = user?.role === "admin" || user?.role === "manager" || user?.role === "agent" || user?.role === "advisor";

  const inviteForm = useForm<z.infer<typeof inviteSchema>>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { emails: "" },
  });

  const onInvite = (values: z.infer<typeof inviteSchema>) => {
    const emails = values.emails.split(/[\n,]+/).map(e => e.trim()).filter(Boolean);
    sendInv.mutate({ tripId, data: { invitees: emails.map(email => ({ email })) } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: [`/api/trips/${tripId}`] });
        toast({ title: `${emails.length} invitación${emails.length > 1 ? "es" : ""} enviada${emails.length > 1 ? "s" : ""}` });
        inviteForm.reset();
      },
      onError: () => toast({ variant: "destructive", title: "Error al enviar invitaciones" }),
    });
  };

  const onStatusChange = (status: TripDetailStatus) => {
    updateTrip.mutate({ tripId, data: { status } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: [`/api/trips/${tripId}`] });
        qc.invalidateQueries({ queryKey: ["/api/trips"] });
        toast({ title: "Estado actualizado" });
      },
      onError: () => toast({ variant: "destructive", title: "Error al actualizar estado" }),
    });
  };

  const saveField = async (patch: Record<string, unknown>) => {
    await updateTrip.mutateAsync({ tripId, data: patch as Parameters<typeof updateTrip.mutateAsync>[0]["data"] });
    await qc.invalidateQueries({ queryKey: [`/api/trips/${tripId}`] });
    await qc.invalidateQueries({ queryKey: ["/api/trips"] });
  };

  const handleSaveFlights = async (data: { outboundFlights: FlightLeg[]; returnFlights: FlightLeg[] }) => {
    await updateTrip.mutateAsync({
      tripId,
      data: {
        outboundFlights: data.outboundFlights.map(toApiLeg),
        returnFlights: data.returnFlights.map(toApiLeg),
      },
    });
    await qc.invalidateQueries({ queryKey: [`/api/trips/${tripId}`] });
    toast({ title: "Vuelos guardados" });
  };

  if (isLoading) return <BoPage><BoLoading label="Cargando el viaje" /></BoPage>;

  if (!trip) {
    return (
      <BoPage>
        <BoBack href="/trips">Viajes</BoBack>
        <BoEmpty title="Viaje no encontrado">Puede que se haya eliminado o que no tengas acceso.</BoEmpty>
      </BoPage>
    );
  }

  const accepted = trip.invitations?.filter(i => i.status === "accepted").length ?? 0;

  const outboundFlights: FlightLeg[] = trip.outboundFlights && trip.outboundFlights.length > 0
    ? trip.outboundFlights.map(fromApiLeg)
    : (trip.airline || trip.flightNumber)
      ? [fromApiLeg({ airline: trip.airline ?? "", flightNumber: trip.flightNumber ?? "", departureTime: trip.flightTime ?? "", reservationCode: trip.reservationCode ?? "" })]
      : [];

  const returnFlights: FlightLeg[] = trip.returnFlights && trip.returnFlights.length > 0
    ? trip.returnFlights.map(fromApiLeg)
    : [];

  const underway = isTripUnderway(trip);
  const freeSeats = trip.maxCapacity != null ? trip.maxCapacity - accepted : null;

  // "Invitar viajeros" lleva al formulario de su pestaña en vez de abrir otro encima.
  const goToInvite = () => {
    setTab("travelers");
    setTimeout(() => inviteForm.setFocus("emails"), 0);
  };

  return (
    <BoPage>
      <BoBack href="/trips">Viajes</BoBack>
      <BoHeader
        title={<InlineField value={trip.name} onSave={v => saveField({ name: v })} inputClassName="text-[20px]" />}
        sub={<>
          {formatTripRange(trip.startDate, trip.endDate)}
          {underway && ` · Día ${currentDayNumber(trip.startDate)} de ${tripLength(trip)}`}
          {trip.itineraryName && <> · {trip.itineraryId ? <BoLink href={`/itineraries/${trip.itineraryId}`}>{trip.itineraryName}</BoLink> : trip.itineraryName}</>}
        </>}
        actions={<>
          <Select value={trip.status} onValueChange={v => onStatusChange(v as TripDetailStatus)}>
            <SelectTrigger aria-label="Estado del viaje" className="h-10 w-auto min-w-[150px] rounded-full px-4 text-[15px]"><SelectValue /></SelectTrigger>
            <SelectContent>{TRIP_STATUS_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
          <Button type="button" variant="secondary" onClick={() => setDocumentUpdateOpen(true)}><FileUp /> Actualizar con un documento</Button>
          <Button type="button" onClick={goToInvite}><UserPlus /> Invitar viajeros</Button>
        </>}
      />

      {documentUpdateOpen && <DocumentUpdateDialog target={{ type: "trip", id: tripId }} notifiesTravelers={trip.agencyId != null} onClose={() => setDocumentUpdateOpen(false)} />}

      <BoSegmented label="Secciones del viaje" value={tab} onChange={setTab} options={TABS} />

      {tab === "program" && (
        <BoColumns aside={<>
          <BoCard title="Datos del viaje">
            <dl className="mt-2 [&>div]:flex [&>div]:items-center [&>div]:justify-between [&>div]:gap-3 [&>div]:min-h-11 [&>div]:border-t [&>div]:border-border [&_dt]:text-muted-foreground">
              <div><dt>Salida</dt><dd><InlineField type="date" value={trip.startDate} displayValue={fmtDay(trip.startDate)} onSave={v => v ? saveField({ startDate: v }) : Promise.resolve()} /></dd></div>
              <div><dt>Regreso</dt><dd><InlineField type="date" value={trip.endDate ?? ""} displayValue={trip.endDate ? fmtDay(trip.endDate) : undefined} emptyPlaceholder="Sin fecha" onSave={v => saveField({ endDate: v || null })} /></dd></div>
              <div><dt>Plazas</dt><dd><InlineField type="number" value={trip.maxCapacity != null ? String(trip.maxCapacity) : ""} emptyPlaceholder="Sin límite" inputClassName="w-24" onSave={v => saveField({ maxCapacity: v ? parseInt(v, 10) : null })} /></dd></div>
            </dl>
            <div className="pt-3 border-t border-border space-y-2">
              <Occupancy accepted={accepted} capacity={trip.maxCapacity} />
              <InlineField value={trip.description ?? ""} type="textarea" rows={4} emptyPlaceholder="Añadir descripción" className="w-full" onSave={v => saveField({ description: v || null })} />
            </div>
          </BoCard>
          <FlightEditPanel outboundFlights={outboundFlights} returnFlights={returnFlights} onSave={handleSaveFlights} emptyText="Sin vuelos añadidos" />
        </>}>
          <DayListPanel
            mode="trip" entityId={tripId} days={trip.days ?? []} startDate={trip.startDate}
            headerLabel="Programa" emptyMessage="Este viaje aún no tiene días. Añade el primero para empezar."
            extraHeaderActions={!!trip.days?.length && (
              <Button type="button" variant="ghost" className="px-3" aria-expanded={hotelBulkOpen} onClick={() => setHotelBulkOpen(o => !o)}>
                <Hotel /> {hotelBulkOpen ? "Ocultar hoteles" : "Todos los hoteles"}
              </Button>
            )}
            belowHeaderContent={hotelBulkOpen && !!trip.days?.length && (
              <div className="mt-3 p-3.5 rounded-[16px] space-y-2.5" style={{ background: "var(--soft)" }}>
                <h3 className="font-medium">Hotel de cada noche</h3>
                {trip.days.map(day => (
                  <div key={day.id} className="p-3.5 rounded-[14px] bg-card">
                    <p className="font-medium mb-1">
                      Día {day.dayNumber}
                      <span className="font-normal text-muted-foreground">
                        {` · ${tripDayDate(trip.startDate, day.dayNumber).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}`}
                        {(day.cityTo ?? day.cityFrom) && ` · ${day.cityTo ?? day.cityFrom}`}
                      </span>
                    </p>
                    <DayHotelPanel entityType="trip" entityId={tripId} day={day} allDays={trip.days} invalidateKey={`/api/trips/${tripId}`} compact />
                  </div>
                ))}
              </div>
            )}
          />
        </BoColumns>
      )}

      {tab === "travelers" && (
        <BoColumns aside={
          <BoCard title="Invitar viajeros">
            <Form {...inviteForm}>
              <form onSubmit={inviteForm.handleSubmit(onInvite)} className="mt-2 space-y-3">
                <FormField control={inviteForm.control} name="emails" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Emails</FormLabel>
                    <FormControl><Textarea placeholder={"ana@ejemplo.com\ncarlo@ejemplo.com"} rows={5} {...field} /></FormControl>
                    <p className="text-[14px] leading-[19px] text-muted-foreground">
                      Uno por línea o separados por comas.
                      {freeSeats != null && (freeSeats > 0 ? ` ${freeSeats === 1 ? "Queda 1 plaza" : `Quedan ${freeSeats} plazas`}.` : " No quedan plazas.")}
                    </p>
                    <FormMessage />
                  </FormItem>
                )} />
                <Button type="submit" className="w-full" disabled={sendInv.isPending}>{sendInv.isPending ? "Enviando…" : "Enviar invitaciones"}</Button>
              </form>
            </Form>
          </BoCard>
        }>
          {!trip.invitations?.length ? (
            <BoEmpty icon={Users} title="Aún no hay viajeros">Escribe sus emails y recibirán un enlace para unirse al viaje.</BoEmpty>
          ) : (
            <BoTable label="Viajeros invitados" minWidth={600} columns={["Viajero", "Estado", "Estilo de viaje"]}>
              {trip.invitations.map(inv => {
                const status = INVITATION_STATUS[inv.status] ?? INVITATION_STATUS.pending;
                return (
                  <tr key={inv.id}>
                    <th scope="row"><BoRowTitle title={inv.travelerName ?? inv.email} sub={inv.travelerName ? inv.email : undefined} media={<BoAvatar name={inv.travelerName ?? inv.email} />} /></th>
                    <td>
                      <EstadoBadge tone={status.tone} label={status.label} />
                      {inv.acceptedAt && <span className="block pt-1 whitespace-nowrap text-[14px] text-muted-foreground">{new Date(inv.acceptedAt).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}</span>}
                    </td>
                    <td>{inv.status === "accepted" && inv.travelerId ? <AgencyTravelerTagsBadge travelerId={inv.travelerId} /> : "—"}</td>
                  </tr>
                );
              })}
            </BoTable>
          )}
        </BoColumns>
      )}

      {tab === "documents" && <div className="max-w-[820px]"><AgencyTripDocuments tripId={tripId} readOnly={!canEditDocuments} /></div>}
      {tab === "notes" && <div className="max-w-[820px]"><AgencyTripNotes tripId={tripId} days={trip.days ?? []} readOnly={!canEditDocuments} /></div>}
      {tab === "safety" && <div className="max-w-[820px]"><TripSafetyAdvisories data={advisories} isLoading={isLoadingAdvisories} /></div>}
    </BoPage>
  );
}
