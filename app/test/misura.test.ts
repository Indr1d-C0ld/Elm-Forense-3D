// Lo strumento di misura: torna con il rilievo del 1964, vede gli ostacoli della scena, segue l'auto, parla inglese.
import assert from "node:assert/strict";
import test from "node:test";
import "../lang/modulo.ts";
import { PLACES, carPoint, firstStop, fromCarText, measure, measureRows, pointAt, pointName, sightOf, sightText, type MeasurePoint } from "../src/forense/misura.ts";
import { DEFAULT_ENV, PUBLISHED, evaluateThesis, plazaOf, type Vec } from "../src/forense/model.ts";
import { STEMMONS } from "../src/forense/piazza.ts";
import { noItalian, sameNumbers } from "./confronto.ts";

const env = DEFAULT_ENV;
const plaza = plazaOf(env);
const line = (a: MeasurePoint, b: MeasurePoint, frame = 313) => measure({ a, b, c: null }, { env, plaza, frame }).ab;
const near = (x: number, y: number, tol: number, what = "") => assert.ok(Math.abs(x - y) <= tol, `${what} ${x} invece di ${y}`);

test("misura: torna con distanze e angoli del 1964", () => {
  for (const [f, ft, deg] of [[161, PUBLISHED.slant161, PUBLISHED.deg161], [207, PUBLISHED.slant207, null], [210, null, PUBLISHED.deg210], [225, PUBLISHED.slant225, PUBLISHED.deg225], [313, PUBLISHED.slant313, PUBLISHED.deg313]] as const) {
    const l = line("finestra", "jfk-dorso", f);
    if (ft !== null) near(l.ft, ft, 1, `Z${f}`);
    if (deg !== null) near(-l.elevDeg, deg, 0.25, `Z${f}`);
    assert.equal(l.survey?.frame, f);
  }
  assert.equal(line("finestra", "jfk-dorso", 250).survey, null);
  near(line("zapruder", "jfk-capo").ft, PUBLISHED.cameraFt, 0.1);
});

test("misura: geometria semplice e verso della linea", () => {
  const p = (s: number, y: number, z: number): MeasurePoint => ({ at: { s, y, z } });
  const r = measure({ a: p(100, -40, 60), b: p(130, -40, 60), c: p(100, 0, 60) }, { env, plaza, frame: 313 });
  near(r.ab.ft, 30, 1e-9);
  near(r.ac!.ft, 40, 1e-9);
  near(r.angleDeg!, 90, 1e-6);
  // +s è la direzione di Elm, +y la sua destra
  near(r.ab.bearingDeg, env.elmAzimuthDeg, 1e-6);
  near(r.ac!.bearingDeg, env.elmAzimuthDeg + 90, 1e-6);
  for (const [a, b, f] of [["finestra", "jfk-capo", 186], ["zapruder", "jfk-dorso", 217], ["torre", "jfk-capo", 313], ["altgens", "agente", 255]] as const) {
    const [x, y] = [line(a, b, f), line(b, a, f)];
    near(x.ft, y.ft, 1e-9);
    near(x.elevDeg, -y.elevDeg, 1e-9);
    near(Math.abs(x.bearingDeg - y.bearingDeg), 180, 1e-6);
    assert.equal(x.fromCarDeg, y.fromCarDeg);
    assert.deepEqual(new Set(x.obstacles.map((o) => o.what)), new Set(y.obstacles.map((o) => o.what)));
  }
  assert.equal(line("finestra", "finestra").ft, 0);
  assert.equal(measureRows(line("finestra", "finestra")).length, 6);
});

test("misura: la chioma copre quando la copre il calcolo dei colpi", () => {
  for (const frame of [150, 166, 186, 200, 207, 210, 215, 225, 313]) {
    const shot = evaluateThesis({ name: "", note: "", shots: [{ id: "x", frame, shooter: "finestra", aim: "dorso", libero: { s: 0, y: 0, z: 0 } }] }, env, plaza).shots[0]!;
    const leaf = line("finestra", "jfk-dorso", frame).obstacles.find((o) => o.foliage);
    assert.equal(leaf ? (leaf.foliage === "bordo" ? "bordo" : "ostruita") : "libera", shot.occlusion, `Z${frame}`);
  }
});

