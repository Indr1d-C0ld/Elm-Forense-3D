/**
 * Strumento di misura: distanza, dislivello, angoli e linea di vista fra due punti della piazza, con un terzo punto
 * per l'angolo fra due linee. I punti sono luoghi già noti al modello, punti toccati nella scena oppure punti
 * dell'auto, che si spostano con lei. La linea di vista guarda le forme della scena (piazza.ts) e chi è a bordo:
 * non pubblico, lampioni, alberi di contorno, altri veicoli.
 */
import { witnesses } from "./acoustics.ts";
import { HEAD_PART, OCCUPANTS, allParts, carGlass, partsOf, type Shape } from "./body.ts";
import { EVENT_CAMERAS, type CameraStatus } from "./cameras.ts";
import { ANCHORS, PUBLISHED, anterioreCar, capoCar, carToWorld, curbPoint, dorsoCar, n, worldToCar, type Environment, type Plaza, type Vec } from "./model.ts";
import { clip, type Box } from "./obstacles.ts";
import { OSM_PLAZA, type P2 } from "./osmplaza.ts";
import { FENCE_H, PERGOLA, groundZ, oakTrunk, pergolaColumns, plazaSolids, stemmonsSign } from "./piazza.ts";
import { eventPose } from "./route.ts";

export interface MeasureContext {
  env: Environment;
  plaza: Plaza;
  frame: number;
}

/** Luogo noto (il suo nome interno) o punto scelto a mano; `car` = nel sistema dell'auto, distanza dal punto «dorso». */
export type MeasurePoint = string | { at: Vec; car?: true };

/** A è il punto di partenza; con C si misura anche la seconda linea e l'angolo in A. */
export interface Measure {
  a: MeasurePoint;
  b: MeasurePoint;
  c: MeasurePoint | null;
}

export const MEASURE_START: Measure = { a: "finestra", b: "jfk-dorso", c: null };

export type PlaceStatus = CameraStatus | "schema";

export interface Place {
  id: string;
  group: "Postazioni" | "Sull'auto" | "Chi filmava e fotografava" | "Testimoni e altri punti";
  label: string;
  status: PlaceStatus;
  /** occupante a cui appartiene: il suo corpo non taglia la linea che arriva a lui */
  occupant?: string;
  at: (c: MeasureContext) => Vec;
}

const poseAt = (c: MeasureContext) => eventPose(c.frame, c.env, c.plaza.overpassS);
const onCar = (q: (frame: number, env: Environment) => Vec) => (c: MeasureContext) => carToWorld(c.frame, c.env, q(c.frame, c.env), poseAt(c));
const headOf = (id: string) => {
  const o = OCCUPANTS.find((x) => x.id === id)!;
  return onCar((frame, env) => {
    const p = partsOf(o, frame, env).find((x) => x.part === HEAD_PART)!.shape;
    return p.kind === "sfera" ? p.c : p.a;
  });
};
const who = (id: string) => OCCUPANTS.find((x) => x.id === id)!.label;
const witness = (id: string) => (c: MeasureContext) => witnesses(c.plaza, c.env, 313).find((w) => w.id === id)!.pos;

