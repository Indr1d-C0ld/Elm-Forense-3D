/**
 * Edifici come ostacoli alla linea di tiro. Volumi a scatola con le stesse dimensioni della scena.
 * Un tiratore dentro un edificio è ammesso solo se il raggio esce dalla facciata entro 3 ft
 * (cioè spara da una finestra); altrimenti la linea attraversa muri e solai.
 */
import { ANCHORS, footprintOf, type Environment, type Plaza, type Vec } from "./model.ts";

export interface Box {
  name: string;
  s0: number;
  s1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

const street = (s: number) => -s * ANCHORS.tanGrade;

export function buildingBoxes(plaza: Plaza, env: Environment): Box[] {
  const f = footprintOf(plaza.muzzle);
  const base = street(f.s0) - 1;
  const over = plaza.overpassS;
  const deck = street(over) + 18;
  return [
    { name: "deposito", s0: f.s0, s1: f.s1, y0: f.y0, y1: f.y1, z0: base, z1: base + 76 },
    { name: "Dal-Tex", s0: env.daltexS - 18, s1: env.daltexS + 22, y0: env.daltexY - 8, y1: env.daltexY + 28, z0: street(env.daltexS) - 1, z1: street(env.daltexS) + 77 },
    { name: "County Records", s0: -140, s1: -80, y0: -95, y1: -25, z0: street(-110) - 1, z1: street(-110) + 89 },
    { name: "Criminal Courts", s0: -140, s1: -80, y0: -215, y1: -125, z0: street(-110) - 1, z1: street(-110) + 79 },
    { name: "annesso", s0: 15, s1: 105, y0: 105, y1: 175, z0: street(60) - 1, z1: street(60) + 59 },
    { name: "impalcato del sottopasso", s0: over, s1: over + 24, y0: -230, y1: 190, z0: deck, z1: deck + 6 },
  ];
}

function inside(p: Vec, b: Box) {
  return p.s > b.s0 && p.s < b.s1 && p.y > b.y0 && p.y < b.y1 && p.z > b.z0 && p.z < b.z1;
}

/** Tratto [t0, t1] del segmento a→b dentro la scatola, oppure null (slab test). */
function clip(a: Vec, b: Vec, box: Box): [number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const axes: [number, number, number, number][] = [
    [a.s, b.s - a.s, box.s0, box.s1],
    [a.y, b.y - a.y, box.y0, box.y1],
    [a.z, b.z - a.z, box.z0, box.z1],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o <= lo || o >= hi) return null;
      continue;
    }
    let ta = (lo - o) / d;
    let tb = (hi - o) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 >= t1) return null;
  }
  return [t0, t1];
}

export interface Blocking {
  blocked: boolean;
  by: string | null;
  /** il tiratore è dentro questo edificio, a una finestra */
  window: string | null;
}

/** La linea da `from` a `to` attraversa un edificio? */
export function lineBlocked(from: Vec, to: Vec, boxes: Box[]): Blocking {
  const L = Math.hypot(to.s - from.s, to.y - from.y, to.z - from.z) || 1;
  let window: string | null = null;
  for (const b of boxes) {
    const c = clip(from, to, b);
    if (!c) continue;
    if (inside(from, b)) {
      // esce entro 3 ft: spara da una finestra
      if (c[1] * L <= 3) {
        window = b.name;
        continue;
      }
      return { blocked: true, by: `${b.name} (dall'interno)`, window: null };
    }
    if (inside(to, b)) continue;
    if ((c[1] - c[0]) * L > 0.3) return { blocked: true, by: b.name, window: null };
  }
  return { blocked: false, by: null, window };
}
