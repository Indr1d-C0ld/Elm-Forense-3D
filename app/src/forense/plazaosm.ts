/**
 * Punti e ostacoli del banco presi dalla piazza vera (OpenStreetMap, osmplaza.ts) invece che da schemi.
 *
 * - Staccionata: il punto dell'analisi acustica dell'HSCA, ~8 ft (±5) a ovest dell'angolo della staccionata sul
 *   poggio, ~30,5 m dal Presidente. L'angolo e il tratto verso ovest sono quelli della staccionata in OSM.
 * - Cordolo di Tague: segno sul cordolo sud di Main Street, 23 ft 4 in a est del sottopasso. La faccia est del
 *   sottopasso su Main è dove OSM porta Main sotto il ponte; la mezza larghezza di Main (24 ft) è uno schema.
 * - Dal-Tex: nessuna fonte dà la finestra. Schema: facciata ovest (su Houston, verso la piazza), 10 ft dall'angolo
 *   sud-ovest, 1,5 ft dentro il muro; la quota resta quella dell'ambiente.
 * - Ostacoli: prismi sulle sagome OSM degli edifici del 1963, con le altezze di OSM.
 */
import { OSM_PLAZA, type P2 } from "./osmplaza.ts";

const unit = (a: P2, b: P2): P2 => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
};

export const HSCA_KNOLL = { westOfCornerFt: 8, toleranceFt: 5, toPresidentM: 30.5, muzzleAboveGroundFt: 5 };
export const TAGUE_CURB = { eastOfUnderpassFt: 23 + 4 / 12, mainHalfWidthFt: 24 };
export const DALTEX_WINDOW = { fromCornerFt: 10, insideFt: 1.5 };

/** Angolo della staccionata (vertice OSM dove il tratto verso il sottopasso piega a nord) e punto HSCA. */
export const FENCE_CORNER: P2 = OSM_PLAZA.fence[1]!;
export const KNOLL_HSCA: { s: number; y: number } = (() => {
  const d = unit(FENCE_CORNER, OSM_PLAZA.fence[2]!);
  return { s: FENCE_CORNER[0] + d[0] * HSCA_KNOLL.westOfCornerFt, y: FENCE_CORNER[1] + d[1] * HSCA_KNOLL.westOfCornerFt };
})();

/** Cordolo sud di Main, 23 ft 4 in prima del sottopasso. */
export const CURB_TAGUE: { s: number; y: number } = (() => {
  const main = OSM_PLAZA.roads.find((r) => r.name === "Main Street" && r.pts.some(([s]) => s > 400))!;
  const end = main.pts[main.pts.length - 1]!;
  const prev = main.pts[main.pts.length - 2]!;
  const d = unit(prev, end);
  const south: P2 = [d[1], -d[0]];
  const k = TAGUE_CURB.eastOfUnderpassFt;
  const w = TAGUE_CURB.mainHalfWidthFt;
  return { s: end[0] - d[0] * k + south[0] * w, y: end[1] - d[1] * k + south[1] * w };
})();

/** Finestra schematica sulla facciata ovest del Dal-Tex. */
export const DALTEX_POINT: { s: number; y: number } = (() => {
  const b = OSM_PLAZA.buildings.find((q) => q.name === "Dal-Tex")!;
  // angolo sud-ovest: il più vicino all'incrocio Elm–Houston
  const cross: P2 = [-30, -53];
  let i = 0;
  b.pts.forEach((p, j) => {
    if (Math.hypot(p[0] - cross[0], p[1] - cross[1]) < Math.hypot(b.pts[i]![0] - cross[0], b.pts[i]![1] - cross[1])) i = j;
  });
  const c = b.pts[i]!;
  const n1 = unit(c, b.pts[(i + 1) % b.pts.length]!);
  const n2 = unit(c, b.pts[(i + b.pts.length - 1) % b.pts.length]!);
  // facciata ovest: quella che sale lungo Houston verso nord (y crescente)
  const along = n1[1] > n2[1] ? n1 : n2;
  const other = along === n1 ? n2 : n1;
  const W = DALTEX_WINDOW;
  return { s: c[0] + along[0] * W.fromCornerFt + other[0] * W.insideFt, y: c[1] + along[1] * W.fromCornerFt + other[1] * W.insideFt };
})();

export interface Prism {
  name: string;
  pts: P2[];
  /** altezza sopra la base */
  h: number;
}

/** Edifici del 1963 come prismi (la base la mette chi li usa, dalla quota della strada). */
export const BUILDING_PRISMS: Prism[] = OSM_PLAZA.buildings.map((b) => ({
  name: b.name === "Texas School Book Depository" ? "deposito" : b.name ?? `edificio OSM ${b.id}`,
  pts: b.pts,
  h: b.h,
}));

export function inPolygon(s: number, y: number, p: P2[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [si, yi] = p[i]!;
    const [sj, yj] = p[j]!;
    if (yi > y !== yj > y && s < ((sj - si) * (y - yi)) / (yj - yi) + si) inside = !inside;
  }
  return inside;
}

/** Sagoma del deposito e il suo angolo sud-est (il vertice posato sulla volata del banco). */
export const TSBD_PTS: P2[] = OSM_PLAZA.buildings.find((b) => b.id === 727595366)!.pts;
export const TSBD_CORNER: P2 = TSBD_PTS.reduce((a, b) => (Math.hypot(b[0] + 24.46, b[1] - 18.75) < Math.hypot(a[0] + 24.46, a[1] - 18.75) ? b : a));

export interface Facade {
  name: string;
  a: P2;
  b: P2;
  /** normale uscente, unitaria */
  n: P2;
  h: number;
}

/**
 * Facciate riflettenti per l'acustica: i lati lunghi almeno 30 ft del deposito, del Dal-Tex, di County Records e
 * dell'edificio all'angolo sud-est di Elm e Houston (il lato che riflette lo sceglie l'acustica, dalla normale).
 */
export function plazaFacades(): Facade[] {
  const want: Record<string, string> = { "Texas School Book Depository": "deposito", "Dal-Tex": "Dal-Tex", "County Records": "County Records", "Isolato Elm–Houston sud-est": "isolato Elm–Houston sud-est" };
  const out: Facade[] = [];
  for (const b of OSM_PLAZA.buildings) {
    const label = b.name ? want[b.name] : undefined;
    if (!label) continue;
    let area = 0;
    b.pts.forEach(([s0, y0], i) => {
      const [s1, y1] = b.pts[(i + 1) % b.pts.length]!;
      area += s0 * y1 - s1 * y0;
    });
    for (let i = 0; i < b.pts.length; i++) {
      const a = b.pts[i]!;
      const c = b.pts[(i + 1) % b.pts.length]!;
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 30) continue;
      let n: P2 = [(c[1] - a[1]) / L, -(c[0] - a[0]) / L];
      if (area < 0) n = [-n[0], -n[1]];
      // rotta della normale: l'asse s punta a 212,5°, l'asse y a 302,5°
      const bearing = (((212.5 + (Math.atan2(n[1], n[0]) * 180) / Math.PI) % 360) + 360) % 360;
      const dir = ["nord", "est", "sud", "ovest"][Math.round(bearing / 90) % 4];
      out.push({ name: `${label}, facciata ${dir}`, a, b: c, n, h: b.h });
    }
  }
  return out;
}
