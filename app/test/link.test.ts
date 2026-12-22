// Il link condiviso: andata e ritorno identici, valori impossibili rifiutati, calcolo che finisce anche ai limiti.
import assert from "node:assert/strict";
import test from "node:test";
import { TERMINAL_DEFAULTS, traceBodies } from "../src/forense/body.ts";
import { DEFAULT_ENV, PRESET_COMMISSION, PRESET_FENCE, evaluateThesis, plazaOf } from "../src/forense/model.ts";
import { decodeShare, encodeShare, resultMarks, sameMarks, shareCode, shareUrl, type Shared } from "../src/forense/share.ts";

const page: Shared["page"] = { show: "entrambi", side: "a", shotId: "c1", tab: "valutazione", speed: 0.25, hourCST: 12.5, labels: true, xray: false, motor2004: true, crown: false, soundMap: false, sound: null, witness: null, fragments: [], gapFrame: null };
const plain: Shared = { thesisA: PRESET_COMMISSION, thesisB: PRESET_FENCE, env: DEFAULT_ENV, terminal: TERMINAL_DEFAULTS, frame: 313, page, view: null, measure: null, marks: [] };
const full: Shared = {
  thesisA: { name: "La mia tesi «è così» → 日本", note: "Nota con accenti: perché, 26° e 2,25 s.", shots: [{ id: "x1", frame: 205, shooter: "libero", aim: "dorso", libero: { s: -12.4, y: 33.3, z: 61 } }, { id: "x2", frame: 313, shooter: "daltex", aim: "capo", libero: { s: 280, y: 78, z: 12 } }] },
  thesisB: PRESET_FENCE,
  env: { ...DEFAULT_ENV, windMph: 0, elmCurve: 0, connallyYawDeg: -5 },
  terminal: { ...TERMINAL_DEFAULTS, headYawDeg: -20, fragCount: 30 },
  frame: 291.37,
  page: { ...page, show: "b", side: "a", shotId: "x2", tab: "banco", speed: 0.05, hourCST: 15.25, labels: false, xray: true, motor2004: false, crown: true, soundMap: true, sound: { side: "b", id: "k2" }, witness: "zapruder", fragments: ["a", "b"], gapFrame: 313 },
  view: { mode: "fotografo", cam: "towner", pose: [1.5, 2, -3.25, 0.1, -0.2], lens: { focalMm: 85, dof: true, fStop: 4, exposure: 1.2, film1963: true, walk: false, track: true }, split: { view: "ev:hughes", theses: true } },
  measure: { a: { at: { s: 12.5, y: -3.25, z: 41 } }, b: { at: { s: 0.4, y: -1.1, z: 0.6 }, car: true }, c: "moorman" },
  marks: [1800, 950],
};

test("link: andata e ritorno identici", () => {
  for (const s of [plain, full]) {
    const code = encodeShare(s);
    assert.match(code, /^[\w-]+$/);
    assert.deepEqual(decodeShare(code), s);
    assert.ok(code.length < 1500, `lungo ${code.length}`);
  }
  assert.equal(shareCode(new URL(shareUrl("https://x.org/elm/?visita=1#a", "abc")).hash), "abc");
  assert.equal(shareCode("#altro"), null);
});

const code = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url");
const raw = (over: object) => code({ v: 1, a: "c", b: "s", f: 313, ...over });

test("link: contenuti rovinati o impossibili rifiutati", () => {
  assert.ok(decodeShare(raw({})));
  const good = encodeShare(full);
  for (let i = 1; i < good.length; i += 7) assert.equal(decodeShare(good.slice(0, i)), null);
  const shot = (over: object) => ({ n: "t", t: "", s: [Object.assign(["a", 210, 0, 0, 0, 0, 0], over)] });
  for (const bad of ["", "@@@", code(null), code([]), raw({ v: 2 }), raw({ a: "__proto__" }), raw({ a: { s: [] } }), raw({ a: shot({ 1: 1e9 }) }), raw({ a: shot({ 2: 9 }) }), raw({ a: { n: "t", s: Array(500).fill(["a", 210, 0, 0, 0, 0, 0]) } }), raw({ f: "313" }), raw({ e: { v0: 0 } }), raw({ e: { v0: "2000" } }), raw({ t: { fragCount: 1e9 } }), "A".repeat(30000)])
    assert.equal(decodeShare(bad), null, bad.slice(0, 60));
  // dettagli sbagliati della pagina: si torna ai valori di partenza senza perdere le tesi
  const s = decodeShare(raw({ p: ["x", 5, "zz", 99, 0, 99, -1, [1], 7], w: [0, "x", [1], []] }))!;
  assert.equal(s.view, null);
  assert.equal(s.page.shotId, "c1");
  assert.equal(s.page.tab, "valutazione");
});

test("link: misure con punti impossibili rifiutate, le tesi restano", () => {
  const of = (m: unknown) => decodeShare(raw({ m }))!.measure;
  assert.deepEqual(of(["finestra", [1, 2, 3, 1]]), { a: "finestra", b: { at: { s: 1, y: 2, z: 3 }, car: true }, c: null });
  for (const m of [undefined, 5, [], ["finestra"], ["finestra", "ignoto"], ["finestra", "__proto__"], ["finestra", [1, 2]], ["finestra", [1, 2, 1e9]], [["a", 2, 3], "finestra"]]) assert.equal(of(m), null);
  assert.equal(of(["finestra", "jfk-capo", "ignoto"])!.c, null);
});

test("link: il calcolo finisce anche con valori estremi", () => {
  const t0 = performance.now();
  for (const e of [{ v0: 100 }, { v0: 10000 }, { fps: 1 }, { hRef: -1e5 }, { pressureInHg: -100 }, { windMph: 1e5 }, { tempF: -1e5 }, { foliageScale: 10 }]) {
    const s = decodeShare(raw({ e, t: { yawStartDeg: 1e5, yawDoubleIn: 0, nutationFt: 0, vStop: 0, tissueRho: 0 } }))!;
    const r = evaluateThesis(s.thesisA, s.env, plazaOf(s.env));
    for (const shot of r.shots) traceBodies(shot, s.env, s.terminal);
  }
  assert.ok(performance.now() - t0 < 20000, `${performance.now() - t0} ms`);
});

test("link: un modello cambiato si riconosce", () => {
  const plaza = plazaOf(DEFAULT_ENV);
  const marks = (env = DEFAULT_ENV) => {
    const r = [PRESET_COMMISSION, PRESET_FENCE].map((t) => evaluateThesis(t, env, plaza));
    return resultMarks(r, r.map((x) => x.shots.map((s) => traceBodies(s, env, TERMINAL_DEFAULTS))));
  };
  assert.ok(sameMarks(marks(), marks()));
  assert.ok(!sameMarks(marks(), marks({ ...DEFAULT_ENV, v0: 2300 })));
  assert.ok(marks().length === 10);
});
