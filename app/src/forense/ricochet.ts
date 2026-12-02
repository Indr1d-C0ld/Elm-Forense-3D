/**
 * Rimbalzi nell'abitacolo verso la traccia di Frazier: ricerca a ritroso.
 *
 * Per ogni superficie metallica dell'abitacolo (bordi delle portiere, montanti del parabrezza, cornice cromata,
 * specchietto) cerca i punti in cui un frammento partito dalla rottura nella testa, rimbalzando con la legge del
 * modello (uscita più radente, rapporto ricochetRatio), arriva sul vetro vicino alla traccia. Per ogni percorso
 * misura quanto il frammento deve scostarsi dall'asse della rosa, quanto il rimbalzo deve deviare per caso,
 * se un corpo sta in mezzo e quali masse incrinano il vetro senza forarlo.
 */
import { TERMINAL_DEFAULTS, fragmentOrigin, segClosest, type TerminalParams } from "./body.ts";
import type { Environment, ShotResult, Vec } from "./model.ts";

export interface BouncePath {
  surfaceId: string;
  surface: string;
  at: Vec;
  /** angolo d'incidenza radente sul bordo, gradi (0 = di striscio) */
  grazingDeg: number;
  /** quanto la partenza si scosta dall'asse della rosa, gradi */
  offAxisDeg: number;
  /** quanto il rimbalzo deve deviare per caso per arrivare sulla traccia, gradi */
  scatterDeg: number;
  /** distanza sul vetro dalla traccia senza deviazione casuale, pollici */
  missIn: number;
  /** velocità prima e dopo il rimbalzo, ft/s (frammento piccolo medio, senza resistenza dell'aria) */
  vIn: number;
  vOut: number;
  /** masse che incrinano il vetro senza forarlo a quella velocità, grani */
  crackGrains: [number, number];
  /** corpo attraversato lungo il percorso (null = libero) */
  blockedBy: string | null;
  /** distanza del punto di rimbalzo dall'ammaccatura documentata, pollici (solo cornice) */
  toDentIn: number | null;
  /** peso relativo: rosa all'andata × dispersione del rimbalzo (1 = sull'asse e senza deviazione) */
  weight: number;
}

export interface BounceSearch {
  origin: Vec;
  /** percorso diretto dalla rottura alla traccia, per confronto */
  direct: { offAxisDeg: number; weight: number; blockedBy: string | null };
  /** miglior percorso per superficie */
  best: BouncePath[];
  /** tutti i percorsi liberi entro 6 in dalla traccia senza deviazione casuale */
  near: BouncePath[];
  /** superfici da cui nessun rimbalzo arriva sul vetro */
  none: string[];
}

const sub = (a: Vec, b: Vec): Vec => ({ s: a.s - b.s, y: a.y - b.y, z: a.z - b.z });
const len = (a: Vec) => Math.hypot(a.s, a.y, a.z);
const norm = (a: Vec): Vec => {
  const l = len(a) || 1;
  return { s: a.s / l, y: a.y / l, z: a.z / l };
};
const dot = (a: Vec, b: Vec) => a.s * b.s + a.y * b.y + a.z * b.z;
const add = (a: Vec, b: Vec, k = 1): Vec => ({ s: a.s + b.s * k, y: a.y + b.y * k, z: a.z + b.z * k });
const deg = (r: number) => (r * 180) / Math.PI;
const angle = (a: Vec, b: Vec) => deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))));

interface Surface {
  id: string;
  label: string;
  /** punti campione con la normale uscente */
  samples: { p: Vec; n: Vec }[];
}

function capsuleSamples(a: Vec, b: Vec, r: number, nAlong = 80, nAround = 36): { p: Vec; n: Vec }[] {
  const ax = norm(sub(b, a));
  // due assi perpendicolari
  const ref = Math.abs(ax.z) < 0.9 ? { s: 0, y: 0, z: 1 } : { s: 1, y: 0, z: 0 };
  const e1 = norm({ s: ax.y * ref.z - ax.z * ref.y, y: ax.z * ref.s - ax.s * ref.z, z: ax.s * ref.y - ax.y * ref.s });
  const e2 = { s: ax.y * e1.z - ax.z * e1.y, y: ax.z * e1.s - ax.s * e1.z, z: ax.s * e1.y - ax.y * e1.s };
  const out: { p: Vec; n: Vec }[] = [];
  for (let i = 0; i <= nAlong; i++) {
    const c = add(a, sub(b, a), i / nAlong);
    for (let j = 0; j < nAround; j++) {
      const t = (j / nAround) * 2 * Math.PI;
      const n = add({ s: e1.s * Math.cos(t), y: e1.y * Math.cos(t), z: e1.z * Math.cos(t) }, e2, Math.sin(t));
      out.push({ p: add(c, n, r), n });
    }
  }
  return out;
}

