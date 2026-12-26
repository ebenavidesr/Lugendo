import { LugendoCompass } from "@/components/logo";

/** Espera a pantalla completa: la brújula de Lugendo busca el norte. */
export function LoadingScreen({ label = "Cargando…" }: { label?: string }) {
  return (
    <div role="status" className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background font-sans">
      <LugendoCompass size={64} variant="light" className="compass-seeking" />
      <p className="text-[17px]" style={{ color: "var(--text-sec)" }}>{label}</p>
    </div>
  );
}
