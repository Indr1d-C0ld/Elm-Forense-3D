/**
 * Studio balistico: tavole di tiro, confronto fra armi, probabilità di colpire, incertezza e verifica del banco
 * contro le prove del 1964 (Edgewood, FBI, Ballistic Research Laboratory) e la deposizione Sturdivan del 1978.
 * I numeri misurati stanno in tabelle con la loro fonte; il calcolo usa le stesse funzioni della scena 3D.
 */
import { STURDIVAN_URL, WEAPONS, dragAt, dragG1, fitBc, speedAfter, stability, weaponOf, type Drag, type Weapon, type WeaponId } from "./armi.ts";
import { TERMINAL_DEFAULTS, alphaPerFt, cdAt, boneHit, strengthDecel, traceBodies, yawAfterRib, yawInAir, yawInTissue, type BodyTrace, type TerminalParams } from "./body.ts";
import { airDensity, ballisticsOf, evaluateThesis, soundSpeed, type Environment, type Plaza, type ShotInput, type ShotResult } from "./model.ts";

const GRAVITY = 32.17405;
const MPH = 22 / 15;
const TESTIMONY = "https://www.jfk-assassination.net/russ/testimony";
export const energyFtLb = (v: number, grains: number) => (v * v * grains) / 450437;

// ---------------------------------------------------------------- tavola di tiro

export interface FireRow {
  ft: number;
  v: number;
  mach: number;
  energyFtLb: number;
  tof: number;
  /** caduta sotto l'asse della canna, pollici */
  dropIn: number;
  /** deriva con il vento trasversale dato, pollici */
  driftIn: number;
}

/** Tiro teso e orizzontale: una riga ogni `every` piedi fino a `max`. Il vento soffia di traverso. */
export function fireTable(o: { v0: number; drag: Drag; grains: number }, env: Environment, every = 50, max = 300, crossMph = 10): FireRow[] {
  const sound = soundSpeed(env.tempF);
  const w = crossMph * MPH;
  const rows: FireRow[] = [];
  let [x, y, z, t] = [0, 0, 0, 0];
  let [vx, vy, vz] = [o.v0, 0, 0];
  const put = (ft: number) => {
    const v = Math.hypot(vx, vy, vz);
    rows.push({ ft, v, mach: v / sound, energyFtLb: energyFtLb(v, o.grains), tof: t, dropIn: Math.abs(z) * 12, driftIn: y * 12 });
  };
  put(0);
  const step = 1; // piedi
  for (let ft = step; ft <= max; ft += step) {
    const acc = (ax: number, ay: number, az: number) => {
      const sp = Math.hypot(ax, ay - w, az);
      const k = dragAt(o.drag, sp) * sp;
      return [-k * ax, -k * (ay - w), -k * az - GRAVITY] as const;
    };
    const a = acc(vx, vy, vz);
    let dt = step / vx;
    const m = [vx + (a[0] * dt) / 2, vy + (a[1] * dt) / 2, vz + (a[2] * dt) / 2] as const;
    dt = step / m[0];
    const b = acc(...m);
    x += m[0] * dt;
    y += m[1] * dt;
    z += m[2] * dt;
    vx += b[0] * dt;
    vy += b[1] * dt;
    vz += b[2] * dt;
    t += dt;
    if (ft % every === 0) put(ft);
  }
  return rows;
}

/** Altezza del colpo sopra la linea di mira, pollici, con l'arma azzerata a `zeroFt` e il mirino `sightIn` sopra la canna. */
export function aboveSight(rows: FireRow[], ft: number, zeroFt: number, sightIn: number): number {
  const drop = (d: number) => rows.find((r) => r.ft === d)!.dropIn;
  return ((drop(zeroFt) + sightIn) * ft) / zeroFt - drop(ft) - sightIn;
}

/** Mirino sopra la canna: non documentato in cifre, ipotesi. */
export const SIGHT_IN = 2;

/** Le altezze che Frazier ricavò dalle tavole, da confrontare con le nostre. */
export const FRAZIER_ZERO: { zeroFt: number; at: [number, number][] }[] = [
  { zeroFt: 300, at: [[100, -0.25], [200, 0.25]] },
  { zeroFt: 450, at: [[100, 0], [200, 1], [300, 1.125]] },
  { zeroFt: 600, at: [[100, 0.5], [200, 2], [300, 3]] },
];

