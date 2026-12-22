/** Per i test: `import("….ts?en")` carica un file, e tutti quelli che importa, tradotto come fa la build inglese. */
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { inglese } from "./en.ts";
import { traduci } from "./testi.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

registerHooks({
  resolve(spec, ctx, next) {
    const r = next(spec, ctx);
    return ctx.parentURL?.endsWith("?en") && r.url.startsWith("file:") && !r.url.includes("?") ? { ...r, url: `${r.url}?en` } : r;
  },
  load(url, ctx, next) {
    const r = next(url, ctx);
    if (!url.endsWith("?en") || r.source == null) return r;
    const code = typeof r.source === "string" ? r.source : new TextDecoder().decode(r.source);
    return { ...r, source: traduci(code, fileURLToPath(url.slice(0, -3)).slice(ROOT.length), inglese) };
  },
});
