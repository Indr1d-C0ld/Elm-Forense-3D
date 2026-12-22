/**
 * Banco metrico di Dealey Plaza.
 * Unità interne: piedi, secondi, gradi. Nessun asset del gioco del 2004.
 *
 * I due vincoli di gittata/declinazione (Z225 e Z313, Shaneyfelt / FBI,
 * 23–24 maggio 1964) fissano pendenza e volata. Z207 e l'angolo a Z210
 * sono controlli di chiusura, non dati di taratura.
 */
import { dragAt, dragG1, speedAfter, weaponOf, type Drag, type WeaponId } from "./armi.ts";
import { ELM_CHORD_BEARING_DEG, elmPose } from "./elmcurve.ts";
import { backWoundGeometry } from "./autopsy.ts";
import { CURB_TAGUE, DALTEX_POINT, HSCA_KNOLL, KNOLL_HSCA, TSBD_CORNER, TSBD_PTS, inPolygon } from "./plazaosm.ts";
import { terrainZ } from "./terrain.ts";

const JFK_BACK = backWoundGeometry();

export interface Vec {
  s: number;
  y: number;
  z: number;
}

export type AimKind = "dorso" | "capo" | "anteriore" | "cordolo";
export type ShooterKind = "finestra" | "staccionata" | "daltex" | "libero";

export interface ShotInput {
  id: string;
  frame: number;
  shooter: ShooterKind;
  aim: AimKind;
  libero: Vec;
  /** arma del colpo; assente = l'arma C2766 con la taratura del banco */
  weapon?: WeaponId;
}

export interface Thesis {
  name: string;
  note: string;
  shots: ShotInput[];
}

export interface Environment {
  fps: number;
  /** velocità iniziale dell'arma C2766 */
  v0: number;
  /** coefficiente balistico G1 dell'arma C2766; 0 o assente = perdita misurata a Edgewood, 1904 ft/s a 180 ft */
  bcG1?: number;
  tempF: number;
  pressureInHg: number;
  windMph: number;
  windFromDeg: number;
  elmAzimuthDeg: number;
  boltMinS: number;
  hRef: number;
  headUp: number;
  yTrack: number;
  connallyFwd: number;
  connallyLat: number;
  connallyDn: number;
  /** postura del passeggero anteriore: da questo frame piegato a sinistra e in basso (ipotesi; 9999 = mai) */
  slumpFrame: number;
  slumpLeft: number;
  slumpDown: number;
  /** dorso del Presidente rispetto all'asse dell'auto, ft (schema da «estrema destra») */
  jfkFromCenter?: number;
  /** busto del Governatore: rotazione (+ verso la sua destra) e inclinazione (+ all'indietro), gradi */
  connallyYawDeg?: number;
  connallyLeanDeg?: number;
  /** ferita al dorso del Governatore a destra della sua linea mediana, pollici (giacca: 7 ¼) */
  connallyWoundRightIn?: number;
  /** polso destro del Governatore: posizione rispetto al punto «anteriore», ft (dedotta dal tragitto; assente = schema) */
  connallyWrist?: Vec;
  /** 1 = l'auto segue la curva vera di Elm (OpenStreetMap, posata sul rilievo); 0 = retta del banco */
  elmCurve?: number;
  /** Presidente: centro del capo sopra la ferita al dorso e linea mediana a sinistra della ferita, ft (referto d'autopsia) */
  jfkHeadUpFt?: number;
  jfkMidlineLeftFt?: number;
  /** cosce del Governatore: rotazione verso destra attorno alle anche e salita verso il ginocchio, gradi (dedotte dal tragitto; assenti = in avanti, orizzontali) */
  connallyLegYawDeg?: number;
  connallyKneeRiseDeg?: number;
  /** deviazione del proiettile sull'osso del polso del Governatore, gradi (+ verso sinistra, + verso il basso; dedotta) */
  connallyWristDeflect?: { leftDeg: number; downDeg: number };
  foliageScale: number;
  curbS: number;
  curbY: number;
  toleranceIn: number;
  daltexS: number;
  daltexY: number;
  daltexZ: number;
  tagueS: number;
  tagueY: number;
  tagueZ: number;
}

/**
 * Versioni della posizione del Governatore al colpo al dorso, da applicare al banco.
 * HSCA (valori predefiniti): busto girato di 30° a destra (vol. VI), sedili 3 in (Kelley; HSCA 8 cm).
 * Connally (deposizione, vol. IV pp. 132–133): si era girato a destra, poi tornava verso sinistra e fu colpito rivolto
 * «un po' a sinistra del centro»; sedile posteriore «circa 6 in» più alto degli strapuntini.
 */
export const GOVERNOR_POSTURES: { id: string; label: string; env: Partial<Environment> }[] = [
  { id: "hsca", label: "HSCA (predefinita): busto 30° a destra, sedili 3 in", env: { connallyYawDeg: 30, connallyLeanDeg: 5, connallyDn: 0.5, connallyLat: -0.15 } },
  { id: "connally", label: "Secondo Connally: busto 5° a sinistra, sedili 6 in", env: { connallyYawDeg: -5, connallyLeanDeg: 5, connallyDn: 0.75, connallyLat: -0.15 } },
  { id: "connally3", label: "Connally, ma sedili 3 in (Kelley, HSCA)", env: { connallyYawDeg: -5, connallyLeanDeg: 5, connallyDn: 0.5, connallyLat: -0.15 } },
];

