import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { inglese } from "./lang/en.ts";
import { traduci } from "./lang/testi.ts";

/** Lingua da costruire: `LINGUA=en` traduce il codice e scrive in dist/en, accanto alla versione italiana. */
const EN = process.env.LINGUA === "en";

/** Copia gzip dei modelli binari, che il server manderebbe interi: la apre scene/download.ts. */
const packModels = (): Plugin => {
  let dir = "";
  return {
    name: "modelli-compressi",
    apply: "build",
    configResolved: (c) => {
      dir = `${resolve(c.root, c.build.outDir)}/models/`;
    },
    closeBundle() {
      for (const f of readdirSync(dir)) if (f.endsWith(".bin")) writeFileSync(`${dir}${f}z`, gzipSync(readFileSync(dir + f), { level: 9 }));
    },
  };
};

/** Versione inglese: i testi si traducono qui, prima di ogni altro passaggio. */
const translate = (): Plugin => {
  const root = import.meta.dirname;
  return {
    name: "versione-inglese",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0]!;
      if (!file.startsWith(`${root}/src/`) || !/\.tsx?$/.test(file) || file.endsWith(".d.ts")) return null;
      return { code: traduci(code, file.slice(root.length + 1), inglese), map: null };
    },
    transformIndexHtml: {
      order: "pre",
      handler: (html) => html.replace(/<html lang="it">/, '<html lang="en">').replace(/(<meta name="description" content=")[^"]*/, `$1${DESCRIPTION_EN}`),
    },
  };
};
const DESCRIPTION_EN = "Interactive 3D reconstruction of Dealey Plaza, November 22, 1963: two theories, trajectories, ballistics through the bodies, acoustics and films, compared with the documented measurements.";

/** Ogni versione dichiara dove sta l'altra, e l'icona è quella della radice. */
const alternates = (): Plugin => {
  let base = "/";
  return {
    name: "lingue",
    configResolved: (c) => {
      base = EN ? c.base.replace(/en\/$/, "") : c.base;
    },
    transformIndexHtml: {
      order: "post",
      handler: (html) => ({
        html: html.replace(/href="[^"]*favicon\.svg"/, `href="${base}favicon.svg"`),
        tags: [
          ["it", base],
          ["en", `${base}en/`],
        ].map(([hreflang, href]) => ({ tag: "link", attrs: { rel: "alternate", hreflang: hreflang!, href: href! } })),
      }),
    },
  };
};

export default defineConfig({
  base: EN ? "/en/" : "/",
  publicDir: EN ? false : "public",
  plugins: [...(EN ? [translate()] : [packModels()]), react(), tailwindcss(), alternates()],
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version), __LANG__: JSON.stringify(EN ? "en" : "it") },
  worker: { format: "es", plugins: () => (EN ? [translate()] : []) },
  build: {
    outDir: EN ? "dist/en" : "dist",
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        // Motore 3D e React cambiano di rado: in file propri restano nella cache del browser fra una versione e l'altra.
        manualChunks(id) {
          // l'aiuto di Vite per i caricamenti in differita finirebbe nel file del motore, e la pagina lo tirerebbe dentro
          if (id.includes("vite/preload-helper")) return "react";
          if (id.includes("@babylonjs") && !/shaders|ShadersInclude|TextureLoader/i.test(id)) return "babylon";
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
          return undefined;
        },
      },
    },
  },
});
