import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { CloudOff } from "lucide-react";
import { AuthUserRole } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { savedAt, useOffline } from "@/lib/offline";

function fmtSavedAt(date: Date): string {
  const time = date.toLocaleTimeString("es-ES", { hour: "numeric", minute: "2-digit" });
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  if (date >= midnight) return `hoy a las ${time}`;
  midnight.setDate(midnight.getDate() - 1);
  if (date >= midnight) return `ayer a las ${time}`;
  return `el ${date.toLocaleDateString("es-ES", { day: "numeric", month: "long" })} a las ${time}`;
}

/** Aviso de que no hay red y de cuándo es lo que se está viendo (#184). */
export function OfflineBanner() {
  const offline = useOffline();
  const [location] = useLocation();
  const { user } = useAuth();
  const qc = useQueryClient();
  // undefined = todavía no se ha mirado.
  const [date, setDate] = useState<Date | null | undefined>(undefined);
  const [retrying, setRetrying] = useState(false);

  const isTraveler = user?.role === AuthUserRole.traveler;
  const tripId = location.match(/^\/traveler\/trips\/(\d+)/)?.[1];
  const source = !isTraveler ? null : tripId ? `/api/me/trips/${tripId}` : "/api/me/trips";

  useEffect(() => {
    setDate(undefined);
    if (!offline || !source) return;
    let current = true;
    savedAt(source).then(d => { if (current) setDate(d); }).catch(() => {});
    return () => { current = false; };
  }, [offline, source]);

  if (!offline) return null;

  const retry = async () => {
    setRetrying(true);
    await qc.invalidateQueries().catch(() => {});
    setRetrying(false);
  };

  return (
    <div role="status" className="flex items-center gap-3 px-4 lg:px-8 py-2 border-b border-border" style={{ background: "var(--duna)", color: "var(--noche)" }}>
      <CloudOff className="w-5 h-5 shrink-0" strokeWidth={1.7} />
      <p className="flex-1 min-w-0 text-[15px] leading-5">
        <span className="font-medium">Sin conexión.</span>{" "}
        {!isTraveler
          ? "Para ver y cambiar los datos hace falta red."
          : date ? `Ves lo guardado ${fmtSavedAt(date)}.`
          : date === null && "Esto no se ha guardado en este dispositivo."}
      </p>
      <button onClick={retry} disabled={retrying} className="shrink-0 min-h-11 px-3 text-[15px] font-medium underline underline-offset-4 disabled:opacity-60">
        {retrying ? "Probando…" : "Reintentar"}
      </button>
    </div>
  );
}

/** En lugar de una sección que no está guardada, en vez de decir que está vacía. */
export function OfflineNotice({ children }: { children: string }) {
  return (
    <div className="bg-card rounded-[22px] p-8 text-center">
      <CloudOff className="w-8 h-8 mx-auto mb-3" strokeWidth={1.7} style={{ color: "var(--text-sec)" }} />
      <p className="text-[17px] leading-6 max-w-[42ch] mx-auto">{children}</p>
    </div>
  );
}