export const DEFAULT_ENV: Environment = {
  fps: 18.3,
  v0: 2160,
  tempF: 65,
  pressureInHg: 29.35,
  windMph: 16,
  windFromDeg: 250,
  elmAzimuthDeg: ELM_CHORD_BEARING_DEG,
  boltMinS: 2.3,
  hRef: 4,
  headUp: 0.85,
  yTrack: 1.6,
  // Dorso del Governatore davanti a quello del Presidente: sedile posteriore (~18 in, non documentato) + 8 ½ in fra i
  // sedili (Kelley) + schienale dello strapuntino (~1 in) = 27,6 in. Prima: 2 ft, sotto il minimo della fascia 25,5–30,5 in.
  connallyFwd: 2.3,
  // Ferita al dorso del Governatore rispetto al dorso del Presidente, ristimata con la curva di Elm e la larghezza
  // dello strapuntino (Kelley; disegno Hess & Eisenhardt): −0,15 ft, linea mediana 18 in a destra dell'asse dell'auto,
  // appena dentro il bordo interno della fascia ammessa (17,9–24,4 in). Prima: 0,1, poi −0,2.
  connallyLat: -0.15,
  // Ferita al dorso del Governatore più bassa di quella del Presidente: 3 in perché lo strapuntino è più basso del sedile
  // posteriore (Kelley) + ~3 in perché la ferita è più in basso sul corpo (quinta costola, contro il margine superiore
  // della scapola: tre o quattro vertebre, schema) = 6 in. Prima 0,35 ft, tarato con i dorsi a 24 in.
  connallyDn: 0.5,
  slumpFrame: 290,
  slumpLeft: 0.9,
  slumpDown: 1.0,
  // Postura stimata: miglior accordo con declinazione, ingresso e uscita documentati (Frazier: «girato leggermente a destra»; Rapporto: forse inclinato all'indietro).
  // Ristimata con la curva di Elm per entrambe le tesi (20°), poi portata al valore misurato dall'HSCA sulle
  // fotografie: 30° o poco più (vol. VI, analisi della traiettoria). Indici e Monte Carlo identici a 20°.
  connallyYawDeg: 30,
  connallyLeanDeg: 5,
  connallyWoundRightIn: 7.25,
  // Referto d'autopsia: ferita 14 cm sotto la mastoide e 14 cm dall'acromion → capo 18,5 cm sopra, linea mediana 5,8 cm a sinistra.
  jfkHeadUpFt: +JFK_BACK.headAboveFt.toFixed(3),
  jfkMidlineLeftFt: +JFK_BACK.midlineLeftFt.toFixed(3),
  foliageScale: 1,
  // Cordolo sud di Main, 23 ft 4 in a est del sottopasso, sulla piazza OSM (plazaosm.ts); fino al 3 dicembre 2026: 420, −20.
  curbS: +CURB_TAGUE.s.toFixed(1),
  curbY: +CURB_TAGUE.y.toFixed(1),
  toleranceIn: 8,
  // Finestra schematica nella sagoma OSM del Dal-Tex (facciata ovest); fino al 3 dicembre 2026: −90, 8 (fuori dall'edificio).
  daltexS: +DALTEX_POINT.s.toFixed(1),
  daltexY: +DALTEX_POINT.y.toFixed(1),
  daltexZ: 24,
  tagueS: 460,
  tagueY: -70,
  tagueZ: 2,
};

const G = 32.17405;
const S_313 = 230.8;
const SLANT_313 = 265.3;
const DEG_313 = 15 + 21 / 60;
const SLANT_225 = 190.8;
const DEG_225 = 20 + 11 / 60;
const SLANT_207 = 174.9;
const DEG_210 = 21 + 34 / 60;
const DIST_161_313 = 136.1;
const S_OVER = S_313 + 260.6;
const V_180_FPS = 1904;
const RANGE_180 = 180;
const BETA_REF = -Math.log(V_180_FPS / 2160) / RANGE_180;
const T_REF = 65;
const P_REF = 29.35;

/** Stazioni del dorso misurate da Shaneyfelt, in piedi dalla stazione C. */
export const SURVEY_STATIONS: { frame: number; feet: number }[] = [
  { frame: 161, feet: 94.7 },
  { frame: 210, feet: 138.9 },
  { frame: 225, feet: 153.8 },
  { frame: 313, feet: 230.8 },
];

export function station(frame: number): number {
  const pts = SURVEY_STATIONS;
  const first = pts[0]!;
  const second = pts[1]!;
  if (frame <= first.frame) {
    const ds = (second.feet - first.feet) / (second.frame - first.frame);
    return first.feet + (frame - first.frame) * ds;
  }
  const last = pts[pts.length - 1]!;
  const prev = pts[pts.length - 2]!;
  if (frame >= last.frame) {
    const ds = (last.feet - prev.feet) / (last.frame - prev.frame);
    return last.feet + (frame - last.frame) * ds;
  }
  for (let i = 1; i < pts.length; i++) {
    const b = pts[i]!;
    const a = pts[i - 1]!;
    if (frame <= b.frame) {
      const t = (frame - a.frame) / (b.frame - a.frame);
      return a.feet + t * (b.feet - a.feet);
    }
  }
  return last.feet;
}

export function segmentAt(frame: number): {
  from: number;
  to: number;
  feetPerFrame: number;
  extrapolated: boolean;
} {
  const pts = SURVEY_STATIONS;
  const first = pts[0]!;
  const second = pts[1]!;
  if (frame < first.frame) {
    return {
      from: first.frame,
      to: second.frame,
      feetPerFrame: (second.feet - first.feet) / (second.frame - first.frame),
      extrapolated: true,
    };
  }
  const last = pts[pts.length - 1]!;
  const prev = pts[pts.length - 2]!;
  if (frame > last.frame) {
    return {
      from: prev.frame,
      to: last.frame,
      feetPerFrame: (last.feet - prev.feet) / (last.frame - prev.frame),
      extrapolated: true,
    };
  }
  let i = 1;
  while (i < pts.length - 1 && frame >= pts[i]!.frame) i++;
  const a = pts[i - 1]!;
  const b = pts[i]!;
  return {
    from: a.frame,
    to: b.frame,
    feetPerFrame: (b.feet - a.feet) / (b.frame - a.frame),
    extrapolated: false,
  };
}

const RAD = Math.PI / 180;

function sigma(tempF: number, pInHg: number): number {
  return (pInHg / 29.92) * (518.67 / (tempF + 459.67));
}

/** Densità dell'aria rispetto a quella standard (59 °F, 29,92 inHg). */
export const airDensity = (env: Pick<Environment, "tempF" | "pressureInHg">): number => sigma(env.tempF, env.pressureInHg);

export function soundSpeed(tempF: number): number {
  return 1087 * Math.sqrt((tempF + 459.67) / 491.67);
}

function add(a: Vec, b: Vec): Vec {
  return { s: a.s + b.s, y: a.y + b.y, z: a.z + b.z };
}
function sub(a: Vec, b: Vec): Vec {
  return { s: a.s - b.s, y: a.y - b.y, z: a.z - b.z };
}
function mul(a: Vec, k: number): Vec {
  return { s: a.s * k, y: a.y * k, z: a.z * k };
}
function dot(a: Vec, b: Vec): number {
  return a.s * b.s + a.y * b.y + a.z * b.z;
}
function len(a: Vec): number {
  return Math.hypot(a.s, a.y, a.z);
}
function norm(a: Vec): Vec {
  const l = len(a) || 1;
  return mul(a, 1 / l);
}
function cross(a: Vec, b: Vec): Vec {
  return {
    s: a.y * b.z - a.z * b.y,
    y: a.z * b.s - a.s * b.z,
    z: a.s * b.y - a.y * b.s,
  };
}

function rayDist(from: Vec, to: Vec, point: Vec): number {
  const d = sub(to, from);
  const L = len(d);
  if (L < 1e-6) return len(sub(point, from));
  const u = mul(d, 1 / L);
  const t = Math.max(0, Math.min(L, dot(sub(point, from), u)));
  return len(sub(point, add(from, mul(u, t))));
}

