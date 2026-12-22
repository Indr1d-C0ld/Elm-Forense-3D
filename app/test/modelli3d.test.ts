// I modelli esportati da Blender: file interi, normali unitarie e facce rivolte all'esterno.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

for (const name of ["ss100x", "persone", "veicoli", "arredi"]) {
  test(`${name}: geometria e verso delle facce`, () => {
    const base = new URL(`../public/models/${name}`, import.meta.url);
    const meta = JSON.parse(readFileSync(`${base.pathname}.json`, "utf8"));
    const file = readFileSync(`${base.pathname}.bin`);
    const bin = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    let out = 0;
    let all = 0;
    for (const c of meta.chunks) {
      assert.ok(meta.materials[c.material], `${c.name}: materiale ${c.material}`);
      const p = new Float32Array(bin, c.positions, c.vertices * 3);
      const n = new Float32Array(bin, c.normals, c.vertices * 3);
      const idx = new Uint32Array(bin, c.index, c.indices);
      assert.ok(p.every(Number.isFinite), c.name);
      for (let k = 0; k < idx.length; k += 3) {
        const [a, b, d] = [idx[k]! * 3, idx[k + 1]! * 3, idx[k + 2]! * 3];
        assert.ok(Math.max(a, b, d) < p.length, `${c.name}: indice fuori dal buffer`);
        const u = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
        const v = [p[d]! - p[a]!, p[d + 1]! - p[a + 1]!, p[d + 2]! - p[a + 2]!];
        const x = (u[1]! * v[2]! - u[2]! * v[1]!) * n[a]! + (u[2]! * v[0]! - u[0]! * v[2]!) * n[a + 1]! + (u[0]! * v[1]! - u[1]! * v[0]!) * n[a + 2]!;
        if (Math.abs(x) < 1e-9) continue;
        all++;
        // scena sinistrorsa: per una faccia rivolta all'esterno il prodotto dei lati è opposto alla normale
        if (x < 0) out++;
      }
    }
    assert.ok(out / all > 0.98, `solo ${((100 * out) / all).toFixed(1)}% delle facce rivolte all'esterno`);
  });
}
