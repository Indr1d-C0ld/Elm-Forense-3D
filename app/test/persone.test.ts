// Le persone: file interi e, per gli occupanti, il viso che non si deforma quando la figura si adatta al calcolo.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { fitFigure, skullCenter, type Fit } from "../src/scene/fit.ts";

const dir = new URL("../public/models/", import.meta.url).pathname;
const read = (name: string) => {
  const meta = JSON.parse(readFileSync(`${dir}${name}.json`, "utf8"));
  const b = readFileSync(`${dir}${name}.bin`);
  return { figure: meta.figure, bin: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer };
};

for (const name of ["umani", "alberi"])
  test(`${name}: geometria e atlanti presenti`, () => {
    const { figure, bin } = read(name);
    for (const f of figure) {
      const p = new Float32Array(bin, f.at, f.v * 3);
      const i = new Uint16Array(bin, f.at + f.v * 20, f.i);
      assert.ok(p.every(Number.isFinite), f.id);
      assert.ok(i.every((k) => k < f.v), `${f.id}: indici`);
      for (const a of f.aspetti) assert.ok(existsSync(`${dir}${name}/${a}`), a);
    }
  });

test("occupanti: il viso resta rigido in qualunque postura", () => {
  const { figure, bin } = read("umani");
  const ax = (yaw: number): Fit["torso"] => [[Math.cos(yaw), 0, Math.sin(yaw)], [0, 1, 0], [-Math.sin(yaw), 0, Math.cos(yaw)]];
  for (const id of ["post-dx", "post-sx", "strap-dx", "strap-sx", "autista", "agente"]) {
    const f = figure.find((x: { id: string }) => x.id === id);
    const p = new Float32Array(bin, f.at, f.v * 3);
    const uv = new Uint16Array(bin, f.at + f.v * 16, f.v * 2);
    const [ex, ey, ez] = f.punti.occhi;
    // pelle della testa (casella «testa» dell'atlante), dal sottomento in su, davanti alle orecchie
    const face = Array.from({ length: f.v }, (_, k) => k).filter((k) => uv[k * 2]! / 65535 > 0.63 && uv[k * 2 + 1]! / 65535 > 0.505 && p[k * 3]! > ex - 0.2 && p[k * 3 + 1]! > ey - 0.42);
    assert.ok(face.length > 100, id);
    const c = skullCenter(f.punti);
    for (const [head, yaw] of [[[0.15, 2.05, 0], 0], [[0.3, 2.7, 0.1], 0.5], [[0, 1.8, -0.3], -0.6]] as const) {
      const q = fitFigure(p, new Float32Array(p.length), f.punti, { head, torso: ax(0), skull: ax(yaw), floor: -0.8, legYaw: 0 }).p;
      let worst = 0;
      for (const k of face) {
        const a = Math.hypot(p[k * 3]! - c[0], p[k * 3 + 1]! - c[1], p[k * 3 + 2]! - c[2]);
        const b = Math.hypot(q[k * 3]! - head[0], q[k * 3 + 1]! - head[1], q[k * 3 + 2]! - head[2]);
        worst = Math.max(worst, Math.abs(a - b));
      }
      assert.ok(worst < 0.01, `${id}: un punto del viso si sposta di ${(worst * 12).toFixed(2)} in rispetto al cranio`);
    }
    assert.ok(Number.isFinite(ez));
  }
});
