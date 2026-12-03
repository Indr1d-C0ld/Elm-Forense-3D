/**
 * Percorso del corteo per tutto l'evento: Main verso ovest, svolta a destra su Houston, svolta a sinistra su Elm,
 * poi Elm fino al sottopasso. Su Elm (stazione ≥ 0) vale la posa del banco (carPose: rilievo FBI e curva di Elm);
 * prima della stazione 0 l'auto segue la mezzeria di Main e Houston in OpenStreetMap, con le curve raccordate.
 *
 * Tempo: su Elm vale la stazione del fotogramma (station), lineare prima di Z161 alla velocità fra Z161 e Z210.
 * Prima di Elm il percorso è tarato su due istanti dei filmati (D. Myers, «Secrets of a Homicide»): la svolta da
 * Main su Houston ~31 s prima di Z313 (Dorman D045, Hughes, Muchmore) e l'inizio della svolta su Elm ~17,7 s prima
 * (Towner T006). Fra i due istanti e fino alla stazione 0 di Elm la velocità è costante a tratti: è una stima.
 * Serve alla scena (e alle camere dei filmati); il calcolo degli spari resta sul banco.
 */
import { carPose, dorsoCar, type CarPose, type Environment } from "./model.ts";
import { onElm } from "./elmcurve.ts";
import { terrainZ } from "./terrain.ts";
import type { P2 } from "./osmplaza.ts";

/** Mezzerie OSM: Main da est fino a Houston, Houston fino a Elm. */
const MAIN: P2[] = [
  [-249.4, -641.0],
  [-224.0, -616.5],
  [-53.6, -454.1],
  [131.8, -277.2],
  [155.1, -255.0],
];
const HOUSTON: P2[] = [
  [132.2, -230.7],
  [53.9, -145.2],
  [21.2, -109.3],
  [-4.9, -80.8],
  [-30.5, -52.9],
];
/** Raccordo su Elm: stazioni della corsia del banco usate come punti del percorso. */
const ELM_JOIN = [-30, -15, 0];

function chaikin(pts: P2[], iterations: number): P2[] {
  let p = pts;
  for (let k = 0; k < iterations; k++) {
    const out: P2[] = [p[0]!];
    for (let i = 0; i + 1 < p.length; i++) {
      const [a0, a1] = p[i]!;
      const [b0, b1] = p[i + 1]!;
      out.push([0.75 * a0 + 0.25 * b0, 0.75 * a1 + 0.25 * b1], [0.25 * a0 + 0.75 * b0, 0.25 * a1 + 0.75 * b1]);
    }
    out.push(p[p.length - 1]!);
    p = out;
  }
  return p;
}

interface Route {
  /** distanza sul percorso dell'incrocio Main–Houston e dell'inizio della svolta su Elm (rotta 120°) */
  mainD: number;
  elmTurnD: number;
  pts: P2[];
  /** lunghezza cumulata, piedi */
  cum: number[];
  total: number;
  key: string;
}

let cache: Route | null = null;

function routeFor(env: Environment): Route {
  const curve = (env.elmCurve ?? 1) >= 0.5;
  const key = `${curve}`;
  if (cache && cache.key === key) return cache;
  const elm = ELM_JOIN.map((st) => {
    const q = onElm(st, 0, curve);
    return [q.s, q.y] as P2;
  });
  // il corteo entra in Houston dall'incrocio con Main e lo lascia nell'incrocio con Elm: raccordi larghi
  const raw: P2[] = [...MAIN, ...HOUSTON, ...elm];
  const pts = chaikin(raw, 5);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  let mainD = 0;
  let best = Infinity;
  let elmTurnD = 0;
  pts.forEach(([s, y], i) => {
    const d = Math.hypot(s - 155.1, y + 255.0);
    if (d < best) {
      best = d;
      mainD = cum[i]!;
    }
    if (!elmTurnD && i > 0 && cum[i]! > mainD + 50) {
      const [s0, y0] = pts[i - 1]!;
      const psi = (Math.atan2(y - y0, s - s0) * 180) / Math.PI;
      if (psi < 120) elmTurnD = cum[i]!;
    }
  });
  cache = { pts, cum, total: cum[cum.length - 1]!, key, mainD, elmTurnD };
  return cache;
}

