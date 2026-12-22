import assert from "node:assert/strict";
import { test } from "node:test";
import { inPolygon, polygonTest } from "../src/scene/polygon.ts";

test("la prova a fasce dà lo stesso esito della prova completa", () => {
  // contorno a stella irregolare, con lati orizzontali e verticali
  const star = Array.from({ length: 41 }, (_, i) => {
    const r = i % 2 ? 40 : 95 + 7 * Math.sin(i);
    const a = (i / 41) * 2 * Math.PI;
    return [r * Math.cos(a), r * Math.sin(a)] as [number, number];
  });
  const square: [number, number][] = [[0, 0], [50, 0], [50, 25], [20, 25], [20, 60], [0, 60]];
  for (const p of [star, square]) {
    const f = polygonTest(p);
    for (let s = -110; s <= 110; s += 2.5) for (let y = -110; y <= 110; y += 2.5) assert.equal(f(s, y), inPolygon(s, y, p), `(${s}, ${y})`);
  }
});
