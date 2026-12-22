/**
 * Il link che riapre tutto com'era: tesi, parametri, istante, inquadratura e scelte della pagina, dentro la parte
 * dell'indirizzo dopo `#`, che il browser non manda al server. Si scrivono solo le differenze dai valori predefiniti,
 * più qualche risultato: se un domani il modello cambia, chi apre il link lo viene a sapere.
 * Il contenuto arriva da fuori, quindi ogni valore si controlla prima di usarlo.
 */
import { WEAPON_IDS } from "./armi.ts";
import { TERMINAL_DEFAULTS, type BodyTrace, type TerminalParams } from "./body.ts";
import { EVENT_CAMERAS } from "./cameras.ts";
import { ENV_FIELDS } from "./fields.ts";
import {
  DEFAULT_ENV,
  PRESET_COMMISSION,
  PRESET_COMMISSION_LATE,
  PRESET_DALTEX,
  PRESET_FENCE,
  PRESET_FOLIAGE,
  type AimKind,
  type Environment,
  type ShooterKind,
  type Thesis,
  type ThesisResult,
} from "./model.ts";
import { isPlace, type Measure, type MeasurePoint } from "./misura.ts";
import { EVENT_FRAMES } from "./route.ts";
import type { SplitView } from "./tour.ts";

export const VIEW_MODES = ["orbita", "libera", "finestra", "mirino", "zapruder", "staccionata", "auto", "proiettile", "testimone", "fotografo"] as const;
/** L'ordine è scritto nei link: le schede nuove vanno in fondo. */
export const TABS = ["valutazione", "testimoni", "postazioni", "banco", "balistica"] as const;

export interface SavedLens {
  focalMm: number;
  dof: boolean;
  fStop: number;
  exposure: number;
  film1963: boolean;
  walk: boolean;
  track: boolean;
}

export interface SavedView {
  mode: (typeof VIEW_MODES)[number];
  /** camera di «Filmati e foto» */
  cam: string;
  /** orbita: alpha, beta, raggio, bersaglio x y z; altre viste: posizione x y z, rotazione x y */
  pose: number[];
  lens: SavedLens;
  split: { view: SplitView; theses: boolean } | null;
}

export interface SavedPage {
  show: "a" | "b" | "entrambi";
  side: "a" | "b";
  shotId: string;
  tab: (typeof TABS)[number];
  speed: number;
  hourCST: number;
  labels: boolean;
  xray: boolean;
  motor2004: boolean;
  crown: boolean;
  soundMap: boolean;
  /** colpo ascoltato e ascoltatore scelto */
  sound: { side: "a" | "b"; id: string } | null;
  witness: string | null;
  /** frammenti disegnati per le tesi, retta a ritroso dal colpo al capo di questo fotogramma */
  fragments: ("a" | "b")[];
  gapFrame: number | null;
}

export interface Shared {
  thesisA: Thesis;
  thesisB: Thesis;
  env: Environment;
  terminal: TerminalParams;
  frame: number;
  page: SavedPage;
  view: SavedView | null;
  measure: Measure | null;
  /** risultati al momento del salvataggio, vedi `resultMarks` */
  marks: number[];
}

const PRESETS: Record<string, Thesis> = { c: PRESET_COMMISSION, m: PRESET_COMMISSION_LATE, q: PRESET_FOLIAGE, s: PRESET_FENCE, d: PRESET_DALTEX };
/** Nomi italiani delle tesi predefinite, com'erano scritti per esteso nel browser fino alla versione 0.6.0. */
const OLD_NAMES: Record<string, string> = {
  "Commissione, tre colpi": "c",
  "Commissione, mancato a Z257": "m",
  "Primo colpo in chioma": "q",
  "Capo dalla staccionata": "s",
  "Schema Dal-Tex": "d",
};
const SHOOTERS: ShooterKind[] = ["finestra", "staccionata", "daltex", "libero"];
const AIMS: AimKind[] = ["dorso", "capo", "anteriore", "cordolo"];
const ENV_KEYS = [...new Set([...(Object.keys(DEFAULT_ENV) as (keyof Environment)[]).filter((k) => typeof DEFAULT_ENV[k] === "number"), ...ENV_FIELDS.map((f) => f.key)])];
const TP_KEYS = Object.keys(TERMINAL_DEFAULTS) as (keyof TerminalParams)[];
/** Valori che allungano il calcolo o lo dividono per zero: fuori da qui il link non li accetta. */
const LIMITS: Record<string, [number, number]> = { fps: [1, 100], v0: [100, 10000], fragCount: [1, 200], foliageScale: [0, 10], bcG1: [0, 5], grains: [1, 5000], caliberMm: [0.5, 50] };

