import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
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
