import { useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

/** Una página. Se dibuja al acercarse a la pantalla y se libera al alejarse: el móvil tiene poca memoria. */
function PdfPage({ pdf, number, ratio }: { pdf: PDFDocumentProxy; number: number; ratio: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [aspect, setAspect] = useState(ratio);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      // El margen solo cuenta respecto a la caja que se desplaza.
      root: boxRef.current!.closest("[data-pdf-scroll]"), rootMargin: "100% 0px",
    });
    observer.observe(boxRef.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    if (!near) { canvas.width = canvas.height = 0; return; }
    let cancelled = false;
    let task: { cancel: () => void } | undefined;
    (async () => {
      const page = await pdf.getPage(number);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      setAspect(base.height / base.width);
      // Más resolución que la de la pantalla, para poder ampliar con los dedos.
      const pixels = Math.min(boxRef.current!.clientWidth * Math.max(window.devicePixelRatio, 2) * 1.25, 2000);
      const viewport = page.getViewport({ scale: pixels / base.width });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const render = page.render({ canvasContext: canvas.getContext("2d")!, viewport });
      task = render;
      await render.promise;
    })().catch(() => { /* cancelada al alejarse o al cerrar */ });
    return () => { cancelled = true; task?.cancel(); };
  }, [near, pdf, number]);

  return (
    <div ref={boxRef} className="bg-white shadow-sm" style={{ aspectRatio: `1 / ${aspect}` }}>
      <canvas ref={canvasRef} role="img" aria-label={`Página ${number} de ${pdf.numPages}`} className="block w-full h-full" />
    </div>
  );
}

/**
 * Visor de PDF propio (#184): el del navegador no abre archivos guardados en el iPhone y dentro
 * de una página solo enseña la primera hoja.
 */
export default function PdfViewer({ file }: { file: Blob }) {
  const [pdf, setPdf] = useState<{ doc: PDFDocumentProxy; ratio: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<typeof getDocument> | undefined;
    setPdf(null);
    setFailed(false);
    (async () => {
      const data = await file.arrayBuffer();
      if (cancelled) return;
      task = getDocument({ data, isEvalSupported: false });
      const doc = await task.promise;
      const { width, height } = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (!cancelled) setPdf({ doc, ratio: height / width });
    })().catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; void task?.destroy(); };
  }, [file]);

  if (failed) return <p className="p-8 text-center text-[17px]">No se puede mostrar este PDF aquí. Prueba a descargarlo.</p>;
  if (!pdf) return <p role="status" className="p-8 text-center text-[17px]" style={{ color: "var(--text-sec)" }}>Abriendo el documento…</p>;
  return (
    <div className="p-3 space-y-3" style={{ background: "var(--arena)" }}>
      {Array.from({ length: pdf.doc.numPages }, (_, i) => (
        <PdfPage key={i} pdf={pdf.doc} number={i + 1} ratio={pdf.ratio} />
      ))}
    </div>
  );
}
