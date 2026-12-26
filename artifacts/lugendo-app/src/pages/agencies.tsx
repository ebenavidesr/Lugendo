import { useState, useRef } from "react";
import { Building2, Pencil, Plus, Globe, Power, Settings } from "lucide-react";
import {
  useListAgencies, useUpdateAgency, useCreateAgency,
} from "@workspace/api-client-react";
import type { Agency } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { AgencyLogoField } from "@/components/agency-logo-field";
import { validateLogoFile, uploadAgencyLogoFile } from "@/lib/agency-logo";
import type { AgencyAgencyType } from "@workspace/api-client-react";
import { EstadoBadge } from "@/components/estado-badge";
import { BoEmpty, BoError, BoHeader, BoLoading, BoPage, BoRowMenu, BoRowTitle, BoSearch, BoTable } from "@/components/back-office";

const AGENCY_TYPE_OPTIONS: { value: AgencyAgencyType; label: string; hint: string }[] = [
  { value: "agency", label: "Agencia", hint: "Agencia de viajes con equipo (Admin, Manager, Agente…)" },
  { value: "advisor", label: "Asesor de Viajes", hint: "Consultor independiente, tenant de una sola persona" },
];

function AgencyForm({
  initial,
  onSubmit,
  isPending,
  onClose,
  showType,
}: {
  initial: { name: string; slug: string; primaryColor: string; agencyType: AgencyAgencyType };
  onSubmit: (data: typeof initial) => void;
  isPending: boolean;
  onClose: () => void;
  showType?: boolean;
}) {
  const [form, setForm] = useState(initial);
  const set = (patch: Partial<typeof initial>) => setForm(f => ({ ...f, ...patch }));

  return (
    <div className="space-y-4">
      <div>
        <label className="text-[14px] font-medium text-muted-foreground mb-1 block">Nombre *</label>
        <Input value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Ej. Mi Agencia" />
      </div>
      <div>
        <label className="text-[14px] font-medium text-muted-foreground mb-1 block">Dirección pública *</label>
        <Input value={form.slug} onChange={e => set({ slug: e.target.value.toLowerCase().replace(/\s+/g, "-") })} placeholder="mi-agencia" />
        <p className="text-[14px] text-muted-foreground mt-1">lugendo.io/{form.slug || "mi-agencia"}</p>
      </div>
      {showType !== false && (
        <div>
          <label className="text-[14px] font-medium text-muted-foreground mb-1 block">Tipo *</label>
          <Select value={form.agencyType} onValueChange={v => set({ agencyType: v as AgencyAgencyType })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {AGENCY_TYPE_OPTIONS.map(o => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[14px] text-muted-foreground mt-1">
            {AGENCY_TYPE_OPTIONS.find(o => o.value === form.agencyType)?.hint}
          </p>
        </div>
      )}
      <div>
        <label className="text-[14px] font-medium text-muted-foreground mb-1 block">Color principal</label>
        <div className="flex items-center gap-2">
          <input type="color" value={form.primaryColor || "#C4793A"} onChange={e => set({ primaryColor: e.target.value })}
            className="h-9 w-14 cursor-pointer rounded-[12px] border border-border bg-transparent p-1" />
          <Input value={form.primaryColor} onChange={e => set({ primaryColor: e.target.value })} placeholder="#C4793A" />
        </div>
      </div>
      <DialogFooter className="pt-2">
        <Button variant="secondary" onClick={onClose} disabled={isPending}>Cancelar</Button>
        <Button onClick={() => onSubmit(form)} disabled={isPending || !form.name || !form.slug}>
          {isPending ? "Guardando…" : "Guardar"}
        </Button>
      </DialogFooter>
    </div>
  );
}

function EditAgencyDialog({ agency, onClose }: { agency: Agency; onClose: () => void }) {
  const update = useUpdateAgency();
  const qc = useQueryClient();
  const { toast } = useToast();

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Editar agencia</DialogTitle>
        </DialogHeader>
        <div className="pb-1">
          <label className="text-[14px] font-medium text-muted-foreground mb-1.5 block">Logo</label>
          <AgencyLogoField
            agencyId={agency.id}
            logoFileUrl={agency.logoFileUrl}
            logoUrl={agency.logoUrl}
            onChanged={() => qc.invalidateQueries({ queryKey: ["/api/agencies"] })}
          />
        </div>
        <AgencyForm
          initial={{ name: agency.name, slug: agency.slug, primaryColor: agency.primaryColor ?? "#C4793A", agencyType: agency.agencyType }}
          isPending={update.isPending}
          onClose={onClose}
          onSubmit={data => {
            update.mutate(
              { agencyId: agency.id, data: { name: data.name, primaryColor: data.primaryColor || undefined, agencyType: data.agencyType } },
              {
                onSuccess: () => {
                  qc.invalidateQueries({ queryKey: ["/api/agencies"] });
                  toast({ title: "Agencia actualizada" });
                  onClose();
                },
                onError: () => toast({ variant: "destructive", title: "Error al actualizar" }),
              }
            );
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function CreateAgencyDialog({ onClose }: { onClose: () => void }) {
  const create = useCreateAgency();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const error = validateLogoFile(file);
    if (error) {
      toast({ variant: "destructive", title: error });
      return;
    }
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nueva agencia</DialogTitle>
        </DialogHeader>
        <div className="pb-1">
          <label className="text-[14px] font-medium text-muted-foreground mb-1.5 block">Logo</label>
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-[12px] border border-border flex items-center justify-center overflow-hidden shrink-0" style={{ background: "var(--arena)" }}>
              {logoPreview ? (
                <img src={logoPreview} alt="Logo" className="w-full h-full object-contain" />
              ) : (
                <Building2 className="w-5 h-5 opacity-30" />
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center min-h-10 px-4 rounded-full text-[15px] font-medium bg-secondary w-fit"
              >
                {logoFile ? "Cambiar archivo" : "Subir logo"}
              </button>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="hidden" onChange={handleFileChange} />
              <span className="text-[14px] text-muted-foreground">PNG, JPG, SVG o WebP, máx. 2 MB. Se sube al guardar.</span>
            </div>
          </div>
        </div>
        <AgencyForm
          initial={{ name: "", slug: "", primaryColor: "#C4793A", agencyType: "agency" }}
          isPending={create.isPending || uploadingLogo}
          onClose={onClose}
          onSubmit={data => {
            create.mutate(
              { data: { name: data.name, slug: data.slug, primaryColor: data.primaryColor || undefined, agencyType: data.agencyType } },
              {
                onSuccess: async newAgency => {
                  if (logoFile) {
                    setUploadingLogo(true);
                    try {
                      await uploadAgencyLogoFile(newAgency.id, logoFile);
                    } catch {
                      toast({ variant: "destructive", title: "Agencia creada, pero el logo no se pudo subir" });
                    } finally {
                      setUploadingLogo(false);
                    }
                  }
                  qc.invalidateQueries({ queryKey: ["/api/agencies"] });
                  toast({ title: "Agencia creada" });
                  onClose();
                },
                onError: () => toast({ variant: "destructive", title: "Error al crear agencia" }),
              }
            );
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Logo de la agencia o, si no tiene, su color con las iniciales ocultas a lectores de pantalla. */
export function AgencyMark({ agency, size = 36 }: { agency: Pick<Agency, "name" | "logoFileUrl" | "logoUrl" | "primaryColor">; size?: number }) {
  const logo = agency.logoFileUrl ?? agency.logoUrl;
  if (logo) return <img src={logo} alt="" className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />;
  return (
    <span aria-hidden="true" className="rounded-full flex items-center justify-center shrink-0" style={{ width: size, height: size, background: agency.primaryColor ?? "var(--terra-marca)" }}>
      <Building2 className="w-1/2 h-1/2 text-white" />
    </span>
  );
}

export default function Agencies() {
  const { user } = useAuth();
  const { data: agencies, isLoading, isError, refetch } = useListAgencies();
  const [editTarget, setEditTarget] = useState<Agency | null>(null);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const update = useUpdateAgency();
  const qc = useQueryClient();
  const { toast } = useToast();

  if (user?.role !== "admin") {
    return <div className="p-8 text-center text-muted-foreground text-sm">Acceso restringido a administradores.</div>;
  }

  const toggleActive = (agency: Agency) => update.mutate(
    { agencyId: agency.id, data: { active: !agency.active } },
    {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/agencies"] });
        toast({ title: agency.active ? "Agencia desactivada" : "Agencia activada" });
      },
      onError: () => toast({ variant: "destructive", title: "Error al cambiar estado" }),
    }
  );

  const q = query.trim().toLowerCase();
  const visible = (agencies ?? []).filter(a => !q || a.name.toLowerCase().includes(q) || a.slug.toLowerCase().includes(q));

  return (
    <BoPage>
      <BoHeader title="Agencias" sub="Todas las agencias y asesores de la plataforma"
        actions={<Button onClick={() => setCreating(true)}><Plus /> Nueva agencia</Button>} />

      {!!agencies?.length && <div className="flex"><BoSearch label="Buscar agencia" value={query} onChange={setQuery} /></div>}

      {isLoading ? <BoLoading label="Cargando agencias" /> : isError ? <BoError onRetry={() => refetch()} /> : !agencies?.length ? (
        <BoEmpty icon={Building2} title="Aún no hay agencias" action={<Button onClick={() => setCreating(true)}>Crear la primera</Button>} />
      ) : !visible.length ? (
        <BoEmpty title="Ninguna agencia coincide" action={<Button variant="secondary" onClick={() => setQuery("")}>Ver todas</Button>} />
      ) : (
        <BoTable label="Agencias de la plataforma" minWidth={700} columns={["Agencia", "Tipo", "Perfil público", "Estado", ""]}>
          {visible.map(agency => (
            <tr key={agency.id}>
              <th scope="row" className="min-w-[250px]">
                <BoRowTitle href={`/agencies/${agency.id}`} title={agency.name} sub={`lugendo.io/${agency.slug}`} media={<AgencyMark agency={agency} />} />
              </th>
              <td>{agency.agencyType === "advisor" ? "Asesor de viajes" : "Agencia"}</td>
              <td>{agency.publicProfileEnabled ? "Visible" : "Oculto"}</td>
              <td><EstadoBadge tone={agency.active ? "green" : "duna"} label={agency.active ? "Activa" : "Inactiva"} /></td>
              <td className="text-right">
                <BoRowMenu name={agency.name} items={[
                  { label: "Editar datos", icon: Pencil, onSelect: () => setEditTarget(agency) },
                  { label: "Configuración", icon: Settings, href: `/agencies/${agency.id}/settings` },
                  ...(agency.publicProfileEnabled ? [{ label: "Ver perfil público", icon: Globe, href: `/${agency.slug}`, external: true }] : []),
                  { label: agency.active ? "Desactivar" : "Activar", icon: Power, destructive: agency.active, onSelect: () => toggleActive(agency) },
                ]} />
              </td>
            </tr>
          ))}
        </BoTable>
      )}

      {editTarget && <EditAgencyDialog agency={editTarget} onClose={() => setEditTarget(null)} />}
      {creating && <CreateAgencyDialog onClose={() => setCreating(false)} />}
    </BoPage>
  );
}