// ---------------------------------------------------------------- misure del 1964

export interface SpeedTest {
  id: string;
  label: string;
  v0: number;
  ft: number;
  v: number;
  shots: string;
  source: string;
  url: string;
}

export const SPEED_TESTS: SpeedTest[] = [
  { id: "olivier60", label: "Edgewood, gelatina e carne", v0: 2160, ft: 180, v: 1904, shots: "media di 3 colpi", source: "Olivier, 5 H 77", url: `${TESTIMONY}/olivier.htm` },
  { id: "olivier70", label: "Edgewood, torace di capra", v0: 2160, ft: 210, v: 1929, shots: "media di 11 colpi", source: "Olivier, 5 H 79", url: `${TESTIMONY}/olivier.htm` },
  { id: "olivier70p", label: "Edgewood, polso", v0: 2160, ft: 210, v: 1858, shots: "media di 5 colpi", source: "Olivier, 5 H 81–82", url: `${TESTIMONY}/olivier.htm` },
  { id: "simmons", label: "Ballistic Research Laboratory", v0: 2200, ft: 200, v: 2000, shots: "circa 10 colpi, cifre tonde", source: "Simmons, 3 H 443", url: `${TESTIMONY}/simmons.htm` },
  { id: "sturdivan", label: "Edgewood, stima del 1978", v0: 2160, ft: 300, v: 1800, shots: "stima a voce", source: "Sturdivan, 1 HSCA 407", url: STURDIVAN_URL },
];

/** Sette colpi al Naval Research Laboratory, 2 dicembre 1963, come stanno nel verbale di Frazier, ft/s. */
export const NRL_SHOTS = [2199.7, 2180.3, 2178.9, 2184.8, 2137.6, 2162.7, 2134.8];

export function meanSd(x: number[]) {
  const mean = x.reduce((a, b) => a + b, 0) / x.length;
  return { mean, sd: Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (x.length - 1)) };
}

/** BC che ogni misura implica (aria standard: quella delle prove non è registrata), e lo scarto della legge del banco. */
export function speedCheck(drag: Drag) {
  return SPEED_TESTS.map((t) => {
    const model = speedAfter(t.v0, drag, t.ft);
    return { ...t, bc: fitBc(t.v0, t.ft, t.v), model, diff: model - t.v };
  });
}

// ---------------------------------------------------------------- precisione

/** Dispersione dell'arma su cavalletto (deviazione standard, millesimi): Simmons, 3 H 442, 20 colpi. */
export const REST_MIL = 0.29;
/** Raggi dei bersagli di Simmons, pollici. */
export const TARGETS = { capo: 4, torace: 9 };
/** Errori totali di Simmons, dispersione compresa. */
export const SHOOTERS_1964: { id: string; label: string; mil: number }[] = [
  { id: "primo", label: "Primo colpo, mira con calma", mil: Math.hypot(0.7, REST_MIL) },
  { id: "terzo", label: "Terzo bersaglio, in serie rapida", mil: 1.24 },
  { id: "secondo", label: "Secondo bersaglio, in serie rapida", mil: 1.43 },
];

/** Tabella delle probabilità di Simmons (3 H 447–448): errore, gittata, capo, torace. */
export const SIMMONS_TABLE: { mil: number; ft: number; head: number; thorax: number }[] = [
  { mil: 0, ft: 175, head: 0.96, thorax: 1 }, { mil: 0, ft: 240, head: 0.81, thorax: 1 }, { mil: 0, ft: 270, head: 0.73, thorax: 1 },
  { mil: 1, ft: 175, head: 0.69, thorax: 1 }, { mil: 1, ft: 240, head: 0.74, thorax: 0.96 }, { mil: 1, ft: 270, head: 0.39, thorax: 0.92 },
  { mil: 2, ft: 175, head: NaN, thorax: 0.99 }, { mil: 2, ft: 240, head: NaN, thorax: 0.91 }, { mil: 2, ft: 270, head: NaN, thorax: 0.85 },
];

/** Punto d'impatto medio dell'arma com'era, a 100 yd (CE 552–554, Frazier): pollici a destra e in alto. */
export const SCOPE_BIAS_100YD = { right: 3.5, up: 3.8 };

/** Pollici che un errore in millesimi copre a una gittata. */
export const milToIn = (mil: number, ft: number) => (mil / 1000) * ft * 12;

