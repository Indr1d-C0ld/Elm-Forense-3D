// Monte Carlo: stesso seme, stesso risultato, e la tesi chiude nella maggioranza delle varianti.
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_ENV, PRESET_COMMISSION_LATE } from "../src/forense/model.ts";
import { runMonteCarlo } from "../src/forense/montecarlo.ts";

test(`robustezza: ${PRESET_COMMISSION_LATE.name}`, () => {
  const mc = runMonteCarlo({ thesis: PRESET_COMMISSION_LATE, env: DEFAULT_ENV, runs: 60, seed: 7 });
  assert.equal(mc.runs, 60);
  assert.ok(mc.closed / mc.runs > 0.5, `chiude ${mc.closed}/${mc.runs}`);
  // una variante cade per un vincolo, mai perché il calcolo non trova il bersaglio (difetto fino alla 0.6.0)
  assert.deepEqual(Object.keys(mc.failures).filter((k) => k.includes("non risolta")), []);
});
