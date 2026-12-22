import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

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

export default defineConfig({
  plugins: [react(), tailwindcss(), packModels()],
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version) },
  worker: { format: "es" },
  build: {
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
