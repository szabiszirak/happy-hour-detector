/// <reference types="vitest" />
import { createHash } from "node:crypto";
import { build as esbuild } from "esbuild";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// a public/ mappából előre letöltendő fájlok (a térkép és a hely-ikonok nem – azok használat közben kerülnek a gyorsítótárba)
const PUBLIC_PRECACHE = [
  "manifest.webmanifest",
  "app-icons/icon-192.png",
  "app-icons/icon-512.png",
  "app-icons/icon-maskable-192.png",
  "app-icons/icon-maskable-512.png",
  "app-icons/apple-touch-icon.png",
  "app-icons/favicon-64.png",
];

/**
 * Telepíthető app (PWA): a build végén lefordítja a service workert (src/sw.ts → sw.js), és beleírja
 * az app fájljainak listáját meg a tartalmukból számolt verziót (új build → új verzió → „Frissítés” sáv).
 */
function serviceWorker(): Plugin {
  return {
    name: "hhd-sw",
    apply: "build",
    enforce: "post",
    async generateBundle(_opts, bundle) {
      const hash = createHash("sha256");
      const files: string[] = [];
      for (const [name, item] of Object.entries(bundle)) {
        if (name.endsWith(".map") || name === "sw.js") continue;
        files.push(name);
        hash.update(name).update(item.type === "chunk" ? item.code : typeof item.source === "string" ? item.source : Buffer.from(item.source));
      }
      const fs = await import("node:fs");
      for (const p of PUBLIC_PRECACHE) hash.update(p).update(fs.readFileSync(`public/${p}`));
      const list = ["index.html", ...files.filter((f) => f !== "index.html").sort(), ...PUBLIC_PRECACHE];
      const out = await esbuild({
        entryPoints: ["src/sw.ts"],
        bundle: true,
        write: false,
        format: "iife",
        minify: true,
        target: "es2019",
        define: { __PRECACHE__: JSON.stringify(list), __VERSION__: JSON.stringify(hash.digest("hex").slice(0, 12)) },
      });
      this.emitFile({ type: "asset", fileName: "sw.js", source: out.outputFiles[0].text });
    },
  };
}

// `npm run build`        -> normál, többfájlos build (pl. Firebase Hosting / Netlify) – telepíthető appként is.
// `npm run build:single` -> egyetlen HTML fájl (demó link, offline bemutató) – service worker nélkül.
export default defineConfig(({ mode }) => ({
  // relatív útvonalak: így a GitHub Pages alkönyvtárában (/happy-hour-detector/) is működik
  base: "./",
  plugins: mode === "single" ? [react(), viteSingleFile()] : [react(), serviceWorker()],
  build: {
    outDir: mode === "single" ? "dist-single" : "dist",
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: "node",
  },
}));