/**
 * Probabilità che il colpo cada in un cerchio di raggio R centrato sul punto mirato: errore normale di deviazione σ su
 * ciascun asse, spostamento sistematico b. Con b = 0 è 1 − e^(−R²/2σ²).
 */
export function hitProbability(radiusIn: number, sigmaIn: number, biasIn = 0): number {
  if (sigmaIn <= 0) return biasIn <= radiusIn ? 1 : 0;
  if (biasIn === 0) return 1 - Math.exp((-radiusIn * radiusIn) / (2 * sigmaIn * sigmaIn));
  const [NR, NA] = [120, 72];
  let p = 0;
  for (let i = 0; i < NR; i++) {
    const r = ((i + 0.5) * radiusIn) / NR;
    let ring = 0;
    for (let j = 0; j < NA; j++) {
      const a = (2 * Math.PI * (j + 0.5)) / NA;
      ring += Math.exp(-((r * Math.cos(a) - biasIn) ** 2 + (r * Math.sin(a)) ** 2) / (2 * sigmaIn * sigmaIn));
    }
    p += (ring / NA) * r * (radiusIn / NR);
  }
  return Math.min(1, p / (sigmaIn * sigmaIn));
}

// ---------------------------------------------------------------- armi a confronto

export interface WeaponRow {
  weapon: Weapon;
  shot: ShotResult;
  trace: BodyTrace;
  sg: number;
  /** caduta e deriva al bersaglio, pollici: quanto si sposta il punto d'impatto rispetto al vento e alla gravità assenti */
  dropIn: number;
  windIn: number;
  /** occupanti attraversati */
  bodies: number;
}

const MOA = Math.PI / 180 / 60;

/** Lo stesso colpo (postazione, bersaglio, fotogramma) con ciascuna arma. `envBodies` porta il polso dedotto dalla tesi. */
export function compareWeapons(input: ShotInput, env: Environment, envBodies: Environment, plaza: Plaza, tp: TerminalParams = TERMINAL_DEFAULTS): WeaponRow[] {
  return WEAPONS.map((weapon) => {
    const shot = evaluateThesis({ name: "", note: "", shots: [{ ...input, weapon: weapon.id }] }, env, plaza).shots[0]!;
    const trace = traceBodies(shot, envBodies, tp);
    return {
      weapon,
      shot,
      trace,
      sg: stability(weapon, shot.v0, env.tempF, env.pressureInHg),
      dropIn: shot.holdoverMoa * MOA * shot.slantFt * 12,
      windIn: shot.windMoa * MOA * shot.slantFt * 12,
      bodies: new Set(trace.passages.map((p) => p.occupant)).size,
    };
  });
}

/** Vento che spinge di lato sulla linea di tiro, mph (+ verso destra di chi spara). */
export function crosswindMph(shot: Pick<ShotResult, "muzzle" | "target">, wind: { s: number; y: number }): number {
  const ds = shot.target.s - shot.muzzle.s;
  const dy = shot.target.y - shot.muzzle.y;
  const l = Math.hypot(ds, dy) || 1;
  return (wind.y * ds - wind.s * dy) / l / MPH;
}

// ---------------------------------------------------------------- incertezza

export interface Band {
  p5: number;
  p50: number;
  p95: number;
}

const band = (x: number[]): Band => {
  const s = [...x].sort((a, b) => a - b);
  const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
  return { p5: at(0.05), p50: at(0.5), p95: at(0.95) };
};

/** BC del proiettile del Carcano compatibili con le prove del 1964. */
export const BC_RANGE: [number, number] = [0.18, 0.27];

/**
 * Lo stesso colpo con velocità, resistenza e vento estratti dentro la loro incertezza. Velocità: dispersione dei sette
 * colpi NRL. Resistenza: fascia dei BC misurati (altre armi: ±10%). Vento: ±4 mph e ±20°.
 */
