import { useState, useEffect } from "react";
import { Bed, Plus, Power, Star, Pencil, Search, Globe, Trash2, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useListHotels, useCreateHotel, useUpdateHotel } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Hotel } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useAutoDescription } from "@/hooks/use-auto-description";
import { DeleteConfirmDialog } from "@/components/delete-confirm-dialog";
import { CountrySelect } from "@/components/country-select";
import { EstadoBadge } from "@/components/estado-badge";
import { BoEmpty, BoError, BoHeader, BoLoading, BoPage, BoRowMenu, BoRowTitle, BoSearch, BoTable } from "@/components/back-office";

const schema = z.object({
  name: z.string().min(2, "Nombre requerido"),
  city: z.string().min(1, "Ciudad requerida"),
  country: z.string().min(1, "País requerido"),
  address: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  stars: z.string().optional(),
  description: z.string().optional(),
  active: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

type LookupResult = { name: string; city: string; country: string; address: string; phone: string; website: string };

function HotelForm({
  title,
  defaultValues,
  onSubmit,
  isPending,
  onCancel,
  isNew = false,
}: {
  title: string;
  defaultValues: FormValues;
  onSubmit: (v: FormValues) => void;
  isPending: boolean;
  onCancel: () => void;
  isNew?: boolean;
}) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: defaultValues,
  });
  const { toast } = useToast();
  const { isLoading: descLoading, trigger: triggerDesc } = useAutoDescription("hotel");

  const name = form.watch("name");
  const city = form.watch("city");
  const country = form.watch("country");

  useEffect(() => {
    if (name && city && country) {
      triggerDesc(`${name} ${city} ${country}`, form.getValues("description") ?? "", desc => form.setValue("description", desc, { shouldDirty: true }));
    }
  }, [name, city, country]);

  const [lookupQ, setLookupQ] = useState("");
  const [lookupResults, setLookupResults] = useState<LookupResult[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupDone, setLookupDone] = useState(false);

  const handleLookup = async () => {
    if (!lookupQ.trim()) return;
    setLookupLoading(true);
    setLookupDone(false);
    setLookupResults([]);
    try {
      const res = await fetch(`/api/hotels/lookup?q=${encodeURIComponent(lookupQ)}`, { credentials: "include" });
      if (res.ok) {
        const data: LookupResult[] = await res.json();
        setLookupResults(data);
        if (data.length === 0) toast({ title: "Sin resultados", description: "Prueba con otro nombre o ciudad." });
      } else {
        toast({ variant: "destructive", title: "Error al buscar" });
      }
    } catch {
      toast({ variant: "destructive", title: "Error de conexión" });
    } finally {
      setLookupLoading(false);
      setLookupDone(true);
    }
  };

  const applyResult = (r: LookupResult) => {
    form.reset({
      name: r.name,
      city: r.city,
      country: r.country,
      address: r.address || "",
      phone: r.phone || "",
      website: r.website || "",
      stars: form.getValues("stars"),
    });
    setLookupResults([]);
    setLookupQ("");
    setLookupDone(false);
  };

  return (
    <Dialog open onOpenChange={v => !v && onCancel()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">

            {/* ── Web search (creation only) ─────────────────────────────── */}
            {isNew && (
              <div className="rounded-[16px] p-3.5 space-y-2.5" style={{ background: "var(--indigo-light)" }}>
                <div className="flex items-center gap-1.5 text-[15px] font-medium" style={{ color: "var(--indigo)" }}>
                  <Globe className="w-4 h-4" /> Buscar en internet
                </div>
                <div className="flex gap-2">
                  <Input
                    placeholder="Ej: Hotel Arts Barcelona…"
                    value={lookupQ}
                    onChange={e => setLookupQ(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && (e.preventDefault(), handleLookup())}
                    className="bg-card"
                    aria-label="Buscar en internet"
                  />
                  <Button
                    type="button"
                    className="shrink-0"
                    style={{ background: "var(--indigo)", color: "white" }}
                    disabled={lookupLoading || !lookupQ.trim()}
                    onClick={handleLookup}
                  >
                    <Search />
                    {lookupLoading ? "Buscando…" : "Buscar"}
                  </Button>
                </div>

                {lookupResults.length > 0 && (
                  <div className="space-y-0.5 rounded-[18px] overflow-hidden bg-card">
                    <p className="text-[15px] text-muted-foreground px-3 pt-2 pb-1">
                      Elige un resultado para rellenar el formulario
                    </p>
                    {lookupResults.map((r, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => applyResult(r)}
                        className="w-full text-left px-3 py-2 hover:bg-[var(--arena)] transition-colors flex items-start justify-between gap-3 border-t border-border/40 first:border-t-0"
                      >
                        <div>
                          <p className="text-[15px] font-medium">{r.name}</p>
                          {r.address && <p className="text-[14px] text-muted-foreground truncate max-w-[280px]">{r.address}</p>}
                        </div>
                        <span className="text-[14px] text-muted-foreground shrink-0 mt-0.5">{r.city}{r.country ? `, ${r.country}` : ""}</span>
                      </button>
                    ))}
                  </div>
                )}

                {lookupDone && lookupResults.length === 0 && (
                  <p className="text-[14px] text-muted-foreground text-center py-1">
                    Sin resultados — rellena el formulario manualmente
                  </p>
                )}
              </div>
            )}

            {/* ── Manual form ───────────────────────────────────────────── */}
            {isNew && (
              <div className="flex items-center gap-2">
                <div className="flex-1 h-px bg-border" />
                <span className="text-[14px] text-muted-foreground">o introduce los datos manualmente</span>
                <div className="flex-1 h-px bg-border" />
              </div>
            )}

            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre del hotel</FormLabel>
                <FormControl><Input placeholder="Riad Palais Amani" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="city" render={({ field }) => (
                <FormItem>
                  <FormLabel>Ciudad</FormLabel>
                  <FormControl><Input placeholder="Marrakech" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="country" render={({ field }) => (
                <FormItem>
                  <FormLabel>País</FormLabel>
                  <FormControl>
                    <CountrySelect value={field.value} onChange={field.onChange} placeholder="Seleccionar país…" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="address" render={({ field }) => (
              <FormItem>
                <FormLabel>Dirección (opcional)</FormLabel>
                <FormControl><Input placeholder="Derb Tizougarine, Medina" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="stars" render={({ field }) => (
                <FormItem>
                  <FormLabel>Estrellas</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {[1, 2, 3, 4, 5].map(n => (
                        <SelectItem key={n} value={String(n)}>{n} ★</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="description" render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel>Descripción (opcional)</FormLabel>
                  {descLoading && (
                    <span className="flex items-center gap-1 text-[14px]" style={{ color: "var(--indigo)" }}>
                      <Loader2 className="w-4 h-4 animate-spin" /> Generando…
                    </span>
                  )}
                </div>
                <FormControl>
                  <Textarea placeholder="Hotel de lujo en el corazón de la medina…" rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="phone" render={({ field }) => (
                <FormItem>
                  <FormLabel>Teléfono</FormLabel>
                  <FormControl><Input placeholder="+212 524 000000" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="website" render={({ field }) => (
                <FormItem>
                  <FormLabel>Web</FormLabel>
                  <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            {!isNew && (
              <FormField control={form.control} name="active" render={({ field }) => (
                <FormItem>
                  <FormLabel>Estado</FormLabel>
                  <div className="flex items-center gap-3 min-h-10">
                    <FormControl><Switch checked={!!field.value} onCheckedChange={field.onChange} /></FormControl>
                    <span className="text-[14px] text-muted-foreground">Inactivo no aparece al asignar hoteles, pero sigue en los viajes que ya lo usan</span>
                  </div>
                </FormItem>
              )} />
            )}

            <DialogFooter className="pt-2">
              <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Guardando…" : "Guardar hotel"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export default function Hotels() {
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editHotel, setEditHotel] = useState<Hotel | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const { data: hotels, isLoading, isError, refetch } = useListHotels();
  const create = useCreateHotel();
  const update = useUpdateHotel();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const canDelete = user?.role === "admin" || user?.role === "advisor";

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/hotels/${deleteTarget.id}`, { method: "DELETE", credentials: "include" });
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["/api/hotels"] });
        toast({ title: "Hotel eliminado" });
        setDeleteTarget(null);
      } else {
        toast({ variant: "destructive", title: "Error al eliminar el hotel" });
      }
    } catch {
      toast({ variant: "destructive", title: "Error de conexión" });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeactivateHotel = () => {
    if (!deleteTarget) return;
    update.mutate({ hotelId: deleteTarget.id, data: { active: false } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/hotels"] });
        toast({ title: "Hotel desactivado" });
        setDeleteTarget(null);
      },
      onError: () => toast({ variant: "destructive", title: "Error al desactivar" }),
    });
  };

  const handleCreate = (values: FormValues) => {
    create.mutate({
      data: {
        name: values.name,
        city: values.city,
        country: values.country,
        ...(values.address ? { address: values.address } : {}),
        ...(values.phone ? { phone: values.phone } : {}),
        ...(values.website ? { website: values.website } : {}),
        ...(values.stars ? { stars: parseInt(values.stars) } : {}),
        ...(values.description ? { description: values.description } : {}),
      },
    }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/hotels"] });
        toast({ title: "Hotel creado" });
        setCreateOpen(false);
      },
      onError: () => toast({ variant: "destructive", title: "Error al crear el hotel" }),
    });
  };

  const handleEdit = (values: FormValues) => {
    if (!editHotel) return;
    update.mutate({
      hotelId: editHotel.id,
      data: {
        name: values.name,
        city: values.city,
        country: values.country,
        ...(values.address ? { address: values.address } : {}),
        ...(values.phone ? { phone: values.phone } : {}),
        ...(values.website ? { website: values.website } : {}),
        ...(values.stars ? { stars: parseInt(values.stars) } : {}),
        description: values.description ?? "",
        ...(values.active !== undefined ? { active: values.active } : {}),
      },
    }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/hotels"] });
        toast({ title: "Hotel actualizado" });
        setEditHotel(null);
      },
      onError: () => toast({ variant: "destructive", title: "Error al actualizar el hotel" }),
    });
  };

  const toggleActive = (h: Hotel) => update.mutate(
    { hotelId: h.id, data: { active: !h.active } },
    {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/hotels"] });
        toast({ title: h.active ? "Hotel desactivado" : "Hotel activado" });
      },
      onError: () => toast({ variant: "destructive", title: "Error al cambiar estado" }),
    }
  );

  const q = query.trim().toLowerCase();
  const visible = (hotels ?? []).filter(h => !q || [h.name, h.city, h.country].some(v => v.toLowerCase().includes(q)));

  return (
    <BoPage>
      <BoHeader title="Hoteles" sub="Alojamientos que podéis asignar a cada día"
        actions={<Button onClick={() => setCreateOpen(true)}><Plus /> Añadir hotel</Button>} />

      {!!hotels?.length && <div className="flex"><BoSearch label="Buscar por hotel, ciudad o país" value={query} onChange={setQuery} /></div>}

      {isLoading ? <BoLoading label="Cargando hoteles" /> : isError ? <BoError onRetry={() => refetch()} /> : !hotels?.length ? (
        <BoEmpty icon={Bed} title="Aún no hay hoteles" action={<Button onClick={() => setCreateOpen(true)}>Añadir el primero</Button>}>
          Los hoteles que añadas aquí se podrán asignar a cualquier itinerario o viaje.
        </BoEmpty>
      ) : !visible.length ? (
        <BoEmpty title="Ningún hotel coincide" action={<Button variant="secondary" onClick={() => setQuery("")}>Ver todos</Button>} />
      ) : (
        <BoTable label="Hoteles del catálogo" minWidth={700} columns={["Hotel", "Estrellas", "Teléfono", "Estado", ""]}>
          {visible.map((h: Hotel) => (
            <tr key={h.id}>
              <th scope="row" className="min-w-[240px]">
                <BoRowTitle title={h.name} onClick={() => setEditHotel(h)} sub={[h.city, h.country].filter(Boolean).join(", ")} />
              </th>
              <td>{h.stars ? <span aria-label={`${h.stars} estrellas`} className="inline-flex items-center gap-1">{h.stars} <Star aria-hidden="true" className="w-4 h-4 fill-current" style={{ color: "var(--terra)" }} /></span> : "—"}</td>
              <td className="whitespace-nowrap">{h.phone || "—"}</td>
              <td><EstadoBadge tone={h.active ? "green" : "duna"} label={h.active ? "Activo" : "Inactivo"} /></td>
              <td className="text-right">
                <BoRowMenu name={h.name} items={[
                  { label: "Editar", icon: Pencil, onSelect: () => setEditHotel(h) },
                  { label: h.active ? "Desactivar" : "Activar", icon: Power, onSelect: () => toggleActive(h) },
                  ...(canDelete ? [{ label: "Eliminar", icon: Trash2, destructive: true, onSelect: () => setDeleteTarget({ id: h.id, name: h.name }) }] : []),
                ]} />
              </td>
            </tr>
          ))}
        </BoTable>
      )}

      {createOpen && (
        <HotelForm
          title="Nuevo hotel"
          defaultValues={{ name: "", city: "", country: "", address: "", phone: "", website: "", description: "" }}
          onSubmit={handleCreate}
          isPending={create.isPending}
          onCancel={() => setCreateOpen(false)}
          isNew
        />
      )}

      {editHotel && (
        <HotelForm
          title={`Editar: ${editHotel.name}`}
          defaultValues={{
            name: editHotel.name,
            city: editHotel.city,
            country: editHotel.country,
            address: editHotel.address ?? "",
            phone: editHotel.phone ?? "",
            website: editHotel.website ?? "",
            stars: editHotel.stars ? String(editHotel.stars) : undefined,
            description: editHotel.description ?? "",
            active: editHotel.active,
          }}
          onSubmit={handleEdit}
          isPending={update.isPending}
          onCancel={() => setEditHotel(null)}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmDialog
          entityType="hotel"
          entityId={deleteTarget.id}
          entityName={deleteTarget.name}
          onClose={() => setDeleteTarget(null)}
          onDelete={handleDelete}
          onDeactivate={handleDeactivateHotel}
          isPendingDelete={isDeleting}
          isPendingDeactivate={update.isPending}
        />
      )}
    </BoPage>
  );
}
