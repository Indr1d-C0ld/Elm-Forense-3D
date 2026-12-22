/**
 * Edifici come ostacoli alla linea di tiro: prismi sulle sagome OpenStreetMap degli edifici del 1963 (plazaosm.ts),
 * più l'impalcato del sottopasso come scatola. Un tiratore dentro un edificio è ammesso solo se il raggio esce dalla
 * facciata entro 3 ft (cioè spara da una finestra); altrimenti la linea attraversa muri e solai.
 */
import { ANCHORS, type Environment, type Plaza, type Vec } from "./model.ts";
import { BUILDING_PRISMS, inPolygon } from "./plazaosm.ts";
import type { P2 } from "./osmplaza.ts";

export interface Box {
  name: string;
  /** sagoma in pianta (prisma) oppure scatola allineata agli assi */
  pts?: P2[];
  s0: number;
  s1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

const street = (s: number) => -s * ANCHORS.tanGrade;

export function buildingBoxes(plaza: Plaza, _env?: Environment): Box[] {
  const over = plaza.overpassS;
  const deck = street(over) + 18;
  const prisms: Box[] = BUILDING_PRISMS.map((b) => {
    const ss = b.pts.map((p) => p[0]);
    const ys = b.pts.map((p) => p[1]);
    const zs = ss.map(street);
    return { name: b.name, pts: b.pts, s0: Math.min(...ss), s1: Math.max(...ss), y0: Math.min(...ys), y1: Math.max(...ys), z0: Math.min(...zs) - 1, z1: Math.max(...zs) + b.h };
  });
  return [...prisms, { name: "impalcato del sottopasso", s0: over, s1: over + 24, y0: -230, y1: 190, z0: deck, z1: deck + 6 }];
}

function inside(p: Vec, b: Box) {
  if (!(p.s > b.s0 && p.s < b.s1 && p.y > b.y0 && p.y < b.y1 && p.z > b.z0 && p.z < b.z1)) return false;
  return b.pts ? inPolygon(p.s, p.y, b.pts) : true;
}

/** Tratti [t0, t1] del segmento a→b dentro la scatola o il prisma. */
export function clip(a: Vec, b: Vec, box: Box): [number, number][] {
  let t0 = 0;
  let t1 = 1;
  const axes: [number, number, number, number][] = [
    [a.s, b.s - a.s, box.s0, box.s1],
    [a.y, b.y - a.y, box.y0, box.y1],
    [a.z, b.z - a.z, box.z0, box.z1],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o <= lo || o >= hi) return [];
      continue;
    }
    let ta = (lo - o) / d;
    let tb = (hi - o) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 >= t1) return [];
  }
  if (!box.pts) return [[t0, t1]];
  // prisma: tagli del segmento in pianta con i lati della sagoma, poi i tratti con il punto medio dentro
  const P = box.pts;
  const ts = [t0, t1];
  const ds = b.s - a.s;
  const dy = b.y - a.y;
  for (let i = 0; i < P.length; i++) {
    const [ps, py] = P[i]!;
    const [qs, qy] = P[(i + 1) % P.length]!;
    const es = qs - ps;
    const ey = qy - py;
    const den = ds * ey - dy * es;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((ps - a.s) * ey - (py - a.y) * es) / den;
    const u = ((ps - a.s) * dy - (py - a.y) * ds) / den;
    if (u >= 0 && u <= 1 && t > t0 && t < t1) ts.push(t);
  }
  ts.sort((x, y) => x - y);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    const m = (ts[i]! + ts[i + 1]!) / 2;
    if (ts[i + 1]! - ts[i]! > 1e-9 && inPolygon(a.s + ds * m, a.y + dy * m, P)) {
      const last = out[out.length - 1];
      if (last && Math.abs(last[1] - ts[i]!) < 1e-9) last[1] = ts[i + 1]!;
      else out.push([ts[i]!, ts[i + 1]!]);
    }
  }
  return out;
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
    const parts = clip(from, to, b);
    if (!parts.length) continue;
    const startIn = inside(from, b);
    const endIn = inside(to, b);
    for (const c of parts) {
      if (startIn && c[0] < 1e-9) {
        // esce entro 3 ft: spara da una finestra
        if (c[1] * L <= 3) {
          window = b.name;
          continue;
        }
        return { blocked: true, by: `${b.name} (dall'interno)`, window: null };
      }
      if (endIn && c[1] > 1 - 1e-9) continue;
      if ((c[1] - c[0]) * L > 0.3) return { blocked: true, by: b.name, window: null };
    }
  }
  return { blocked: false, by: null, window };
}
