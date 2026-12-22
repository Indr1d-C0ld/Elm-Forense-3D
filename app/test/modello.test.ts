// Il modello contro i numeri pubblicati: se una modifica sposta il banco dal rilievo, qui si vede.
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_ENV, PRESET_COMMISSION, PRESET_COMMISSION_LATE, PRESET_FENCE, PUBLISHED, curbPoint, evaluateThesis, plazaOf } from "../src/forense/model.ts";
import { rateReconstruction, rateThesis } from "../src/forense/rating.ts";
import { buildingBoxes, lineBlocked } from "../src/forense/obstacles.ts";
import { EVENT_CAMERAS } from "../src/forense/cameras.ts";
import { eventPose, eventStation } from "../src/forense/route.ts";
import { EVIDENCE } from "../src/forense/evidence.ts";

const env = DEFAULT_ENV;
const plaza = plazaOf(env);
const near = (v: number, ref: number, tol: number, what: string) => assert.ok(Math.abs(v - ref) <= tol, `${what}: ${v} invece di ${ref} ± ${tol}`);

test("rilievo FBI: le misure fuori dalla taratura tornano", () => {
  near(plaza.predictedSlant207, PUBLISHED.slant207, 1, "gittata Z207");
  near(plaza.predictedDeg210, PUBLISHED.deg210, 0.1, "declinazione Z210");
  near(plaza.predictedSlant161, PUBLISHED.slant161, 0.6, "gittata Z161");
  near(plaza.predictedDeg161, PUBLISHED.deg161, 0.3, "declinazione Z161");
  near(plaza.camera.distToHead, PUBLISHED.cameraFt, 0.5, "cinepresa–capo");
});

test("indici di aderenza predefiniti", () => {
  // Valori dichiarati in README, diario e Rapporto: se cambiano di proposito, si aggiornano insieme.
  for (const [t, index, hard] of [[PRESET_COMMISSION, 85, 1], [PRESET_COMMISSION_LATE, 88, 0], [PRESET_FENCE, 78, 0]] as const) {
    const r = rateThesis(t, evaluateThesis(t, env, plaza), env);
    assert.equal(r.index, index, t.name);
    assert.equal(r.hardOutside, hard, `${t.name}: vincoli netti`);
  }
  assert.ok(rateReconstruction(env, plaza).index >= 95);
});

test("otturatore: 2,25 s con il mancato a Z255, 2,36 s a Z257", () => {
  near(evaluateThesis(PRESET_COMMISSION, env, plaza).bolts[0]!.dt, 2.25, 0.01, "Z210→Z255");
  near(evaluateThesis(PRESET_COMMISSION_LATE, env, plaza).bolts[0]!.dt, 2.36, 0.01, "Z210→Z257");
});

test("piazza reale: staccionata, cordolo, linee libere", () => {
  near(plaza.fence.distToHead, 30.5 / 0.3048, 8, "staccionata–capo (HSCA)");
  assert.ok(curbPoint(env).s > 480 && curbPoint(env).s < 500);
  const boxes = buildingBoxes(plaza, env);
  for (const s of evaluateThesis(PRESET_COMMISSION, env, plaza).shots) assert.equal(lineBlocked(s.muzzle, s.target, boxes).blocked, false, `Z${s.frame}`);
});

test("percorso del corteo: continuo e tarato sui filmati", () => {
  let prev = eventPose(-420, env, plaza.overpassS).world;
  for (let f = -419; f <= 640; f++) {
    const p = eventPose(f, env, plaza.overpassS).world;
    const d = Math.hypot(p.s - prev.s, p.y - prev.y);
    assert.ok(d < 2.2, `salto di ${d.toFixed(1)} ft a ${f}`);
    prev = p;
  }
  assert.ok(eventStation(-254, env) < eventStation(-11, env));
});

test("camere e reperti: dati completi, id unici", () => {
  assert.equal(new Set(EVENT_CAMERAS.map((c) => c.id)).size, EVENT_CAMERAS.length);
  for (const c of EVENT_CAMERAS) {
    const p = c.at(plaza.overpassS);
    assert.ok([p.s, p.y, p.z].every(Number.isFinite), c.id);
    assert.match(c.url, /^https:\/\//);
    assert.ok(c.syncs.length > 0);
  }
  const ids = EVIDENCE.map((e) => e.id);
  assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
  for (const e of EVIDENCE) assert.ok(e.source && e.use, e.id);
});