const MAX_CODE = 20000;
const MAX_SHOTS = 12;

type Raw = Record<string, unknown>;
const isObj = (x: unknown): x is Raw => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown, lo = -1e5, hi = 1e5): x is number => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
const str = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : null);
const round = (x: number, d = 3) => +x.toFixed(d);

/** Numeri con cui riconoscere gli stessi risultati: velocità all'arrivo e energia ceduta ai corpi, colpo per colpo. */
export function resultMarks(results: ThesisResult[], bodies: BodyTrace[][]): number[] {
  return results.flatMap((r, i) =>
    r.shots.flatMap((s) => {
      const t = bodies[i]?.find((b) => b.id === s.id);
      return [Math.round(s.impactSpeed), Math.round((t?.passages ?? []).reduce((a, p) => a + p.depositFtLb, 0))];
    }),
  );
}

/** Lo stesso calcolo su un altro browser può cambiare l'ultima cifra: si tollera l'1% più un'unità. */
export function sameMarks(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= 1 + 0.01 * Math.abs(x));
}

/**
 * Una tesi predefinita si scrive con la sua sigla, e con la sigla al posto di nome e nota se cambiano solo i colpi:
 * così chi la riapre nell'altra lingua legge i testi nella sua.
 */
export function packThesis(t: Thesis): unknown {
  const text = JSON.stringify(t);
  for (const [k, p] of Object.entries(PRESETS)) if (JSON.stringify(p) === text) return k;
  const own = Object.entries(PRESETS).find(([, p]) => p.name === t.name && p.note === t.note);
  return { ...(own ? { p: own[0] } : { n: t.name, t: t.note }), s: t.shots.map((x) => [x.id, x.frame, SHOOTERS.indexOf(x.shooter), AIMS.indexOf(x.aim), x.libero.s, x.libero.y, x.libero.z, ...(x.weapon && x.weapon !== "carcano" ? [WEAPON_IDS.indexOf(x.weapon)] : [])]) };
}

/** Tesi salvata nel browser: sigla e colpi, oppure per intero come si faceva fino alla versione 0.6.0 (sempre in italiano). */
export function savedThesis(x: unknown): Thesis | null {
  if (!isObj(x) || !Array.isArray(x.shots)) return readThesis(x);
  const t = x as unknown as Thesis;
  if (!t.shots.length) return null;
  const k = OLD_NAMES[t.name];
  return k ? { ...t, name: PRESETS[k]!.name, note: PRESETS[k]!.note } : t;
}

export function readThesis(x: unknown): Thesis | null {
  if (typeof x === "string") return Object.hasOwn(PRESETS, x) ? structuredClone(PRESETS[x]!) : null;
  if (!isObj(x) || !Array.isArray(x.s) || x.s.length < 1 || x.s.length > MAX_SHOTS) return null;
  const ids = new Set<string>();
  const shots = [];
  for (const row of x.s as unknown[]) {
    if (!Array.isArray(row)) return null;
    const [id, frame, shooter, aim, s, y, z, arm] = row as unknown[];
    if (!num(frame, EVENT_FRAMES.start, EVENT_FRAMES.end) || !num(s) || !num(y) || !num(z)) return null;
    const who = SHOOTERS[shooter as number];
    const what = AIMS[aim as number];
    const key = str(id, 24);
    const weapon = arm === undefined ? undefined : WEAPON_IDS[arm as number];
    if (!who || !what || !key || ids.has(key) || (arm !== undefined && !weapon)) return null;
    ids.add(key);
    shots.push({ id: key, frame, shooter: who, aim: what, libero: { s, y, z }, ...(weapon ? { weapon } : {}) });
  }
  const own = typeof x.p === "string" && Object.hasOwn(PRESETS, x.p) ? PRESETS[x.p]! : null;
  if (own) return { name: own.name, note: own.note, shots };
  return { name: str(x.n, 120) || "Tesi senza nome", note: str(x.t, 1200) ?? "", shots };
}

