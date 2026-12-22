/**
 * Scarica un modello binario. Nel sito pubblicato accanto a ogni .bin c'è la copia gzip (.binz, vedi vite.config.ts):
 * si usa quella e la si apre qui, perché il server non comprime i file binari.
 */
export async function fetchBin(base: string): Promise<ArrayBuffer> {
  if (import.meta.env.PROD && typeof DecompressionStream !== "undefined") {
    const r = await fetch(`${base}.binz`);
    if (r.ok && r.body) return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  }
  const r = await fetch(`${base}.bin`);
  if (!r.ok) throw new Error(`${base}.bin: ${r.status}`);
  return r.arrayBuffer();
}
