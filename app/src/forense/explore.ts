/**
 * Esploratore di postazioni: per un colpo di una tesi, prova ogni punto di una griglia come
 * postazione libera e ne calcola l'indice di aderenza (senza frammenti, per velocità).
 */
import { TERMINAL_DEFAULTS, type TerminalParams } from "./body.ts";
import { evaluateThesis, plazaOf, type Environment, type Thesis, type Vec } from "./model.ts";
import { rateThesis } from "./rating.ts";
import { terrainZ } from "./terrain.ts";
import { buildingBoxes } from "./obstacles.ts";

export interface ExploreRequest {
  thesis: Thesis;
  shotId: string;
  env: Environment;
  tp?: TerminalParams;
  step: number;
  /** quota sopra il terreno (o sopra il tetto, se "tetti") */
  height: number;
  /** "suolo": quota dal terreno; "assoluta": quota fissa nel sistema del banco */
  heightMode: "suolo" | "assoluta";
  s0: number;
  s1: number;
  y0: number;
  y1: number;
  /** include la frammentazione e i reperti dell'auto (lento) */
  withFragments?: boolean;
}

export interface ExploreCell {
  pos: Vec;
  index: number;
  hardOutside: number;
  failing: string[];
}

export interface ExploreResult {
  s0: number;
  s1: number;
  y0: number;
  y1: number;
  w: number;
  h: number;
  rgba: Uint8ClampedArray;
  done: number;
  total: number;
  best: ExploreCell[];
  /** le postazioni del banco (finestra, staccionata), per confronto */
  reference: (ExploreCell & { label: string })[];
}

export function ramp(index: number): [number, number, number] {
  // ossido → ottone → verde
  const t = Math.max(0, Math.min(1, index / 100));
  if (t < 0.6) {
    const k = t / 0.6;
    return [141 + (217 - 141) * k, 59 + (164 - 59) * k, 44 + (65 - 44) * k];
  }
  const k = (t - 0.6) / 0.4;
  return [217 + (70 - 217) * k, 164 + (190 - 164) * k, 65 + (110 - 65) * k];
}

export function* explore(req: ExploreRequest): Generator<ExploreResult, ExploreResult> {
  const tp = req.tp ?? TERMINAL_DEFAULTS;
  const plaza = plazaOf(req.env);
  const over = plaza.overpassS;
  const shot = req.thesis.shots.find((x) => x.id === req.shotId) ?? req.thesis.shots[0]!;
  const w = Math.max(1, Math.round((req.s1 - req.s0) / req.step));
  const h = Math.max(1, Math.round((req.y1 - req.y0) / req.step));
  const rgba = new Uint8ClampedArray(w * h * 4);
  const cells: ExploreCell[] = [];
  const boxes = buildingBoxes(plaza, req.env);
  const score = (pos: Vec): ExploreCell => {
    const variant: Thesis = { name: req.thesis.name, note: "", shots: [{ ...shot, shooter: "libero", libero: pos }] };
    const res = evaluateThesis(variant, req.env, plaza);
    const rt = rateThesis(variant, res, req.env, tp, req.withFragments ? { fragmentRuns: 12 } : { fragments: false });
    return { pos, index: rt.index, hardOutside: rt.hardOutside, failing: rt.criteria.filter((x) => x.status !== "dentro").map((x) => x.label) };
  };
  const reference = [
    { label: "Finestra SE, 6° piano", ...score(plaza.muzzle) },
    { label: "Staccionata", ...score(plaza.fence.pos) },
  ];
  const out = (done: number): ExploreResult => ({
    s0: req.s0,
    s1: req.s1,
    y0: req.y0,
    y1: req.y1,
    w,
    h,
    rgba,
    done,
    total: w * h,
    best: spread([...cells].filter((c) => c.hardOutside === 0).sort((a, b) => b.index - a.index), 50, 12),
    reference,
  });
  for (let r = 0; r < h; r++) {
    const y = req.y1 - (r + 0.5) * req.step;
    for (let c = 0; c < w; c++) {
      const s = req.s0 + (c + 0.5) * req.step;
      const g = terrainZ(s, y, over);
      // Sui tetti: in modalità «suolo» la quota parte dal tetto se il punto è sopra un edificio più basso.
      let base = g;
      if (req.heightMode === "suolo") {
        for (const b of boxes) if (s > b.s0 && s < b.s1 && y > b.y0 && y < b.y1 && req.height > b.z1 - g) base = Math.max(base, b.z1);
      }
      const z = req.heightMode === "assoluta" ? req.height : base + req.height;
      const pos = { s, y, z };
      const cell = score(pos);
      const i = (r * w + c) * 4;
      if (cell.hardOutside > 0) {
        rgba.set([70, 28, 24, 110], i);
      } else {
        const [R, G, B] = ramp(cell.index);
        rgba.set([R, G, B, 170], i);
      }
      cells.push(cell);
    }
    yield out((r + 1) * w);
  }
  return out(w * h);
}

/** Scelta golosa: i migliori, distanti fra loro almeno `minFt` in pianta. */
function spread(sorted: ExploreCell[], minFt: number, k: number): ExploreCell[] {
  const out: ExploreCell[] = [];
  for (const c of sorted) {
    if (out.every((o) => Math.hypot(o.pos.s - c.pos.s, o.pos.y - c.pos.y) >= minFt)) out.push(c);
    if (out.length >= k) break;
  }
  return out;
}
