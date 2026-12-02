/**
 * Acustica degli spari a Dealey Plaza: cosa arriva a un ascoltatore, quando, da dove e quanto forte.
 *
 * Per ogni colpo e ascoltatore:
 *  - colpo di volata (onda sferica dalla volata), con direttività verso la linea di tiro;
 *  - schiocco supersonico (onda N del cono di Mach), solo se l'ascoltatore è dentro il cono;
 *  - eco di primo ordine su facciate verticali (metodo delle sorgenti immagine), di entrambi;
 *  - livelli di picco stimati in dB re 20 µPa;
 *  - direzione percepita per effetto di precedenza: vince il primo fronte, salvo un arrivo
 *    almeno 10 dB più forte entro 40 ms.
 *
 * Livelli e soglie sono stime di letteratura generale, non misure fatte a Dealey Plaza.
 * Le posizioni dei testimoni sono schematiche salvo dove indicato.
 */
import { ANCHORS, capoPoint, carToWorld, dorsoCar, dorsoPoint, anteriorePoint, footprintOf, station, type Environment, type Plaza, type ShotResult, type Vec } from "./model.ts";

export type ArrivalKind = "schiocco" | "volata" | "eco schiocco" | "eco volata";

export interface Arrival {
  kind: ArrivalKind;
  /** secondi dallo sparo */
  t: number;
  /** dB di picco stimati */
  level: number;
  /** direzione di provenienza (versore dall'ascoltatore) */
  from: Vec;
  /** per le eco: superficie che riflette */
  via?: string;
}

export interface Perception {
  arrivals: Arrival[];
  /** arrivo che determina la direzione percepita */
  lead: Arrival | null;
  sector: string;
  /** angolo orizzontale fra direzione percepita e vera volata */
  errorDeg: number;
  /** schiocco e volata separati da più di 50 ms: due eventi distinti */
  twoEvents: boolean;
  /** secondi dall'impatto sul bersaglio al primo suono */
  firstAfterImpact: number;
}

export interface Witness {
  id: string;
  label: string;
  pos: Vec;
  /** "banco": dal modello o dalle misure; "schema": posizione indicativa */
  source: "banco" | "schema";
  note?: string;
}

const L_BLAST_1M = 157;
const L_CRACK_1M = 145;

function sub(a: Vec, b: Vec): Vec {
  return { s: a.s - b.s, y: a.y - b.y, z: a.z - b.z };
}
function len(a: Vec) {
  return Math.hypot(a.s, a.y, a.z);
}
function norm(a: Vec): Vec {
  const l = len(a) || 1;
  return { s: a.s / l, y: a.y / l, z: a.z / l };
}
function dot(a: Vec, b: Vec) {
  return a.s * b.s + a.y * b.y + a.z * b.z;
}
const street = (s: number) => -s * ANCHORS.tanGrade;

export function soundSpeedFps(tempF: number) {
  return 1087 * Math.sqrt((tempF + 459.67) / 491.67);
}

// ------------------------------------------------------------------ superfici

export interface Reflector {
  name: string;
  /** piano s = at oppure y = at */
  axis: "s" | "y";
  at: number;
  /** verso la parte riflettente: +1 se l'ascoltatore deve avere coordinata > at */
  facing: 1 | -1;
  lo: number;
  hi: number;
  zTop: number;
  /** apertura nel piano (sottopasso): punti con |y − c| < w e z sotto zOpen non riflettono */
  openings?: { c: number; w: number; zOpen: number }[];
}

export function reflectors(plaza: Plaza, env: Environment): Reflector[] {
  const f = footprintOf(plaza.muzzle);
  const over = plaza.overpassS;
  const deck = street(over) + 18;
  return [
    { name: "facciata sud del deposito", axis: "y", at: f.y0, facing: -1, lo: f.s0, hi: f.s1, zTop: street(f.s0) + 74 },
    { name: "facciata est del deposito", axis: "s", at: f.s0, facing: -1, lo: f.y0, hi: f.y1, zTop: street(f.s0) + 74 },
    { name: "Dal-Tex, facciata ovest", axis: "s", at: env.daltexS + 22, facing: 1, lo: env.daltexY - 8, hi: env.daltexY + 28, zTop: 78 },
    { name: "County Records, facciata ovest", axis: "s", at: -80, facing: 1, lo: -95, hi: -25, zTop: 90 },
    { name: "Criminal Courts, facciata ovest", axis: "s", at: -80, facing: 1, lo: -215, hi: -125, zTop: 80 },
    { name: "annesso, facciata sud", axis: "y", at: 105, facing: -1, lo: 15, hi: 105, zTop: 60 },
    {
      name: "sottopasso",
      axis: "s",
      at: over,
      facing: -1,
      lo: -230,
      hi: 190,
      zTop: deck + 6,
      openings: [
        { c: 0, w: 22, zOpen: deck },
        { c: -66, w: 22, zOpen: deck },
      ],
    },
  ];
}