test("misura: il cartello Stemmons nasconde il Presidente a Zapruder solo da Z210 a Z225", () => {
  for (let f = 180; f <= 260; f++) {
    const hidden = firstStop(line("zapruder", "jfk-dorso", f))?.what === "cartello Stemmons";
    if (f > STEMMONS.from && f < STEMMONS.to) assert.ok(hidden, `Z${f}`);
    if (f < STEMMONS.from || f > STEMMONS.to) assert.ok(!hidden, `Z${f}`);
  }
});

test("misura: ostacoli della piazza", () => {
  const stop = (a: MeasurePoint, b: MeasurePoint, f = 313) => firstStop(line(a, b, f))?.what ?? null;
  const at = (s: number, y: number, z: number): MeasurePoint => ({ at: { s, y, z } });
  assert.equal(stop("torre", "jfk-capo"), "staccionata di legno");
  assert.equal(stop("staccionata", "jfk-capo"), null);
  assert.equal(stop("finestra", "jfk-capo"), null);
  assert.equal(stop(at(-120, 120, 20), at(20, 40, 20)), "deposito");
  assert.equal(stop(at(100, -60, 2), at(300, -60, -14)), null);
  assert.equal(stop(at(100, -60, 2), at(300, -60, -40)), "terreno");
  // i tre fra la cinepresa di Altgens e il capo del Presidente a Z255: davanti c'è chi siede davanti
  assert.match(stop("altgens", "jfk-capo", 255) ?? "", /^(Autista|Agente|Strapuntino)/);
  // nessuno si copre da solo
  for (const f of [200, 255, 313]) for (const p of PLACES.filter((x) => x.occupant)) assert.ok(!line("finestra", p.id, f).obstacles.some((o) => o.what.startsWith(p.occupant!)), `${p.id} Z${f}`);
});

test("misura: un punto sull'auto la segue", () => {
  const c = (frame: number) => ({ env, plaza, frame });
  const seat = pointAt("jfk-capo", c(200));
  const p = carPoint(seat, c(200));
  for (const f of [-400, -100, 0, 200, 313, 600]) {
    const [x, y] = [pointAt(p, c(f)), pointAt("jfk-capo", c(f))];
    near(Math.hypot(x.s - y.s, x.y - y.y, x.z - y.z), 0, 1e-6, `Z${f}`);
  }
  const all: Vec[] = PLACES.map((x) => pointAt(x.id, c(-420)));
  assert.ok(all.every((q) => [q.s, q.y, q.z].every(Number.isFinite)));
  assert.equal(new Set(PLACES.map((x) => x.id)).size, PLACES.length);
});

test("misura: in inglese gli stessi numeri e niente italiano", async () => {
  const en = (await import("../src/forense/misura.ts?en" as string)) as typeof import("../src/forense/misura.ts");
  const text = (m: typeof en) => {
    const out = [];
    for (const f of [170, 217, 255, 313])
      for (const a of ["finestra", "zapruder", "torre", "ponte", "altgens"]) {
        const l = m.measure({ a, b: "jfk-capo", c: null }, { env, plaza, frame: f }).ab;
        out.push([m.sightText(l), m.measureRows(l), l.obstacles.map((o) => o.what)]);
      }
    const up = m.measure({ a: { at: { s: 100, y: -60, z: 2 } }, b: { at: { s: 300, y: -60, z: -40 } }, c: null }, { env, plaza, frame: 313 }).ab;
    out.push(m.sightText(up), m.measureRows(up), [0, 180, 12, -12, 170, -170].map(m.fromCarText));
    out.push(m.PLACES.map((p) => [p.label, p.group]), m.pointName({ at: { s: 1, y: 2, z: 3 } }), m.pointName({ at: { s: 1, y: 2, z: 3 }, car: true }));
    return out;
  };
  const [x, y] = [text({ PLACES, measure, measureRows, sightText, fromCarText, pointName } as typeof en), text(en)];
  sameNumbers(x, y, 200);
  noItalian(y);
  // i nomi interni restano quelli: i link valgono in tutte e due le lingue
  assert.deepEqual(en.PLACES.map((p) => p.id), PLACES.map((p) => p.id));
  assert.equal(sightOf(line("finestra", "jfk-capo")), en.sightOf(line("finestra", "jfk-capo")));
});