export const PLACES: Place[] = [
  { id: "finestra", group: "Postazioni", label: "Finestra SE, 6° piano", status: "documentato", at: (c) => c.plaza.muzzle },
  { id: "staccionata", group: "Postazioni", label: "Staccionata (punto HSCA)", status: "schema", at: (c) => c.plaza.fence.pos },
  { id: "daltex", group: "Postazioni", label: "Dal-Tex, schema", status: "schema", at: (c) => ({ s: c.env.daltexS, y: c.env.daltexY, z: c.env.daltexZ }) },
  { id: "jfk-dorso", group: "Sull'auto", label: "Presidente, dorso", status: "documentato", occupant: who("post-dx"), at: onCar(dorsoCar) },
  { id: "jfk-capo", group: "Sull'auto", label: "Presidente, capo", status: "documentato", occupant: who("post-dx"), at: onCar(capoCar) },
  { id: "connally-dorso", group: "Sull'auto", label: "Governatore, dorso", status: "stima", occupant: who("strap-dx"), at: onCar(anterioreCar) },
  { id: "connally-capo", group: "Sull'auto", label: "Governatore, capo", status: "stima", occupant: who("strap-dx"), at: headOf("strap-dx") },
  { id: "autista", group: "Sull'auto", label: "Autista, capo", status: "schema", occupant: who("autista"), at: headOf("autista") },
  { id: "agente", group: "Sull'auto", label: "Agente anteriore, capo", status: "schema", occupant: who("agente"), at: headOf("agente") },
  { id: "zapruder", group: "Chi filmava e fotografava", label: "Zapruder (filmato)", status: "documentato", at: (c) => c.plaza.camera.pos },
  ...EVENT_CAMERAS.map((k): Place => ({ id: k.id, group: "Chi filmava e fotografava", label: k.label, status: k.whereStatus, at: (c) => k.at(c.plaza.overpassS) })),
  { id: "cordolo", group: "Testimoni e altri punti", label: "Segno sul cordolo sud di Main", status: "schema", at: (c) => curbPoint(c.env) },
  { id: "tague", group: "Testimoni e altri punti", label: "Tague, vicino al sottopasso", status: "schema", at: (c) => ({ s: c.env.tagueS, y: c.env.tagueY, z: c.env.tagueZ }) },
  { id: "newman", group: "Testimoni e altri punti", label: "Famiglia Newman, cordolo nord", status: "schema", at: witness("newman") },
  { id: "brennan", group: "Testimoni e altri punti", label: "Brennan, muretto Houston/Elm", status: "schema", at: witness("brennan") },
  { id: "ponte", group: "Testimoni e altri punti", label: "Ferrovieri sul sottopasso", status: "schema", at: witness("ponte") },
  { id: "torre", group: "Testimoni e altri punti", label: "Torre di manovra, dietro il poggio", status: "schema", at: witness("torre") },
];
const BY_ID = new Map(PLACES.map((p) => [p.id, p]));
export const placeOf = (p: MeasurePoint): Place | null => (typeof p === "string" ? (BY_ID.get(p) ?? null) : null);
export const isPlace = (id: unknown): id is string => typeof id === "string" && BY_ID.has(id);

/** Il punto si muove col fotogramma? */
export const isMoving = (p: MeasurePoint) => (typeof p === "string" ? placeOf(p)?.group === "Sull'auto" : p.car === true);

export function pointAt(p: MeasurePoint, c: MeasureContext): Vec {
  if (typeof p === "string") return (BY_ID.get(p) ?? PLACES[0]!).at(c);
  if (!p.car) return p.at;
  const d = dorsoCar(c.frame, c.env);
  return carToWorld(c.frame, c.env, { s: d.s + p.at.s, y: d.y + p.at.y, z: d.z + p.at.z }, poseAt(c));
}

/** Punto toccato sull'auto o su chi è a bordo, scritto in modo che segua l'auto. */
export function carPoint(world: Vec, c: MeasureContext): MeasurePoint {
  const q = worldToCar(c.frame, c.env, world, poseAt(c));
  const d = dorsoCar(c.frame, c.env);
  return { at: { s: q.s - d.s, y: q.y - d.y, z: q.z - d.z }, car: true };
}

/** Numero intero, senza «−0». */
const whole = (x: number) => n(Math.round(x) + 0, 0);

export function pointName(p: MeasurePoint): string {
  if (typeof p === "string") return placeOf(p)?.label ?? "—";
  return p.car ? "Punto sull'auto" : `Punto della piazza (${whole(p.at.s)}, ${whole(p.at.y)}, ${whole(p.at.z)})`;
}

// ---------------------------------------------------------------- ostacoli

export interface MeasureObstacle {
  what: string;
  /** tratto della linea, ft da A */
  from: number;
  to: number;
  /** le foglie coprono senza fermare: si dicono a parte; al bordo = entro mezzo piede dalla sfera del calcolo */
  foliage?: "dentro" | "bordo";
}

