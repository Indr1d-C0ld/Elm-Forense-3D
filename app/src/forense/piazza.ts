/**
 * Le forme della piazza com'è disegnata nella scena 3D, senza grafica: le usano la scena per costruirle e lo
 * strumento di misura per dire che cosa taglia una linea di vista. Così quello che si misura è quello che si vede.
 * Il calcolo dei colpi continua a usare i suoi prismi (obstacles.ts).
 */
import { dorsoPoint, type Environment, type Plaza, type Vec } from "./model.ts";
import { OSM_PLAZA, type P2 } from "./osmplaza.ts";
import { BUILDING_PRISMS, inPolygon } from "./plazaosm.ts";
import { STREET_HALF, terrainZ } from "./terrain.ts";

/** Quota del suolo nella scena: a est di Houston il centro è in piano (terrainZ continuerebbe la pendenza di Elm). */
export const groundZ = (s: number, y: number, overpassS: number) => terrainZ(Math.max(s, -46), y, overpassS);

/** Prisma verticale fra due quote. */
export interface Solid {
  name: string;
  pts: P2[];
  z0: number;
  z1: number;
}

const quote = (pts: P2[], over: number) => pts.map(([s, y]) => groundZ(s, y, over));

// ---------------------------------------------------------------- pergole

export const PERGOLA = { slab0: 10.4, slab1: 12, columnR: 0.65, columnH: 10.6 };

export const centroid = (p: P2[]): P2 => {
  let s = 0;
  let y = 0;
  for (const [a, b] of p) {
    s += a;
    y += b;
  }
  return [s / p.length, y / p.length];
};

/** Colonne lungo il perimetro, una ogni 9 ft, rientrate di 1,2 ft verso il centro. */
export function pergolaColumns(p: P2[]): P2[] {
  const out: P2[] = [];
  const [cs, cy] = centroid(p);
  let acc = 0;
  for (let i = 0; i < p.length; i++) {
    const [sa, ya] = p[i]!;
    const [sb, yb] = p[(i + 1) % p.length]!;
    const L = Math.hypot(sb - sa, yb - ya);
    for (let t = (9 - acc) % 9; t < L; t += 9) {
      const s = sa + ((sb - sa) * t) / L;
      const y = ya + ((yb - ya) * t) / L;
      const d = Math.hypot(cs - s, cy - y) || 1;
      const q: P2 = [s + ((cs - s) / d) * 1.2, y + ((cy - y) / d) * 1.2];
      if (inPolygon(q[0], q[1], p)) out.push(q);
    }
    acc = (acc + L) % 9;
  }
  return out;
}

// ---------------------------------------------------------------- staccionata e sottopasso

export const FENCE_H = 4.8;

/**
 * Triple Underpass: le facce est e ovest passano per gli estremi dei tratti di Elm, Main e Commerce sotto il ponte.
 * Impalcato, parapetti, setti fra le carreggiate e spalle oltre Elm e oltre Commerce.
 */
export function underpassShape(): { deck: P2[]; parapets: P2[][]; walls: P2[][] } {
  const U = OSM_PLAZA.underpass;
  const E = [...U.east].sort((a, b) => b[1] - a[1]);
  const Wp = [...U.west].sort((a, b) => b[1] - a[1]);
  const dir = (a: P2, b: P2): P2 => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  };
  const at = (p: P2, d: P2, k: number): P2 => [p[0] + d[0] * k, p[1] + d[1] * k];
  const dE = dir(E[0]!, E[E.length - 1]!);
  const dW = dir(Wp[0]!, Wp[Wp.length - 1]!);
  const ext = 70;
  const e0 = at(E[0]!, dE, -ext);
  const e1 = at(E[E.length - 1]!, dE, ext);
  const w0 = at(Wp[0]!, dW, -ext);
  const w1 = at(Wp[Wp.length - 1]!, dW, ext);
  // parapetti lungo le due facce
  const strip = (a: P2, b: P2, toward: P2, w: number): P2[] => {
    const n = dir(a, toward);
    return [a, b, at(b, n, w), at(a, n, w)];
  };
  const piers: P2[][] = [];
  for (let i = 0; i + 1 < E.length; i++) {
    const a = at(E[i]!, dE, Math.hypot(E[i + 1]![0] - E[i]![0], E[i + 1]![1] - E[i]![1]) / 2);
    const b = at(Wp[i]!, dW, Math.hypot(Wp[i + 1]![0] - Wp[i]![0], Wp[i + 1]![1] - Wp[i]![1]) / 2);
    piers.push([at(a, dE, -1.2), at(a, dE, 1.2), at(b, dW, 1.2), at(b, dW, -1.2)]);
  }
  const north = [e0, at(E[0]!, dE, -24), at(Wp[0]!, dW, -24), w0];
  const south = [at(E[E.length - 1]!, dE, 20), e1, w1, at(Wp[Wp.length - 1]!, dW, 20)];
  return { deck: [e0, e1, w1, w0], parapets: [strip(e0, e1, w0, 1.2), strip(w0, w1, e0, 1.2)], walls: [...piers, north, south] };
}