interface Anchors {
  tanGrade: number;
  gradeDeg: number;
  h313: number;
  rh313: number;
  h225: number;
  rh225: number;
  s225: number;
  s207: number;
  s210: number;
  windowS: number;
  lateral: number;
  zMuzzleMinusH: number;
  betaRef: number;
}

function anchors(): Anchors {
  const h313 = SLANT_313 * Math.sin(DEG_313 * RAD);
  const rh313 = SLANT_313 * Math.cos(DEG_313 * RAD);
  const h225 = SLANT_225 * Math.sin(DEG_225 * RAD);
  const rh225 = SLANT_225 * Math.cos(DEG_225 * RAD);
  const s225 = station(225);
  const tanGrade = (h313 - h225) / (S_313 - s225);
  const ds = S_313 - s225;
  const sum = (rh313 * rh313 - rh225 * rh225) / ds;
  const a = (sum + ds) / 2;
  const windowS = S_313 - a;
  const lateral = Math.sqrt(Math.max(0, rh313 * rh313 - a * a));
  return {
    tanGrade,
    gradeDeg: Math.atan(tanGrade) * (180 / Math.PI),
    h313,
    rh313,
    h225,
    rh225,
    s225,
    s207: station(207),
    s210: station(210),
    windowS,
    lateral,
    zMuzzleMinusH: h313 - S_313 * tanGrade,
    betaRef: BETA_REF,
  };
}

export const ANCHORS = anchors();

export const PUBLISHED = {
  gradeDeg: 3 + 9 / 60,
  deg313: DEG_313,
  deg225: DEG_225,
  deg210: DEG_210,
  deg161: 26 + 58 / 60,
  slant207: SLANT_207,
  slant313: SLANT_313,
  slant225: SLANT_225,
  slant161: 137.4,
  station161: 94.7,
  station210: 138.9,
  station225: 153.8,
  over161: 392.4,
  over313: 260.6,
  bodyDeg: 17 + 43.5 / 60,
  s313: S_313,
  cameraFt: 71,
  fenceFt: 98,
  fenceOffsetFt: 43,
  v180: V_180_FPS,
  v0: 2160,
  boltS: 2.3,
};

export function windowMuzzle(env: Environment): Vec {
  return {
    s: ANCHORS.windowS,
    y: env.yTrack + ANCHORS.lateral,
    z: ANCHORS.zMuzzleMinusH + env.hRef,
  };
}

export function pavementZ(s: number, env: Environment): number {
  return -s * ANCHORS.tanGrade;
}

// ---------------------------------------------------------------- auto: sistema dell'auto e sistema della piazza
//
// Sistema dell'auto: l'auto procede lungo +s alla stazione del fotogramma, alla distanza yTrack dalla retta del
// banco. È il sistema in cui stanno corpi, parabrezza e abitacolo (body.ts).
// Sistema della piazza: la stessa auto posata sulla curva vera di Elm (elmcurve.ts), spostata di lato e ruotata
// della rotta. Ai due fotogrammi del rilievo (Z225, Z313) i due sistemi coincidono quasi esattamente.

/** Punto «dorso» nel sistema dell'auto. */
export function dorsoCar(frame: number, env: Environment): Vec {
  const s = station(frame);
  return { s, y: env.yTrack, z: env.hRef + pavementZ(s, env) };
}

export function capoCar(frame: number, env: Environment): Vec {
  const p = dorsoCar(frame, env);
  return { s: p.s, y: p.y - (env.jfkMidlineLeftFt ?? 0), z: p.z + (env.jfkHeadUpFt ?? env.headUp) };
}

export function anterioreCar(frame: number, env: Environment): Vec {
  const p = dorsoCar(frame, env);
  return {
    s: p.s + env.connallyFwd,
    y: p.y + env.connallyLat,
    z: p.z - env.connallyDn,
  };
}

export interface CarPose {
  /** punto dorso nel sistema dell'auto e nella piazza */
  car: Vec;
  world: Vec;
  /** rotta dell'auto rispetto all'asse s, radianti (+ verso destra) */
  psi: number;
}

export function carPose(frame: number, env: Environment): CarPose {
  const car = dorsoCar(frame, env);
  if ((env.elmCurve ?? 1) < 0.5) return { car, world: car, psi: 0 };
  const e = elmPose(car.s);
  return { car, world: { s: e.s, y: env.yTrack + e.y, z: car.z }, psi: e.psi };
}

const rotXY = (v: Vec, a: number): Vec => ({ s: v.s * Math.cos(a) - v.y * Math.sin(a), y: v.s * Math.sin(a) + v.y * Math.cos(a), z: v.z });

/** Dal sistema dell'auto (al fotogramma) alla piazza. */
export function carToWorld(frame: number, env: Environment, q: Vec, pose = carPose(frame, env)): Vec {
  const d = rotXY({ s: q.s - pose.car.s, y: q.y - pose.car.y, z: q.z - pose.car.z }, pose.psi);
  return { s: pose.world.s + d.s, y: pose.world.y + d.y, z: pose.world.z + d.z };
}

/** Dalla piazza al sistema dell'auto (al fotogramma). */
export function worldToCar(frame: number, env: Environment, p: Vec, pose = carPose(frame, env)): Vec {
  const d = rotXY({ s: p.s - pose.world.s, y: p.y - pose.world.y, z: p.z - pose.world.z }, -pose.psi);
  return { s: pose.car.s + d.s, y: pose.car.y + d.y, z: pose.car.z + d.z };
}

/** Direzioni: dalla piazza all'auto e viceversa (solo la rotta). */
export function dirToCar(frame: number, env: Environment, v: Vec): Vec {
  return rotXY(v, -carPose(frame, env).psi);
}
export function dirToWorld(frame: number, env: Environment, v: Vec): Vec {
  return rotXY(v, carPose(frame, env).psi);
}

/** Punti dell'auto nella piazza, sulla curva di Elm: bersagli dei colpi, testimoni, scena. */
export function dorsoPoint(frame: number, env: Environment): Vec {
  return carPose(frame, env).world;
}

export function capoPoint(frame: number, env: Environment): Vec {
  return carToWorld(frame, env, capoCar(frame, env));
}

export function anteriorePoint(frame: number, env: Environment): Vec {
  return carToWorld(frame, env, anterioreCar(frame, env));
}

export function curbPoint(env: Environment): Vec {
  return {
    s: env.curbS,
    y: env.curbY,
    z: pavementZ(env.curbS, env) + 0.5,
  };
}

export function aimPoint(shot: ShotInput, env: Environment): Vec {
  if (shot.aim === "capo") return capoPoint(shot.frame, env);
  if (shot.aim === "anteriore") return anteriorePoint(shot.frame, env);
  if (shot.aim === "cordolo") return curbPoint(env);
  return dorsoPoint(shot.frame, env);
}

