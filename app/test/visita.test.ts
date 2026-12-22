// La visita guidata: tappe dentro l'evento, camere esistenti e numeri dei testi uguali a quelli del modello.
import assert from "node:assert/strict";
import test from "node:test";
import { EVENT_CAMERAS } from "../src/forense/cameras.ts";
import { DEFAULT_ENV, PRESET_COMMISSION, PRESET_FENCE, evaluateThesis, plazaOf } from "../src/forense/model.ts";
import { rateThesis } from "../src/forense/rating.ts";
import { EVENT_FRAMES } from "../src/forense/route.ts";
import { TOUR } from "../src/forense/tour.ts";

test("visita: tappe e inquadrature valide", () => {
  for (const s of TOUR) {
    assert.ok(s.from >= EVENT_FRAMES.start && s.to <= EVENT_FRAMES.end && s.from <= s.to, s.title);
    for (const v of [s.view, s.split?.view]) if (v?.startsWith("ev:")) assert.ok(EVENT_CAMERAS.some((c) => `ev:${c.id}` === v), v);
    // ogni tratto si guarda in meno di venti secondi
    assert.ok((s.to - s.from) / DEFAULT_ENV.fps / s.speed < 20, `${s.title}: tratto troppo lungo`);
  }
});

test("visita: i numeri dei testi sono quelli del modello", () => {
  const plaza = plazaOf(DEFAULT_ENV);
  const [a, b] = [PRESET_COMMISSION, PRESET_FENCE].map((t) => rateThesis(t, evaluateThesis(t, DEFAULT_ENV, plaza), DEFAULT_ENV).index);
  const all = TOUR.map((s) => s.text).join(" ");
  assert.ok(all.includes(`La tesi A ottiene ${a} su 100, la tesi B ${b}`), `indici ${a} e ${b}`);
  assert.ok(all.includes(`colpito a Z${PRESET_COMMISSION.shots[0]!.frame}, nella tesi B a Z${PRESET_FENCE.shots[0]!.frame}`));
  const r = evaluateThesis(PRESET_COMMISSION, DEFAULT_ENV, plaza).shots;
  const gap = r[1]!.muzzleTime - r[0]!.muzzleTime;
  assert.ok(all.includes(`${gap.toFixed(2).replace(".", ",")} secondi`), `intervallo ${gap}`);
});