/** Punto del percorso a distanza d dall'inizio (oltre i capi prosegue dritto). */
function along(r: Route, d: number): { s: number; y: number; psi: number } {
  const n = r.pts.length;
  let i = 1;
  if (d <= 0) i = 1;
  else if (d >= r.total) i = n - 1;
  else {
    let lo = 1;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (r.cum[mid]! < d) lo = mid + 1;
      else hi = mid;
    }
    i = lo;
  }
  const a = r.pts[i - 1]!;
  const b = r.pts[i]!;
  const L = r.cum[i]! - r.cum[i - 1]! || 1e-9;
  const t = (d - r.cum[i - 1]!) / L;
  return { s: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, psi: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

/**
 * Posizione sul percorso alla stazione st (ft lungo Elm; negativa prima di Elm), spostata di `lateral` verso destra
 * dell'auto. Coordinate della piazza, con lo scarto della corsia yTrack come su Elm.
 */
export function routeAt(st: number, lateral: number, env: Environment): { s: number; y: number; psi: number } {
  const curve = (env.elmCurve ?? 1) >= 0.5;
  if (st >= 0 || !curve) {
    const q = onElm(st, lateral, curve);
    return { s: q.s, y: env.yTrack + q.y, psi: q.psi };
  }
  const r = routeFor(env);
  const p = along(r, r.total + st);
  return { s: p.s - Math.sin(p.psi) * lateral, y: env.yTrack + p.y + Math.cos(p.psi) * lateral, psi: p.psi };
}

/** Istanti dei filmati usati per tarare il percorso prima di Elm (secondi prima di Z313). */
export const ROUTE_TIMES = { mainTurnS: 31, elmTurnS: 17.7 };

/**
 * Stazione «estesa» al fotogramma: su Elm è station(frame); prima, la distanza sul percorso tarato meno la sua
 * lunghezza (negativa). Ogni veicolo del corteo si posa con routeAt(eventStation + scarto).
 */
export function eventStation(frame: number, env: Environment): number {
  const st = dorsoCar(frame, env).s;
  if (st >= 0 || (env.elmCurve ?? 1) < 0.5) return st;
  const r = routeFor(env);
  const fps = env.fps;
  // fotogramma in cui la stazione del banco vale 0 (raccordo con Elm)
  let f0 = frame;
  for (let i = 0; i < 40 && Math.abs(dorsoCar(f0, env).s) > 1e-3; i++) {
    const ds = dorsoCar(f0 + 1, env).s - dorsoCar(f0, env).s;
    f0 -= dorsoCar(f0, env).s / ds;
  }
  const fA = 313 - ROUTE_TIMES.mainTurnS * fps;
  const fB = 313 - ROUTE_TIMES.elmTurnS * fps;
  const dA = r.mainD;
  const dB = r.elmTurnD;
  const dC = r.total;
  let d: number;
  if (frame >= fB) d = dB + ((dC - dB) * (frame - fB)) / (f0 - fB);
  else d = dA + ((dB - dA) * (frame - fA)) / (fB - fA);
  return d - r.total;
}

/** Posa dell'auto per tutto l'evento: quella del banco su Elm, il percorso OSM prima. */
export function eventPose(frame: number, env: Environment, overpassS: number): CarPose {
  const car = dorsoCar(frame, env);
  if (car.s >= 0 || (env.elmCurve ?? 1) < 0.5) return carPose(frame, env);
  const r = routeAt(eventStation(frame, env), 0, env);
  const ground = terrainZ(Math.max(r.s, -46), r.y, overpassS);
  return { car, world: { s: r.s, y: r.y, z: ground + env.hRef }, psi: r.psi };
}

/** Fotogrammi dell'intero evento per la barra del tempo (orologio del filmato Zapruder, esteso). */
export const EVENT_FRAMES = { start: -420, end: 640, filmStart: 133, filmEnd: 486 };
