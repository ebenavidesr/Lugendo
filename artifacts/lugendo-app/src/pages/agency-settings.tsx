import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useGetAgency, useUpdateAgency, useDeleteAgency, useListAgencies, getListAgenciesQueryKey, AuthUserRole } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NoteRichTextEditor } from "@/components/note-rich-text-editor";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/utils";
import { ChecklistTemplatesSettings } from "@/components/checklist-templates-settings";
import { AgencyLogoField } from "@/components/agency-logo-field";
import { AgencyPhotosField } from "@/components/agency-photos-field";
import { ExternalLink, Loader2, Trash2 } from "lucide-react";
import { BoBack, BoCard, BoColumns, BoEmpty, BoHeader, BoLoading, BoPage } from "@/components/back-office";

const TONES: Record<string, { label: string; desc: string; example: string }> = {
  friendly:     { label: "Cercano", desc: "cálido y entusiasta", example: "¡Hoy te lleva el corazón de Marrakech! Descubre los zocos y déjate llevar por la magia de la medina." },
  informative:  { label: "Informativo", desc: "claro y práctico", example: "El día incluye visita a la plaza Jemaa el-Fna (3 h), degustación de cocina local y traslado al riad. Duración estimada: 6 h." },
  adventurous:  { label: "Aventurero", desc: "dinámico y con energía", example: "¡Adrenalina al máximo! Te adentrarás en las callejuelas de Marrakech en una experiencia que no olvidarás." },
  luxury:       { label: "Lujo", desc: "elegante y detallista", example: "Un día exclusivo de inmersión cultural en la histórica medina, con guía privado y degustación de alta gastronomía marroquí." },
  professional: { label: "Profesional", desc: "preciso y formal", example: "Día 3: visita cultural a la medina de Marrakech. Incluye Jemaa el-Fna, palacio Bahía y almuerzo en restaurante local." },
};

