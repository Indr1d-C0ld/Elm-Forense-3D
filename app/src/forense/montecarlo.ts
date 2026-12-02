/**
 * Robustezza di una tesi: la si rivaluta su N varianti dell'ambiente estratte
 * dentro le incertezze dichiarate. Il risultato è la quota di varianti in cui
 * la tesi non ha vincoli netti fuori fascia.
 */
import { evaluateThesis, plazaOf, type Environment, type Thesis } from "./model.ts";

export interface Spread {
  key: keyof Environment;
  label: string;
  kind: "normale" | "uniforme";
  /** normale: deviazione standard; uniforme: semiampiezza */
  width: number;
}

export const SPREADS: Spread[] = [
  { key: "fps", label: "Cadenza 18,0–18,5 fps", kind: "uniforme", width: 0.25 },
  { key: "v0", label: "Velocità ±20 ft/s", kind: "normale", width: 20 },
  { key: "windMph", label: "Vento ±4 mph", kind: "normale", width: 4 },
  { key: "windFromDeg", label: "Direzione del vento ±20°", kind: "normale", width: 20 },
  { key: "tempF", label: "Temperatura ±2 °F", kind: "normale", width: 2 },
  { key: "hRef", label: "Quota del dorso ±0,15 ft", kind: "normale", width: 0.15 },
  { key: "headUp", label: "Capo sopra il dorso ±0,05 ft", kind: "normale", width: 0.05 },
  { key: "yTrack", label: "Corsia ±0,3 ft", kind: "normale", width: 0.3 },
  { key: "connallyFwd", label: "Anteriore avanti ±0,2 ft", kind: "normale", width: 0.2 },
  { key: "connallyLat", label: "Anteriore laterale ±0,15 ft", kind: "normale", width: 0.15 },
  { key: "connallyDn", label: "Anteriore più basso ±0,1 ft", kind: "normale", width: 0.1 },
  { key: "foliageScale", label: "Chioma ±8 %", kind: "normale", width: 0.08 },
];

export interface McRequest {
  thesis: Thesis;
  env: Environment;
  runs: number;
  seed: number;
}

export interface McResult {
  runs: number;
  closed: number;
  /** Per ogni vincolo che cade, in quante varianti cade. */
  failures: Record<string, number>;
  outsideHistogram: number[];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runMonteCarlo(req: McRequest, onProgress?: (done: number) => void): McResult {
  const rand = rng(req.seed);
  const gauss = () => {
    const u = Math.max(1e-12, rand());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  const failures: Record<string, number> = {};
  const hist: number[] = [];
  let closed = 0;
  for (let i = 0; i < req.runs; i++) {
    const env: Environment = { ...req.env };
    for (const sp of SPREADS) {
      const base = (req.env[sp.key] as number | undefined) ?? 0;
      const d = sp.kind === "normale" ? gauss() * sp.width : (rand() * 2 - 1) * sp.width;
      (env as unknown as Record<string, number>)[sp.key] = base + d;
    }
    const plaza = plazaOf(env);
    const r = evaluateThesis(req.thesis, env, plaza);
    hist[r.outside] = (hist[r.outside] ?? 0) + 1;
    if (r.outside === 0) closed++;
    const bump = (k: string) => (failures[k] = (failures[k] ?? 0) + 1);
    for (const s of r.shots) {
      if (!s.solved) bump(`Z${s.frame}: traiettoria non risolta`);
      if (s.shooter === "finestra" && s.occlusion === "ostruita" && s.aim !== "cordolo") bump(`Z${s.frame}: chioma`);
      if (s.throughBuilding) bump(`Z${s.frame}: deposito`);
      if (s.connallyMissIn !== null && Math.abs(s.connallyMissIn) > env.toleranceIn) bump(`Z${s.frame}: passeggero anteriore`);
    }
    for (const b of r.bolts) if (b.status === "sotto") bump(`otturatore ${b.a}→${b.b}`);
    if (onProgress && i % 10 === 9) onProgress(i + 1);
  }
  return { runs: req.runs, closed, failures, outsideHistogram: Array.from(hist, (x) => x ?? 0) };
}
