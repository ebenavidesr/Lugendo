import { useState } from "react";
import { useLocation } from "wouter";
import { BarChart3, Map, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  useListItineraries, useCreateItinerary, useUpdateItinerary,
  useDeleteItinerary, useListAgencies, getListAgenciesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Itinerary } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { getApiErrorMessage } from "@/lib/utils";
import { EstadoBadge } from "@/components/estado-badge";
import { TripScene } from "@/components/trip-scene";
import { BoEmpty, BoError, BoHeader, BoLoading, BoPage, BoRowMenu, BoRowTitle, BoSegmented, BoTable, fmtEur } from "@/components/back-office";
import {
  ItineraryTripFilterBar, EMPTY_ITINERARY_TRIP_FILTERS, REGIONS, hasActiveFilters,
  type ItineraryTripFilters,
} from "@/components/itinerary-trip-filter-bar";

const DIFFICULTY_LABELS: Record<string, string> = { easy: "Fácil", moderate: "Moderado", demanding: "Exigente" };

const schema = z.object({
  name: z.string().min(2, "Nombre requerido"),
  numDays: z.string().min(1, "Días requerido"),
  countries: z.string().optional(),
  region: z.enum(REGIONS).optional(),
  difficulty: z.enum(["easy", "moderate", "demanding"]).optional(),
  description: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

function ItineraryForm({
  title,
  defaultValues,
  onSubmit,
  isPending,
  onCancel,
}: {
  title: string;
  defaultValues: FormValues;
  onSubmit: (v: FormValues) => void;
  isPending: boolean;
  onCancel: () => void;
}) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: defaultValues,
  });

  return (
    <Dialog open onOpenChange={v => !v && onCancel()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre</FormLabel>
                <FormControl><Input placeholder="Marruecos Imperial — 8 días" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="numDays" render={({ field }) => (
                <FormItem>
                  <FormLabel>Número de días</FormLabel>
                  <FormControl><Input type="number" placeholder="8" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="difficulty" render={({ field }) => (
                <FormItem>
                  <FormLabel>Dificultad</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="easy">Fácil</SelectItem>
                      <SelectItem value="moderate">Moderado</SelectItem>
                      <SelectItem value="demanding">Exigente</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="countries" render={({ field }) => (
              <FormItem>
                <FormLabel>Países (separados por coma)</FormLabel>
                <FormControl><Input placeholder="Marruecos, España" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <FormField control={form.control} name="region" render={({ field }) => (
              <FormItem>
                <FormLabel>Región (opcional)</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {REGIONS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />

            <FormField control={form.control} name="description" render={({ field }) => (
              <FormItem>
                <FormLabel>Descripción (opcional)</FormLabel>
                <FormControl>
                  <Textarea placeholder="Un viaje por las ciudades imperiales de Marruecos…" rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Guardando…" : "Guardar itinerario"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

type ItineraryGroup = "active" | "published" | "unpublished" | "inactive";
const GROUPS: { value: ItineraryGroup; label: string }[] = [
  { value: "active", label: "Activos" },
  { value: "published", label: "En Explorar" },
  { value: "unpublished", label: "Sin publicar" },
  { value: "inactive", label: "Inactivos" },
];

function inGroup(it: Itinerary, group: ItineraryGroup): boolean {
  if (group === "inactive") return it.active === false;
  if (it.active === false) return false;
  if (group === "active") return true;
  return (it.publishedInSearch ?? true) === (group === "published");
}

export default function Itineraries() {
  const [, navigate] = useLocation();
  const [editItinerary, setEditItinerary] = useState<Itinerary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [group, setGroup] = useState<ItineraryGroup>("active");
  const [filters, setFilters] = useState<ItineraryTripFilters>(EMPTY_ITINERARY_TRIP_FILTERS);
  const { data: itineraries, isLoading, isError, refetch } = useListItineraries();
  const { data: agencies } = useListAgencies({ query: { queryKey: getListAgenciesQueryKey() } });
  const update = useUpdateItinerary();
  const deleteIt = useDeleteItinerary();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const canManage = user?.role === "admin" || user?.role === "manager" || user?.role === "agent" || user?.role === "advisor";
  const isAdmin = user?.role === "admin";

  const query = filters.name.trim().toLowerCase();
  const visibleItineraries = itineraries?.filter(it => inGroup(it, group))
    .filter(it => !query || it.name.toLowerCase().includes(query) || !!it.countries?.some(c => c.toLowerCase().includes(query)))
    .filter(it => !filters.agencyId || it.agencyId === Number(filters.agencyId))
    .filter(it => !filters.region || it.region === filters.region);

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteIt.mutate({ itineraryId: deleteTarget.id }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/itineraries"] });
        toast({ title: "Itinerario eliminado" });
        setDeleteTarget(null);
      },
      onError: (err) => toast({ variant: "destructive", title: getApiErrorMessage(err, "Error al eliminar el itinerario") }),
    });
  };

  const handleToggleActive = (it: Itinerary) => {
    update.mutate({ itineraryId: it.id, data: { active: !it.active } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/itineraries"] });
        toast({ title: it.active ? "Itinerario marcado como inactivo" : "Itinerario marcado como activo" });
      },
      onError: () => toast({ variant: "destructive", title: "Error al cambiar el estado" }),
    });
  };

  const handleEdit = (values: FormValues) => {
    if (!editItinerary) return;
    const countries = values.countries?.trim()
      ? values.countries.split(",").map(s => s.trim()).filter(Boolean)
      : [];
    update.mutate({
      itineraryId: editItinerary.id,
      data: {
        name: values.name,
        numDays: parseInt(values.numDays),
        countries,
        ...(values.region ? { region: values.region } : {}),
        ...(values.difficulty ? { difficulty: values.difficulty } : {}),
        ...(values.description ? { description: values.description } : {}),
      },
    }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/itineraries"] });
        qc.invalidateQueries({ queryKey: [`/api/itineraries/${editItinerary.id}`] });
        toast({ title: "Itinerario actualizado" });
        setEditItinerary(null);
      },
      onError: () => toast({ variant: "destructive", title: "Error al actualizar el itinerario" }),
    });
  };

  return (
    <BoPage>
      <BoHeader title="Itinerarios" sub="Rutas que reutilizas en varios viajes"
        actions={<Button onClick={() => navigate("/itineraries/new")}><Plus /> Nuevo itinerario</Button>} />

      {!!itineraries?.length && (
        <ItineraryTripFilterBar filters={filters} onChange={setFilters} agencies={agencies ?? []} searchLabel="Buscar por nombre o país">
          <BoSegmented label="Itinerarios que se muestran" value={group} onChange={setGroup} options={GROUPS} />
        </ItineraryTripFilterBar>
      )}

      {isLoading ? <BoLoading label="Cargando itinerarios" /> : isError ? <BoError onRetry={() => refetch()} /> : !itineraries?.length ? (
        <BoEmpty icon={Map} title="Aún no hay itinerarios" action={<Button onClick={() => navigate("/itineraries/new")}>Crear el primero</Button>}>
          Un itinerario guarda los días, hoteles y actividades para crear viajes sin repetir trabajo.
        </BoEmpty>
      ) : !visibleItineraries?.length ? (
        <BoEmpty title={hasActiveFilters(filters) ? "Ningún itinerario coincide" : "No hay itinerarios aquí"} action={
          <Button variant="secondary" onClick={() => { setFilters(EMPTY_ITINERARY_TRIP_FILTERS); setGroup("active"); }}>Ver los activos</Button>
        }>
          {hasActiveFilters(filters) && "Prueba con otro nombre o país, o quita algún filtro."}
        </BoEmpty>
      ) : (
        <BoTable label="Itinerarios" minWidth={isAdmin ? 940 : 780} columns={["Itinerario", "Días", "Precio desde", "En Explorar", "Viajes", ...(isAdmin ? ["Agencia"] : []), "Creado por", ""]}>
          {visibleItineraries.map((it: Itinerary) => {
            const tripCount = it.tripCount ?? 0;
            const inactive = it.active === false;
            return (
              <tr key={it.id}>
                <th scope="row" className="min-w-[230px]">
                  <BoRowTitle
                    href={`/itineraries/${it.id}`} title={it.name}
                    sub={[it.countries?.join(", ") || it.region, it.difficulty && DIFFICULTY_LABELS[it.difficulty]].filter(Boolean).join(" · ") || undefined}
                    media={<span className="w-[52px] h-[42px] shrink-0 rounded-[12px] overflow-hidden"><TripScene seed={it.id} /></span>}
                  />
                </th>
                <td>{it.numDays}</td>
                <td className="whitespace-nowrap">{it.priceFrom != null ? fmtEur(it.priceFrom) : "A consultar"}</td>
                <td>{inactive ? <EstadoBadge tone="duna" label="Inactivo" /> : it.publishedInSearch ?? true
                  ? <EstadoBadge tone="green" label="Publicado" /> : <EstadoBadge tone="duna" label="Sin publicar" />}</td>
                <td>{tripCount || "Ninguno"}</td>
                {isAdmin && <td>{it.agencyName ?? "—"}</td>}
                <td>{it.createdByName ?? "—"}</td>
                <td className="text-right">
                  <BoRowMenu name={it.name} items={[
                    { label: "Editar datos", icon: Pencil, onSelect: () => setEditItinerary(it) },
                    ...(canManage ? [
                      { label: "Resultados", icon: BarChart3, href: `/itineraries/${it.id}/stats` },
                      { label: inactive ? "Activar" : "Desactivar", icon: Power, onSelect: () => handleToggleActive(it) },
                      { label: "Eliminar", icon: Trash2, destructive: true, disabled: tripCount > 0,
                        hint: tripCount > 0 ? `Tiene ${tripCount === 1 ? "1 viaje vinculado" : `${tripCount} viajes vinculados`}` : undefined,
                        onSelect: () => setDeleteTarget({ id: it.id, name: it.name }) },
                    ] : []),
                  ]} />
                </td>
              </tr>
            );
          })}
        </BoTable>
      )}

      {editItinerary && (
        <ItineraryForm
          title={`Editar: ${editItinerary.name}`}
          defaultValues={{
            name: editItinerary.name,
            numDays: String(editItinerary.numDays),
            countries: editItinerary.countries?.join(", ") ?? "",
            region: editItinerary.region ?? undefined,
            difficulty: editItinerary.difficulty ?? undefined,
            description: editItinerary.description ?? "",
          }}
          onSubmit={handleEdit}
          isPending={update.isPending}
          onCancel={() => setEditItinerary(null)}
        />
      )}

      {deleteTarget && (
        <Dialog open onOpenChange={v => !v && setDeleteTarget(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base">Borrar itinerario</DialogTitle>
            </DialogHeader>
            <p className="text-[15px] text-muted-foreground">
              ¿Seguro que quieres borrar{" "}
              <strong className="font-medium">"{deleteTarget.name}"</strong>?{" "}
              Esta acción no se puede deshacer.
            </p>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}
                disabled={deleteIt.isPending}>
                Cancelar
              </Button>
              <Button type="button" disabled={deleteIt.isPending}
                onClick={handleDelete} style={{ background: "var(--red)", color: "white" }}>
                <Trash2 className="w-4 h-4" />
                {deleteIt.isPending ? "Eliminando…" : "Borrar itinerario"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </BoPage>
  );
}