export const deckZ = (overpassS: number) => terrainZ(overpassS, 0, overpassS) + 18;
export const DECK = { thick: 6, parapet: 3.5 };

// ---------------------------------------------------------------- quercia e cartello

/** Tronco della quercia: punti dell'asse e raggio in ognuno. */
export function oakTrunk(plaza: Plaza): { path: Vec[]; radius: number[] } {
  const c = plaza.crown.center;
  const s = c.s + 3;
  const y = STREET_HALF + 9;
  const z = terrainZ(s, y, plaza.overpassS);
  return {
    path: [
      { s, y, z: z - 0.5 },
      { s, y, z: z + 1 },
      { s: s - 0.6, y: (y * 2 + c.y) / 3, z: z + (c.z - z) * 0.55 },
      { s: c.s, y: c.y, z: c.z + 2 },
    ],
    radius: [1.7, 1.15, 0.85, 0.35],
  };
}

export const STEMMONS = { from: 210, to: 225 };

/**
 * Cartello «Stemmons Freeway»: calibrato perché copra la vista dalla cinepresa sull'auto fra Z210 e Z225,
 * l'intervallo di occultamento riportato nell'analisi del filmato.
 */
export function stemmonsSign(env: Environment, plaza: Plaza) {
  const C = plaza.camera.pos;
  const y = STREET_HALF + 7;
  const [from, to, mid] = [STEMMONS.from, STEMMONS.to, (STEMMONS.from + STEMMONS.to) / 2].map((f) => dorsoPoint(f, env)) as [Vec, Vec, Vec];
  const L = Math.hypot(mid.s - C.s, mid.y - C.y) || 1;
  /** normale in pianta: dalla cinepresa verso l'auto */
  const normal = { s: (mid.s - C.s) / L, y: (mid.y - C.y) / L };
  // il pannello è di traverso alla vista, a questa distanza dalla cinepresa; i bordi stanno sulle due viste estreme
  const far = ((C.y - y) / (C.y - mid.y)) * L;
  const cut = (P: Vec, up: number) => {
    const d = { s: P.s - C.s, y: P.y - C.y };
    const t = far / (d.s * normal.s + d.y * normal.y);
    return { side: (d.y * normal.s - d.s * normal.y) * t, z: C.z + (P.z + up - C.z) * t };
  };
  const [a, b] = [cut(from, 0), cut(to, 0)];
  const off = (a.side + b.side) / 2;
  const s = C.s + normal.s * far - normal.y * off;
  const yc = C.y + normal.y * far + normal.s * off;
  const ground = terrainZ(s, yc, plaza.overpassS);
  const low = Math.min(cut(from, -1.6).z, cut(to, -1.6).z);
  const high = Math.max(cut(from, env.headUp + 0.5).z, cut(to, env.headUp + 0.5).z);
  const bottom = Math.max(1.5, low - ground);
  const height = Math.max(3, high - ground - bottom);
  return { s, y: yc, ground, width: Math.abs(a.side - b.side), height, bottom, normal };
}

// ---------------------------------------------------------------- tutto quello che è un prisma

export function plazaSolids(over: number): Solid[] {
  const deck = deckZ(over);
  const U = underpassShape();
  return [
    ...BUILDING_PRISMS.map((b) => {
      const q = quote(b.pts, over);
      return { name: b.name, pts: b.pts, z0: Math.min(...q) - 2, z1: Math.max(...q) + b.h };
    }),
    ...OSM_PLAZA.pergolas.map((p) => {
      const zb = Math.min(...quote(p, over));
      return { name: "tetto della pergola", pts: p, z0: zb + PERGOLA.slab0, z1: zb + PERGOLA.slab1 };
    }),
    { name: "impalcato del sottopasso", pts: U.deck, z0: deck, z1: deck + DECK.thick },
    ...U.parapets.map((pts) => ({ name: "parapetto del sottopasso", pts, z0: deck + DECK.thick, z1: deck + DECK.thick + DECK.parapet })),
    ...U.walls.map((pts) => ({ name: "muro del sottopasso", pts, z0: Math.min(...quote(pts, over)) - 1, z1: deck })),
  ];
}
