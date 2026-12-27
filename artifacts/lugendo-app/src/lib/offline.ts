import { useSyncExternalStore } from "react";
import type { TravelerTripDetail, TripDocument } from "@workspace/api-client-react";
import { getGetTripDocumentContentUrl } from "@workspace/api-client-react";

/**
 * Consulta sin conexión (#184), lado de la página. Los datos del viaje los guarda solo
 * sw/sw.js al pasar por la red; los documentos se guardan aquí cuando la persona lo pide.
 * Los nombres de los almacenes se comparten con sw/sw.js.
 */
const DATA = "lugendo-data";
const DOCS = "lugendo-docs";
const PRIVATE_CACHES = [DATA, DOCS, "lugendo-photos"];
const SAVED_AT = "x-lugendo-saved-at";

export const offlineSupported = "caches" in window && "serviceWorker" in navigator;

// ─── ¿Hay conexión? ──────────────────────────────────────────────────────────

let offline = !navigator.onLine;
const listeners = new Set<() => void>();
let onReconnect: () => void = () => {};
let lastRefresh = 0;
let refreshTimer: number | undefined;
let probeTimer: number | undefined;

/** Pregunta al servidor si ya responde; el service worker avisa del resultado. */
function probe() {
  if (navigator.onLine && document.visibilityState === "visible") void fetch("/api/auth/me").catch(() => {});
}

function setOffline(next: boolean) {
  if (offline === next) return;
  offline = next;
  listeners.forEach((l) => l());
  window.clearInterval(probeTimer);
  window.clearTimeout(refreshTimer);
  if (next) {
    // Con mala cobertura el navegador cree que hay red y no avisa de cuándo vuelve de verdad.
    probeTimer = window.setInterval(probe, 10_000);
    return;
  }
  // Al volver la red se cambia lo guardado por lo actual. Con margen entre veces: un servidor
  // muy lento alterna entre "guardado" y "de la red" y no debe provocar peticiones en bucle.
  const wait = Math.max(0, lastRefresh + 30_000 - Date.now());
  refreshTimer = window.setTimeout(() => { lastRefresh = Date.now(); onReconnect(); }, wait);
}

export const isOffline = () => offline;

export function useOffline(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, isOffline);
}

/** Se llama una vez al arrancar, antes de pedir ningún dato. */
export function watchConnection(refresh: () => void) {
  onReconnect = refresh;
  if (offline) probeTimer = window.setInterval(probe, 10_000);
  window.addEventListener("offline", () => setOffline(true));
  window.addEventListener("online", () => setOffline(false));
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
    if (event.data?.type !== "lugendo-source") return;
    setOffline(event.data.source === "saved" || !navigator.onLine);
  });
  navigator.serviceWorker.startMessages();
}

/** Solo para quien ha iniciado sesión: las páginas públicas no descargan nada de más. */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

// ─── Datos del viaje ─────────────────────────────────────────────────────────

/** Cuándo se guardó lo que se ve sin red en una ruta de la API. */
export async function savedAt(path: string): Promise<Date | null> {
  if (!offlineSupported) return null;
  const res = await (await caches.open(DATA)).match(path).catch(() => undefined);
  const value = res?.headers.get(SAVED_AT);
  return value ? new Date(value) : null;
}

const lastSaved = new Map<number, number>();

/**
 * Pide lo que hace falta para consultar un viaje sin red; el service worker lo guarda al pasar.
 * No incluye los avisos de seguridad (abrirlos los marca como leídos) ni el equipaje (abrirlo
 * crea la lista): esos se guardan cuando la persona los abre.
 */
export async function saveTripData(tripId: number) {
  if (!import.meta.env.PROD || !offlineSupported || offline) return;
  if (Date.now() - (lastSaved.get(tripId) ?? 0) < 5 * 60_000) return;
  lastSaved.set(tripId, Date.now());
  try {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      // Primera visita: el service worker toma el control poco después de instalarse.
      await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
    }
    // Primero de quién es la sesión: sin eso el service worker no guarda nada.
    if (!(await savedAt("/api/auth/me"))) await fetch("/api/auth/me");
    const base = `/api/me/trips/${tripId}`;
    const [trip] = await Promise.all([
      fetch(base), fetch("/api/me/trips"), fetch(`${base}/notes`), fetch(`${base}/checklist`),
      fetch(`${base}/checklist/suggestions`), fetch(`${base}/documents`), fetch(`${base}/links`),
      fetch(`/api/trips/${tripId}/members`),
    ]);
    if (!trip.ok) return;
    const { days } = (await trip.json()) as TravelerTripDetail;
    for (const { photoUrl } of days) if (photoUrl?.startsWith("/api/")) await fetch(photoUrl);
  } catch {
    lastSaved.delete(tripId);
  }
}

// ─── Documentos ──────────────────────────────────────────────────────────────

let generation = 0;

const contentUrl = (doc: Pick<TripDocument, "id" | "tripId">) => getGetTripDocumentContentUrl(doc.tripId, doc.id);

/** Identificadores de los documentos del viaje que están guardados en este dispositivo. */
export async function savedDocumentIds(tripId: number): Promise<Set<number>> {
  if (!offlineSupported) return new Set();
  const keys = await (await caches.open(DOCS)).keys();
  const ids = keys
    .map((k) => new URL(k.url).pathname.match(/^\/api\/me\/trips\/(\d+)\/documents\/(\d+)\//))
    .filter((m) => m && Number(m[1]) === tripId)
    .map((m) => Number(m![2]));
  return new Set(ids);
}

export async function saveDocument(doc: TripDocument): Promise<void> {
  const startedIn = generation;
  const res = await fetch(contentUrl(doc), { credentials: "include" });
  if (!res.ok) throw new Error(`No se pudo descargar el documento (${res.status})`);
  // Se descarga entero antes de guardarlo: un corte a medias no debe parecer un archivo válido.
  const blob = await res.blob();
  const expected = res.headers.get("content-encoding") ? null : res.headers.get("content-length");
  if (expected && Number(expected) !== blob.size) throw new Error("El documento ha llegado incompleto");
  const cache = await caches.open(DOCS);
  // Si entretanto se ha cerrado la sesión, no se guarda.
  if (startedIn !== generation) return;
  await cache.put(contentUrl(doc), new Response(blob, { headers: { "content-type": doc.mimeType } }));
}

export async function readSavedDocument(doc: TripDocument): Promise<Blob | null> {
  if (!offlineSupported) return null;
  const res = await (await caches.open(DOCS)).match(contentUrl(doc));
  if (!res) return null;
  return new Blob([await res.arrayBuffer()], { type: doc.mimeType });
}

export async function forgetDocuments(docs: Pick<TripDocument, "id" | "tripId">[]) {
  if (!offlineSupported) return;
  const cache = await caches.open(DOCS);
  await Promise.all(docs.map((d) => cache.delete(contentUrl(d))));
}

/** Al cerrar sesión no queda nada del viaje en el dispositivo. */
export async function forgetEverything() {
  generation++;
  lastSaved.clear();
  if (offlineSupported) await Promise.all(PRIVATE_CACHES.map((name) => caches.delete(name))).catch(() => {});
}
