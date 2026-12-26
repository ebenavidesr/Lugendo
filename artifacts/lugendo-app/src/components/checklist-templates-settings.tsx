import { useState } from "react";
import { Plus, Pencil, Trash2, Check, X } from "lucide-react";
import {
  useListChecklistTemplates, useCreateChecklistTemplate,
  useUpdateChecklistTemplate, useDeleteChecklistTemplate,
} from "@workspace/api-client-react";
import type { ChecklistTemplate } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BoCard } from "@/components/back-office";
import { Switch } from "@/components/ui/switch";

export function ChecklistTemplatesSettings() {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: templates, isLoading } = useListChecklistTemplates();
  const createTemplate = useCreateChecklistTemplate();
  const updateTemplate = useUpdateChecklistTemplate();
  const deleteTemplate = useDeleteChecklistTemplate();

  const [newTitle, setNewTitle] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const invalidate = () => qc.invalidateQueries({ queryKey: ["/api/checklist-templates"] });

  const handleCreate = () => {
    if (!newTitle.trim()) return;
    createTemplate.mutate(
      { data: { title: newTitle.trim() } },
      {
        onSuccess: () => { invalidate(); setNewTitle(""); toast({ title: "Plantilla creada" }); },
        onError: () => toast({ variant: "destructive", title: "Error al crear la plantilla" }),
      }
    );
  };

  const handleToggleActive = (t: ChecklistTemplate) => {
    updateTemplate.mutate(
      { templateId: t.id, data: { active: !t.active } },
      {
        onSuccess: () => invalidate(),
        onError: () => toast({ variant: "destructive", title: "Error al actualizar la plantilla" }),
      }
    );
  };

  const handleStartEdit = (t: ChecklistTemplate) => {
    setEditingId(t.id);
    setEditTitle(t.title);
  };

  const handleSaveEdit = (id: number) => {
    if (!editTitle.trim()) return;
    updateTemplate.mutate(
      { templateId: id, data: { title: editTitle.trim() } },
      {
        onSuccess: () => { invalidate(); setEditingId(null); },
        onError: () => toast({ variant: "destructive", title: "Error al actualizar la plantilla" }),
      }
    );
  };

  const handleDelete = (t: ChecklistTemplate) => {
    if (!window.confirm(`¿Eliminar la plantilla "${t.title}"?`)) return;
    deleteTemplate.mutate(
      { templateId: t.id },
      {
        onSuccess: () => { invalidate(); toast({ title: "Plantilla eliminada" }); },
        onError: () => toast({ variant: "destructive", title: "Error al eliminar la plantilla" }),
      }
    );
  };

  return (
    <BoCard title="Plantillas de checklist">
      <p className="text-muted-foreground mt-1 mb-3">Tareas que se ofrecen al viajero cuando prepara la lista de su viaje.</p>

      {isLoading ? (
        <div className="space-y-2">
          <div className="h-10 bg-muted/40 rounded-[12px] animate-pulse" />
          <div className="h-10 bg-muted/40 rounded-[12px] animate-pulse" />
        </div>
      ) : templates && templates.length > 0 ? (
        <div className="space-y-2">
          {templates.map(t => (
            <div key={t.id} className="flex items-center gap-1 min-h-12 border-t border-border">
              {editingId === t.id ? (
                <>
                  <Input
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    className="flex-1"
                    autoFocus
                  />
                  <button
                    type="button"
                    aria-label="Cancelar"
                    title="Cancelar"
                    onClick={() => setEditingId(null)}
                    className="w-10 h-10 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Guardar"
                    title="Guardar"
                    onClick={() => handleSaveEdit(t.id)}
                    disabled={!editTitle.trim()}
                    className="w-10 h-10 inline-flex items-center justify-center rounded-full transition-colors"
                    style={{ color: "var(--terra)" }}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-[15px]" style={{ color: t.active ? "var(--noche)" : "var(--text-sec)" }}>
                    {t.title}
                  </span>
                  <Switch aria-label={`Ofrecer ${t.title}`} checked={t.active} onCheckedChange={() => handleToggleActive(t)} />
                  <button
                    onClick={() => handleStartEdit(t)}
                    className="w-10 h-10 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                    aria-label={`Editar ${t.title}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(t)}
                    className="w-10 h-10 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-secondary transition-colors"
                    aria-label={`Eliminar ${t.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[14px] text-muted-foreground py-2">No hay plantillas de checklist aún.</p>
      )}

      <div className="flex items-center gap-2 pt-1 border-t border-border">
        <Input
          aria-label="Nueva plantilla"
          placeholder="Nueva plantilla (ej. Visado, Cambio de divisa)…"
          value={newTitle}
          onChange={e => setNewTitle(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") handleCreate(); }}
          className="mt-3"
        />
        <Button
          onClick={handleCreate}
          disabled={!newTitle.trim() || createTemplate.isPending}
          className="mt-3 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Añadir
        </Button>
      </div>
    </BoCard>
  );
}
