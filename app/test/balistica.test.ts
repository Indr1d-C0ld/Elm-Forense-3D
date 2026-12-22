// Lo studio balistico contro numeri pubblicati: prove del 1964, tabelle d'epoca, traiettorie note.
import assert from "node:assert/strict";
import test from "node:test";
import { WEAPONS, WEAPON_IDS, cdG1, dragG1, fitBc, nutationFtOf, speedAfter, stability, weaponOf } from "../src/forense/armi.ts";
import { FRAZIER_ZERO, NRL_SHOTS, SHOOTERS_1964, SIGHT_IN, SIMMONS_TABLE, TARGETS, aboveSight, compareWeapons, crosswindMph, fireTable, hitProbability, meanSd, milToIn, penetrate, shotUncertainty, speedCheck, terminalChecks } from "../src/forense/balistica.ts";
import { TERMINAL_DEFAULTS, bulletParams, traceBodies, yawAfterRib, yawInAir, yawInTissue } from "../src/forense/body.ts";
import { DEFAULT_ENV, PRESET_COMMISSION, PRESET_FENCE, ballisticsOf, evaluateThesis, plazaOf, windVector } from "../src/forense/model.ts";
import { rateThesis } from "../src/forense/rating.ts";
import { packThesis, readThesis } from "../src/forense/share.ts";

