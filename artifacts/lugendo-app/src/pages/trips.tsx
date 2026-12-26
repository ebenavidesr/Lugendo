import { useState } from "react";
import { useLocation } from "wouter";
import { Pencil, Plane, Plus, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  useListTrips, useUpdateTrip, useDeleteTrip, useListItineraries,
  useListAgencies, getListAgenciesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Trip, TripStatus } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { DeleteConfirmDialog } from "@/components/delete-confirm-dialog";
import { TripScene } from "@/components/trip-scene";
import {
  BoEmpty, BoError, BoHeader, BoLoading, BoPage, BoRowMenu, BoRowTitle, BoSegmented, BoTable, Occupancy, TRIP_STATUS_OPTIONS, TripStatusBadge,
} from "@/components/back-office";
import { formatTripRange } from "@/lib/trip-dates";
import {
  ItineraryTripFilterBar, EMPTY_ITINERARY_TRIP_FILTERS, hasActiveFilters,
  type ItineraryTripFilters,
} from "@/components/itinerary-trip-filter-bar";

type StatusGroup = "active" | "draft" | "past" | "all";
const STATUS_GROUPS: { value: StatusGroup; label: string; statuses: TripStatus[] | null }[] = [
  { value: "active", label: "Activos", statuses: ["active", "scheduled"] },
  { value: "draft", label: "Borradores", statuses: ["draft"] },
  { value: "past", label: "Pasados", statuses: ["finished", "cancelled"] },
  { value: "all", label: "Todos", statuses: null },
];

const editSchema = z.object({
  name: z.string().min(2, "Nombre requerido"),
  status: z.enum(["draft", "scheduled", "active", "finished", "cancelled"]),
  itineraryId: z.string().optional(),
  startDate: z.string().min(1, "Fecha de inicio requerida"),
  endDate: z.string().optional(),
  maxCapacity: z.string().optional(),
  airline: z.string().optional(),
  flightNumber: z.string().optional(),
  reservationCode: z.string().optional(),
});

