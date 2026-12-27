import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

// PORT is only needed for the dev server — vite build doesn't use it.
const rawPort = process.env.PORT;
const port = rawPort ? Number(rawPort) : undefined;

if (rawPort && (Number.isNaN(port) || (port ?? 0) <= 0)) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// BASE_PATH must be "/" in production; default to it when not provided.
const basePath = process.env.BASE_PATH ?? "/";

// Archivos de public/ que la web necesita también sin red.
const OFFLINE_PUBLIC_FILES = ["/favicon.svg", "/icon-192.png", "/manifest.webmanifest"];

/**
 * Publica sw.js (#184) con la lista de archivos de esta compilación. La versión sale de su
 * contenido: si nada cambia, los navegadores no vuelven a descargar la web.
 */
function serviceWorker(): Plugin {
  return {
    name: "lugendo-service-worker",
    apply: "build",
    enforce: "post",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const template = readFileSync(path.resolve(import.meta.dirname, "sw/sw.js"), "utf8");
        const html = bundle["index.html"];
        if (html?.type !== "asset") this.error("No se ha encontrado index.html para sw.js");
        const files = Object.keys(bundle).filter((f) => /^assets\/.+\.(m?js|css)$/.test(f)).sort();
        const assets = ["/", ...files.map((f) => `/${f}`), ...OFFLINE_PUBLIC_FILES];
        const version = createHash("sha256")
          .update(template).update(html.source).update(assets.join()).digest("hex").slice(0, 12);
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: template
            .replace('"__VERSION__"', () => JSON.stringify(version))
            .replace("= __ASSETS__", () => `= ${JSON.stringify(assets)}`),
        });
      },
    },
  };
}

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    serviceWorker(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    ...(port !== undefined && { port, strictPort: true }),
    host: "0.0.0.0",
    allowedHosts: true,
    // Local dev only: forwards API calls to the api-server dev instance
    // (see CLAUDE.md) so relative /api/... fetches from customFetch work
    // without needing setBaseUrl. Not used in production, where the built
    // frontend and API are served from the same origin already.
    proxy: {
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
    fs: {
      strict: true,
    },
  },
  preview: {
    ...(port !== undefined && { port }),
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
