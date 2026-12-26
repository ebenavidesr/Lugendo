import { useState } from "react";
import { Upload, FileText, X, Check } from "lucide-react";
import type { ParsedItinerary } from "@workspace/api-client-react";
import { Textarea } from "@/components/ui/textarea";

// Shared between trip-wizard.tsx and traveler-trip-wizard.tsx — see task #142.

export type NewItineraryMode = "scratch" | "pdf";

export function ItineraryModePicker({ mode, onChange }: { mode: NewItineraryMode | null; onChange: (mode: NewItineraryMode) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 mb-4">
      {(["scratch", "pdf"] as const).map(m => (
        <button
          key={m}
          onClick={() => onChange(m)}
          className="p-4 rounded-[12px] border-2 text-left transition-all"
          style={{ borderColor: mode === m ? "var(--terra)" : "var(--lg-border)", background: mode === m ? "var(--terra-light)" : "white" }}
        >
          <div className="text-[13px] font-medium mb-0.5" style={{ color: "var(--noche)" }}>
            {m === "scratch" ? "Desde cero" : "Subir archivo"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {m === "scratch" ? "Rellena los campos manualmente" : "Sube un archivo o pega texto — la IA extrae la estructura"}
          </div>
        </button>
      ))}
    </div>
  );
}

export function ItineraryUploadPanel({
  fileInputRef,
  pdfFile,
  isParsing,
  parsedItinerary,
  onFileChange,
  onClearFile,
  onSelectFile,
  onParse,
}: {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  pdfFile: File | null;
  isParsing: boolean;
  parsedItinerary: ParsedItinerary | null;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearFile: () => void;
  onSelectFile: (file: File) => void;
  onParse: () => void;
}) {
  const [mode, setMode] = useState<"upload" | "paste">("upload");
  const [pastedText, setPastedText] = useState("");

  const usePastedText = () => {
    const text = pastedText.trim();
    if (!text) return;
    onSelectFile(new File([text], "Texto pegado.txt", { type: "text/plain" }));
  };

  return (
    <div className="space-y-3 pt-2 border-t border-border">
      <input ref={fileInputRef} type="file" accept=".pdf,.txt,.doc,.docx,.md,.xlsx" className="hidden" onChange={onFileChange} />

      {!pdfFile && (
        <div className="flex gap-1 p-1 rounded-[10px] w-fit" style={{ background: "var(--duna)" }}>
          {(["upload", "paste"] as const).map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className="px-3 py-1.5 rounded-[7px] text-[12px] font-medium transition-colors"
              style={{ background: mode === m ? "white" : "transparent", color: mode === m ? "var(--noche)" : "var(--text-sec)" }}
            >
              {m === "upload" ? "Subir archivo" : "Pegar texto"}
            </button>
          ))}
        </div>
      )}

      {!pdfFile && mode === "upload" && (
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full p-8 rounded-[12px] border-2 border-dashed text-center transition-all hover:bg-[var(--arena)]"
          style={{ borderColor: "var(--lg-border)" }}
        >
          <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
          <div className="text-[13px] font-medium mb-0.5" style={{ color: "var(--noche)" }}>Haz clic para subir un archivo</div>
          <div className="text-[11px] text-muted-foreground">PDF, Word, Excel o texto — máx. 10 MB</div>
        </button>
      )}

      {!pdfFile && mode === "paste" && (
        <div className="space-y-2">
          <Textarea
            placeholder="Pega aquí el texto del itinerario — por ejemplo, el cuerpo de un correo de la agencia — o escríbelo a mano…"
            rows={8}
            value={pastedText}
            onChange={e => setPastedText(e.target.value)}
            className="text-[13px]"
          />
          <button
            onClick={usePastedText}
            disabled={!pastedText.trim()}
            className="w-full py-2.5 rounded-[8px] text-[13px] font-medium transition-colors disabled:opacity-40"
            style={{ background: "var(--terra)", color: "var(--arena)" }}
          >
            Usar este texto
          </button>
        </div>
      )}

      {pdfFile && (
        <div className="p-4 rounded-[12px] border border-border flex items-center gap-3" style={{ background: "var(--arena)" }}>
          <div className="w-9 h-9 rounded-[8px] flex items-center justify-center flex-shrink-0" style={{ background: "var(--red-light)" }}>
            <FileText className="w-4 h-4" style={{ color: "var(--red)" }} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-medium truncate" style={{ color: "var(--noche)" }}>{pdfFile.name}</div>
            <div className="text-[11px] text-muted-foreground">{(pdfFile.size / 1024).toFixed(0)} KB</div>
          </div>
          <button onClick={() => { setPastedText(""); onClearFile(); }}>
            <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
          </button>
        </div>
      )}

      {pdfFile && !parsedItinerary && (
        <button
          onClick={onParse}
          disabled={isParsing}
          className="w-full py-2.5 rounded-[8px] text-[13px] font-medium transition-colors"
          style={{ background: "var(--terra)", color: "var(--arena)", opacity: isParsing ? 0.7 : 1 }}
        >
          {isParsing ? "Analizando con IA…" : "Analizar con IA"}
        </button>
      )}

      {parsedItinerary && (
        <div className="p-4 rounded-[12px] border border-border" style={{ background: "var(--green-light)" }}>
          <div className="flex items-center gap-2 mb-2">
            <Check className="w-4 h-4" style={{ color: "var(--green)" }} />
            <span className="text-[13px] font-medium" style={{ color: "var(--green)" }}>Estructura extraída</span>
          </div>
          <div className="text-[12px]" style={{ color: "var(--noche)" }}>
            <strong>{parsedItinerary.name}</strong> · {parsedItinerary.numDays} días
            {parsedItinerary.countries?.length ? ` · ${parsedItinerary.countries.join(", ")}` : ""}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            {parsedItinerary.days.length} días procesados
          </div>
        </div>
      )}
    </div>
  );
}
