// Le analisi più lunghe (scarto sul parabrezza, posture, rimbalzi, varianti, mappa delle postazioni) nelle due lingue.
import test from "node:test";
import "../lang/modulo.ts";
import { noItalian, sameNumbers } from "./confronto.ts";

async function outputs(q: "" | "?en") {
  const at = (f: string) => import(`../src/forense/${f}.ts${q}`);
  const [body, model, rating, analysis, ricochet, montecarlo, explore, acoustics] = await Promise.all(["body", "model", "rating", "analysis", "ricochet", "montecarlo", "explore", "acoustics"].map(at));
  const env = model.DEFAULT_ENV;
  const T = body.TERMINAL_DEFAULTS;
  const plaza = model.plazaOf(env);
  const thesis = model.PRESET_COMMISSION;
  const result = model.evaluateThesis(thesis, env, plaza);
  const [back, , head] = result.shots;
  const best = (r: { cells?: unknown[] } | null) => r && { ...r, cells: r.cells?.slice(0, 40) };
  let map: unknown;
  for (map of explore.explore({ thesis, shotId: head.id, env, tp: T, step: 90, height: 4.5, heightMode: "suolo", s0: -110, s1: 530, y0: -190, y1: 210 }));
  return {
    direction: analysis.directionBudget(head, env, T),
    pose: best(analysis.poseSearch(head, env, T)),
    torso: best(analysis.torsoSearch(back, env, T)),
    throat: analysis.throatEntryAnalysis(env, T, [190, 210]),
    sensitivity: [...analysis.sensitivity(thesis, head.id, env, T, 6)],
    bounce: ricochet.bounceSearch(head, env, T),
    dispersion: result.shots.map((s: unknown) => body.dispersion(s, env, T, 20)),
    thigh: [body.thighBudget(back, env, T), body.thighStats(back, env, T, 20)],
    variants: montecarlo.runMonteCarlo({ thesis, env, tp: T, runs: 8, seed: 3 }),
    versus2004: rating.compareWith2004(result, env),
    engine: rating.rateEngine2004(),
    heard: acoustics.witnesses(plaza, env, back.frame).map((w: { pos: unknown }) => acoustics.perceive(w.pos, acoustics.arrivalsAt(w.pos, back, plaza, env), back, acoustics.landmarks(plaza, env, back))),
    map,
  };
}
const a = await outputs("");
const b = await outputs("?en");

test("inglese: analisi con gli stessi risultati", () => sameNumbers(a, b, 1000));
test("inglese: analisi senza italiano nei testi", () => noItalian(b));
