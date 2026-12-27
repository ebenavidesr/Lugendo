import { useState } from "react";
import { Check, Smartphone } from "lucide-react";
import type { TripDocument } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { forgetDocuments, saveDocument, useOffline } from "@/lib/offline";

// En el iPhone, la app de la pantalla de inicio y Safari no comparten lo guardado.
const isIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = window.matchMedia("(display-mode: standalone)").matches;

interface OfflineDocumentsCardProps {
  tripId: number;
  documents: TripDocument[];
  savedIds: Set<number>;
  onChange: () => Promise<void>;
}

/** Guarda en este dispositivo todos los documentos del viaje para abrirlos sin red (#184). */
export function OfflineDocumentsCard({ tripId, documents, savedIds, onChange }: OfflineDocumentsCardProps) {
  const { toast } = useToast();
  const offline = useOffline();
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);

  const pending = documents.filter(d => !savedIds.has(d.id));
  const savedCount = documents.length - pending.length;
  const plural = (n: number) => `${n} documento${n === 1 ? "" : "s"}`;

  const save = async () => {
    // Pide al navegador que no borre lo guardado cuando falte espacio.
    void navigator.storage?.persist?.().catch(() => false);
    let failed = 0;
    for (const [i, doc] of pending.entries()) {
      setProgress({ current: i + 1, total: pending.length });
      try { await saveDocument(doc); } catch { failed++; }
      await onChange();
    }
    // Quien prepara el viaje para verlo sin red también quiere su equipaje.
    await fetch(`/api/me/trips/${tripId}/packing-list`).catch(() => {});
    setProgress(null);
    if (failed) toast({ variant: "destructive", title: `No se ha${failed === 1 ? "" : "n"} podido guardar ${plural(failed)}`, description: "Comprueba la conexión y vuelve a intentarlo." });
    else toast({ title: "Documentos guardados", description: "Ya puedes abrirlos sin conexión en este dispositivo." });
  };

  const remove = async () => {
    await forgetDocuments(documents);
    await onChange();
    toast({ title: "Documentos quitados de este dispositivo" });
  };

  const detail = progress
    ? `Guardando ${progress.current} de ${progress.total}…`
    : !pending.length ? "Puedes abrirlos sin conexión en este dispositivo. Se borran al cerrar sesión."
    : offline ? `${savedCount ? `Tienes ${plural(savedCount)} en este dispositivo. ` : ""}Para guardar ${pending.length === 1 ? "el que falta" : "los que faltan"} hace falta red.`
    : savedCount ? `Falta${pending.length === 1 ? "" : "n"} por guardar ${plural(pending.length)}.`
    : "Guárdalos en este dispositivo para abrirlos aunque no tengas red.";

  return (
    <section aria-label="Documentos sin conexión" className="rounded-[22px] bg-card p-4 space-y-3">
      <div className="flex items-start gap-3.5">
        {pending.length
          ? <Smartphone className="w-[22px] h-[22px] shrink-0 mt-0.5" strokeWidth={1.7} style={{ color: "var(--text-sec)" }} />
          : <Check className="w-[22px] h-[22px] shrink-0 mt-0.5" strokeWidth={2} style={{ color: "var(--indigo)" }} />}
        <div className="min-w-0 flex-1" role="status">
          <p className="text-[17px] leading-[22px] font-medium">{pending.length ? "Documentos sin conexión" : "Documentos guardados"}</p>
          <p className="text-[15px] leading-5 mt-0.5" style={{ color: "var(--text-sec)" }}>{detail}</p>
          {isIphone && !isInstalled && pending.length > 0 && (
            <p className="text-[15px] leading-5 mt-2" style={{ color: "var(--text-sec)" }}>
              En iPhone, primero toca Compartir y «Añadir a pantalla de inicio». Entra desde ese icono y guárdalos ahí.
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {pending.length > 0 && !offline && (
          <Button onClick={save} disabled={!!progress} className="min-h-11 text-[15px]" style={{ background: "var(--terra)", color: "#fff" }}>
            {savedCount ? "Guardar los que faltan" : "Guardar para ver sin conexión"}
          </Button>
        )}
        {savedCount > 0 && !progress && (
          <Button variant="secondary" onClick={remove} className="min-h-11 text-[15px]">Quitar de este dispositivo</Button>
        )}
      </div>
    </section>
  );
}