const solidsOf = new Map<number, { boxes: Box[]; columns: { at: P2; z0: number; z1: number }[] }>();
function solids(over: number) {
  let k = solidsOf.get(over);
  if (!k) {
    const boxes = plazaSolids(over).map((b): Box => {
      const ss = b.pts.map((p) => p[0]);
      const ys = b.pts.map((p) => p[1]);
      return { ...b, s0: Math.min(...ss), s1: Math.max(...ss), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    const columns = OSM_PLAZA.pergolas.flatMap((p) => {
      const zb = Math.min(...p.map(([s, y]) => groundZ(s, y, over)));
      return pergolaColumns(p).map((at) => ({ at, z0: zb - 0.1, z1: zb + 5.2 + PERGOLA.columnH / 2 }));
    });
    if (solidsOf.size > 8) solidsOf.clear();
    solidsOf.set(over, (k = { boxes, columns }));
  }
  return k;
}

const sub = (a: Vec, b: Vec): Vec => ({ s: a.s - b.s, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec, b: Vec) => a.s * b.s + a.y * b.y + a.z * b.z;
const len = (a: Vec) => Math.hypot(a.s, a.y, a.z);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Distanza minima fra il segmento p→p+d e il segmento q→q+e, col parametro sul primo. */
function closest(p: Vec, d: Vec, q: Vec, e: Vec): { t: number; dist: number } {
  const r = sub(p, q);
  const a = dot(d, d) || 1e-12;
  const ee = dot(e, e);
  const f = dot(e, r);
  const c = dot(d, r);
  let t: number;
  let u: number;
  if (ee < 1e-9) {
    u = 0;
    t = clamp01(-c / a);
  } else {
    const b = dot(d, e);
    const den = a * ee - b * b;
    t = den > 1e-9 ? clamp01((b * f - c * ee) / den) : 0;
    u = (b * t + f) / ee;
    if (u < 0 || u > 1) {
      u = clamp01(u);
      t = clamp01((b * u - c) / a);
    }
  }
  return { t, dist: len({ s: r.s + d.s * t - e.s * u, y: r.y + d.y * t - e.y * u, z: r.z + d.z * t - e.z * u }) };
}

const axis = (s: Shape): [Vec, Vec] => (s.kind === "sfera" ? [s.c, { s: 0, y: 0, z: 0 }] : [s.a, sub(s.b, s.a)]);

/** Dentro un edificio si sta alla finestra: i primi 3 ft da un capo della linea non contano. */
const WINDOW_FT = 3;
/** Attorno ai due punti il resto si ignora: chi tocca una superficie non è coperto da lei. */
const NEAR_FT = 1.5;

/** Tutto quello che la linea da A a B attraversa, in ordine di distanza da A. */
export function obstaclesBetween(a: Vec, b: Vec, c: MeasureContext, own: (string | undefined)[] = []): MeasureObstacle[] {
  const d = sub(b, a);
  const L = len(d);
  if (L < 0.5) return [];
  const over = c.plaza.overpassS;
  const at = (t: number): Vec => ({ s: a.s + d.s * t, y: a.y + d.y * t, z: a.z + d.z * t });
  const out: MeasureObstacle[] = [];
  const hit = (what: string, t0: number, t1 = t0, near = NEAR_FT) => {
    if (t1 * L > near && (1 - t0) * L > near) out.push({ what, from: t0 * L, to: t1 * L });
  };
  const { boxes, columns } = solids(over);

  for (const box of boxes)
    for (const [t0, t1] of clip(a, b, box)) {
      const long = (t1 - t0) * L;
      if (long < 0.3 || ((t0 < 1e-9 || t1 > 1 - 1e-9) && long <= WINDOW_FT)) continue;
      out.push({ what: box.name, from: t0 * L, to: t1 * L });
    }

  // colonne della pergola: cerchi in pianta
  const flat2 = d.s * d.s + d.y * d.y;
  if (flat2 > 1e-9)
    for (const k of columns) {
      const t = ((k.at[0] - a.s) * d.s + (k.at[1] - a.y) * d.y) / flat2;
      if (t <= 0 || t >= 1) continue;
      const p = at(t);
      if (Math.hypot(p.s - k.at[0], p.y - k.at[1]) < PERGOLA.columnR && p.z > k.z0 && p.z < k.z1) hit("colonna della pergola", t);
    }

  // staccionata
  const F = OSM_PLAZA.fence;
  for (let i = 0; i + 1 < F.length; i++) {
    const [ps, py] = F[i]!;
    const es = F[i + 1]![0] - ps;
    const ey = F[i + 1]![1] - py;
    const den = d.s * ey - d.y * es;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ps - a.s) * ey - (py - a.y) * es) / den;
    const u = ((ps - a.s) * d.y - (py - a.y) * d.s) / den;
    if (t <= 0 || t >= 1 || u < 0 || u > 1) continue;
    const p = at(t);
    const g = groundZ(p.s, p.y, over);
    if (p.z > g && p.z < g + FENCE_H) hit("staccionata di legno", t);
  }

  // cartello Stemmons
  {
    const k = stemmonsSign(c.env, c.plaza);
    const den = d.s * k.normal.s + d.y * k.normal.y;
    const t = ((k.s - a.s) * k.normal.s + (k.y - a.y) * k.normal.y) / (den || 1e-12);
    if (t > 0 && t < 1) {
      const p = at(t);
      const side = (p.y - k.y) * k.normal.s - (p.s - k.s) * k.normal.y;
      if (Math.abs(side) < k.width / 2 && p.z > k.ground + k.bottom && p.z < k.ground + k.bottom + k.height) hit("cartello Stemmons", t);
    }
  }

  // quercia: tronco e chioma, con la stessa sfera e la stessa fascia di mezzo piede del calcolo dei colpi
  const oak = oakTrunk(c.plaza);
  for (let i = 0; i + 1 < oak.path.length; i++) {
    const q = closest(a, d, oak.path[i]!, sub(oak.path[i + 1]!, oak.path[i]!));
    if (q.dist < (oak.radius[i]! + oak.radius[i + 1]!) / 2) {
      hit("tronco della quercia", q.t);
      break;
    }
  }
  {
    const { center, r } = c.plaza.crown;
    const q = closest(a, d, center, { s: 0, y: 0, z: 0 });
    const gap = q.dist - r;
    if (gap < 0.5) {
      const half = Math.sqrt(Math.max(0, r * r - q.dist * q.dist)) / L;
      const t0 = Math.max(0, q.t - half);
      const t1 = Math.min(1, q.t + half);
      out.push({ what: "chioma della quercia", from: t0 * L, to: t1 * L, foliage: gap < -0.5 ? "dentro" : "bordo" });
    }
  }

  // terreno, a passi di un piede
  let start: number | null = null;
  const end = L - NEAR_FT;
  for (let x = NEAR_FT; x <= end + 1; x += 1) {
    const p = at(Math.min(x, end) / L);
    const under = x <= end && groundZ(p.s, p.y, over) - p.z > 0.3;
    if (under && start === null) start = x;
    if (!under && start !== null) {
      out.push({ what: "terreno", from: start, to: x - 1 });
      start = null;
    }
  }

  // chi è a bordo, portiere e sedile anteriore: nel sistema dell'auto
  const pose = poseAt(c);
  if (closest(a, d, pose.world, { s: 0, y: 0, z: 0 }).dist < 14) {
    const A = worldToCar(c.frame, c.env, a, pose);
    const B = worldToCar(c.frame, c.env, b, pose);
    const D = sub(B, A);
    const seen = new Set<string>();
    const still = { s: 0, y: 0, z: 0 };
    for (const p of allParts(c.frame, c.env)) {
      const name = `${p.occupant} · ${p.part}`;
      if (own.includes(p.occupant) || seen.has(name)) continue;
      const [q, e] = axis(p.shape);
      const r = p.shape.r;
      if (closest(A, still, q, e).dist < r + 0.4 || closest(B, still, q, e).dist < r + 0.4) continue;
      const k = closest(A, D, q, e);
      if (k.dist >= r) continue;
      seen.add(name);
      hit(name, k.t, k.t, 0);
    }
    const g = carGlass(c.frame, c.env);
    for (const w of g.panels) {
      if (Math.abs(D.y) < 1e-9) continue;
      const t = (w.y - A.y) / D.y;
      const s = A.s + D.s * t;
      const z = A.z + D.z * t;
      if (t > 0 && t < 1 && s > w.s0 && s < w.s1 && z > w.z0 && z < w.z1) hit(w.label, t, t, 0.6);
    }
    for (const seat of g.seat) {
      const k = clip(A, B, { name: "", ...seat })[0];
      if (!k || seen.has("sedile")) continue;
      seen.add("sedile");
      hit("sedile anteriore", k[0], k[1], 0.6);
    }
  }
  return out.sort((x, y) => x.from - y.from);
}

// ---------------------------------------------------------------- misura

export interface MeasureLine {
  a: Vec;
  b: Vec;
  ft: number;
  /** distanza in pianta */
  flatFt: number;
  /** quanto B è più in alto di A */
  upFt: number;
  /** inclinazione sull'orizzontale, + verso l'alto */
  elevDeg: number;
  /** angolo con il piano inclinato di Elm */
  roadDeg: number;
  /** direzione da A a B in gradi bussola */
  bearingDeg: number;
  /** dove sta l'altro punto visto dall'auto: gradi dal muso, + a destra; null se nessuno dei due è sull'auto */
  fromCarDeg: number | null;
  obstacles: MeasureObstacle[];
  /** misura del 1964 fra gli stessi due punti; `anchor` = usata per tarare il modello */
  survey: { frame: number; ft?: number; deg?: number; anchor: boolean } | null;
}

export interface MeasureResult {
  ab: MeasureLine;
  ac: MeasureLine | null;
  /** angolo in A fra le due linee */
  angleDeg: number | null;
}

const RAD = Math.PI / 180;
const SURVEY = [
  { frame: 161, ft: PUBLISHED.slant161, deg: PUBLISHED.deg161, anchor: false },
  { frame: 207, ft: PUBLISHED.slant207, anchor: false },
  { frame: 210, deg: PUBLISHED.deg210, anchor: false },
  { frame: 225, ft: PUBLISHED.slant225, deg: PUBLISHED.deg225, anchor: true },
  { frame: 313, ft: PUBLISHED.slant313, deg: PUBLISHED.deg313, anchor: true },
];

function measureLine(pa: MeasurePoint, pb: MeasurePoint, c: MeasureContext): MeasureLine {
  const a = pointAt(pa, c);
  const b = pointAt(pb, c);
  const d = sub(b, a);
  const ft = len(d);
  const flatFt = Math.hypot(d.s, d.y);
  const g = Math.atan(ANCHORS.tanGrade);
  const normal = { s: Math.sin(g), y: 0, z: Math.cos(g) };
  const bearing = c.env.elmAzimuthDeg + Math.atan2(d.y, d.s) / RAD;
  // dall'auto si guarda verso l'altro punto; se sono tutti e due a bordo non serve
  const [ma, mb] = [isMoving(pa), isMoving(pb)];
  let fromCarDeg: number | null = null;
  if (ma !== mb) {
    const psi = poseAt(c).psi;
    const v = mb ? { s: -d.s, y: -d.y } : d;
    fromCarDeg = Math.atan2(-v.s * Math.sin(psi) + v.y * Math.cos(psi), v.s * Math.cos(psi) + v.y * Math.sin(psi)) / RAD;
  }
  const pair = [pa, pb];
  const survey = pair.includes("finestra") && pair.includes("jfk-dorso") ? (SURVEY.find((x) => Math.abs(x.frame - c.frame) < 0.5) ?? null) : null;
  return {
    a,
    b,
    ft,
    flatFt,
    upFt: d.z,
    elevDeg: Math.atan2(d.z, flatFt) / RAD,
    roadDeg: ft > 0 ? Math.asin(clamp01(Math.abs(dot(d, normal)) / ft)) / RAD : 0,
    bearingDeg: ((bearing % 360) + 360) % 360,
    fromCarDeg,
    obstacles: obstaclesBetween(a, b, c, [placeOf(pa)?.occupant, placeOf(pb)?.occupant]),
    survey,
  };
}

export function measure(m: Measure, c: MeasureContext): MeasureResult {
  const ab = measureLine(m.a, m.b, c);
  const ac = m.c === null ? null : measureLine(m.a, m.c, c);
  let angleDeg: number | null = null;
  if (ac && ab.ft > 0 && ac.ft > 0) angleDeg = Math.acos(Math.max(-1, Math.min(1, dot(sub(ab.b, ab.a), sub(ac.b, ac.a)) / (ab.ft * ac.ft)))) / RAD;
  return { ab, ac, angleDeg };
}

/** Punti e linee per la scena. */
export const measureDrawing = (m: Measure, r: MeasureResult) => ({
  points: [m.a, m.b, ...(m.c === null ? [] : [m.c])].map((p, i) => ({ name: pointName(p), at: [r.ab.a, r.ab.b, r.ac?.b ?? r.ab.b][i]! })),
  lines: r.ac ? [r.ab, r.ac] : [r.ab],
});

// ---------------------------------------------------------------- testi

/** Primo ostacolo vero, foglie escluse. */
export const firstStop = (l: MeasureLine) => l.obstacles.find((o) => !o.foliage) ?? null;
export type Sight = "libera" | "fogliame" | "fermata";
export const sightOf = (l: MeasureLine): Sight => (firstStop(l) ? "fermata" : l.obstacles.length ? "fogliame" : "libera");

export function sightText(l: MeasureLine, from = "A"): string {
  const stop = firstStop(l);
  const leaf = l.obstacles.find((o) => o.foliage && (!stop || o.from < stop.from));
  const through = leaf ? (leaf.foliage === "bordo" ? `Sfiora la chioma della quercia a ${n(leaf.from, 0)} ft da ${from}.` : `Passa per ${n(leaf.to - leaf.from, 0)} ft nella chioma della quercia, a ${n(leaf.from, 0)} ft da ${from}.`) : "";
  if (!stop) return through || "Libera.";
  const rest = l.obstacles.filter((o) => !o.foliage).length - 1;
  const more = rest === 0 ? "" : rest === 1 ? " Dietro c'è un altro ostacolo." : ` Dietro ci sono altri ${rest} ostacoli.`;
  return `${through ? `${through} ` : ""}Fermata a ${n(stop.from, 0)} ft da ${from}: ${stop.what}.${more}`;
}

const COMPASS = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ovest", "ovest", "nord-ovest"];

export function fromCarText(deg: number): string {
  const back = Math.abs(deg) > 90;
  const off = back ? 180 - Math.abs(deg) : Math.abs(deg);
  const right = deg >= 0;
  if (off < 0.05) return back ? "esattamente dietro" : "esattamente davanti";
  if (back) return right ? `dietro, ${n(off, 1)}° a destra dell'asse` : `dietro, ${n(off, 1)}° a sinistra dell'asse`;
  return right ? `davanti, ${n(off, 1)}° a destra dell'asse` : `davanti, ${n(off, 1)}° a sinistra dell'asse`;
}

const both = (ft: number) => `${n(ft, 1)} ft (${n(ft * 0.3048, 1)} m)`;

export interface MeasureRow {
  k: string;
  v: string;
}

/** Le righe di una linea, uguali nel pannello e nel rapporto. `to` è il nome breve del secondo punto. */
export function measureRows(l: MeasureLine, to = "B"): MeasureRow[] {
  const flat = Math.abs(l.upFt) < 0.05;
  const rows: MeasureRow[] = [
    { k: "Distanza", v: both(l.ft) },
    { k: "In pianta", v: both(l.flatFt) },
    { k: "Dislivello", v: flat ? "nessuno" : l.upFt < 0 ? `${to} è più in basso di ${both(-l.upFt)}` : `${to} è più in alto di ${both(l.upFt)}` },
    { k: "Sull'orizzontale", v: flat ? "0°" : l.elevDeg < 0 ? `${n(-l.elevDeg, 1)}° verso il basso` : `${n(l.elevDeg, 1)}° verso l'alto` },
    { k: "Sul piano di Elm", v: `${n(l.roadDeg, 1)}°` },
    { k: "Direzione", v: `${n(l.bearingDeg, 0)}°, verso ${COMPASS[Math.round(l.bearingDeg / 45) % 8]!}` },
  ];
  if (l.fromCarDeg !== null) rows.push({ k: "Visto dall'auto", v: fromCarText(l.fromCarDeg) });
  if (l.survey) {
    const s = l.survey;
    const was = [s.ft === undefined ? "" : `${n(s.ft, 1)} ft`, s.deg === undefined ? "" : `${n(s.deg, 1)}°`].filter(Boolean).join(", ");
    rows.push({ k: "Rilievo del 1964", v: s.anchor ? `${was} (il modello è tarato qui)` : was });
  }
  return rows;
}