interface Crown {
  center: Vec;
  r: number;
  score: number;
  margin186: number;
}

function fitCrown(muzzle: Vec, env: Environment): Crown {
  let best: Crown = {
    center: { s: 90, y: 24, z: 18 },
    r: 18,
    score: 1e9,
    margin186: 0,
  };
  const margin = (frame: number, c: Vec, r: number) =>
    r - rayDist(muzzle, dorsoPoint(frame, env), c);
  for (let s = 58; s <= 118; s += 4) {
    for (let y = 14; y <= 40; y += 3) {
      for (let z = 12; z <= 32; z += 4) {
        const c = { s, y, z };
        for (let r = 14; r <= 28; r += 2) {
          const rr = r * env.foliageScale;
          let score = 0;
          for (const f of [166, 172, 180, 194, 202, 208]) {
            const m = margin(f, c, rr);
            if (m < 0.8) score += (0.8 - m) * 8;
          }
          for (const f of [211, 218, 225, 260, 313]) {
            const m = margin(f, c, rr);
            if (m > -0.4) score += (m + 0.4) * 10;
          }
          score += Math.abs(y - 22) * 0.02;
          if (score < best.score) {
            best = { center: c, r: rr, score, margin186: margin(186, c, rr) };
          }
        }
      }
    }
  }
  best.margin186 = margin(186, best.center, best.r);
  return best;
}

/**
 * Staccionata: il punto dell'analisi acustica dell'HSCA sulla staccionata vera (8 ft a ovest dell'angolo), volata a
 * 5 ft dal suolo del poggio. Restano calcolati, per confronto, la distanza dal capo a Z313 (HSCA: ~30,5 m) e la
 * distanza dalla retta cinepresa–capo (vincolo di Elm Forense: 43 ft).
 */
function hscaKnoll(head: Vec, camera: Vec): KnollPoint {
  const pos = { ...KNOLL_HSCA, z: terrainZ(KNOLL_HSCA.s, KNOLL_HSCA.y, S_OVER) + HSCA_KNOLL.muzzleAboveGroundFt };
  const u = sub(pos, head);
  const d = len(u);
  const un = { s: u.s / d, y: u.y / d, z: u.z / d };
  return { pos, distToHead: d, rayOffset: len(cross(sub(camera, head), un)) };
}

export interface KnollPoint {
  pos: Vec;
  distToHead: number;
  rayOffset: number;
}

function searchKnoll(head: Vec): { camera: KnollPoint; fence: KnollPoint } {
  let cam = { pos: { s: head.s + 30, y: 66, z: 6 }, distToHead: 0, rayOffset: 0 };
  let camErr = 1e9;
  for (let s = head.s + 5; s <= head.s + 80; s += 2) {
    for (let y = 40; y <= 100; y += 2) {
      for (let z = 2; z <= 16; z += 2) {
        const pos = { s, y, z };
        const d = Math.abs(len(sub(pos, head)) - 71);
        const err = d + (y < 45 ? 20 : 0);
        if (err < camErr) {
          camErr = err;
          cam = { pos, distToHead: len(sub(pos, head)), rayOffset: 0 };
        }
      }
    }
  }
  let fence = { pos: { s: head.s + 40, y: 90, z: 10 }, distToHead: 0, rayOffset: 0 };
  let fenceErr = 1e9;
  const zh = sub(cam.pos, head);
  for (let az = 8; az <= 110; az += 2) {
    for (let el = -2; el <= 18; el += 2) {
      const u = {
        s: Math.cos(el * RAD) * Math.cos(az * RAD),
        y: Math.cos(el * RAD) * Math.sin(az * RAD),
        z: Math.sin(el * RAD),
      };
      const pos = add(head, mul(u, 98));
      if (pos.y < 50 || pos.z < 0 || pos.z > 28) continue;
      const offset = len(cross(zh, u));
      const err = Math.abs(offset - 43) + (pos.s < head.s ? 30 : 0);
      if (err < fenceErr) {
        fenceErr = err;
        fence = { pos, distToHead: 98, rayOffset: offset };
      }
    }
  }
  return { camera: cam, fence };
}

export interface Plaza {
  muzzle: Vec;
  crown: Crown;
  camera: KnollPoint;
  fence: KnollPoint;
  overpassS: number;
  predictedSlant207: number;
  predictedDeg210: number;
  predictedSlant161: number;
  predictedDeg161: number;
  carSpeedFps: number;
  beta: number;
  cSound: number;
  v180Still: number;
  tofAnalytic313: number;
}

const plazaCache = new Map<string, Plaza>();

function cacheKey(env: Environment): string {
  return [
    env.hRef,
    env.headUp,
    env.jfkHeadUpFt ?? 0,
    env.jfkMidlineLeftFt ?? 0,
    env.yTrack,
    env.foliageScale,
    env.tempF,
    env.pressureInHg,
    env.fps,
    env.v0,
    env.bcG1 ?? 0,
    env.elmCurve ?? 1,
  ].join("|");
}

export function plazaOf(env: Environment): Plaza {
  const key = cacheKey(env);
  const hit = plazaCache.get(key);
  if (hit) return hit;
  const muzzle = windowMuzzle(env);
  const head = capoPoint(313, env);
  const knoll = searchKnoll(head);
  const d207 = sub(dorsoPoint(207, env), muzzle);
  const predictedSlant207 = len(d207);
  const d210 = sub(dorsoPoint(210, env), muzzle);
  const predictedDeg210 =
    (Math.atan2(-d210.z, Math.hypot(d210.s, d210.y)) * 180) / Math.PI;
  const d161 = sub(dorsoPoint(161, env), muzzle);
  const predictedSlant161 = len(d161);
  const predictedDeg161 =
    (Math.atan2(-d161.z, Math.hypot(d161.s, d161.y)) * 180) / Math.PI;
  const sig = sigma(env.tempF, env.pressureInHg) / sigma(T_REF, P_REF);
  const beta = ANCHORS.betaRef * sig;
  const cSound = soundSpeed(env.tempF);
  const v180Still = env.bcG1 ? speedAfter(env.v0, dragG1(env.bcG1, sigma(env.tempF, env.pressureInHg), cSound), RANGE_180) : env.v0 * Math.exp(-beta * RANGE_180);
  const tofAnalytic313 = (Math.exp(beta * SLANT_313) - 1) / (env.v0 * beta);
  const spanFrames = SURVEY_STATIONS[SURVEY_STATIONS.length - 1]!.frame - SURVEY_STATIONS[0]!.frame;
  const plaza: Plaza = {
    muzzle,
    crown: fitCrown(muzzle, env),
    camera: knoll.camera,
    fence: hscaKnoll(head, knoll.camera.pos),
    overpassS: S_OVER,
    predictedSlant207,
    predictedDeg210,
    predictedSlant161,
    predictedDeg161,
    carSpeedFps: (DIST_161_313 / spanFrames) * env.fps,
    beta,
    cSound,
    v180Still,
    tofAnalytic313,
  };
  // Il Monte Carlo genera migliaia di ambienti diversi: la cache resta piccola.
  if (plazaCache.size > 48) plazaCache.clear();
  plazaCache.set(key, plaza);
  return plaza;
}

