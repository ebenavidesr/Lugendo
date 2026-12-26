import { useRef, useState } from "react";
import { FileText, FileUp, Loader2, X } from "lucide-react";
import {
  useApplyItineraryDocumentUpdate, useApplyTripDocumentUpdate,
  usePreviewItineraryDocumentUpdate, usePreviewTripDocumentUpdate,
} from "@workspace/api-client-react";
import type { DocumentChange, DocumentUpdatePreview } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/utils";

// Actualizar un viaje o un itinerario ya creado con un documento nuevo (#183). Se sube, se
// revisan los cambios que propone y se guardan solo los marcados.

const MAX_FILE_MB = 14;

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error ?? new Error("No se pudo leer el archivo"));
    reader.readAsDataURL(file);
  });
}

function dayList(days: number[]): string {
  if (days.length === 1) return `el día ${days[0]}`;
  return `los días ${days.slice(0, -1).join(", ")} y ${days[days.length - 1]}`;
}

function ChangeRow({ change, checked, onToggle }: { change: DocumentChange; checked: boolean; onToggle: () => void }) {
  return (
    <label className="flex items-start gap-3 px-4 py-3 min-h-11 border-t border-border first:border-t-0 cursor-pointer">
      <Checkbox checked={checked} onCheckedChange={onToggle} className="mt-0.5" />
      <span className="min-w-0 flex-1 text-[15px] leading-[21px] break-words">
        <span className="block font-medium">{change.title}</span>
        {change.before && (
          <span className="block whitespace-pre-line" style={{ color: "var(--text-sec)" }}>
            {change.after ? "Antes: " : ""}{change.before}
          </span>
        )}
        {change.after && <span className="block whitespace-pre-line">{change.before ? "Ahora: " : ""}{change.after}</span>}
        {!change.after && <span className="block" style={{ color: "var(--red)" }}>Se quitará si lo marcas</span>}
      </span>
    </label>
  );
}

interface DocumentUpdateDialogProps {
  target: { type: "trip" | "itinerary"; id: number };
  /** Viaje de agencia: al guardar se avisa por email a quienes ya aceptaron la invitación. */
  notifiesTravelers?: boolean;
  onClose: () => void;
}