function diff<T extends object>(value: T, base: T, keys: (keyof T)[]): Raw {
  const out: Raw = {};
  for (const k of keys) if (typeof value[k] === "number" && value[k] !== base[k]) out[k as string] = value[k];
  return out;
}

function patch<T extends object>(base: T, x: unknown, keys: (keyof T)[]): T | null {
  const out = { ...base };
  if (x === undefined) return out;
  if (!isObj(x)) return null;
  for (const k of keys) {
    const v = x[k as string];
    if (v === undefined) continue;
    const [lo, hi] = LIMITS[k as string] ?? [];
    if (!num(v, lo, hi)) return null;
    (out as Raw)[k as string] = v;
  }
  return out;
}

const FLAGS = ["labels", "xray", "motor2004", "crown", "soundMap"] as const;
const bits = (list: boolean[]) => list.reduce((a, on, i) => a | (on ? 1 << i : 0), 0);
const bit = (x: number, i: number) => ((x >> i) & 1) === 1;

/** Luogo noto = il suo nome; punto a mano = [s, y, z], con un quarto numero se sta sull'auto. */
const packPoint = (p: MeasurePoint) => (typeof p === "string" ? p : [round(p.at.s, 2), round(p.at.y, 2), round(p.at.z, 2), ...(p.car ? [1] : [])]);
function readPoint(x: unknown): MeasurePoint | null {
  if (isPlace(x)) return x;
  if (!Array.isArray(x) || !num(x[0], -3000, 3000) || !num(x[1], -3000, 3000) || !num(x[2], -500, 1000)) return null;
  return { at: { s: x[0], y: x[1], z: x[2] }, ...(x[3] === 1 ? { car: true as const } : {}) };
}
function readMeasure(x: unknown): Measure | null {
  if (!Array.isArray(x)) return null;
  const [a, b] = [readPoint(x[0]), readPoint(x[1])];
  return a && b ? { a, b, c: readPoint(x[2]) } : null;
}