export function windVector(env: Environment): Vec {
  const speed = env.windMph * (22 / 15);
  const toward = (env.windFromDeg + 180) * RAD;
  const vE = Math.sin(toward) * speed;
  const vN = Math.cos(toward) * speed;
  const az = env.elmAzimuthDeg * RAD;
  const sE = Math.sin(az);
  const sN = Math.cos(az);
  const yE = Math.sin(az + Math.PI / 2);
  const yN = Math.cos(az + Math.PI / 2);
  return { s: vE * sE + vN * sN, y: vE * yE + vN * yN, z: 0 };
}

function accel(v: Vec, wind: Vec, drag: Drag): Vec {
  const rel = sub(v, wind);
  const sp = len(rel);
  const a = mul(rel, -dragAt(drag, sp) * sp);
  a.z -= G;
  return a;
}

interface Sample {
  t: number;
  pos: Vec;
  vel: Vec;
}

function integrate(
  origin: Vec,
  vel0: Vec,
  wind: Vec,
  drag: Drag,
  target: Vec,
): { samples: Sample[]; closest: Vec; closestVel: Vec; tof: number; miss: number } {
  const dt = 0.0004;
  let pos = origin;
  let vel = vel0;
  let bestD = len(sub(pos, target));
  let bestPos = pos;
  let bestVel = vel;
  let bestT = 0;
  const samples: Sample[] = [{ t: 0, pos, vel }];
  let rising = 0;
  for (let i = 1; i <= 4000; i++) {
    const a1 = accel(vel, wind, drag);
    const v2 = add(vel, mul(a1, dt / 2));
    const a2 = accel(v2, wind, drag);
    const v3 = add(vel, mul(a2, dt / 2));
    const a3 = accel(v3, wind, drag);
    const v4 = add(vel, mul(a3, dt));
    const a4 = accel(v4, wind, drag);
    pos = add(
      pos,
      mul(add(add(vel, mul(v2, 2)), add(mul(v3, 2), v4)), dt / 6),
    );
    vel = add(vel, mul(add(add(a1, mul(a2, 2)), add(mul(a3, 2), a4)), dt / 6));
    const t = i * dt;
    if (i % 5 === 0) samples.push({ t, pos, vel });
    const d = len(sub(pos, target));
    if (d < bestD) {
      bestD = d;
      bestPos = pos;
      bestVel = vel;
      bestT = t;
      rising = 0;
    } else if (t > 0.02) {
      rising++;
      if (rising > 30) break;
    }
    if (t > 1.4) break;
  }
  // Il punto più vicino cade quasi sempre fra due passi (a 2600 ft/s un passo è lungo un piede): si cerca lungo la velocità.
  const toTarget = sub(target, bestPos);
  const shift = Math.min(dt, Math.max(-dt, dot(toTarget, bestVel) / dot(bestVel, bestVel)));
  if (bestT + shift > 0) {
    bestPos = add(bestPos, mul(bestVel, shift));
    bestVel = add(bestVel, mul(accel(bestVel, wind, drag), shift));
    bestT += shift;
    bestD = len(sub(bestPos, target));
  }
  return { samples, closest: bestPos, closestVel: bestVel, tof: bestT, miss: bestD };
}

function shoot(
  origin: Vec,
  aim: Vec,
  v0: number,
  wind: Vec,
  drag: Drag,
  target: Vec,
): { samples: Sample[]; closest: Vec; closestVel: Vec; tof: number; miss: number; dir: Vec } {
  const dir = norm(sub(aim, origin));
  const fired = integrate(origin, mul(dir, v0), wind, drag, target);
  return { ...fired, dir };
}

function solveShot(
  origin: Vec,
  target: Vec,
  v0: number,
  wind: Vec,
  drag: Drag,
): { samples: Sample[]; vel: Vec; dir: Vec; tof: number; miss: number; impactVel: Vec } {
  let aim = { ...target };
  let last = shoot(origin, aim, v0, wind, drag, target);
  for (let i = 0; i < 7; i++) {
    if (last.miss < 0.02) break;
    aim = add(aim, sub(target, last.closest));
    last = shoot(origin, aim, v0, wind, drag, target);
  }
  return {
    samples: last.samples,
    vel: mul(last.dir, v0),
    dir: last.dir,
    tof: last.tof,
    miss: last.miss,
    impactVel: last.closestVel,
  };
}

function angleBetween(a: Vec, b: Vec): number {
  const c = Math.min(1, Math.max(-1, dot(norm(a), norm(b))));
  return Math.acos(c);
}

export interface WitnessHearing {
  name: string;
  first: "bang" | "crack" | "eco";
  afterImpactS: number;
  bangAfterMuzzleS: number;
  crackAfterMuzzleS: number | null;
  echoAfterMuzzleS: number;
  separationDeg: number | null;
  fromLabel: string;
}

export interface ShotResult {
  id: string;
  frame: number;
  shooter: ShooterKind;
  aim: AimKind;
  shooterLabel: string;
  aimLabel: string;
  muzzle: Vec;
  target: Vec;
  extrapolated: boolean;
  occlusion: "ostruita" | "libera" | "bordo";
  /** Piedi di aria libera fra il raggio e la chioma. Negativo: il raggio entra nella chioma. */
  gapFt: number;
  solved: boolean;
  tof: number;
  muzzleTime: number;
  impactSpeed: number;
  energyFtLb: number;
  weapon: WeaponId;
  v0: number;
  grains: number;
  slantFt: number;
  declinationDeg: number;
  commissionAngleDeg: number;
  angleToStreetDeg: number;
  holdoverMoa: number;
  windMoa: number;
  leadFt: number;
  connallyMissIn: number | null;
  throughBuilding: boolean;
  samples: Sample[];
  hearings: WitnessHearing[];
}

export type BoltStatus = "sopra" | "sotto" | "cavallo";

export interface BoltCheck {
  a: string;
  b: string;
  dt: number;
  dtFast: number;
  dtSlow: number;
  status: BoltStatus;
}

export interface ThesisResult {
  shots: ShotResult[];
  bolts: BoltCheck[];
  outside: number;
}

function shooterPos(shot: ShotInput, env: Environment, plaza: Plaza): Vec {
  if (shot.shooter === "finestra") return plaza.muzzle;
  if (shot.shooter === "staccionata") return plaza.fence.pos;
  if (shot.shooter === "daltex") return { s: env.daltexS, y: env.daltexY, z: env.daltexZ };
  return shot.libero;
}