export default function AgencySettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  // /agencies/:id/settings (solo admin, gestionar cualquier agencia) vs. /settings (la propia).
  const params = useParams<{ id?: string }>();
  const isPlatformAdmin = user?.role === AuthUserRole.admin;
  const isAgent = user?.role === AuthUserRole.agent;
  const targetAgencyId = params.id && isPlatformAdmin ? parseInt(params.id, 10) : (user?.agencyId ?? undefined);
  const managingOtherAgency = params.id != null;

  // Un admin puede saltar a la configuración de cualquier agencia/asesor desde aquí mismo,
  // sin tener que pasar antes por /agencies/:id.
  const { data: allAgencies } = useListAgencies({ query: { queryKey: getListAgenciesQueryKey(), enabled: isPlatformAdmin } });

  const { data: agency, isLoading } = useGetAgency(targetAgencyId ?? 0);

  const updateAgency = useUpdateAgency();
  const deleteAgency = useDeleteAgency();
  const qc = useQueryClient();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const handleDelete = () => {
    if (!targetAgencyId) return;
    deleteAgency.mutate({ agencyId: targetAgencyId }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/agencies"] });
        toast({ title: "Agencia eliminada" });
        navigate("/agencies");
      },
      onError: (err) => toast({ variant: "destructive", title: getApiErrorMessage(err, "Error al eliminar la agencia") }),
    });
  };

  const [form, setForm] = useState({
    name: "",
    primaryColor: "",
    writingTone: "friendly",
    description: "",
    publicProfileEnabled: false,
  });

  useEffect(() => {
    if (agency) {
      setForm({
        name: agency.name ?? "",
        primaryColor: agency.primaryColor ?? "",
        writingTone: agency.writingTone ?? "friendly",
        description: agency.description ?? "",
        publicProfileEnabled: agency.publicProfileEnabled ?? false,
      });
    }
  }, [agency]);

  const handleSave = async () => {
    if (!targetAgencyId) return;
    try {
      await updateAgency.mutateAsync({
        agencyId: targetAgencyId,
        data: {
          name: form.name || undefined,
          primaryColor: form.primaryColor || undefined,
          writingTone: form.writingTone as "informative" | "friendly" | "adventurous" | "luxury" | "professional",
          description: form.description || null,
          publicProfileEnabled: form.publicProfileEnabled,
        },
      });
      toast({ title: "Configuración guardada" });
    } catch {
      toast({ variant: "destructive", title: "Error al guardar la configuración" });
    }
  };

  if ((managingOtherAgency && !isPlatformAdmin) || isAgent) {
    return (
      <BoPage>
        <BoEmpty title="No tienes acceso a esta página">
          {isAgent ? "Pide a un administrador o manager de tu agencia que haga el cambio." : "Solo la administración de la plataforma puede configurar otras agencias."}
        </BoEmpty>
      </BoPage>
    );
  }

  if (isLoading) return <BoPage><BoLoading label="Cargando la configuración" /></BoPage>;

  const plainDescription = form.description.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

  const saveButton = (
    <Button type="button" onClick={handleSave} disabled={updateAgency.isPending || !targetAgencyId}>
      {updateAgency.isPending && <Loader2 className="animate-spin" />}{updateAgency.isPending ? "Guardando…" : "Guardar cambios"}
    </Button>
  );

  return (
    <BoPage>
      {managingOtherAgency && <BoBack href="/agencies">Agencias</BoBack>}
      <BoHeader title="Configuración" sub={agency?.name} actions={saveButton} />

      {isPlatformAdmin && !!allAgencies?.length && (
        <div className="flex flex-wrap items-center gap-3">
          <span id="settings-agency">Agencia</span>
          <Select value={String(targetAgencyId ?? "")} onValueChange={v => navigate(`/agencies/${v}/settings`)}>
            <SelectTrigger aria-labelledby="settings-agency" className="h-10 w-auto min-w-[220px] rounded-full px-4 text-[15px]"><SelectValue placeholder="Elige una agencia" /></SelectTrigger>
            <SelectContent>
              {allAgencies.filter(a => a.active || a.id === targetAgencyId).map(a => (
                <SelectItem key={a.id} value={String(a.id)}>{a.name}{a.agencyType === "advisor" ? " · Asesor" : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {!targetAgencyId ? <BoEmpty title="Elige una agencia para configurarla" /> : (
        <BoColumns aside={<>
          <BoCard title="Así os ven">
            <div className="mt-3 rounded-[16px] overflow-hidden border border-border">
              <div aria-hidden="true" className="h-3" style={{ background: form.primaryColor || "var(--terra-marca)" }} />
              <div className="p-4">
                {(agency?.logoFileUrl || agency?.logoUrl) && <img src={agency.logoFileUrl ?? agency.logoUrl ?? ""} alt="" className="w-14 h-14 rounded-[14px] object-contain mb-3" />}
                <p className="text-[20px] leading-7 font-medium break-words">{form.name || "Vuestra agencia"}</p>
                {!!plainDescription && <p className="text-muted-foreground mt-1 line-clamp-5">{plainDescription}</p>}
              </div>
            </div>
            {agency?.publicProfileEnabled && agency.slug
              ? <a href={`/${agency.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-10 mt-2 font-medium" style={{ color: "var(--terra)" }}>lugendo.io/{agency.slug} <ExternalLink className="w-4 h-4" /></a>
              : <p className="text-[14px] leading-[19px] text-muted-foreground mt-3">El perfil no es público todavía.</p>}
          </BoCard>
          {isPlatformAdmin && (
            <BoCard title="Eliminar agencia">
              <p className="text-[14px] leading-[19px] text-muted-foreground mt-1 mb-3">Solo se puede si no tiene viajes, itinerarios, personas ni catálogo.</p>
              <Button type="button" variant="secondary" className="text-[var(--red)]" onClick={() => setConfirmingDelete(true)}><Trash2 /> Eliminar agencia</Button>
            </BoCard>
          )}
        </>}>
          <BoCard title="Identidad">
            <div className="mt-3 space-y-4">
              <div>
                <label htmlFor="agency-name" className="font-medium block mb-1.5">Nombre</label>
                <Input id="agency-name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Lugendo Travel" />
              </div>
              <div>
                <span className="font-medium block mb-1.5">Logo</span>
                <AgencyLogoField agencyId={targetAgencyId} logoFileUrl={agency?.logoFileUrl} logoUrl={agency?.logoUrl} />
              </div>
              <div>
                <label htmlFor="agency-color" className="font-medium block mb-1.5">Color principal</label>
                <div className="flex items-center gap-2.5">
                  <input type="color" aria-label="Elegir color" value={form.primaryColor || "#C4793A"} onChange={e => setForm(f => ({ ...f, primaryColor: e.target.value }))}
                    className="w-11 h-11 rounded-[12px] border border-input bg-card cursor-pointer p-1" />
                  <Input id="agency-color" value={form.primaryColor} onChange={e => setForm(f => ({ ...f, primaryColor: e.target.value }))} placeholder="#C4793A" className="max-w-[140px]" />
                </div>
              </div>
            </div>
          </BoCard>

          <BoCard title={<label htmlFor="public-profile">Perfil público</label>}
            action={<Switch id="public-profile" checked={form.publicProfileEnabled} onCheckedChange={v => setForm(f => ({ ...f, publicProfileEnabled: v }))} />}>
            <p className="text-muted-foreground mt-1">Una página visible sin cuenta, con vuestra identidad y los itinerarios publicados en Explorar.</p>
            <div className="mt-4 space-y-4">
              <div>
                <span className="font-medium block mb-1.5">Descripción</span>
                <NoteRichTextEditor
                  key={targetAgencyId} initialHtml={agency?.description ?? ""}
                  onChange={html => setForm(f => ({ ...f, description: html }))}
                  placeholder="Contadle a un viajero quiénes sois y qué tipo de viajes hacéis mejor que nadie…"
                  className="min-h-[110px]"
                />
              </div>
              <div>
                <span className="font-medium block mb-1.5">Fotos</span>
                <AgencyPhotosField agencyId={targetAgencyId} photoUrls={agency?.photoUrls ?? []} />
              </div>
            </div>
          </BoCard>

          <BoCard title="Cómo escribe la IA">
            <p className="text-muted-foreground mt-1">El tono con el que redacta las descripciones de los días.</p>
            <div role="radiogroup" aria-label="Tono de escritura" className="mt-3 space-y-1.5">
              {Object.entries(TONES).map(([value, { label, desc, example }]) => {
                const checked = form.writingTone === value;
                return (
                  <label key={value} className="flex gap-3 p-3.5 rounded-[16px] cursor-pointer" style={{ background: checked ? "var(--indigo-light)" : undefined }}>
                    <input type="radio" name="tone" value={value} checked={checked} onChange={() => setForm(f => ({ ...f, writingTone: value }))} className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--indigo)]" />
                    <span>
                      <span className="font-medium">{label}</span> <span className="text-muted-foreground">· {desc}</span>
                      {checked && <span className="block mt-1.5">«{example}»</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          </BoCard>

          <ChecklistTemplatesSettings />
          <div className="flex justify-end">{saveButton}</div>
        </BoColumns>
      )}

      {confirmingDelete && agency && (
        <Dialog open onOpenChange={v => !v && setConfirmingDelete(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base">Eliminar agencia</DialogTitle>
            </DialogHeader>
            <p className="text-[15px] text-muted-foreground">
              ¿Seguro que quieres eliminar{" "}
              <strong className="font-medium">"{agency.name}"</strong>?{" "}
              Solo se puede eliminar si no tiene itinerarios, viajes, usuarios, hoteles ni actividades vinculados. Esta acción no se puede deshacer.
            </p>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setConfirmingDelete(false)}
                disabled={deleteAgency.isPending}>
                Cancelar
              </Button>
              <Button type="button" disabled={deleteAgency.isPending}
                onClick={handleDelete} style={{ background: "var(--red)", color: "white" }}>
                <Trash2 className="w-4 h-4" />
                {deleteAgency.isPending ? "Eliminando…" : "Eliminar agencia"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </BoPage>
  );
}