export function DocumentUpdateDialog({ target, notifiesTravelers = false, onClose }: DocumentUpdateDialogProps) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [result, setResult] = useState<DocumentUpdatePreview | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"reading" | "saving" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const previewTrip = usePreviewTripDocumentUpdate();
  const previewItinerary = usePreviewItineraryDocumentUpdate();
  const applyTrip = useApplyTripDocumentUpdate();
  const applyItinerary = useApplyItineraryDocumentUpdate();

  const isTrip = target.type === "trip";
  const what = isTrip ? "viaje" : "itinerario";
  const canCompare = pasting ? pasted.trim().length > 0 : file != null;

  const pickFile = (picked: File | undefined) => {
    if (!picked) return;
    if (picked.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`El archivo pesa demasiado. El máximo son ${MAX_FILE_MB} MB.`);
      return;
    }
    setError(null);
    setFile(picked);
  };

  const compare = async () => {
    const source = pasting ? new File([pasted.trim()], "Texto pegado.txt", { type: "text/plain" }) : file;
    if (!source) return;
    setBusy("reading");
    setError(null);
    try {
      const data = { fileBase64: await toBase64(source), fileName: source.name };
      const preview = isTrip
        ? await previewTrip.mutateAsync({ tripId: target.id, data })
        : await previewItinerary.mutateAsync({ itineraryId: target.id, data });
      setResult(preview);
      setSelected(new Set(preview.changes.filter(c => c.selected).map(c => c.id)));
    } catch (err) {
      setError(getApiErrorMessage(err, "El servidor no ha respondido a tiempo. Vuelve a intentarlo o pega el texto del itinerario."));
    } finally {
      setBusy(null);
    }
  };

  const apply = async () => {
    if (!result) return;
    setBusy("saving");
    setError(null);
    try {
      const data = { changes: result.changes.filter(c => selected.has(c.id)).map(c => c.change) };
      const { applied } = isTrip
        ? await applyTrip.mutateAsync({ tripId: target.id, data })
        : await applyItinerary.mutateAsync({ itineraryId: target.id, data });
      const base = isTrip ? "trips" : "itineraries";
      await qc.invalidateQueries({
        // La ficha, sus días y los listados y catálogos que muestran estos mismos datos.
        predicate: q => {
          const key = String(q.queryKey[0]);
          return key.startsWith(`/api/${base}`) || key.startsWith("/api/me/trips") || key.startsWith("/api/hotels") || key.startsWith("/api/activities");
        },
      });
      toast({ title: applied === 1 ? "1 cambio guardado" : `${applied} cambios guardados` });
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, "No se han podido guardar los cambios. No se ha modificado nada."));
      setBusy(null);
    }
  };

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const groups = new Map<number | null, DocumentChange[]>();
  for (const c of result?.changes ?? []) groups.set(c.dayNumber, [...(groups.get(c.dayNumber) ?? []), c]);
  const hasChanges = !!result && result.changes.length > 0;

  return (
    <Dialog open onOpenChange={open => !open && !busy && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{result ? "Revisa los cambios" : "Actualizar con un documento"}</DialogTitle>
          <DialogDescription className="text-[15px] leading-[21px]">
            {!result
              ? `Sube el documento nuevo. Lo comparamos con el ${what} y eliges qué cambios guardar.`
              : hasChanges
                ? "Se guardan solo los marcados. Repásalos: la lectura del documento es automática y puede equivocarse."
                : `No hemos encontrado diferencias: el ${what} ya coincide con este documento.`}
          </DialogDescription>
        </DialogHeader>

        {!result && (
          <div className="space-y-3">
            <input ref={inputRef} type="file" accept=".pdf,.txt,.docx,.md,.xlsx" className="hidden" aria-label="Documento nuevo"
              onChange={e => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />

            {pasting ? (
              <Textarea aria-label="Texto del documento" rows={9} value={pasted} disabled={!!busy} onChange={e => setPasted(e.target.value)}
                placeholder="Pega aquí el texto, por ejemplo el correo de la agencia" />
            ) : file ? (
              <div className="p-3 pl-4 rounded-[16px] bg-card flex items-center gap-3">
                <FileText className="w-5 h-5 shrink-0" style={{ color: "var(--text-sec)" }} />
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{file.name}</p>
                  <p className="text-[14px]" style={{ color: "var(--text-sec)" }}>{Math.max(1, Math.round(file.size / 1024))} KB</p>
                </div>
                <button type="button" disabled={!!busy} onClick={() => setFile(null)} aria-label="Quitar el archivo" className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-muted disabled:opacity-50">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => inputRef.current?.click()} className="w-full p-8 rounded-[16px] border-2 border-dashed border-border text-center hover:bg-card transition-colors">
                <FileUp className="w-7 h-7 mx-auto mb-2" style={{ color: "var(--text-sec)" }} />
                <span className="block font-medium">Elegir un archivo</span>
                <span className="block text-[14px]" style={{ color: "var(--text-sec)" }}>PDF, Word, Excel o texto, hasta {MAX_FILE_MB} MB</span>
              </button>
            )}

            <button type="button" disabled={!!busy} onClick={() => { setPasting(v => !v); setError(null); }} className="min-h-11 font-medium text-primary disabled:opacity-50">
              {pasting ? "Subir un archivo" : "Pegar el texto"}
            </button>
          </div>
        )}

        {hasChanges && (
          <div className="space-y-4">
            {[...groups].map(([day, changes]) => (
              <section key={day ?? "trip"}>
                <h3 className="font-medium mb-1.5">{day == null ? "Todo el viaje" : `Día ${day}`}</h3>
                <div className="rounded-[16px] bg-card overflow-hidden">
                  {changes.map(c => <ChangeRow key={c.id} change={c} checked={selected.has(c.id)} onToggle={() => toggle(c.id)} />)}
                </div>
              </section>
            ))}
          </div>
        )}

        {!!result?.missingDays.length && (
          <p className="text-[15px] leading-[21px] p-4 rounded-[16px]" style={{ background: "var(--soft)" }}>
            El documento no menciona {dayList(result.missingDays)}. {result.missingDays.length === 1 ? "No se borra: si ya no hace falta, elimínalo desde el programa." : "No se borran: si ya no hacen falta, elimínalos desde el programa."}
          </p>
        )}
        {hasChanges && notifiesTravelers && (
          <p className="text-[15px]" style={{ color: "var(--text-sec)" }}>Al guardar, los viajeros que ya aceptaron la invitación recibirán un email.</p>
        )}
        {busy === "reading" && <p role="status" className="text-[15px]" style={{ color: "var(--text-sec)" }}>Leyendo el documento. Puede tardar un par de minutos.</p>}
        {error && <p role="alert" className="text-[15px]" style={{ color: "var(--red)" }}>{error}</p>}

        <DialogFooter className="gap-2 sm:space-x-0">
          {result && !hasChanges ? (
            <Button type="button" className="min-h-11" onClick={onClose}>Cerrar</Button>
          ) : (
            <>
              <Button type="button" variant="secondary" className="min-h-11" disabled={!!busy} onClick={onClose}>Cancelar</Button>
              {result ? (
                <Button type="button" className="min-h-11" disabled={!!busy || selected.size === 0} onClick={() => void apply()}>
                  {busy === "saving" && <Loader2 className="animate-spin" />}
                  {busy === "saving" ? "Guardando…" : selected.size === 1 ? "Guardar 1 cambio" : `Guardar ${selected.size} cambios`}
                </Button>
              ) : (
                <Button type="button" className="min-h-11" disabled={!!busy || !canCompare} onClick={() => void compare()}>
                  {busy === "reading" && <Loader2 className="animate-spin" />}
                  {busy === "reading" ? "Comparando…" : "Comparar"}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