/** Velocità iniziale e resistenza dell'aria per l'arma di un colpo. */
export function ballisticsOf(weapon: WeaponId | undefined, env: Environment, plaza: Plaza): { v0: number; drag: Drag; grains: number } {
  const w = weaponOf(weapon);
  const g1 = (bc: number) => dragG1(bc, airDensity(env), plaza.cSound);
  if (w.id === "carcano") return { v0: env.v0, drag: env.bcG1 ? g1(env.bcG1) : plaza.beta, grains: w.grains };
  return { v0: w.v0, drag: g1(w.bcG1), grains: w.grains };
}

function shooterKey(shot: ShotInput, env: Environment): string {
  if (shot.shooter === "libero") {
    const p = shot.libero;
    return `libero:${p.s.toFixed(0)}:${p.y.toFixed(0)}:${p.z.toFixed(0)}`;
  }
  if (shot.shooter === "daltex") {
    return `daltex:${env.daltexS.toFixed(0)}:${env.daltexY.toFixed(0)}:${env.daltexZ.toFixed(0)}`;
  }
  return shot.shooter;
}

const AIM_LABEL: Record<AimKind, string> = {
  dorso: "Punto dorso",
  capo: "Punto capo",
  anteriore: "Passeggero anteriore",
  cordolo: "Cordolo sud",
};

const SHOOTER_LABEL: Record<ShooterKind, string> = {
  finestra: "Finestra SE, 6° piano",
  staccionata: "Staccionata",
  daltex: "Dal-Tex, schema",
  libero: "Postazione libera",
};

/** Impronta in pianta: l'angolo sud-est coincide con la volata, così il raggio verso Elm esce subito. */
export function footprintOf(muzzle: Vec): { s0: number; y0: number; s1: number; y1: number } {
  return { s0: muzzle.s, y0: muzzle.y, s1: muzzle.s + 78, y1: muzzle.y + 58 };
}

/**
 * Il raggio attraversa il deposito? Sagoma OSM con l'angolo sud-est sulla volata (fino al 3 dicembre 2026 era la
 * scatola di footprintOf, allineata a Elm, che non segue l'edificio ruotato di ~45°). I primi 3 ft sono la finestra.
 */
function crossesFootprint(from: Vec, to: Vec, muzzle: Vec): boolean {
  const dx = muzzle.s - TSBD_CORNER[0];
  const dyy = muzzle.y - TSBD_CORNER[1];
  const poly = TSBD_PTS.map(([s, y]) => [s + dx, y + dyy] as [number, number]);
  const ds = to.s - from.s;
  const dy = to.y - from.y;
  const L = Math.hypot(ds, dy);
  let inside = 0;
  for (let x = 3; x < Math.min(L, 200); x += 0.5) if (inPolygon(from.s + (ds * x) / L, from.y + (dy * x) / L, poly)) inside += 0.5;
  return inside > 3;
}

function hearing(
  name: string,
  ear: Vec,
  muzzle: Vec,
  samples: Sample[],
  tof: number,
  c: number,
  overpassS: number,
): WitnessHearing {
  const bang = len(sub(ear, muzzle)) / c;
  let crack: number | null = null;
  let crackPos: Vec | null = null;
  for (const sample of samples) {
    if (sample.t <= 0.002 || sample.t >= tof - 0.001) continue;
    const mach = len(sample.vel) / c;
    if (mach < 1.02) continue;
    const dt = sample.t + len(sub(ear, sample.pos)) / c;
    if (crack === null || dt < crack) {
      crack = dt;
      crackPos = sample.pos;
    }
  }
  const image = { s: 2 * overpassS - muzzle.s, y: muzzle.y, z: muzzle.z };
  const echo = len(sub(ear, image)) / c;
  const candidates: { kind: WitnessHearing["first"]; t: number }[] = [
    { kind: "bang", t: bang },
    { kind: "eco", t: echo },
  ];
  if (crack !== null) candidates.push({ kind: "crack", t: crack });
  candidates.sort((a, b) => a.t - b.t);
  const first = candidates[0]!;
  const afterImpactS = first.t - tof;
  let separationDeg: number | null = null;
  if (crackPos) {
    const toMuzzle = sub(muzzle, ear);
    const toCrack = sub(crackPos, ear);
    separationDeg = (angleBetween(toMuzzle, toCrack) * 180) / Math.PI;
  }
  const fromLabel =
    first.kind === "bang"
      ? "bang di volata"
      : first.kind === "crack"
        ? "crack lungo la traiettoria"
        : "eco del sottopasso";
  return {
    name,
    first: first.kind,
    afterImpactS,
    bangAfterMuzzleS: bang,
    crackAfterMuzzleS: crack,
    echoAfterMuzzleS: echo,
    separationDeg,
    fromLabel,
  };
}

function energyFtLb(speed: number, grains = 160): number {
  return (speed * speed * grains) / 450437;
}

function streetAxis(frame: number, env: Environment): Vec {
  const g = Math.atan(ANCHORS.tanGrade);
  const psi = carPose(frame, env).psi;
  return { s: Math.cos(g) * Math.cos(psi), y: Math.cos(g) * Math.sin(psi), z: -Math.sin(g) };
}