export function encodeShare(s: Shared): string {
  const p = s.page;
  const v = s.view;
  const raw: Raw = {
    v: 1,
    a: packThesis(s.thesisA),
    b: packThesis(s.thesisB),
    f: round(s.frame, 2),
    p: [p.show, p.side, p.shotId, TABS.indexOf(p.tab), p.speed, round(p.hourCST, 2), bits(FLAGS.map((k) => p[k])), p.sound ? [p.sound.side, p.sound.id] : 0, p.witness ?? 0, p.fragments.join(""), p.gapFrame ?? 0],
    k: s.marks,
  };
  const e = diff(s.env, DEFAULT_ENV, ENV_KEYS);
  const t = diff(s.terminal, TERMINAL_DEFAULTS, TP_KEYS);
  if (Object.keys(e).length) raw.e = e;
  if (Object.keys(t).length) raw.t = t;
  if (v) {
    const l = v.lens;
    raw.w = [VIEW_MODES.indexOf(v.mode), v.cam, v.pose.map((x) => round(x)), [l.focalMm, l.fStop, l.exposure, bits([l.dof, l.film1963, l.walk, l.track])], v.split ? [v.split.view, v.split.theses ? 1 : 0] : 0];
  }
  if (s.measure) raw.m = [packPoint(s.measure.a), packPoint(s.measure.b), ...(s.measure.c === null ? [] : [packPoint(s.measure.c)])];
  const bytes = new TextEncoder().encode(JSON.stringify(raw));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

const SPLITS = new Set<string>(["uguale", "insieme", "finestra", "mirino", "staccionata", "auto", "zapruder", ...EVENT_CAMERAS.map((c) => `ev:${c.id}`)]);

function readView(x: unknown): SavedView | null {
  if (!Array.isArray(x)) return null;
  const [m, cam, pose, lens, split] = x as unknown[];
  const mode = VIEW_MODES[m as number];
  if (!mode || !Array.isArray(pose) || pose.length !== (mode === "orbita" ? 6 : 5) || !pose.every((q) => num(q))) return null;
  if (!Array.isArray(lens) || !num(lens[0], 14, 400) || !num(lens[1], 1, 32) || !num(lens[2], 0.1, 5) || !num(lens[3], 0, 15)) return null;
  const f = lens[3];
  return {
    mode,
    cam: EVENT_CAMERAS.some((c) => c.id === cam) ? (cam as string) : EVENT_CAMERAS[0]!.id,
    pose: pose as number[],
    lens: { focalMm: lens[0], fStop: lens[1], exposure: lens[2], dof: bit(f, 0), film1963: bit(f, 1), walk: bit(f, 2), track: bit(f, 3) },
    split: Array.isArray(split) && SPLITS.has(split[0] as string) ? { view: split[0] as SplitView, theses: split[1] === 1 } : null,
  };
}

/** Rilegge il codice; null se è incompleto, rovinato o con valori impossibili. */
export function decodeShare(code: string): Shared | null {
  if (!code || code.length > MAX_CODE) return null;
  let raw: unknown;
  try {
    const bin = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
  if (!isObj(raw) || raw.v !== 1) return null;
  const thesisA = readThesis(raw.a);
  const thesisB = readThesis(raw.b);
  const env = patch(DEFAULT_ENV, raw.e, ENV_KEYS);
  const terminal = patch(TERMINAL_DEFAULTS, raw.t, TP_KEYS);
  if (!thesisA || !thesisB || !env || !terminal || !num(raw.f, EVENT_FRAMES.start, EVENT_FRAMES.end)) return null;
  const p = Array.isArray(raw.p) ? (raw.p as unknown[]) : [];
  const side = p[1] === "b" ? "b" : "a";
  const own = side === "a" ? thesisA : thesisB;
  const flags = num(p[6], 0, 31) ? p[6] : 1;
  const snd = p[7];
  return {
    thesisA,
    thesisB,
    env,
    terminal,
    frame: raw.f,
    page: {
      show: p[0] === "a" || p[0] === "b" ? p[0] : "entrambi",
      side,
      shotId: own.shots.find((x) => x.id === p[2])?.id ?? own.shots[0]!.id,
      tab: TABS[p[3] as number] ?? "valutazione",
      speed: num(p[4], 0.01, 1) ? p[4] : 0.25,
      hourCST: num(p[5], 7, 17.5) ? p[5] : 12.5,
      labels: bit(flags, 0),
      xray: bit(flags, 1),
      motor2004: bit(flags, 2),
      crown: bit(flags, 3),
      soundMap: bit(flags, 4),
      sound: Array.isArray(snd) && (snd[0] === "a" || snd[0] === "b") ? { side: snd[0], id: str(snd[1], 24) ?? "" } : null,
      witness: str(p[8], 80),
      fragments: (["a", "b"] as const).filter((q) => typeof p[9] === "string" && p[9].includes(q)),
      gapFrame: num(p[10], EVENT_FRAMES.start, EVENT_FRAMES.end) && p[10] !== 0 ? p[10] : null,
    },
    view: readView(raw.w),
    measure: readMeasure(raw.m),
    marks: Array.isArray(raw.k) && raw.k.length <= 4 * MAX_SHOTS && raw.k.every((q) => num(q, -1e7, 1e7)) ? (raw.k as number[]) : [],
  };
}

const KEY = "#s=";

/** Il codice nell'indirizzo, se c'è. */
export function shareCode(hash: string): string | null {
  return hash.startsWith(KEY) ? hash.slice(KEY.length) : null;
}

export function shareUrl(page: string, code: string): string {
  return `${page.split(/[?#]/)[0]}${KEY}${code}`;
}