function mirror(p: Vec, r: Reflector): Vec {
  return r.axis === "s" ? { ...p, s: 2 * r.at - p.s } : { ...p, y: 2 * r.at - p.y };
}

function sideOk(p: Vec, r: Reflector) {
  const c = r.axis === "s" ? p.s : p.y;
  return (c - r.at) * r.facing > 0.5;
}

/** Punto in cui il segmento a→b attraversa il piano, se cade sulla superficie. */
function hitPoint(a: Vec, b: Vec, r: Reflector): Vec | null {
  const ca = r.axis === "s" ? a.s : a.y;
  const cb = r.axis === "s" ? b.s : b.y;
  if ((ca - r.at) * (cb - r.at) > 0) return null;
  const k = (r.at - ca) / (cb - ca || 1e-9);
  const p = { s: a.s + (b.s - a.s) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
  const along = r.axis === "s" ? p.y : p.s;
  if (along < r.lo || along > r.hi) return null;
  const base = street(r.axis === "s" ? r.at : p.s) - 2;
  if (p.z < base || p.z > r.zTop) return null;
  for (const o of r.openings ?? []) if (Math.abs(p.y - o.c) < o.w && p.z < o.zOpen) return null;
  return p;
}

// ------------------------------------------------------------------ sorgenti

interface Crack {
  t: number;
  emit: Vec;
  miss: number;
}

/** Primo arrivo dell'onda di Mach in un punto; null se il punto non è dentro il cono. */
function crackAt(L: Vec, shot: ShotResult, c: number): Crack | null {
  const sm = shot.samples;
  let best = Infinity;
  let bi = -1;
  let miss = Infinity;
  for (let i = 0; i < sm.length; i++) {
    const s = sm[i]!;
    if (s.t > shot.tof) break;
    const d = len(sub(L, s.pos));
    if (d < miss) miss = d;
    const v = len(s.vel);
    if (v / c < 1.02) continue;
    const t = s.t + d / c;
    if (t < best) {
      best = t;
      bi = i;
    }
  }
  if (bi <= 0) return null;
  // all'ultimo campione: valido solo se l'ascoltatore è ancora davanti al cono
  const s = sm[bi]!;
  const v = len(s.vel);
  const cosT = dot(norm(s.vel), norm(sub(L, s.pos)));
  if (cosT < c / v - 0.02 && bi < sm.length - 1 && sm[bi + 1]!.t <= shot.tof) return null;
  return { t: best, emit: s.pos, miss };
}

function blastLevel(r: number, cosOffBore: number) {
  const rm = Math.max(1, r * 0.3048);
  const directivity = -8 * (1 - cosOffBore) * 0.5;
  return L_BLAST_1M - 20 * Math.log10(rm) - 0.005 * rm + directivity;
}

function crackLevel(miss: number, extra: number) {
  const dm = Math.max(0.3, miss * 0.3048);
  return L_CRACK_1M - 15 * Math.log10(dm) - 20 * Math.log10(Math.max(1, extra * 0.3048)) * 0.5;
}

export function arrivalsAt(L: Vec, shot: ShotResult, plaza: Plaza, env: Environment, refl = reflectors(plaza, env)): Arrival[] {
  const c = soundSpeedFps(env.tempF);
  const M = shot.muzzle;
  const bore = norm(shot.samples[1]?.vel ?? sub(shot.target, M));
  const out: Arrival[] = [];
  const rD = len(sub(L, M));
  out.push({ kind: "volata", t: rD / c, level: blastLevel(rD, dot(bore, norm(sub(L, M)))), from: norm(sub(M, L)) });
  const ck = crackAt(L, shot, c);
  if (ck) out.push({ kind: "schiocco", t: ck.t, level: crackLevel(ck.miss, 0), from: norm(sub(ck.emit, L)) });
  for (const r of refl) {
    if (!sideOk(L, r)) continue;
    const Li = mirror(L, r);
    if (sideOk(M, r)) {
      const hp = hitPoint(M, Li, r);
      if (hp) {
        const path = len(sub(Li, M));
        out.push({ kind: "eco volata", t: path / c, level: blastLevel(path, dot(bore, norm(sub(hp, M)))) - 2, from: norm(sub(hp, L)), via: r.name });
      }
    }
    const ce = crackAt(Li, shot, c);
    if (ce && sideOk(ce.emit, r)) {
      const hp = hitPoint(ce.emit, Li, r);
      if (hp) {
        const extra = len(sub(Li, ce.emit)) - ce.miss;
        out.push({ kind: "eco schiocco", t: ce.t, level: crackLevel(ce.miss, extra) - 3, from: norm(sub(hp, L)), via: r.name });
      }
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

// ------------------------------------------------------------------ percezione

export interface Landmark {
  name: string;
  pos: Vec;
  color: [number, number, number];
}

export function landmarks(plaza: Plaza, env: Environment, shot: ShotResult): Landmark[] {
  return [
    { name: "deposito", pos: plaza.muzzle, color: [217, 164, 65] },
    { name: "knoll / staccionata", pos: plaza.fence.pos, color: [96, 190, 120] },
    { name: "sottopasso", pos: { s: plaza.overpassS, y: 0, z: street(plaza.overpassS) + 18 }, color: [90, 140, 230] },
    { name: "Dal-Tex", pos: { s: env.daltexS, y: env.daltexY + 10, z: env.daltexZ }, color: [170, 110, 200] },
    { name: "strada, verso l'auto", pos: shot.target, color: [230, 230, 225] },
  ];
}

function azimuth(v: Vec) {
  return Math.atan2(v.y, v.s);
}
function angDiffDeg(a: number, b: number) {
  let d = ((a - b) * 180) / Math.PI;
  d = ((d % 360) + 540) % 360 - 180;
  return Math.abs(d);
}

export function perceive(L: Vec, arrivals: Arrival[], shot: ShotResult, lm: Landmark[]): Perception {
  const first = arrivals[0] ?? null;
  let lead = first;
  if (first) {
    for (const a of arrivals) {
      if (a.t - first.t > 0.04) break;
      if (a.level >= (lead?.level ?? -999) + 10) lead = a;
    }
  }
  let sector = "—";
  let errorDeg = NaN;
  if (lead) {
    const az = azimuth(lead.from);
    let best = 999;
    for (const m of lm) {
      const d = angDiffDeg(az, azimuth(sub(m.pos, L)));
      if (d < best) {
        best = d;
        sector = m.name;
      }
    }
    if (best > 35) sector = "indefinita";
    errorDeg = angDiffDeg(az, azimuth(sub(shot.muzzle, L)));
  }
  const ck = arrivals.find((a) => a.kind === "schiocco");
  const bl = arrivals.find((a) => a.kind === "volata");
  return {
    arrivals,
    lead,
    sector,
    errorDeg,
    twoEvents: !!(ck && bl && Math.abs(bl.t - ck.t) > 0.05),
    firstAfterImpact: first ? first.t - shot.tof : NaN,
  };
}

// ------------------------------------------------------------------ testimoni

/** Posizioni: Zapruder e occupanti dal banco; gli altri sono schemi spostabili, non rilievi. */
export function witnesses(plaza: Plaza, env: Environment, frame: number): Witness[] {
  const ear = (p: Vec, up = 0.6): Vec => ({ s: p.s, y: p.y, z: p.z + up });
  const g = (s: number, y: number, h = 5.4): Vec => ({ s, y, z: street(s) + h });
  const over = plaza.overpassS;
  const m = plaza.muzzle;
  return [
    { id: "zapruder", label: "Zapruder, piedistallo", pos: plaza.camera.pos, source: "banco", note: "posizione della cinepresa del banco (vincolo laser 71 ft)" },
    { id: "jfk", label: "Posteriore destro (JFK)", pos: ear(capoPoint(frame, env), 0), source: "banco" },
    { id: "connally", label: "Strapuntino destro (Connally)", pos: ear(anteriorePoint(frame, env), env.headUp), source: "banco" },
    { id: "autista", label: "Autista", pos: ear(carToWorld(frame, env, { ...dorsoCar(frame, env), s: dorsoCar(frame, env).s + 4.6, y: dorsoCar(frame, env).y - 3.7 }), env.headUp - 0.3), source: "schema" },
    { id: "scorta", label: "Agenti sull'auto di scorta", pos: carToWorld(frame, env, { ...dorsoCar(frame, env), s: dorsoCar(frame, env).s - 26, y: 4, z: street(station(frame) - 26) + 7 }), source: "schema" },
    { id: "newman", label: "Famiglia Newman, cordolo nord", pos: g(238, 27, 4.5), source: "schema" },
    { id: "moorman", label: "Moorman e Hill, prato sud", pos: g(236, -30, 5), source: "schema" },
    { id: "brennan", label: "Brennan, muretto Houston/Elm", pos: g(-5, -32, 7.5), source: "schema" },
    { id: "quinto", label: "Quinto piano del deposito, sotto la finestra", pos: { s: m.s + 6, y: m.y + 2, z: m.z - 12 }, source: "schema", note: "come se affacciati alla finestra" },
    { id: "ponte", label: "Ferrovieri sul sottopasso", pos: { s: over + 4, y: 12, z: street(over) + 24 + 5.4 }, source: "schema" },
    { id: "tague", label: "Verso Main, vicino al sottopasso", pos: { s: env.tagueS, y: env.tagueY, z: env.tagueZ }, source: "schema", note: "l'«orecchio» Main del banco" },
    { id: "torre", label: "Torre di manovra, dietro il knoll", pos: { s: 340, y: 190, z: 4 + 14 }, source: "schema" },
  ];
}

// ------------------------------------------------------------------ mappa

export interface AcousticMap {
  s0: number;
  s1: number;
  y0: number;
  y1: number;
  w: number;
  h: number;
  /** RGBA, riga 0 = nord (y1) */
  rgba: Uint8ClampedArray;
  legend: { name: string; color: [number, number, number]; share: number }[];
  trueSector: string;
}

/** Direzione percepita su una griglia a 5 ft, a 5,4 ft dal suolo (quota stradale come riferimento). */
export function acousticMap(shot: ShotResult, plaza: Plaza, env: Environment, groundZ: (s: number, y: number) => number): AcousticMap {
  const s0 = -90;
  const s1 = 530;
  const y0 = -180;
  const y1 = 210;
  const step = 5;
  const w = Math.round((s1 - s0) / step);
  const h = Math.round((y1 - y0) / step);
  const rgba = new Uint8ClampedArray(w * h * 4);
  const refl = reflectors(plaza, env);
  const lm = landmarks(plaza, env, shot);
  const counts = new Map<string, number>();
  const f = footprintOf(plaza.muzzle);
  let total = 0;
  for (let r = 0; r < h; r++) {
    const y = y1 - (r + 0.5) * step;
    for (let c = 0; c < w; c++) {
      const s = s0 + (c + 0.5) * step;
      const i = (r * w + c) * 4;
      if (s > f.s0 && s < f.s1 && y > f.y0 && y < f.y1) {
        rgba[i + 3] = 0;
        continue;
      }
      const L = { s, y, z: groundZ(s, y) + 5.4 };
      const p = perceive(L, arrivalsAt(L, shot, plaza, env, refl), shot, lm);
      const m = lm.find((x) => x.name === p.sector);
      const col = m?.color ?? [120, 120, 120];
      const crackFirst = p.arrivals[0]?.kind === "schiocco";
      const k = crackFirst ? 1 : 0.78;
      rgba[i] = col[0] * k;
      rgba[i + 1] = col[1] * k;
      rgba[i + 2] = col[2] * k;
      rgba[i + 3] = 150;
      counts.set(p.sector, (counts.get(p.sector) ?? 0) + 1);
      total++;
    }
  }
  const truePerc = lm.reduce(
    (best, m) => {
      const d = len(sub(m.pos, shot.muzzle));
      return d < best.d ? { d, name: m.name } : best;
    },
    { d: Infinity, name: "—" },
  );
  return {
    s0,
    s1,
    y0,
    y1,
    w,
    h,
    rgba,
    legend: [...lm.map((m) => ({ name: m.name, color: m.color })), { name: "indefinita", color: [120, 120, 120] as [number, number, number] }].map((x) => ({
      ...x,
      share: (counts.get(x.name) ?? 0) / Math.max(1, total),
    })),
    trueSector: truePerc.d < 30 ? truePerc.name : "postazione libera",
  };
}