export function evaluateThesis(thesis: Thesis, env: Environment, plaza: Plaza): ThesisResult {
  const wind = windVector(env);
  const still: Vec = { s: 0, y: 0, z: 0 };
  const shots: ShotResult[] = thesis.shots.map((shot) => {
    const muzzle = shooterPos(shot, env, plaza);
    const target = aimPoint(shot, env);
    const { v0, drag, grains } = ballisticsOf(shot.weapon, env, plaza);
    const solved = solveShot(muzzle, target, v0, wind, drag);
    const stillSolved = solveShot(muzzle, target, v0, still, drag);
    const los = sub(target, muzzle);
    const slantFt = len(los);
    const declinationDeg = (Math.atan2(-los.z, Math.hypot(los.s, los.y)) * 180) / Math.PI;
    const holdoverMoa = (angleBetween(los, stillSolved.vel) * 180) / Math.PI * 60;
    const windMoa = (angleBetween(stillSolved.vel, solved.vel) * 180) / Math.PI * 60;
    const gapFt = rayDist(muzzle, target, plaza.crown.center) - plaza.crown.r;
    const occlusion: ShotResult["occlusion"] =
      gapFt > 0.5 ? "libera" : gapFt < -0.5 ? "ostruita" : "bordo";
    const moving = shot.aim !== "cordolo";
    const frameThen = shot.frame - solved.tof * env.fps;
    const then = moving
      ? shot.aim === "capo"
        ? capoPoint(frameThen, env)
        : shot.aim === "anteriore"
          ? anteriorePoint(frameThen, env)
          : dorsoPoint(frameThen, env)
      : target;
    const leadFt = moving ? len(sub(target, then)) : 0;
    let connallyMissIn: number | null = null;
    if (shot.aim === "dorso" && solved.miss < 0.5) {
      const dir = norm(solved.impactVel);
      const other = anteriorePoint(shot.frame, env);
      const rel = sub(other, target);
      const along = dot(rel, dir);
      const miss = len(sub(rel, mul(dir, along)));
      connallyMissIn = along > 0 ? miss * 12 : -miss * 12;
    }
    const axis = streetAxis(shot.frame, env);
    const angleToStreetDeg =
      (angleBetween(solved.impactVel, axis) * 180) / Math.PI;
    const hearings = [
      hearing("Cinepresa", plaza.camera.pos, muzzle, solved.samples, solved.tof, plaza.cSound, plaza.overpassS),
      hearing("Staccionata", plaza.fence.pos, muzzle, solved.samples, solved.tof, plaza.cSound, plaza.overpassS),
      hearing(
        "Main, schema",
        { s: env.tagueS, y: env.tagueY, z: env.tagueZ },
        muzzle,
        solved.samples,
        solved.tof,
        plaza.cSound,
        plaza.overpassS,
      ),
    ];
    const throughBuilding = crossesFootprint(muzzle, target, plaza.muzzle);
    return {
      id: shot.id,
      frame: shot.frame,
      shooter: shot.shooter,
      aim: shot.aim,
      shooterLabel: SHOOTER_LABEL[shot.shooter],
      aimLabel: AIM_LABEL[shot.aim],
      muzzle,
      target,
      extrapolated: shot.frame < 161 || shot.frame > 313,
      occlusion,
      gapFt,
      solved: solved.miss < 0.35,
      tof: solved.tof,
      muzzleTime: shot.frame / env.fps - solved.tof,
      impactSpeed: len(solved.impactVel),
      energyFtLb: energyFtLb(len(solved.impactVel), grains),
      weapon: shot.weapon ?? "carcano",
      v0,
      grains,
      slantFt,
      declinationDeg,
      commissionAngleDeg: declinationDeg - ANCHORS.gradeDeg,
      angleToStreetDeg,
      holdoverMoa,
      windMoa,
      leadFt,
      connallyMissIn,
      throughBuilding,
      samples: solved.samples,
      hearings,
    };
  });

  const groups = new Map<string, ShotResult[]>();
  thesis.shots.forEach((shot, i) => {
    // un semiautomatico non ha l'otturatore da manovrare; armi diverse sparano ognuna per conto suo
    if (weaponOf(shot.weapon).semiauto) return;
    const key = `${shooterKey(shot, env)}|${shot.weapon ?? "carcano"}`;
    const list = groups.get(key) ?? [];
    const result = shots[i];
    if (result) list.push(result);
    groups.set(key, list);
  });
  const bolts: BoltCheck[] = [];
  const dtAt = (frameA: number, tofA: number, frameB: number, tofB: number, fps: number) =>
    (frameB - frameA) / fps - (tofB - tofA);
  for (const list of groups.values()) {
    const ordered = [...list].sort((a, b) => a.muzzleTime - b.muzzleTime);
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1]!;
      const cur = ordered[i]!;
      const dt = dtAt(prev.frame, prev.tof, cur.frame, cur.tof, env.fps);
      const dtFast = dtAt(prev.frame, prev.tof, cur.frame, cur.tof, 18.5);
      const dtSlow = dtAt(prev.frame, prev.tof, cur.frame, cur.tof, 18.0);
      const lo = Math.min(dtFast, dtSlow);
      const hi = Math.max(dtFast, dtSlow);
      const status: BoltStatus =
        lo >= env.boltMinS ? "sopra" : hi < env.boltMinS ? "sotto" : "cavallo";
      bolts.push({ a: `Z${prev.frame}`, b: `Z${cur.frame}`, dt, dtFast, dtSlow, status });
    }
  }

  let outside = 0;
  for (const shot of shots) {
    if (!shot.solved) outside++;
    if (shot.shooter === "finestra" && shot.occlusion === "ostruita" && shot.aim !== "cordolo") {
      outside++;
    }
    if (shot.throughBuilding) outside++;
    if (
      shot.connallyMissIn !== null &&
      Math.abs(shot.connallyMissIn) > env.toleranceIn
    ) {
      outside++;
    }
  }
  for (const bolt of bolts) if (bolt.status === "sotto") outside++;

  return { shots, bolts, outside };
}

export function n(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return "—";
  return x.toLocaleString("it-IT", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    // 1904 ft/s senza separatore, come nei testi: in inglese sarebbe 1,904
    useGrouping: false,
  });
}

export function formatDeg(deg: number): string {
  if (!Number.isFinite(deg)) return "—";
  const sign = deg < 0 ? "−" : "";
  let a = Math.abs(deg);
  let d = Math.floor(a);
  let m = Math.round((a - d) * 60);
  if (m === 60) {
    d += 1;
    m = 0;
  }
  return `${sign}${d}°${String(m).padStart(2, "0")}′`;
}

export function formatFt(x: number): string {
  return `${n(x, 1)} ft`;
}

export const PRESET_COMMISSION: Thesis = {
  name: "Commissione, tre colpi",
  note: "Impatti a Z210 (dorso), Z255 (cordolo: il colpo senza bersaglio umano), Z313 (capo). Una sola postazione, la finestra. È lo scenario in cui i tre arrivi stanno in circa 5,6 s.",
  shots: [
    { id: "c1", frame: 210, shooter: "finestra", aim: "dorso", libero: { s: 280, y: 80, z: 12 } },
    { id: "c2", frame: 255, shooter: "finestra", aim: "cordolo", libero: { s: 280, y: 80, z: 12 } },
    { id: "c3", frame: 313, shooter: "finestra", aim: "capo", libero: { s: 280, y: 80, z: 12 } },
  ],
};

/**
 * Variante della tesi della Commissione: il colpo mancato arriva sul cordolo di Tague a Z257 invece che a Z255.
 * Con il segno nel punto documentato (cordolo sud di Main, 23 ft 4 in dal sottopasso) il volo dura ~0,29 s e,
 * con l'impatto a Z255, fra lo sparo di Z210 e quello del colpo mancato restano 2,25 s, sotto i 2,3 s minimi.
 * Due fotogrammi dopo l'intervallo è 2,36 s. Il Rapporto Warren non dice quale colpo mancò né quando.
 */
