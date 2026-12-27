/*
 * Service worker de Lugendo (#184): abre la web y enseña lo guardado cuando no hay red.
 *
 * Reglas:
 *  - La red manda. Lo guardado solo se usa si la red falla o tarda demasiado.
 *  - Solo se guardan consultas (GET) del área del viajero. Al personal de una agencia se le abre
 *    la web, pero en su equipo no se guardan datos de clientes.
 *  - Lo guardado es de una única persona: se borra al cerrar sesión y al entrar con otra cuenta.
 *  - Una sesión caducada (401) no borra nada: dura 7 días y un viaje puede durar más.
 *
 * vite.config.ts sustituye __VERSION__ y __ASSETS__ al compilar. Los nombres de los almacenes de
 * datos y documentos se repiten en src/lib/offline.ts: si cambian aquí, cambian allí.
 */
const VERSION = "__VERSION__";
const ASSETS = __ASSETS__;

const SHELL_PREFIX = "lugendo-shell-";
const SHELL = SHELL_PREFIX + VERSION;
const FONTS = "lugendo-fonts";
const DATA = "lugendo-data";
const DOCS = "lugendo-docs";
const PHOTOS = "lugendo-photos";
const PRIVATE_CACHES = [DATA, DOCS, PHOTOS];

const ME = "/api/auth/me";
const SAVED_AT = "x-lugendo-saved-at";
const NAVIGATION_TIMEOUT = 4000;
const DATA_TIMEOUT = 8000;
// Tras una espera agotada, las siguientes consultas no vuelven a esperar tanto.
const DATA_TIMEOUT_WHEN_SLOW = 1000;
const SLOW_PERIOD = 30000;
const ABORT_AFTER = 20000;
const MAX_PHOTOS = 80;

const TRIPS = "/api/me/trips";
const TRIP = /^\/api\/me\/trips\/(\d+)$/;
const TRIP_DOCUMENTS = /^\/api\/me\/trips\/(\d+)\/documents$/;
// Los avisos de seguridad pueden tardar (los consulta en la web oficial): se les espera.
const ADVISORIES = /^\/api\/me\/trips\/\d+\/travel-advisories$/;
const SAVED_DATA = [
  /^\/api\/me\/(trips|profile|countries|travel-profile)$/,
  TRIP,
  /^\/api\/me\/trips\/\d+\/(notes|checklist|checklist\/suggestions|packing-list|documents|links|travel-advisories|countries)$/,
  /^\/api\/trips\/\d+\/members$/,
];
const TRIP_OF = /^\/api\/(?:me\/)?trips\/(\d+)(?:\/|$)/;

// ─── Instalación ─────────────────────────────────────────────────────────────

