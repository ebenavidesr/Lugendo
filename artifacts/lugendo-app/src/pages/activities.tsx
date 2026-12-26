import { useState, useEffect } from "react";
import { Plus, Power, Pencil, Globe, Search, Ticket, Trash2, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useListActivities, useCreateActivity, useDeleteActivity, useUpdateActivity } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Activity, ActivityInputCategory } from "@workspace/api-client-react";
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

const CATEGORY_LABELS: Record<string, string> = {
  cultural: "Cultural", gastronomic: "Gastronómica", adventure: "Aventura", nature: "Naturaleza",
  beach: "Playa", city: "Ciudad", excursion: "Excursión", other: "Otros",
};

const schema = z.object({
  name: z.string().min(2, "Nombre requerido"),
  category: z.string().optional(),
  description: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  durationHours: z.string().optional(),
  pricePerPerson: z.string().optional(),
  minPax: z.string().optional(),
  maxPax: z.string().optional(),
  active: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

type LookupResult = { name: string; city: string; country: string; address: string; description: string };

function ActivityForm({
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
  const { isLoading: descLoading, trigger: triggerDesc } = useAutoDescription("activity");

  const name = form.watch("name");
  const city = form.watch("city");

  useEffect(() => {
    if (name && city) {
      triggerDesc(`${name} ${city}`, form.getValues("description") ?? "", desc => form.setValue("description", desc, { shouldDirty: true }));
    }
  }, [name, city]);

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
      const res = await fetch(`/api/activities/lookup?q=${encodeURIComponent(lookupQ)}`, { credentials: "include" });
      if (res.ok) {
        const data: LookupResult[] = await res.json();
        setLookupResults(data);
        if (data.length === 0) toast({ title: "Sin resultados", description: "Prueba con otro nombre o lugar." });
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
      description: r.description || form.getValues("description") || "",
      durationHours: form.getValues("durationHours"),
      pricePerPerson: form.getValues("pricePerPerson"),
      minPax: form.getValues("minPax"),
      maxPax: form.getValues("maxPax"),
      category: form.getValues("category"),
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
                    placeholder="Ej: Sagrada Família Barcelona…"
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
                          {r.description && <p className="text-[14px] text-muted-foreground line-clamp-1 max-w-[280px]">{r.description}</p>}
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

            {isNew && (
              <div className="flex items-center gap-2">
                <div className="flex-1 h-px bg-border" />
                <span className="text-[14px] text-muted-foreground">o introduce los datos manualmente</span>
                <div className="flex-1 h-px bg-border" />
              </div>
            )}

            {/* ── Manual form ───────────────────────────────────────────── */}
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre de la actividad</FormLabel>
                <FormControl><Input placeholder="Tour por la medina de Fez" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <FormField control={form.control} name="category" render={({ field }) => (
              <FormItem>
                <FormLabel>Categoría</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger><SelectValue placeholder="Seleccionar categoría" /></SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="none">Sin categoría</SelectItem>
                    {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                      <SelectItem key={key} value={key}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />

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
                  <Textarea placeholder="Descripción de la actividad y qué incluye…" rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="city" render={({ field }) => (
                <FormItem>
                  <FormLabel>Ciudad</FormLabel>
                  <FormControl><Input placeholder="Fez" {...field} /></FormControl>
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

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="durationHours" render={({ field }) => (
                <FormItem>
                  <FormLabel>Duración (horas)</FormLabel>
                  <FormControl><Input type="number" step="0.5" placeholder="3" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="pricePerPerson" render={({ field }) => (
                <FormItem>
                  <FormLabel>Precio por persona (€)</FormLabel>
                  <FormControl><Input type="number" step="0.01" placeholder="45.00" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="minPax" render={({ field }) => (
                <FormItem>
                  <FormLabel>Mín. participantes</FormLabel>
                  <FormControl><Input type="number" placeholder="2" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="maxPax" render={({ field }) => (
                <FormItem>
                  <FormLabel>Máx. participantes</FormLabel>
                  <FormControl><Input type="number" placeholder="15" {...field} /></FormControl>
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
                    <span className="text-[14px] text-muted-foreground">Inactiva no aparece al añadir actividades, pero sigue en los viajes que ya la usan</span>
                  </div>
                </FormItem>
              )} />
            )}

            <DialogFooter className="pt-2">
              <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Guardando…" : "Guardar actividad"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export default function Activities() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editActivity, setEditActivity] = useState<Activity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const { data: activities, isLoading, isError, refetch } = useListActivities();
  const create = useCreateActivity();
  const update = useUpdateActivity();
  const remove = useDeleteActivity();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const canDelete = user?.role === "admin";

  const handleCreate = (values: FormValues) => {
    create.mutate({
      data: {
        name: values.name,
        ...(values.category && values.category !== "none" ? { category: values.category as ActivityInputCategory } : {}),
        ...(values.description ? { description: values.description } : {}),
        ...(values.city ? { city: values.city } : {}),
        ...(values.country ? { country: values.country } : {}),
        ...(values.durationHours ? { durationHours: parseFloat(values.durationHours) } : {}),
        ...(values.pricePerPerson ? { pricePerPerson: parseFloat(values.pricePerPerson) } : {}),
        ...(values.minPax ? { minPax: parseInt(values.minPax) } : {}),
        ...(values.maxPax ? { maxPax: parseInt(values.maxPax) } : {}),
      },
    }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/activities"] });
        toast({ title: "Actividad creada" });
        setCreateOpen(false);
      },
      onError: () => toast({ variant: "destructive", title: "Error al crear la actividad" }),
    });
  };

  const handleEdit = (values: FormValues) => {
    if (!editActivity) return;
    update.mutate({
      activityId: editActivity.id,
      data: {
        name: values.name,
        ...(values.category && values.category !== "none" ? { category: values.category as ActivityInputCategory } : {}),
        ...(values.description ? { description: values.description } : {}),
        ...(values.city ? { city: values.city } : {}),
        ...(values.country ? { country: values.country } : {}),
        ...(values.durationHours ? { durationHours: parseFloat(values.durationHours) } : {}),
        ...(values.pricePerPerson ? { pricePerPerson: parseFloat(values.pricePerPerson) } : {}),
        ...(values.minPax ? { minPax: parseInt(values.minPax) } : {}),
        ...(values.maxPax ? { maxPax: parseInt(values.maxPax) } : {}),
        ...(values.active !== undefined ? { active: values.active } : {}),
      },
    }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/activities"] });
        toast({ title: "Actividad actualizada" });
        setEditActivity(null);
      },
      onError: () => toast({ variant: "destructive", title: "Error al actualizar" }),
    });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    remove.mutate({ activityId: deleteTarget.id }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/activities"] });
        toast({ title: "Actividad eliminada" });
        setDeleteTarget(null);
      },
      onError: () => toast({ variant: "destructive", title: "Error al eliminar" }),
    });
  };

  const handleDeactivate = () => {
    if (!deleteTarget) return;
    update.mutate({ activityId: deleteTarget.id, data: { active: false } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/activities"] });
        toast({ title: "Actividad desactivada" });
        setDeleteTarget(null);
      },
      onError: () => toast({ variant: "destructive", title: "Error al desactivar" }),
    });
  };

  const toggleActive = (a: Activity) => update.mutate(
    { activityId: a.id, data: { active: !a.active } },
    {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/activities"] });
        toast({ title: a.active ? "Actividad desactivada" : "Actividad activada" });
      },
      onError: () => toast({ variant: "destructive", title: "Error al cambiar estado" }),
    }
  );

  const q = query.trim().toLowerCase();
  const categoryOf = (a: Activity) => a.category && CATEGORY_LABELS[a.category] ? a.category : "other";
  const usedCategories = Object.keys(CATEGORY_LABELS).filter(key => activities?.some(a => categoryOf(a) === key));
  const visible = (activities ?? [])
    .filter(a => !category || categoryOf(a) === category)
    .filter(a => !q || [a.name, a.city, a.country].some(v => v?.toLowerCase().includes(q)));

  return (
    <BoPage>
      <BoHeader title="Actividades" sub="Visitas y experiencias que podéis añadir a cada día"
        actions={<Button onClick={() => setCreateOpen(true)}><Plus /> Añadir actividad</Button>} />

      {!!activities?.length && (
        <div className="flex flex-wrap items-center gap-2.5">
          <BoSearch label="Buscar por actividad o lugar" value={query} onChange={setQuery} />
          <Select value={category || "all"} onValueChange={v => setCategory(v === "all" ? "" : v)}>
            <SelectTrigger aria-label="Filtrar por categoría" className="w-auto min-w-[190px] rounded-full bg-card px-4"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las categorías</SelectItem>
              {usedCategories.map(key => <SelectItem key={key} value={key}>{CATEGORY_LABELS[key]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {isLoading ? <BoLoading label="Cargando actividades" /> : isError ? <BoError onRetry={() => refetch()} /> : !activities?.length ? (
        <BoEmpty icon={Ticket} title="Aún no hay actividades" action={<Button onClick={() => setCreateOpen(true)}>Añadir la primera</Button>}>
          Las actividades que añadas aquí se podrán usar en cualquier itinerario o viaje.
        </BoEmpty>
      ) : !visible.length ? (
        <BoEmpty title="Ninguna actividad coincide" action={<Button variant="secondary" onClick={() => { setQuery(""); setCategory(""); }}>Ver todas</Button>} />
      ) : (
        <BoTable label="Actividades del catálogo" minWidth={820} columns={["Actividad", "Categoría", "Duración", "Precio", "Grupo", "Estado", ""]}>
          {visible.map((a: Activity) => (
            <tr key={a.id}>
              <th scope="row" className="min-w-[230px]">
                <BoRowTitle title={a.name} onClick={() => setEditActivity(a)} sub={[a.city, a.country].filter(Boolean).join(", ") || undefined} />
              </th>
              <td>{a.category ? CATEGORY_LABELS[a.category] ?? "Otros" : "—"}</td>
              <td className="whitespace-nowrap">{a.durationHours != null ? `${a.durationHours.toLocaleString("es-ES")} h` : "—"}</td>
              <td className="whitespace-nowrap">{a.pricePerPerson != null ? new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(a.pricePerPerson)) : "—"}</td>
              <td className="whitespace-nowrap">{a.minPax != null && a.maxPax != null ? `${a.minPax} – ${a.maxPax}` : a.minPax != null ? `Desde ${a.minPax}` : a.maxPax != null ? `Hasta ${a.maxPax}` : "—"}</td>
              <td><EstadoBadge tone={a.active ? "green" : "duna"} label={a.active ? "Activa" : "Inactiva"} /></td>
              <td className="text-right">
                <BoRowMenu name={a.name} items={[
                  { label: "Editar", icon: Pencil, onSelect: () => setEditActivity(a) },
                  { label: a.active ? "Desactivar" : "Activar", icon: Power, onSelect: () => toggleActive(a) },
                  ...(canDelete ? [{ label: "Eliminar", icon: Trash2, destructive: true, onSelect: () => setDeleteTarget({ id: a.id, name: a.name }) }] : []),
                ]} />
              </td>
            </tr>
          ))}
        </BoTable>
      )}

      {createOpen && (
        <ActivityForm
          title="Nueva actividad"
          defaultValues={{ name: "", description: "", city: "", country: "", durationHours: "", pricePerPerson: "", minPax: "", maxPax: "" }}
          onSubmit={handleCreate}
          isPending={create.isPending}
          onCancel={() => setCreateOpen(false)}
          isNew
        />
      )}

      {editActivity && (
        <ActivityForm
          title={`Editar: ${editActivity.name}`}
          defaultValues={{
            name: editActivity.name,
            category: editActivity.category ?? undefined,
            description: editActivity.description ?? "",
            city: editActivity.city ?? "",
            country: editActivity.country ?? "",
            durationHours: editActivity.durationHours != null ? String(editActivity.durationHours) : "",
            pricePerPerson: editActivity.pricePerPerson != null ? String(editActivity.pricePerPerson) : "",
            minPax: editActivity.minPax != null ? String(editActivity.minPax) : "",
            maxPax: editActivity.maxPax != null ? String(editActivity.maxPax) : "",
            active: editActivity.active,
          }}
          onSubmit={handleEdit}
          isPending={update.isPending}
          onCancel={() => setEditActivity(null)}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmDialog
          entityType="activity"
          entityId={deleteTarget.id}
          entityName={deleteTarget.name}
          onClose={() => setDeleteTarget(null)}
          onDelete={handleDelete}
          onDeactivate={handleDeactivate}
          isPendingDelete={remove.isPending}
          isPendingDeactivate={update.isPending}
        />
      )}
    </BoPage>
  );
}