export const PRESET_COMMISSION_LATE: Thesis = {
  name: "Commissione, mancato a Z257",
  note: "Come la tesi della Commissione, ma il colpo sul cordolo di Tague arriva a Z257: con il cordolo nel punto documentato l'otturatore fra il primo e il secondo sparo torna sopra 2,3 s.",
  shots: [
    { id: "c1", frame: 210, shooter: "finestra", aim: "dorso", libero: { s: 280, y: 80, z: 12 } },
    { id: "c2", frame: 257, shooter: "finestra", aim: "cordolo", libero: { s: 280, y: 80, z: 12 } },
    { id: "c3", frame: 313, shooter: "finestra", aim: "capo", libero: { s: 280, y: 80, z: 12 } },
  ],
};

export const PRESET_FOLIAGE: Thesis = {
  name: "Primo colpo in chioma",
  note: "Z166 cade dove il rilievo dice che la chioma copre il dorso. Z223 e Z313 restano sulla finestra.",
  shots: [
    { id: "f1", frame: 166, shooter: "finestra", aim: "dorso", libero: { s: 280, y: 80, z: 12 } },
    { id: "f2", frame: 223, shooter: "finestra", aim: "dorso", libero: { s: 280, y: 80, z: 12 } },
    { id: "f3", frame: 313, shooter: "finestra", aim: "capo", libero: { s: 280, y: 80, z: 12 } },
  ],
};

export const PRESET_FENCE: Thesis = {
  name: "Capo dalla staccionata",
  note: "Il dorso arriva dalla finestra a Z223. Il capo arriva dalla staccionata a Z313. Due postazioni: l'otturatore non le lega.",
  shots: [
    { id: "k1", frame: 223, shooter: "finestra", aim: "dorso", libero: { s: 280, y: 80, z: 12 } },
    { id: "k2", frame: 313, shooter: "staccionata", aim: "capo", libero: { s: 280, y: 80, z: 12 } },
  ],
};

export const PRESET_DALTEX: Thesis = {
  name: "Schema Dal-Tex",
  note: "Il dorso a Z210 parte da un punto a est di Houston, quota da secondo piano. Non è un rilievo del 1964: la pianta del deposito può coprire il raggio. Il capo a Z313 resta sulla finestra.",
  shots: [
    { id: "d1", frame: 210, shooter: "daltex", aim: "dorso", libero: { s: 280, y: 80, z: 12 } },
    { id: "d2", frame: 313, shooter: "finestra", aim: "capo", libero: { s: 280, y: 80, z: 12 } },
  ],
};

export function emptyShot(frame: number): ShotInput {
  return {
    id: `s${Math.random().toString(36).slice(2, 7)}`,
    frame,
    shooter: "finestra",
    aim: "dorso",
    libero: { s: 280, y: 78, z: 12 },
  };
}

export function selfCheck(): string[] {
  const env = DEFAULT_ENV;
  const plaza = plazaOf(env);
  const lines: string[] = [];
  lines.push(`grade ${ANCHORS.gradeDeg.toFixed(3)} vs 3.150`);
  lines.push(`lateral ${ANCHORS.lateral.toFixed(2)} windowS ${ANCHORS.windowS.toFixed(2)}`);
  lines.push(`H313 ${ANCHORS.h313.toFixed(2)} RH313 ${ANCHORS.rh313.toFixed(2)}`);
  lines.push(`slant207 pred ${plaza.predictedSlant207.toFixed(2)} meas ${SLANT_207}`);
  lines.push(`deg210 pred ${plaza.predictedDeg210.toFixed(3)} meas ${DEG_210.toFixed(3)}`);
  lines.push(`slant161 pred ${plaza.predictedSlant161.toFixed(2)} meas 137.4`);
  lines.push(`deg161 pred ${plaza.predictedDeg161.toFixed(3)} meas ${(26 + 58 / 60).toFixed(3)}`);
  lines.push(`station225 ${station(225).toFixed(2)} station210 ${station(210).toFixed(2)} station161 ${station(161).toFixed(2)}`);
  lines.push(`beta ${plaza.beta.toExponential(4)} v180 ${plaza.v180Still.toFixed(1)}`);
  lines.push(`tof analytic 313 ${plaza.tofAnalytic313.toFixed(4)} c ${plaza.cSound.toFixed(1)}`);
  lines.push(`crown s${plaza.crown.center.s} y${plaza.crown.center.y} z${plaza.crown.center.z} r${plaza.crown.r} score ${plaza.crown.score.toFixed(2)} m186 ${plaza.crown.margin186.toFixed(2)}`);
  lines.push(`camera dist ${plaza.camera.distToHead.toFixed(2)} at ${plaza.camera.pos.s.toFixed(0)},${plaza.camera.pos.y.toFixed(0)},${plaza.camera.pos.z.toFixed(0)}`);
  lines.push(`fence offset ${plaza.fence.rayOffset.toFixed(2)} at ${plaza.fence.pos.s.toFixed(0)},${plaza.fence.pos.y.toFixed(0)},${plaza.fence.pos.z.toFixed(0)}`);
  const warren = evaluateThesis(PRESET_COMMISSION, env, plaza);
  for (const shot of warren.shots) {
    lines.push(
      `W Z${shot.frame} ${shot.aim} tof ${shot.tof.toFixed(4)} V ${shot.impactSpeed.toFixed(0)} E ${shot.energyFtLb.toFixed(0)} occ ${shot.occlusion} gap ${shot.gapFt.toFixed(1)} hold ${shot.holdoverMoa.toFixed(1)} wind ${shot.windMoa.toFixed(1)} lead ${shot.leadFt.toFixed(2)} conn ${shot.connallyMissIn?.toFixed(1) ?? "-"} missSolve ${shot.solved} decl ${shot.declinationDeg.toFixed(2)} body ${shot.commissionAngleDeg.toFixed(2)} street ${shot.angleToStreetDeg.toFixed(2)}`,
    );
    for (const h of shot.hearings) {
      lines.push(
        `  ${h.name} ${h.fromLabel} ${h.afterImpactS.toFixed(3)}s sep ${h.separationDeg?.toFixed(1) ?? "-"}`,
      );
    }
  }
  for (const b of warren.bolts) lines.push(`bolt ${b.a}->${b.b} ${b.dt.toFixed(3)} ${b.status} band ${b.dtFast.toFixed(3)}..${b.dtSlow.toFixed(3)}`);
  const fence = evaluateThesis(PRESET_FENCE, env, plaza);
  for (const shot of fence.shots) {
    lines.push(
      `F Z${shot.frame} ${shot.shooter} tof ${shot.tof.toFixed(4)} V ${shot.impactSpeed.toFixed(0)} occ ${shot.occlusion} conn ${shot.connallyMissIn?.toFixed(1) ?? "-"}`,
    );
  }
  lines.push(`muzzle z ${plaza.muzzle.z.toFixed(2)} s ${plaza.muzzle.s.toFixed(2)} y ${plaza.muzzle.y.toFixed(2)}`);
  return lines;
}