function EditTripDialog({ trip, open, onClose }: { trip: Trip; open: boolean; onClose: () => void }) {
  const update = useUpdateTrip();
  const { data: itineraries } = useListItineraries();
  const qc = useQueryClient();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof editSchema>>({
    resolver: zodResolver(editSchema),
    values: {
      name: trip.name,
      status: trip.status,
      itineraryId: trip.itineraryId ? String(trip.itineraryId) : "none",
      startDate: trip.startDate.slice(0, 10),
      endDate: trip.endDate ? trip.endDate.slice(0, 10) : "",
      maxCapacity: trip.maxCapacity ? String(trip.maxCapacity) : "",
      airline: trip.airline ?? "",
      flightNumber: trip.flightNumber ?? "",
      reservationCode: trip.reservationCode ?? "",
    },
  });

  const onSubmit = (values: z.infer<typeof editSchema>) => {
    update.mutate({
      tripId: trip.id,
      data: {
        name: values.name,
        status: values.status,
        startDate: values.startDate,
        ...(values.endDate ? { endDate: values.endDate } : {}),
        ...(values.itineraryId && values.itineraryId !== "none" ? { itineraryId: parseInt(values.itineraryId) } : {}),
        ...(values.maxCapacity ? { maxCapacity: parseInt(values.maxCapacity) } : {}),
        ...(values.airline ? { airline: values.airline } : {}),
        ...(values.flightNumber ? { flightNumber: values.flightNumber } : {}),
        ...(values.reservationCode ? { reservationCode: values.reservationCode } : {}),
      },
    }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/trips"] });
        qc.invalidateQueries({ queryKey: [`/api/trips/${trip.id}`] });
        toast({ title: "Viaje actualizado" });
        onClose();
      },
      onError: () => toast({ variant: "destructive", title: "Error al actualizar el viaje" }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar viaje</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre del viaje</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="status" render={({ field }) => (
                <FormItem>
                  <FormLabel>Estado</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {TRIP_STATUS_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="maxCapacity" render={({ field }) => (
                <FormItem>
                  <FormLabel>Plazas</FormLabel>
                  <FormControl><Input type="number" placeholder="20" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="itineraryId" render={({ field }) => (
              <FormItem>
                <FormLabel>Itinerario</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger><SelectValue placeholder="Seleccionar itinerario" /></SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="none">Sin itinerario</SelectItem>
                    {itineraries?.map(it => (
                      <SelectItem key={it.id} value={String(it.id)}>{it.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="startDate" render={({ field }) => (
                <FormItem>
                  <FormLabel>Fecha de inicio</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="endDate" render={({ field }) => (
                <FormItem>
                  <FormLabel>Fecha de fin</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="airline" render={({ field }) => (
                <FormItem>
                  <FormLabel>Aerolínea</FormLabel>
                  <FormControl><Input placeholder="Iberia" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="flightNumber" render={({ field }) => (
                <FormItem>
                  <FormLabel>Nº vuelo</FormLabel>
                  <FormControl><Input placeholder="IB1234" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="reservationCode" render={({ field }) => (
              <FormItem>
                <FormLabel>Código reserva</FormLabel>
                <FormControl><Input placeholder="ABCDEF" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? "Guardando…" : "Guardar cambios"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export default function Trips() {
  const [, navigate] = useLocation();
  const [editTrip, setEditTrip] = useState<Trip | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [filters, setFilters] = useState<ItineraryTripFilters>(EMPTY_ITINERARY_TRIP_FILTERS);
  const [group, setGroup] = useState<StatusGroup>("all");
  const { data: trips, isLoading, isError, refetch } = useListTrips();
  const { data: itinerariesForFilter } = useListItineraries();
  const { data: agencies } = useListAgencies({ query: { queryKey: getListAgenciesQueryKey() } });
  const remove = useDeleteTrip();
  const update = useUpdateTrip();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const canDelete = user?.role === "admin" || user?.role === "manager" || user?.role === "advisor";

  // El viaje no guarda región directamente — se deriva del itinerario del que proviene.
  const regionByItineraryId = new Map((itinerariesForFilter ?? []).map(it => [it.id, it.region]));

  const statuses = STATUS_GROUPS.find(g => g.value === group)?.statuses;
  const query = filters.name.trim().toLowerCase();
  const visibleTrips = trips
    ?.filter(t => !statuses || statuses.includes(t.status))
    .filter(t => !query || t.name.toLowerCase().includes(query) || !!t.itineraryName?.toLowerCase().includes(query))
    .filter(t => !filters.agencyId || t.agencyId === Number(filters.agencyId))
    .filter(t => !filters.region || (t.itineraryId != null && regionByItineraryId.get(t.itineraryId) === filters.region));

  const handleDelete = () => {
    if (!deleteTarget) return;
    remove.mutate({ tripId: deleteTarget.id }, {
      onSuccess: (result) => {
        qc.invalidateQueries({ queryKey: ["/api/trips"] });
        toast({ title: result.cancelled ? "Viaje cancelado" : "Viaje eliminado" });
        setDeleteTarget(null);
      },
      onError: () => toast({ variant: "destructive", title: "Error al eliminar el viaje" }),
    });
  };

  const handleDeactivateTrip = () => {
    if (!deleteTarget) return;
    remove.mutate({ tripId: deleteTarget.id }, {
      onSuccess: (result) => {
        qc.invalidateQueries({ queryKey: ["/api/trips"] });
        toast({ title: result.cancelled ? "Viaje cancelado" : "Viaje eliminado" });
        setDeleteTarget(null);
      },
      onError: () => toast({ variant: "destructive", title: "Error al cancelar el viaje" }),
    });
  };

  const isAdmin = user?.role === "admin";

  return (
    <BoPage>
      <BoHeader title="Viajes" actions={<Button className="hidden lg:inline-flex" onClick={() => navigate("/trips/new")}><Plus /> Nuevo viaje</Button>} />

      {!!trips?.length && (
        <ItineraryTripFilterBar filters={filters} onChange={setFilters} agencies={agencies ?? []} searchLabel="Buscar por viaje o itinerario">
          <BoSegmented label="Estado de los viajes" value={group} onChange={setGroup} options={STATUS_GROUPS} />
        </ItineraryTripFilterBar>
      )}

      {isLoading ? <BoLoading label="Cargando viajes" /> : isError ? <BoError onRetry={() => refetch()} /> : !trips?.length ? (
        <BoEmpty icon={Plane} title="Aún no hay viajes" action={<Button onClick={() => navigate("/trips/new")}>Crear el primer viaje</Button>}>
          Crea uno desde un itinerario, desde un archivo o empezando de cero.
        </BoEmpty>
      ) : !visibleTrips?.length ? (
        <BoEmpty title="Ningún viaje coincide" action={
          <Button variant="secondary" onClick={() => { setFilters(EMPTY_ITINERARY_TRIP_FILTERS); setGroup("all"); }}>Ver todos los viajes</Button>
        }>
          {hasActiveFilters(filters) ? "Prueba con otro nombre o quita algún filtro." : "No hay viajes en este estado."}
        </BoEmpty>
      ) : (
        <>
          <BoTable label="Viajes" minWidth={isAdmin ? 940 : 800} columns={["Viaje", "Fechas", "Estado", "Ocupación", ...(isAdmin ? ["Agencia"] : []), "Creado por", ""]}>
            {visibleTrips.map((trip: Trip) => (
              <tr key={trip.id}>
                <th scope="row" className="min-w-[230px]">
                  <BoRowTitle
                    href={`/trips/${trip.id}`} title={trip.name}
                    sub={trip.ownerId && !trip.agencyId ? "Viaje personal" : trip.itineraryName && trip.itineraryName !== trip.name ? trip.itineraryName : undefined}
                    media={<span className="w-[52px] h-[42px] shrink-0 rounded-[12px] overflow-hidden"><TripScene seed={trip.id} /></span>}
                  />
                </th>
                <td className="whitespace-nowrap">{formatTripRange(trip.startDate, trip.endDate)}</td>
                <td><TripStatusBadge status={trip.status} /></td>
                <td><Occupancy accepted={trip.acceptedCount ?? 0} capacity={trip.maxCapacity} /></td>
                {isAdmin && <td>{trip.agencyName ?? "—"}</td>}
                <td>{trip.createdByName ?? "—"}</td>
                <td className="text-right">
                  <BoRowMenu name={trip.name} items={[
                    { label: "Editar datos", icon: Pencil, onSelect: () => setEditTrip(trip) },
                    ...(canDelete ? [{ label: "Cancelar o eliminar", icon: Trash2, destructive: true, onSelect: () => setDeleteTarget({ id: trip.id, name: trip.name }) }] : []),
                  ]} />
                </td>
              </tr>
            ))}
          </BoTable>
          <p className="text-[14px] text-muted-foreground">{visibleTrips.length === 1 ? "1 viaje" : `${visibleTrips.length} viajes`}</p>
        </>
      )}

      {editTrip && (
        <EditTripDialog trip={editTrip} open={!!editTrip} onClose={() => setEditTrip(null)} />
      )}

      {deleteTarget && (
        <DeleteConfirmDialog
          entityType="trip"
          entityId={deleteTarget.id}
          entityName={deleteTarget.name}
          onClose={() => setDeleteTarget(null)}
          onDelete={handleDelete}
          onDeactivate={handleDeactivateTrip}
          isPendingDelete={remove.isPending}
          isPendingDeactivate={update.isPending}
        />
      )}
    </BoPage>
  );
}
