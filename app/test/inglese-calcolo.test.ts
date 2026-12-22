// Il modello tradotto calcola come quello italiano, e in quello che mostra non resta italiano.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import test from "node:test";
import "../lang/modulo.ts";
import { noItalian, sameNumbers } from "./confronto.ts";

const load = async (q: "" | "?en") => {
  const at = (f: string) => import(`../src/forense/${f}.ts${q}`);
  const [body, model, rating, evidence, fields, report, pdf, tour, share, cameras, films, acoustics, analysis, other, arms, ballistics] = await Promise.all(
    ["body", "model", "rating", "evidence", "fields", "report", "pdf", "tour", "share", "cameras", "films", "acoustics", "analysis", "othershot", "armi", "balistica"].map(at),
  );
  return { body, model, rating, evidence, fields, report, pdf, tour, share, cameras, films, acoustics, analysis, other, arms, ballistics };
};
const it = await load("");
const en = await load("?en");
type Mod = typeof it;

function outputs(m: Mod) {
  const env = m.model.DEFAULT_ENV;
  const plaza = m.model.plazaOf(env);
  const T = m.body.TERMINAL_DEFAULTS;
  const sides = [m.model.PRESET_COMMISSION, m.model.PRESET_FENCE, m.model.PRESET_DALTEX].map((thesis) => {
    const result = m.model.evaluateThesis(thesis, env, plaza);
    return { thesis, result, bodies: result.shots.map((s: unknown) => m.body.traceBodies(s, env, T)) };
  });
  const head = sides[0]!.result.shots.find((s: { aim: string }) => s.aim === "capo");
  return {
    env, plaza, sides,
    shown: {
      sides,
      ratings: sides.map((s) => m.rating.rateThesis(s.thesis, s.result, env)),
      base: m.rating.rateReconstruction(env, plaza),
      witnesses: m.acoustics.witnesses(plaza, env, 313),
      back: m.analysis.backProject(head, env, T),
      other: [...m.other.otherShotSources([m.model.PRESET_COMMISSION], env, T, 20)],
      frag: m.body.fragmentStats(head, env, T, 20),
      evidence: m.evidence.EVIDENCE, env2: m.fields.ENV_FIELDS, tp: m.fields.TERMINAL_FIELDS, params: m.report.paramsOf(env, T),
      arms: m.arms.WEAPONS, tests: m.ballistics.speedCheck(m.model.ballisticsOf("carcano", env, plaza).drag), terminal: m.ballistics.terminalChecks(),
      compared: m.ballistics.compareWeapons(m.model.PRESET_COMMISSION.shots[0], env, env, plaza), shooters: m.ballistics.SHOOTERS_1964,
      tour: m.tour.TOUR, cameras: m.cameras.EVENT_CAMERAS, films: m.films.FILMS,
    },
  };
}
const a = outputs(it);
const b = outputs(en);

test("inglese: gli stessi risultati, cifra per cifra", () => sameNumbers(a.shown, b.shown, 5000));

test("inglese: nei testi non resta italiano", () => noItalian(b.shown));

test("inglese: rapporto PDF completo e leggibile", () => {
  const [A, B] = b.sides;
  const bytes = en.report.buildReport({ a: A, b: B, env: b.env, terminal: en.body.TERMINAL_DEFAULTS, plaza: b.plaza, frame: 313, link: "https://example.org/en/#s=abc", site: "https://example.org/en/", version: "0.0.0", date: new Date("2026-12-22T12:00:00Z"), picture: null });
  if (process.env.PDF_DIR) writeFileSync(`${process.env.PDF_DIR}/english.pdf`, bytes);
  assert.ok(Buffer.from(bytes).toString("latin1").includes("/Lang(en)"));
  assert.deepEqual([...new Set(en.pdf.missingGlyphs(JSON.stringify(b.shown)))], []);
});

test("inglese: un link vale in tutte e due le lingue", () => {
  const page = { show: "entrambi", side: "a", shotId: "c1", tab: "valutazione", speed: 0.25, hourCST: 12.5, labels: true, xray: false, motor2004: true, crown: false, soundMap: false, sound: null, witness: "zapruder", fragments: [], gapFrame: null };
  const moved = (m: Mod) => ({ ...m.model.PRESET_FENCE, shots: m.model.PRESET_FENCE.shots.map((s: object) => ({ ...s, frame: 300 })) });
  const share = (m: Mod) => ({ thesisA: m.model.PRESET_COMMISSION, thesisB: moved(m), env: m.model.DEFAULT_ENV, terminal: m.body.TERMINAL_DEFAULTS, frame: 313, page, marks: [], measure: { a: "zapruder", b: { at: { s: 1.5, y: -0.4, z: 3.2 }, car: true }, c: "staccionata" }, view: { mode: "fotografo", cam: "towner", pose: [1, 2, 3, 0, 0], lens: { focalMm: 85, dof: true, fStop: 4, exposure: 1, film1963: true, walk: false, track: true }, split: { view: "finestra", theses: true } } });
  assert.equal(en.share.encodeShare(share(en)), it.share.encodeShare(share(it)));
  assert.deepEqual(en.share.decodeShare(it.share.encodeShare(share(it))), share(en));
  // tesi salvate per esteso, in italiano, dalle versioni fino alla 0.6.0
  assert.deepEqual(en.share.savedThesis(moved(it)), moved(en));
  assert.deepEqual(it.share.savedThesis(it.share.packThesis(moved(it))), moved(it));
});