const env = DEFAULT_ENV;
const plaza = plazaOf(env);
const near = (a: number, b: number, tol: number, what = "") => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} invece di ${b} ± ${tol}`);

test("resistenza G1: tabella e velocità di una cartuccia nota", () => {
  assert.equal(cdG1(2), 0.5934);
  near(cdG1(2.55), 0.5361, 1e-4);
  // .30-30 da 170 gr, BC 0,254, 2200 ft/s: i cataloghi danno circa 1895 ft/s a 100 yd e 1620 a 200 yd
  const d = dragG1(0.254, 1, 1116.4);
  near(speedAfter(2200, d, 300), 1895, 12);
  near(speedAfter(2200, d, 600), 1619, 15);
  near(fitBc(2200, 300, speedAfter(2200, d, 300)), 0.254, 1e-3);
});

test("la taratura del banco è la misura di Edgewood, e le altre misure danno BC diversi", () => {
  const checks = speedCheck(ballisticsOf("carcano", env, plaza).drag);
  near(checks.find((c) => c.id === "olivier60")!.model, 1904, 1);
  const bc = checks.map((c) => c.bc);
  assert.ok(Math.min(...bc) > 0.17 && Math.max(...bc) < 0.28);
  const { mean, sd } = meanSd(NRL_SHOTS);
  near(mean, 2168.4, 0.1);
  near(sd, 24.5, 0.1);
});

test("Simmons: la legge rifà la tabella, tranne la cifra scambiata", () => {
  const off = SIMMONS_TABLE.flatMap((t) => {
    const s = milToIn(SHOOTERS_1964[t.mil]!.mil, t.ft);
    return [[t.head, hitProbability(TARGETS.capo, s)], [t.thorax, hitProbability(TARGETS.torace, s)]].filter(([a, b]) => Math.abs(a! - b!) > 0.01).map(([a, b]) => [t.ft, a, +b!.toFixed(2)]);
  });
  assert.deepEqual(off, [[240, 0.74, 0.47]]);
});

test("probabilità con mira spostata: stessa risposta senza spostamento, e quella di una simulazione", () => {
  near(hitProbability(4, 3, 1e-9), hitProbability(4, 3), 1e-4);
  let hit = 0;
  let a = 1;
  const rand = () => ((a = (a * 48271) % 2147483647) / 2147483647);
  const N = 200000;
  for (let i = 0; i < N; i++) {
    const r = 3 * Math.sqrt(-2 * Math.log(rand()));
    const t = 2 * Math.PI * rand();
    if (Math.hypot(r * Math.cos(t) - 4, r * Math.sin(t)) < 4) hit++;
  }
  near(hitProbability(4, 3, 4), hit / N, 0.005);
});

test("caduta: fino a 300 ft entro mezzo pollice dalle tavole di Frazier, con l'arma azzerata a 300 ft", () => {
  const t = fireTable({ v0: 2165, drag: dragG1(0.26, 1, 1116.4), grains: 160 }, env, 50, 600);
  for (const [ft, v] of FRAZIER_ZERO[0]!.at) near(aboveSight(t, ft, 300, SIGHT_IN), v, 0.5);
  // nel vuoto vale g·t²/2
  const free = fireTable({ v0: 2000, drag: 0, grains: 160 }, env, 100, 300)[3]!;
  near(free.tof, 0.15, 1e-6);
  near(free.dropIn, 0.5 * 32.17405 * 0.15 ** 2 * 12, 0.01);
});

test("la tavola di tiro e la traiettoria nella piazza danno gli stessi numeri", () => {
  for (const id of WEAPON_IDS) {
    const input = { ...PRESET_COMMISSION.shots.find((s) => s.aim === "capo")!, weapon: id };
    const s = evaluateThesis({ name: "", note: "", shots: [input] }, env, plaza).shots[0]!;
    const d = Math.round(s.slantFt);
    const row = fireTable(ballisticsOf(id, env, plaza), env, d, d, 0)[1]!;
    near(s.impactSpeed, row.v, 8, id);
    near(s.tof, row.tof, 0.001, id);
    near((s.holdoverMoa * Math.PI * s.slantFt * 12) / 10800, row.dropIn * Math.cos((s.declinationDeg * Math.PI) / 180), 0.05, id);
  }
});

test("ogni arma arriva sul bersaglio da ogni postazione, a qualunque fotogramma", () => {
  for (const id of WEAPON_IDS)
    for (const thesis of [PRESET_COMMISSION, PRESET_FENCE])
      for (const df of [0, 1, 2]) {
        const r = evaluateThesis({ ...thesis, shots: thesis.shots.map((s) => ({ ...s, frame: s.frame + df, weapon: id })) }, env, plaza);
        for (const s of r.shots) assert.ok(s.solved, `${id} Z${s.frame}`);
      }
});

test("stabilità: il Carcano ha ampio margine, l'M193 poco, e con il primo passo di 14 in quasi nessuno", () => {
  assert.ok(stability(weaponOf("carcano"), 2160, 59, 29.92) > 2.3);
  const m193 = weaponOf("ar15");
  near(stability(m193, 3250, 59, 29.92), 1.37, 0.05);
  near(stability({ ...m193, twistIn: 14 }, 3250, 59, 29.92), 1, 0.05);
});

test("vento: da ovest-sud-ovest, su un tiro verso sud-ovest spinge a sinistra", () => {
  const s = evaluateThesis(PRESET_COMMISSION, env, plaza).shots[0]!;
  const c = crosswindMph(s, windVector(env));
  assert.ok(c < -8 && c > -env.windMph);
});

test("balistica terminale: il collo simulato rispetta le prove di Edgewood", () => {
  const v = penetrate(1904, [{ inches: 5.5 }]).v;
  assert.ok(v >= 1772 && v <= 1798, String(v));
  assert.deepEqual(terminalChecks().map((c) => c.verdict), ["dentro", "dentro", "dentro", "dentro", "dentro", "dentro", "dentro"]);
});

test("imbardata: la gelatina di Sturdivan", () => {
  const T = TERMINAL_DEFAULTS;
  const yaw = (inches: number, id: (typeof WEAPON_IDS)[number], v = 2750) => penetrate(v, [{ inches }], { ...T, ...weaponOf(id).terminal }).yaw;
  assert.ok(yaw(15, "carcano", 1904) < 15, "Carcano: 38 cm quasi dritto");
  assert.ok(yaw(5.5, "carcano", 1904) < 4, "Carcano: ancora dritto dopo il collo");
  assert.ok(Math.abs(yaw(10, "garand") - 90) < 12, "M80: di traverso a 10 in");
  assert.ok(yaw(15, "garand") > 140 && yaw(15, "garand") < 180, "M80: quasi di base a 15 in");
  assert.ok(yaw(5, "ar15", 3100) > 90, "M193: di traverso entro 5 in");
  // il passo del calcolo e la velocità non contano, e di base il proiettile resta di base
  assert.ok(Math.abs(yawInTissue(yawInTissue(3, 4, T), 6, T) - yawInTissue(3, 10, T)) < 1e-9);
  assert.equal(yaw(8, "garand", 900).toFixed(6), yaw(8, "garand", 2750).toFixed(6));
  assert.ok(yawInTissue(179, 50, T) > 179);
  assert.equal(yawInTissue(0, 50, T), 0);
});

test("quinta costola: le capre di Edgewood e il torace del Governatore", () => {
  const goat = penetrate(1929, [{ inches: 1 }, { inches: 3.1, rib: true }]);
  assert.ok(Math.abs(goat.v - 1664) < 15, `esce a ${goat.v}`);
  assert.ok(penetrate(1929, [{ inches: 4.1 }]).v > 1800, "senza costola perde molto meno");
  assert.ok(Math.max(...[0, 3, 6, 9, 12].map((i) => yawInAir(goat.yaw, i, TERMINAL_DEFAULTS))) > 60, "esce di traverso");
  const shot = evaluateThesis(PRESET_COMMISSION, env, plaza).shots.find((s) => s.aim === "dorso")!;
  const hit = (tp = TERMINAL_DEFAULTS) => traceBodies(shot, env, tp).passages.filter((p) => p.rib);
  const [chest, ...more] = hit();
  assert.ok(chest && more.length === 0 && chest.occupant.startsWith("Strapuntino destro"), "una sola costola, del Governatore");
  assert.ok(!chest.bone && !chest.fragmentRisk, "la costola non rompe il proiettile, come nelle prove");
  const loss = chest.vIn - chest.vOut;
  assert.ok(loss > 330 && loss < 450, `perde ${loss} ft/s`);
  assert.equal(hit({ ...TERMINAL_DEFAULTS, ribAtIn: 100 }).length, 0, "fuori dal torace la costola non c'è");
  assert.equal(yawAfterRib(11, { ...TERMINAL_DEFAULTS, ribYawDeg: 0 }).toFixed(6), "11.000000");
});

test("imbardata: in aria il proiettile ondeggia e torna com'era all'uscita", () => {
  const T = TERMINAL_DEFAULTS;
  assert.equal(yawInAir(3, 0, T).toFixed(6), "3.000000");
  const path = [...Array(121).keys()].map((i) => yawInAir(2.3, i, T));
  assert.ok(Math.max(...path) > 9 && Math.max(...path) < 20, String(Math.max(...path)));
  assert.ok(Math.abs(yawInAir(2.3, T.nutationFt * 12, T) - 2.3) < 1, "un'oscillazione completa");
  // l'oscillazione di ogni proiettile viene dal suo passo di rigatura
  for (const w of WEAPONS) assert.ok(Math.abs(nutationFtOf(w) - { ...T, ...w.terminal }.nutationFt) < 0.06, `${w.id} ${nutationFtOf(w)}`);
});

test("incertezza: la fascia è ordinata, ripetibile e contiene il valore della scena", () => {
  const input = PRESET_COMMISSION.shots[0]!;
  const u = shotUncertainty(input, env, plaza);
  assert.deepEqual(u, shotUncertainty(input, env, plaza));
  const s = evaluateThesis(PRESET_COMMISSION, env, plaza).shots[0]!;
  assert.ok(u.v.p5 < u.v.p50 && u.v.p50 < u.v.p95);
  assert.ok(s.impactSpeed > u.v.p5 - 10 && s.impactSpeed < u.v.p95);
});

test("l'arma cambia proiettile, corpi, otturatore e valutazione, e resta nel link", () => {
  const swap = { ...PRESET_FENCE, shots: PRESET_FENCE.shots.map((s) => (s.shooter === "staccionata" ? { ...s, weapon: "ar15" as const } : s)) };
  const r = evaluateThesis(swap, env, plaza);
  const shot = r.shots.find((s) => s.weapon === "ar15")!;
  assert.equal(shot.grains, 55);
  assert.equal(bulletParams(shot, TERMINAL_DEFAULTS).grains, 55);
  assert.equal(bulletParams(r.shots.find((s) => s.weapon === "carcano")!, TERMINAL_DEFAULTS), TERMINAL_DEFAULTS);
  assert.ok(traceBodies(shot, env).passages.length > 0);
  const c = rateThesis(swap, r, env, TERMINAL_DEFAULTS, { fragments: false }).criteria.filter((x) => x.label === "Arma e proiettili recuperati");
  assert.deepEqual(c.map((x) => x.status), ["bordo"]);
  assert.deepEqual(readThesis(JSON.parse(JSON.stringify(packThesis(swap)))), swap);
  const semi = evaluateThesis({ ...PRESET_COMMISSION, shots: PRESET_COMMISSION.shots.map((s) => ({ ...s, weapon: "garand" as const })) }, env, plaza);
  assert.equal(semi.bolts.length, 0);
  assert.equal(compareWeapons(PRESET_COMMISSION.shots[0]!, env, env, plaza).length, WEAPONS.length);
});

test("un link con un'arma che non esiste si rifiuta", () => {
  const p = packThesis(PRESET_COMMISSION) as unknown;
  assert.equal(p, "c");
  assert.equal(readThesis({ n: "x", t: "", s: [["c1", 210, 0, 0, 0, 0, 0, 9]] }), null);
  assert.equal(readThesis({ n: "x", t: "", s: [["c1", 210, 0, 0, 0, 0, 0, 2]] })!.shots[0]!.weapon, "garand");
});