export function shotUncertainty(input: ShotInput, env: Environment, plaza: Plaza, runs = 200, seed = 22) {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const { sd } = meanSd(NRL_SHOTS);
  const base = ballisticsOf(input.weapon, env, plaza);
  const own = (input.weapon ?? "carcano") === "carcano";
  const bc0 = WEAPONS.find((w) => w.id === (input.weapon ?? "carcano"))!.bcG1;
  const density = airDensity(env);
  const muzzle = evaluateThesis({ name: "", note: "", shots: [input] }, env, plaza).shots[0]!;
  const los = muzzle.slantFt;
  const flat = Math.cos((muzzle.declinationDeg * Math.PI) / 180);
  const out = { v: [] as number[], e: [] as number[], tof: [] as number[], drop: [] as number[], drift: [] as number[] };
  const [ds, dy] = [muzzle.target.s - muzzle.muzzle.s, muzzle.target.y - muzzle.muzzle.y];
  const fireAz = env.elmAzimuthDeg + (Math.atan2(dy, ds) * 180) / Math.PI;
  for (let i = 0; i < runs; i++) {
    const v0 = base.v0 + sd * gauss();
    const bc = own ? BC_RANGE[0] + (BC_RANGE[1] - BC_RANGE[0]) * rand() : bc0 * (1 + 0.1 * gauss());
    const mph = Math.max(0, env.windMph + 4 * gauss());
    const from = env.windFromDeg + 20 * gauss();
    const cross = mph * Math.sin(((from - fireAz) * Math.PI) / 180);
    const d = Math.round(los);
    const row = fireTable({ v0, drag: dragG1(bc, density, plaza.cSound), grains: base.grains }, env, d, d, Math.abs(cross))[1]!;
    out.v.push(row.v);
    out.e.push(row.energyFtLb);
    out.tof.push(row.tof);
    out.drop.push(row.dropIn * flat);
    out.drift.push(row.driftIn);
  }
  return { runs, v: band(out.v), energy: band(out.e), tof: band(out.tof), drop: band(out.drop), drift: band(out.drift) };
}

// ---------------------------------------------------------------- verifica della balistica terminale

/** Strati omogenei, con la stessa legge usata nei corpi; `rib` = colpo radente su una costola all'inizio dello strato. Restituisce velocità e imbardata all'uscita. */
export function penetrate(v0: number, layers: { inches: number; bone?: boolean; rib?: boolean }[], tp: TerminalParams = TERMINAL_DEFAULTS, yawIn = tp.yawStartDeg) {
  const step = 0.005; // piedi
  let v = v0;
  let yaw = yawIn;
  let depth = 0;
  for (const l of layers) {
    if (l.bone || l.rib) v = boneHit(v, yaw, tp).v;
    if (l.rib) yaw = yawAfterRib(yaw, tp);
    const n = Math.round(l.inches / 12 / step);
    for (let i = 0; i < n; i++) {
      depth += step * 12;
      yaw = yawInTissue(yaw, step * 12, tp);
      v *= Math.exp(-alphaPerFt(l.bone ? tp.boneRho : tp.tissueRho, cdAt(yaw, tp), tp) * step);
      v = Math.max(0, v - (strengthDecel(yaw, !!l.bone, tp) / Math.max(v, 1)) * step);
      if (v < tp.vStop) return { v: 0, yaw, depthIn: depth };
    }
  }
  return { v, yaw, depthIn: depth };
}

export type Verdict = "dentro" | "bordo" | "fuori";

export interface TerminalCheck {
  label: string;
  measured: string;
  model: string;
  verdict: Verdict;
  note: string;
  source: string;
  url: string;
}

const near = (d: number, ok: number): Verdict => (Math.abs(d) <= ok ? "dentro" : Math.abs(d) <= 2 * ok ? "bordo" : "fuori");
const r0 = (x: number) => String(Math.round(x));

/**
 * Spessore del torace di capra, in. Le fonti non lo danno. Il Rapporto Warren (p. 107) porta i 265 ft/s misurati a ~400
 * per il Governatore «considerando la sua corporatura», cioè ×1,5: lo stesso rapporto sui 6,2 in del banco dà 4,1 in.
 */
const GOVERNOR_IN = 6.2;
const GOAT_IN = 4.1;