export function bounceSearch(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS): BounceSearch | null {
  const o = fragmentOrigin(shot, env, tp);
  if (!o) return null;
  const g = o.glass;
  const O = o.p;
  const sigma = tp.fragSpreadDeg;
  const sigmaR = Math.max(1, tp.ricochetScatterDeg);
  const vIn = o.v * tp.fragSpeedFactor * 0.875;

  const surfaces: Surface[] = g.rails.map((r) => ({ id: r.id, label: r.label, samples: capsuleSamples(r.a, r.b, r.r) }));
  // cornice cromata: cilindro sopra il bordo superiore del vetro (come nel volo)
  {
    const c = { s: g.top.s, y: 0, z: g.top.z + g.chromeR };
    const samples: { p: Vec; n: Vec }[] = [];
    for (let i = 0; i <= 120; i++) {
      const y = g.cy - g.halfW + (2 * g.halfW * i) / 120;
      for (let j = 0; j < 48; j++) {
        const t = (j / 48) * 2 * Math.PI;
        const n = { s: Math.cos(t), y: 0, z: Math.sin(t) };
        samples.push({ p: { s: c.s + n.s * g.chromeR, y, z: c.z + n.z * g.chromeR }, n });
      }
    }
    surfaces.push({ id: "cornice", label: "cornice cromata sopra il vetro", samples });
  }
  // specchietto: faccia piana rivolta all'abitacolo (come nel volo)
  {
    const inward = { s: -g.n.s, y: 0, z: -g.n.z };
    const samples: { p: Vec; n: Vec }[] = [];
    for (let i = -10; i <= 10; i++)
      for (let j = -10; j <= 10; j++) {
        const dy = (i / 10) * 0.18;
        const du = (j / 10) * 0.18;
        if (Math.hypot(dy, du) > 0.18) continue;
        samples.push({ p: add(add(g.mirror, { s: 0, y: 1, z: 0 }, dy), g.u, du), n: inward });
      }
    surfaces.push({ id: "specchietto", label: "specchietto retrovisore", samples });
  }

  const blocked = (a: Vec, b: Vec, skipStart = 0): string | null => {
    const d = sub(b, a);
    const L = len(d);
    for (let x = skipStart; x < L; x += 0.04) {
      const hit = o.blockedAt(add(a, d, x / L));
      if (hit) return hit;
    }
    return null;
  };
  const e = (grazing: number) => (grazing < tp.ricochetCritDeg ? 0.8 - 0.4 * (grazing / tp.ricochetCritDeg) : 0.3);
  const grainsWindow = (v: number): [number, number] => {
    const ea1 = o.energyDensity(1, v);
    return [Math.pow(tp.glassCrackEA / ea1, 3), Math.pow(tp.glassPierceEA / ea1, 3)];
  };

  const all: BouncePath[] = [];
  for (const sf of surfaces) {
    for (const { p: R, n: N } of sf.samples) {
      const din = norm(sub(R, O));
      const dn = dot(din, N);
      if (dn >= 0) continue;
      const grazingDeg = deg(Math.asin(Math.min(1, -dn)));
      const t = sub(din, { s: N.s * dn, y: N.y * dn, z: N.z * dn });
      const out = norm(add(t, N, -dn * tp.ricochetRatio));
      const on = dot(out, g.n);
      if (on <= 1e-6) continue;
      const k = dot(sub(g.bottom, R), { s: g.n.s, y: 0, z: g.n.z }) / on;
      if (k <= 0) continue;
      const H = add(R, out, k);
      const up = (H.s - g.bottom.s) * g.u.s + (H.z - g.bottom.z) * g.u.z;
      if (up < 0 || up > g.heightFt || Math.abs(H.y - g.cy) > g.halfW) continue;
      const missFt = len(sub(H, g.crack));
      const toMark = sub(g.crack, R);
      const scatterDeg = angle(out, toMark);
      const offAxisDeg = angle(din, o.axis);
      const weight = Math.exp(-(offAxisDeg ** 2) / (2 * sigma * sigma)) * Math.exp(-(scatterDeg ** 2) / (2 * sigmaR * sigmaR));
      const vOut = vIn * e(grazingDeg);
      all.push({
        surfaceId: sf.id,
        surface: sf.label,
        at: R,
        grazingDeg,
        offAxisDeg,
        scatterDeg,
        missIn: missFt * 12,
        vIn,
        vOut,
        crackGrains: grainsWindow(vOut),
        blockedBy: null,
        toDentIn: sf.id === "cornice" ? len(sub(R, g.dent)) * 12 : null,
        weight,
      });
    }
  }
  // Ostacoli solo sui candidati migliori (costoso): andata dalla rottura al bordo, poi dal bordo alla traccia.
  all.sort((a, b) => b.weight - a.weight);
  const checked = new Map<string, BouncePath[]>();
  for (const bp of all) {
    const list = checked.get(bp.surfaceId) ?? [];
    if (list.length >= 40) continue;
    bp.blockedBy = blocked(O, bp.at, 0.4) ?? blocked(bp.at, g.crack, 0.05);
    list.push(bp);
    checked.set(bp.surfaceId, list);
  }
  const best: BouncePath[] = [];
  for (const [, list] of checked) {
    const free = list.find((b) => !b.blockedBy);
    best.push(free ?? list[0]!);
  }
  best.sort((a, b) => b.weight - a.weight);
  const near = [...checked.values()].flat().filter((b) => !b.blockedBy && b.missIn <= 6);

  const toMark = sub(g.crack, O);
  const offD = angle(toMark, o.axis);
  return {
    origin: O,
    direct: { offAxisDeg: offD, weight: Math.exp(-(offD ** 2) / (2 * sigma * sigma)), blockedBy: blocked(O, g.crack, 0.4) },
    best,
    near,
    none: surfaces.filter((sf) => !checked.has(sf.id)).map((sf) => sf.label),
  };
}
