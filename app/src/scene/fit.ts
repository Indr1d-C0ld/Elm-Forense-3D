/**
 * Adatta una figura seduta ai punti del calcolo (matematica pura, controllata da test/persone.test.ts).
 * Tre parti: gambe, busto e testa. La testa si muove RIGIDA, dal sottomento alla nuca: il viso non si deforma mai.
 * La differenza d'altezza la assorbe il busto, su tutta la sua lunghezza; fra colletto e sottomento c'è solo una
 * breve zona di raccordo. Coordinate rispetto alle anche, piedi: x avanti, y in alto, z verso sinistra.
 */
export type V3 = readonly [number, number, number];
export type Axes = readonly [V3, V3, V3];

export interface FitPoints {
  collo: V3;
  occhi: V3;
}

export interface Fit {
  /** centro del capo */
  head: V3;
  /** assi (avanti, alto, sinistra) di busto e testa */
  torso: Axes;
  skull: Axes;
  /** quota del pianale (negativa) e rotta delle gambe, radianti verso sinistra */
  floor: number;
  legYaw: number;
}

const step = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const turn = ([a, b, c]: Axes, x: number, y: number, z: number): [number, number, number] => [a[0] * x + b[0] * y + c[0] * z, a[1] * x + b[1] * y + c[1] * z, a[2] * x + b[2] * y + c[2] * z];

/** Centro del cranio della figura: dietro gli occhi e poco sopra. */
export const skullCenter = (f: FitPoints): V3 => [f.occhi[0] - 0.3, f.occhi[1] + 0.07, f.occhi[2]];

/** Quanto un punto appartiene alla testa: 1 sopra il piano sottomento–nuca, 0 dal colletto in giù. */
export function headWeight(f: FitPoints, x: number, y: number, z: number): number {
  const [ex, ey, ez] = f.occhi;
  // piano inclinato: 0,47 ft sotto gli occhi davanti, 0,3 ft sotto alla nuca
  const plane = ey - 0.3 - 0.17 * Math.max(0, Math.min(1, (x - (ex - 0.6)) / 0.5));
  // le mani alzate davanti al viso non sono testa
  return step(plane - 0.13, plane, y) * step(1.0, 0.75, Math.hypot(x - ex + 0.3, z - ez));
}

export function fitFigure(p: Float32Array, n: Float32Array, f: FitPoints, t: Fit): { p: Float32Array; n: Float32Array } {
  const [nx, ny, nz] = f.collo;
  const c = skullCenter(f);
  // il collo sta dove starebbe con la testa al suo posto: nessuno stiramento fra colletto e mento
  const dn = turn(t.torso, nx - c[0], ny - c[1], nz - c[2]);
  const neck: V3 = [t.head[0] + dn[0], t.head[1] + dn[1], t.head[2] + dn[2]];
  const up = t.torso[1];
  const sy = (neck[0] * up[0] + neck[1] * up[1] + neck[2] * up[2]) / ny;
  const nk = turn(t.torso, nx, ny * sy, nz);
  const off = [neck[0] - nk[0], neck[1] - nk[1], neck[2] - nk[2]];
  let foot = 0;
  for (let i = 1; i < p.length; i += 3) foot = Math.min(foot, p[i]!);
  const legK = foot < 0 ? Math.max(0.55, Math.min(1.15, t.floor / foot)) : 1;
  const [cl, sl] = [Math.cos(t.legYaw), Math.sin(t.legYaw)];
  const P = new Float32Array(p.length);
  const N = new Float32Array(n.length);
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [p[i]!, p[i + 1]!, p[i + 2]!];
    const [a, b, d] = [n[i]!, n[i + 1]!, n[i + 2]!];
    const wt = step(0.1, 0.95, y);
    const wh = headWeight(f, x, y, z);
    const L = [cl * x - sl * z, y < 0 ? y * legK : y, sl * x + cl * z];
    const T = turn(t.torso, x, y > 0 ? y * sy : y, z);
    const H = turn(t.skull, x - c[0], y - c[1], z - c[2]);
    const nt = turn(t.torso, a, b, d);
    const nh = turn(t.skull, a, b, d);
    const nl = [a, b, d];
    // sopra il collo lo scarto del busto non cresce più: spalle e colletto restano uniti
    const k = Math.min(1, y / ny);
    for (let j = 0; j < 3; j++) {
      const body = L[j]! + (T[j]! + off[j]! * k - L[j]!) * wt;
      P[i + j] = body + (H[j]! + t.head[j]! - body) * wh;
      const nb = nl[j]! + (nt[j]! - nl[j]!) * wt;
      N[i + j] = nb + (nh[j]! - nb) * wh;
    }
    const q = Math.hypot(N[i]!, N[i + 1]!, N[i + 2]!) || 1;
    for (let j = 0; j < 3; j++) N[i + j]! /= q;
  }
  return { p: P, n: N };
}