async function installShell() {
  const cache = await caches.open(SHELL);
  await Promise.all(ASSETS.map(async (path) => {
    const res = await fetch(path, { cache: "reload" });
    const isHtml = (res.headers.get("content-type") || "").includes("text/html");
    // Mientras se propaga una versión, un archivo que aún no existe responde con la portada:
    // guardarla en su lugar rompería la web sin red. Si algo no cuadra, se reintenta otro día.
    if (!res.ok || res.redirected || isHtml !== (path === "/")) throw new Error("No disponible: " + path);
    if (path === "/") {
      const html = await res.clone().text();
      const entries = html.match(/\/assets\/[\w.-]+/g) || [];
      if (!entries.length || entries.some((e) => !ASSETS.includes(e))) throw new Error("Portada de otra versión");
    }
    await cache.put(path, res);
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(installShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Se conserva la versión anterior: puede haber una pestaña abierta que aún la use.
    const shells = (await caches.keys()).filter((k) => k.startsWith(SHELL_PREFIX) && k !== SHELL);
    await Promise.all(shells.slice(0, -1).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// ─── De quién es lo guardado ─────────────────────────────────────────────────

// Cambia cada vez que se borra lo guardado: una respuesta pedida antes ya no se guarda después.
let epoch = 0;

async function purge() {
  epoch++;
  await Promise.all(PRIVATE_CACHES.map((name) => caches.delete(name)));
}

async function savedUser() {
  const res = await (await caches.open(DATA)).match(ME);
  return res ? res.json() : null;
}

/** Copia con la hora a la que se guardó, para poder decirla sin red. */
async function stamped(res) {
  const headers = new Headers(res.headers);
  headers.set(SAVED_AT, new Date().toISOString());
  // El cuerpo ya viene descomprimido.
  headers.delete("content-encoding");
  headers.delete("content-length");
  return new Response(await res.blob(), { status: res.status, headers });
}

async function put(path, res, startedAt) {
  const copy = await stamped(res);
  const cache = await caches.open(DATA);
  if (startedAt === epoch) await cache.put(path, copy);
}

async function rememberUser(res) {
  const user = await res.clone().json().catch(() => null);
  if (!user || !user.id) return;
  const previous = await savedUser();
  if (previous && previous.id !== user.id) await purge();
  await put(ME, res, epoch);
}

async function isTraveler() {
  const user = await savedUser();
  return !!user && user.role === "traveler";
}

/** Borra lo guardado de los viajes (o documentos) que cumplan la condición. */
async function forget(cacheName, shouldForget) {
  const cache = await caches.open(cacheName);
  for (const request of await cache.keys()) {
    if (shouldForget(new URL(request.url).pathname)) await cache.delete(request);
  }
}

/** Lo que ya no está en el servidor, o ya no se comparte con esta persona, tampoco se queda aquí. */
async function reconcile(path, res) {
  const trip = path.match(TRIP);
  if (trip && (res.status === 403 || res.status === 404)) {
    const gone = (p) => (p.match(TRIP_OF) || [])[1] === trip[1];
    await forget(DATA, gone);
    await forget(DOCS, gone);
    return;
  }
  if (!res.ok) return;
  if (path === TRIPS) {
    const ids = new Set((await res.clone().json()).map((t) => String(t.id)));
    const gone = (p) => { const m = p.match(TRIP_OF); return !!m && !ids.has(m[1]); };
    await forget(DATA, gone);
    await forget(DOCS, gone);
    return;
  }
  const documents = path.match(TRIP_DOCUMENTS);
  if (documents) {
    const ids = new Set((await res.clone().json()).map((d) => String(d.id)));
    await forget(DOCS, (p) => {
      const m = p.match(/^\/api\/me\/trips\/(\d+)\/documents\/(\d+)\//);
      return !!m && m[1] === documents[1] && !ids.has(m[2]);
    });
  }
}

// ─── Respuestas ──────────────────────────────────────────────────────────────

const isServerDown = (res) => res.status >= 500;
const after = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Avisa a la página de si está viendo datos recién traídos o guardados. */
async function report(clientId, source) {
  const client = clientId && (await self.clients.get(clientId));
  if (client) client.postMessage({ type: "lugendo-source", source });
}

let slowUntil = 0;

async function onData(event, path) {
  const startedAt = epoch;
  const abort = new AbortController();
  const network = fetch(event.request, { signal: abort.signal }).then(async (res) => {
    slowUntil = 0;
    if (path === ME) {
      if (res.ok) await rememberUser(res.clone());
    } else if (await isTraveler()) {
      const copy = res.clone();
      event.waitUntil((async () => {
        if (startedAt !== epoch) return;
        await reconcile(path, copy);
        if (copy.ok) await put(path, copy, startedAt);
      })().catch(() => {}));
    }
    if (!isServerDown(res)) event.waitUntil(report(event.clientId, "network"));
    return res;
  });
  event.waitUntil(network.catch(() => {}));

  const saved = await (await caches.open(DATA)).match(path);
  if (!saved) return network;
  const timedOut = Symbol();
  const patience = ADVISORIES.test(path)
    ? []
    : [after(Date.now() < slowUntil ? DATA_TIMEOUT_WHEN_SLOW : DATA_TIMEOUT).then(() => timedOut)];
  let res = await Promise.race([network.catch(() => null), ...patience]);
  if (res === timedOut) {
    slowUntil = Date.now() + SLOW_PERIOD;
    // Se le da un margen por si acaba llegando; después se corta para no ocupar la conexión.
    const settled = network.then(() => true, () => true);
    event.waitUntil(Promise.race([settled, after(ABORT_AFTER)]).then((done) => { if (!done) abort.abort(); }));
    res = null;
  }
  if (res && !isServerDown(res)) return res;
  // Si entretanto se ha cerrado la sesión, no se enseña lo que había.
  if (startedAt !== epoch) return res || Response.error();
  event.waitUntil(report(event.clientId, "saved"));
  return saved;
}

async function onNavigation(event) {
  const network = fetch(event.request);
  event.waitUntil(network.catch(() => {}));
  const saved = await (await caches.open(SHELL)).match("/");
  if (!saved) return network;
  const res = await Promise.race([network.catch(() => null), after(NAVIGATION_TIMEOUT)]);
  return res && !isServerDown(res) ? res : saved;
}

async function onAsset(request) {
  return (await caches.match(new URL(request.url).pathname)) || fetch(request);
}

async function onFont(request) {
  const cache = await caches.open(FONTS);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const res = await fetch(request.url, { mode: "cors", credentials: "omit" });
  if (res.ok) await cache.put(request.url, res.clone());
  return res;
}

async function onPhoto(request, path) {
  const startedAt = epoch;
  const cache = await caches.open(PHOTOS);
  const saved = await cache.match(path);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.status === 200 && startedAt === epoch && (await isTraveler())) {
    await cache.put(path, res.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, -MAX_PHOTOS).map((k) => cache.delete(k)));
  }
  return res;
}

async function onSession(request, path) {
  const res = await fetch(request);
  if (res.ok) {
    if (path === "/api/auth/logout") await purge();
    else await rememberUser(res.clone());
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const path = url.pathname;

  if (url.origin !== self.location.origin) {
    if (request.method === "GET" && /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
      event.respondWith(onFont(request));
    }
    return;
  }
  if (request.method === "POST" && /^\/api\/auth\/(login|register|logout)$/.test(path)) {
    event.respondWith(onSession(request, path));
    return;
  }
  if (request.method !== "GET") return;
  if (path.startsWith("/api/")) {
    if (request.mode === "navigate" || url.search) return;
    if (path.startsWith("/api/storage/public-objects/")) event.respondWith(onPhoto(request, path));
    else if (path === ME || SAVED_DATA.some((r) => r.test(path))) event.respondWith(onData(event, path));
    return;
  }
  if (request.mode === "navigate") {
    // Un archivo suelto (el PDF de términos, por ejemplo) no es una pantalla de la web.
    if (!/\.\w+$/.test(path)) event.respondWith(onNavigation(event));
    return;
  }
  if (ASSETS.includes(path) || path.startsWith("/assets/")) event.respondWith(onAsset(request));
});