/** Le prove con esito misurato, rifatte con i parametri terminali in uso. */
export function terminalChecks(tp: TerminalParams = TERMINAL_DEFAULTS): TerminalCheck[] {
  const gel = penetrate(1904, [{ inches: 5.5 }], tp);
  const long = penetrate(1904, [{ inches: 15 }], tp);
  // Capra: la costola alla stessa frazione del percorso che nel Governatore del banco (torace di 6,2 in).
  const rib = GOAT_IN * Math.min(1, Math.max(0, tp.ribAtIn / GOVERNOR_IN));
  const goat = penetrate(1929, [{ inches: rib }, { inches: GOAT_IN - rib, rib: true }], tp);
  const goatYaw = Math.max(...[0, 3, 6, 9, 12].map((inches) => yawInAir(goat.yaw, inches, tp)));
  const ball = { ...tp, ...weaponOf("garand").terminal };
  const m80 = [...Array(60).keys()].map((i) => i / 2).find((inches) => penetrate(2750, [{ inches }], ball).yaw >= 90) ?? NaN;
  const wrist = penetrate(1858, [{ inches: 1 }, { inches: 0.5, bone: true }, { inches: 1 }], tp);
  return [
    {
      label: "Collo: gelatina al 20% o carne, 13,5–14,5 cm",
      measured: "1904 → 1772–1798 ft/s",
      model: `1904 → ${r0(gel.v)} ft/s`,
      verdict: gel.v >= 1772 && gel.v <= 1798 ? "dentro" : near(gel.v - 1785, 25),
      note: "gelatina 1779, carne di cavallo 1798, carne di capra 1772",
      source: "Olivier, 5 H 77", url: `${TESTIMONY}/olivier.htm`,
    },
    {
      label: "Polso, tiro diretto",
      measured: "1858 → 1776 ft/s",
      model: `1858 → ${r0(wrist.v)} ft/s`,
      verdict: near(wrist.v - 1776, 45),
      note: "spessori ipotizzati: 2 in di tessuto e 0,5 in di osso; nelle prove le uscite vanno da 1664 a 1866 ft/s",
      source: "Olivier, 5 H 81–82", url: `${TESTIMONY}/olivier.htm`,
    },
    {
      label: "Torace di capra, con una costola colpita",
      measured: "1929 → 1664 ft/s",
      model: `1929 → ${r0(goat.v)} ft/s`,
      verdict: near(goat.v - 1664, 40),
      note: "prova usata per la taratura della costola; lo spessore non è riportato: 4,1 in, dedotti dai ~400 ft/s stimati per il Governatore",
      source: "Olivier, 5 H 80; Rapporto Warren, p. 107", url: `${TESTIMONY}/olivier.htm`,
    },
    {
      label: "Come esce dal torace di capra",
      measured: "di traverso o in rotazione",
      model: `a ${r0(goat.yaw)}°, fino a ${r0(goatYaw)}° nel primo piede`,
      verdict: goatYaw >= 60 ? "dentro" : goatYaw >= 40 ? "bordo" : "fuori",
      note: "prova non usata per la taratura: sullo schermo l'impronta era lunga quasi come il proiettile",
      source: "Olivier, 5 H 80", url: `${TESTIMONY}/olivier.htm`,
    },
    {
      label: "Imbardata dopo 38 cm di gelatina",
      measured: "quasi nessuna",
      model: `${r0(long.yaw)}°`,
      verdict: long.yaw <= 15 ? "dentro" : long.yaw <= 45 ? "bordo" : "fuori",
      note: "prova usata per la taratura: finché il proiettile è dritto l'imbardata cresce piano",
      source: "Sturdivan, 1 HSCA 393–395", url: STURDIVAN_URL,
    },
    {
      label: "7,62 mm M80: di traverso nella gelatina",
      measured: "a circa 10 in",
      model: Number.isFinite(m80) ? `a ${r0(m80)} in` : "mai di traverso",
      verdict: Number.isFinite(m80) ? near(m80 - 10, 1.5) : "fuori",
      note: "taratura delle armi militari diverse dal Carcano; dopo 15 in la prova dà «un po' meno di 180°»",
      source: "Sturdivan, 1 HSCA 393–395", url: STURDIVAN_URL,
    },
    {
      label: "Velocità di rottura nell'osso",
      measured: "si deforma sopra 1400 ft/s di punta, 1000 di traverso",
      model: `si rompe sopra ${r0(tp.vFrag)} ft/s`,
      verdict: tp.vFrag >= 1300 && tp.vFrag <= 1600 ? "dentro" : tp.vFrag >= 1000 && tp.vFrag <= 1900 ? "bordo" : "fuori",
      note: "deformarsi non è ancora rompersi: la soglia del banco sta poco sopra quella della deformazione",
      source: "Sturdivan, 1 HSCA 396", url: STURDIVAN_URL,
    },
  ];
}

export type { WeaponId };
