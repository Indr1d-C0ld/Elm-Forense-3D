/**
 * Balistica sui corpi: volumi di impatto degli occupanti e attraversamento dei proiettili.
 *
 * È la meccanica di analisi che JFK Reloaded applicava ai personaggi (parti del corpo
 * come sfere e scatole), rifatta con volumi nostri, di proporzioni antropometriche medie.
 * I volumi visibili nella scena 3D sono gli stessi usati nel calcolo.
 *
 * Balistica terminale (parametri in TERMINAL_DEFAULTS, tutti ipotesi dichiarate):
 *  - perdita di velocità nel mezzo: dv/dx = −ρ·Cd·A/(2m)·v, con ρ tessuto o osso;
 *  - assetto: nel tessuto l'imbardata cresce in proporzione a sin(imbardata), cioè piano finché il proiettile è dritto;
 *    in aria conserva la spinta ricevuta e ondeggia come una trottola. Cd cresce con sin²(imbardata);
 *  - arresto: sotto vStop nel tessuto si ferma; sotto la soglia d'energia per area non perfora la pelle successiva;
 *  - deviazione: non deterministica. Il percorso medio è rettilineo; l'incertezza cresce come
 *    passeggiata casuale nel tessuto più un salto a ogni strato d'osso, e si valuta col Monte Carlo.
 * Nessuna ferita è simulata: entrate, uscite, velocità ed energia ceduta.
 */
// Corpi, parabrezza e abitacolo stanno nel sistema dell'auto: i punti d'ancoraggio sono quelli «Car».
import { weaponOf } from "./armi.ts";
import {
  anterioreCar as anteriorePoint,
  capoCar as capoPoint,
  carPose,
  dorsoCar as dorsoPoint,
  station,
  type Environment,
  type ShotResult,
  type Vec,
} from "./model.ts";
import { ANCHORS } from "./model.ts";
import { ANATOMY_DEFAULT, ANATOMY_HIGH, anatomyFor, sprayAxis } from "./head.ts";

export type Shape =
  | { kind: "sfera"; c: Vec; r: number }
  | { kind: "capsula"; a: Vec; b: Vec; r: number };

export interface Part {
  occupant: string;
  part: string;
  shape: Shape;
  schema: boolean;
}

export interface Occupant {
  id: string;
  label: string;
  /** "dorso" e "anteriore" seguono i punti del banco; gli altri sono posti schematici. */
  anchor: "dorso" | "anteriore" | "auto";
  ds: number;
  dy: number;
  dz: number;
  highlight?: boolean;
}

export const OCCUPANTS: Occupant[] = [
  { id: "post-dx", label: "Posteriore destro (JFK)", anchor: "dorso", ds: 0, dy: 0, dz: 0, highlight: true },
  { id: "post-sx", label: "Posteriore sinistro", anchor: "auto", ds: 0, dy: -4.0, dz: -0.15 },
  { id: "strap-dx", label: "Strapuntino destro (Connally)", anchor: "anteriore", ds: 0, dy: 0, dz: 0 },
  { id: "strap-sx", label: "Strapuntino sinistro", anchor: "auto", ds: 2.1, dy: -3.7, dz: -0.45 },
  { id: "autista", label: "Autista", anchor: "auto", ds: 4.6, dy: -3.7, dz: -0.3 },
  { id: "agente", label: "Agente anteriore", anchor: "auto", ds: 4.6, dy: -0.75, dz: -0.3 },
];

const add = (a: Vec, s: number, y: number, z: number): Vec => ({ s: a.s + s, y: a.y + y, z: a.z + z });

/** Punto "dorso" dell'occupante: sul dorso, all'altezza della ferita di riferimento del banco. */
export function occupantAnchor(o: Occupant, frame: number, env: Environment): Vec {
  if (o.anchor === "dorso") return dorsoPoint(frame, env);
  if (o.anchor === "anteriore") return anteriorePoint(frame, env);
  const rear = dorsoPoint(frame, env);
  return add(rear, o.ds, o.dy, o.dz);
}

/** Nome del volume del capo, per chi lo cerca da un altro file. */
export const HEAD_PART = "capo";

/** Volumi di un occupante seduto, rivolto verso +s, con il dorso nel punto d'ancoraggio. */
export function partsOf(o: Occupant, frame: number, env: Environment): Part[] {
  let d = occupantAnchor(o, frame, env);
  // Presidente: il punto d'ancoraggio è la ferita al dorso; il corpo è centrato sulla linea mediana, più a sinistra (referto d'autopsia).
  if (o.anchor === "dorso") d = add(d, 0, -(env.jfkMidlineLeftFt ?? 0), 0);
  let head = o.anchor === "dorso" ? capoPoint(frame, env) : add(d, 0, 0, env.headUp);
  if (o.anchor === "anteriore" && frame >= (env.slumpFrame ?? 9999)) {
    // Ipotesi di postura: busto e capo piegati verso sinistra e in basso; nessuna misura dietro questi valori.
    d = add(d, -0.1, -(env.slumpLeft ?? 0), -(env.slumpDown ?? 0) * 0.5);
    head = add(head, 0.1, -(env.slumpLeft ?? 0) * 1.4, -(env.slumpDown ?? 0));
  }
  const P = (part: string, shape: Shape, schema = false): Part => ({ occupant: o.label, part, shape, schema });
  const parts: Part[] = [
    P(HEAD_PART, { kind: "sfera", c: add(head, 0.05, 0, 0), r: 0.31 }),
    P("collo", { kind: "capsula", a: add(head, 0.08, 0, -0.62), b: add(head, 0.05, 0, -0.3), r: 0.17 }),
    // Base del collo e torace alto: la ferita al dorso del banco sta qui (tragitto di pochi pollici).
    ...(o.anchor === "dorso"
      ? [
          // Presidente: base del collo e torace alto più larghi (~11 in × 5,5 in), il tragitto passa a destra della linea mediana
          // (referto: muscoli del lato destro del collo, apice della pleura destra).
          P("torace alto", { kind: "capsula", a: add(d, 0.23, 0.12, -0.15), b: add(d, 0.23, 0.12, 0.12), r: 0.23 }),
          P("torace alto", { kind: "capsula", a: add(d, 0.23, -0.12, -0.15), b: add(d, 0.23, -0.12, 0.12), r: 0.23 }),
        ]
      : [P("torace alto", { kind: "capsula", a: add(d, 0.23, 0, -0.15), b: add(d, 0.23, 0, 0.12), r: 0.23 })]),
    // Torace ellittico (~14 in di larghezza, ~8 in di profondità): due capsule affiancate.
    P("torace", { kind: "capsula", a: add(d, 0.36, 0.25, -1.0), b: add(d, 0.36, 0.25, -0.72), r: 0.33 }),
    P("torace", { kind: "capsula", a: add(d, 0.36, -0.25, -1.0), b: add(d, 0.36, -0.25, -0.72), r: 0.33 }),
    P("addome", { kind: "capsula", a: add(d, 0.45, 0, -1.4), b: add(d, 0.45, 0, -1.05), r: 0.4 }),
    P("braccio destro", { kind: "capsula", a: add(d, 0.4, 0.55, 0.15), b: add(d, 0.8, 0.6, -0.9), r: 0.15 }, true),
    P("braccio sinistro", { kind: "capsula", a: add(d, 0.4, -0.55, 0.15), b: add(d, 0.8, -0.6, -0.9), r: 0.15 }, true),
    // Cosce separate, dall'anca al ginocchio (seduto): restano in avanti anche se il busto ruota.
    P("coscia destra", { kind: "capsula", a: add(d, 0.6, 0.3, -1.55), b: add(d, 1.9, 0.3, -1.6), r: 0.27 }, true),
    P("coscia sinistra", { kind: "capsula", a: add(d, 0.6, -0.3, -1.55), b: add(d, 1.9, -0.3, -1.6), r: 0.27 }, true),
  ];
  if (o.anchor === "anteriore") {
    // Polso destro posato sulla coscia sinistra: posizione schematica, non una misura.
    const fr = connallyFrame(frame, env);
    const tr = (v: Vec) => fr.apply(v);
    const shiftOnly = (v: Vec): Vec => ({ s: v.s, y: v.y - (env.connallyWoundRightIn ?? 7.25) / 12, z: v.z });
    const out = parts.map((pt) => {
      if (pt.part.includes("coscia") && pt.shape.kind === "capsula") {
        // le cosce non ruotano con il busto: si spostano sulla linea mediana e seguono la postura delle gambe
        const hip = shiftOnly(pt.shape.a);
        return { ...pt, shape: { ...pt.shape, a: hip, b: thighKnee(hip, env) } };
      }
      return { ...pt, shape: pt.shape.kind === "sfera" ? { ...pt.shape, c: tr(pt.shape.c) } : { ...pt.shape, a: tr(pt.shape.a), b: tr(pt.shape.b) } };
    });
    const wrist = env.connallyWrist
      ? add(anteriorePoint(frame, env), env.connallyWrist.s, env.connallyWrist.y, env.connallyWrist.z)
      : shiftOnly(add(d, 1.25, -0.25, -1.15));
    out.push(P("polso destro", { kind: "sfera", c: wrist, r: 0.1 }, !env.connallyWrist));
    return out;
  }
  return parts;
}

/** Coscia seduta: dall'anca al ginocchio, 1,3 ft; in avanti e quasi orizzontale, poi rotazione e salita delle gambe. */
export const THIGH = { lengthFt: 1.3, dropFt: 0.05 };
export function thighKnee(hip: Vec, env: Environment): Vec {
  const yaw = ((env.connallyLegYawDeg ?? 0) * Math.PI) / 180;
  const rise = ((env.connallyKneeRiseDeg ?? 0) * Math.PI) / 180 - Math.atan2(THIGH.dropFt, THIGH.lengthFt);
  const L = Math.hypot(THIGH.lengthFt, THIGH.dropFt);
  return { s: hip.s + L * Math.cos(rise) * Math.cos(yaw), y: hip.y + L * Math.cos(rise) * Math.sin(yaw), z: hip.z + L * Math.sin(rise) };
}

/**
 * Sistema del corpo del Governatore. Il punto «anteriore» del banco è la ferita al dorso: la linea
 * mediana del corpo sta 7 ¼ in più a sinistra (foro della giacca, Rapporto Warren cap. III). Il busto
 * ruota attorno alle anche (rotazione verso destra, inclinazione all'indietro).
 */
export function connallyFrame(frame: number, env: Environment) {
  const yaw = ((env.connallyYawDeg ?? 0) * Math.PI) / 180;
  const lean = (-(env.connallyLeanDeg ?? 0) * Math.PI) / 180;
  const shift = -(env.connallyWoundRightIn ?? 7.25) / 12;
  let d = anteriorePoint(frame, env);
  if (frame >= (env.slumpFrame ?? 9999)) d = add(d, -0.1, -(env.slumpLeft ?? 0), -(env.slumpDown ?? 0) * 0.5);
  const pivot = add(d, 0.4, shift, -1.4);
  const F = { s: Math.cos(yaw), y: Math.sin(yaw), z: 0 };
  const Rax = { s: -Math.sin(yaw), y: Math.cos(yaw), z: 0 };
  const rodrigues = (v: Vec, k: Vec, a: number): Vec => {
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const kv = k.s * v.s + k.y * v.y + k.z * v.z;
    const cr = { s: k.y * v.z - k.z * v.y, y: k.z * v.s - k.s * v.z, z: k.s * v.y - k.y * v.s };
    return { s: v.s * c + cr.s * sn + k.s * kv * (1 - c), y: v.y * c + cr.y * sn + k.y * kv * (1 - c), z: v.z * c + cr.z * sn + k.z * kv * (1 - c) };
  };
  const rot = (v: Vec): Vec => {
    // prima la rotazione attorno alla verticale, poi l'inclinazione attorno all'asse destro del corpo
    const yv = { s: v.s * Math.cos(yaw) - v.y * Math.sin(yaw), y: v.s * Math.sin(yaw) + v.y * Math.cos(yaw), z: v.z };
    return rodrigues(yv, Rax, lean);
  };
  const apply = (p: Vec): Vec => {
    // la sagoma è costruita sul punto «anteriore»: si sposta sulla linea mediana, poi si ruota
    const q = { s: p.s, y: p.y + shift, z: p.z };
    const r = rot({ s: q.s - pivot.s, y: q.y - pivot.y, z: q.z - pivot.z });
    return { s: pivot.s + r.s, y: pivot.y + r.y, z: pivot.z + r.z };
  };
  return {
    apply,
    /** assi del corpo nel sistema del banco */
    F: rodrigues(F, Rax, lean),
    R: Rax,
    U: rodrigues({ s: 0, y: 0, z: 1 }, Rax, lean),
    /** punto della linea mediana all'altezza della ferita al dorso */
    mid: apply(add(d, 0, 0, 0)),
  };
}

export function allParts(frame: number, env: Environment): Part[] {
  return OCCUPANTS.flatMap((o) => partsOf(o, frame, env));
}

function inside(p: Vec, s: Shape): boolean {
  if (s.kind === "sfera") {
    const dx = p.s - s.c.s, dy = p.y - s.c.y, dz = p.z - s.c.z;
    return dx * dx + dy * dy + dz * dz <= s.r * s.r;
  }
  const ab = { s: s.b.s - s.a.s, y: s.b.y - s.a.y, z: s.b.z - s.a.z };
  const ap = { s: p.s - s.a.s, y: p.y - s.a.y, z: p.z - s.a.z };
  const L2 = ab.s * ab.s + ab.y * ab.y + ab.z * ab.z || 1;
  const t = Math.max(0, Math.min(1, (ap.s * ab.s + ap.y * ab.y + ap.z * ab.z) / L2));
  const dx = ap.s - ab.s * t, dy = ap.y - ab.y * t, dz = ap.z - ab.z * t;
  return dx * dx + dy * dy + dz * dz <= s.r * s.r;
}

export interface TerminalParams {
  /** massa del proiettile, grani (Carcano 6,5 mm: 160 gr) */
  grains: number;
  /** calibro, mm */
  caliberMm: number;
  /** densità dei tessuti molli, g/cm³ */
  tissueRho: number;
  /** densità dell'osso, g/cm³ */
  boneRho: number;
  /** Cd con proiettile stabile (punta avanti) */
  cdStable: number;
  /** Cd con proiettile di traverso */
  cdTumble: number;
  /** imbardata all'arrivo sul primo corpo, gradi (Sturdivan: forse meno di 1° dopo 100 m; le prove erano a 55 m) */
  yawStartDeg: number;
  /** pollici di tessuto in cui una piccola imbardata raddoppia */
  yawDoubleIn: number;
  /** spessore della teca cranica, pollici */
  skullIn: number;
  /** deviazione nel tessuto, gradi per √pollice (proiettile stabile) */
  sigmaTissueDeg: number;
  /** deviazione per strato d'osso attraversato, gradi */
  sigmaBoneDeg: number;
  /** energia per area minima per perforare la pelle, J/cm² (DiMaio e Copeland 1982: 1,95 kgf·m/cm²) */
  skinEAJcm2: number;
  /** sotto questa velocità nel tessuto il proiettile si ferma, ft/s */
  vStop: number;
  /** sopra questa velocità un proiettile intero fora il parabrezza stratificato, ft/s */
  vGlass: number;
  /** residuo di piombo e crepe: pollici dal bordo sinistro (lato guida) del vetro, sulla faccia interna (Frazier: 23) */
  crackFromLeftIn: number;
  /** residuo di piombo e crepe: pollici dal bordo superiore del vetro (Frazier: 13 ½) */
  crackFromTopIn: number;
  /** ammaccatura documentata sulla cornice: pollici a destra (+) dello specchietto */
  dentRightIn: number;
  /** frammentazione: velocità minima nell'osso, ft/s */
  vFrag: number;
  /** quota di massa che esce dal punto di rottura (il resto resta come polvere di piombo) */
  fragRetained: number;
  /** numero di frammenti */
  fragCount: number;
  /** quota della massa uscente nei due frammenti grandi (base e punta) */
  fragBigShare: number;
  /** apertura della rosa dei frammenti piccoli (1σ), gradi; i grandi la metà */
  fragSpreadDeg: number;
  /** velocità dei frammenti rispetto al proiettile alla rottura */
  fragSpeedFactor: number;
  /** Cd dei frammenti irregolari */
  fragCd: number;
  /** area reale / area della sfera equivalente */
  fragShape: number;
  /** densità d'energia per incrinare il parabrezza, ft·lb/in² */
  glassCrackEA: number;
  /** densità d'energia per forare il parabrezza, ft·lb/in² */
  glassPierceEA: number;
  /** densità d'energia per ammaccare la cornice cromata, ft·lb/in² */
  chromeDentEA: number;
  /** larghezza del parabrezza, pollici (non documentata) */
  wsWidthIn: number;
  /** altezza del parabrezza lungo l'inclinazione, pollici (non documentata); fissa l'inclinazione fra cornice e cintura */
  wsHeightIn: number;
  /** 1 = il proiettile si rompe all'uscita dal cranio invece che all'ingresso */
  fragAtExit: number;
  /** postura della testa del Presidente al colpo al capo, gradi: rotazione (+ verso la sua sinistra), flessione (+ mento giù), inclinazione (+ verso la spalla sinistra) */
  headYawDeg: number;
  headPitchDeg: number;
  headRollDeg: number;
  /** quanto il percorso nel cranio (ingresso → uscita) piega la rosa dei frammenti: 0 = segue il proiettile, 1 = segue il percorso */
  sprayWeight: number;
  /** 1 = ingresso anatomico più alto (variante di riesame) */
  entryHigh: number;
  /** in aria, dopo un corpo: piedi percorsi in un'oscillazione completa dell'asse (trottola libera, dal passo di rigatura) */
  nutationFt: number;
  /** quinta costola del Governatore: pollici di torace prima che il proiettile la tocchi */
  ribAtIn: number;
  /** imbardata che il colpo radente sulla costola dà al proiettile, gradi (tarata sulle capre di Edgewood) */
  ribYawDeg: number;
  /** quota d'energia assorbita a ogni urto con un osso (deformazione e frattura), con proiettile di traverso; di punta ne assorbe il 30% di questa */
  boneDeformLoss: number;
  /** aumento della deviazione sull'osso con l'imbardata: σ = sigmaBone × (1 + k·sin²) */
  boneYawDeflectGain: number;
  /** resistenza propria del tessuto molle (termine di Poncelet), MPa; l'osso ne ha boneStrengthFactor volte tanta */
  tissueStrengthMPa: number;
  boneStrengthFactor: number;
  /** Cd con il proiettile che avanza di base (base piatta) */
  cdBase: number;
  /** imbardata massima: 90 = resta di traverso, 180 = può arrivare a girarsi di base */
  yawMaxDeg: number;
  /** 1 = i frammenti rimbalzano su cornice, specchietto e vetro non forato */
  ricochet: number;
  /** angolo radente critico per il rimbalzo sul metallo, gradi */
  ricochetCritDeg: number;
  /** rapporto fra angolo d'uscita e d'arrivo (uscita più radente) */
  ricochetRatio: number;
  /** dispersione del rimbalzo, gradi */
  ricochetScatterDeg: number;
  /** 1 = superfici dell'abitacolo: bordi cromati delle portiere e montanti (rimbalzo), pannelli imbottiti (arresto) */
  cabinSurfaces: number;
}

export const TERMINAL_DEFAULTS: TerminalParams = {
  grains: 160,
  caliberMm: 6.68,
  tissueRho: 1.06,
  boneRho: 1.9,
  cdStable: 0.25,
  cdTumble: 1.1,
  yawStartDeg: 1,
  yawDoubleIn: 4.5,
  skullIn: 0.25,
  sigmaTissueDeg: 0.6,
  sigmaBoneDeg: 4,
  skinEAJcm2: 19.1,
  vStop: 120,
  vGlass: 600,
  crackFromLeftIn: 23,
  crackFromTopIn: 13.5,
  dentRightIn: -2,
  vFrag: 1500,
  fragRetained: 0.7,
  fragCount: 12,
  fragBigShare: 0.59,
  fragSpreadDeg: 12,
  fragSpeedFactor: 0.9,
  fragCd: 0.6,
  fragShape: 1.2,
  glassCrackEA: 25,
  glassPierceEA: 400,
  chromeDentEA: 60,
  wsWidthIn: 64,
  wsHeightIn: 24,
  fragAtExit: 0,
  headYawDeg: 0,
  headPitchDeg: 0,
  headRollDeg: 0,
  sprayWeight: 0.1,
  entryHigh: 0,
  nutationFt: 9.6,
  ribAtIn: 1.5,
  ribYawDeg: 41,
  boneDeformLoss: 0.15,
  boneYawDeflectGain: 3,
  tissueStrengthMPa: 1,
  boneStrengthFactor: 6,
  cdBase: 0.9,
  yawMaxDeg: 180,
  ricochet: 1,
  ricochetCritDeg: 35,
  ricochetRatio: 0.6,
  ricochetScatterDeg: 8,
  cabinSurfaces: 1,
};

export interface Passage {
  occupant: string;
  part: string;
  schema: boolean;
  entry: Vec;
  exit: Vec;
  /** Lunghezza del tratto dentro il volume, in pollici. */
  lengthIn: number;
  /** Tempo dall'impatto sul bersaglio mirato, in ms (negativo = prima). */
  tMs: number;
  vIn: number;
  vOut: number;
  /** Energia ceduta nel volume, ft·lb */
  depositFtLb: number;
  /** Imbardata all'uscita, gradi */
  yawOutDeg: number;
  /** Imbardata all'ingresso, gradi */
  yawInDeg: number;
  /** Incertezza angolare accumulata all'ingresso (1σ), gradi */
  sigmaInDeg: number;
  bone: boolean;
  /** colpo radente sulla quinta costola del Governatore */
  rib: boolean;
  /** Il proiettile si ferma qui dentro */
  lodged: boolean;
  /** Osso attraversato sopra la velocità di rottura: frammentazione probabile. */
  fragmentRisk: boolean;
}

export interface PathPoint {
  p: Vec;
  v: number;
}

export interface BodyTrace {
  id: string;
  frame: number;
  passages: Passage[];
  intended: string;
  firstHit: string | null;
  /** Il primo corpo colpito è quello mirato? */
  firstIsIntended: boolean;
  /** Percorso nel riferimento dell'auto al fotogramma d'impatto, con la velocità. */
  path: PathPoint[];
  /** Come finisce il percorso. */
  end: string;
  /** Parabrezza, cornice e specchietto toccati dal percorso medio. */
  carHits: CarHit[];
  /** I segni documentati cadono dentro il cono 3σ dopo il primo corpo? */
  marks: { crack: MarkCheck; dent: MarkCheck } | null;
  /** Uscita dal primo corpo: punto, direzione e incertezza, per disegnare il cono. */
  cone: { from: Vec; dir: Vec; sigmaDeg: number; lengthFt: number } | null;
}

const INTENDED: Record<ShotResult["aim"], string> = {
  dorso: "Posteriore destro (JFK)",
  capo: "Posteriore destro (JFK)",
  anteriore: "Strapuntino destro (Connally)",
  cordolo: "nessuno",
};

const GRAIN_KG = 6.479891e-5;
const FT = 0.3048;

/** Parametri terminali del proiettile di questo colpo: massa, calibro e comportamento cambiano con l'arma. */
export function bulletParams(shot: Pick<ShotResult, "weapon">, tp: TerminalParams): TerminalParams {
  return shot.weapon === "carcano" ? tp : { ...tp, ...weaponOf(shot.weapon).terminal };
}

/** Coefficiente α (1/ft) della legge v(x) = v0·e^(−αx). */
export function alphaPerFt(rhoGcc: number, cd: number, tp: TerminalParams): number {
  const m = tp.grains * GRAIN_KG;
  const r = tp.caliberMm / 2000;
  const A = Math.PI * r * r;
  return ((rhoGcc * 1000 * cd * A) / (2 * m)) * FT;
}

const RAD = Math.PI / 180;

/** Crescita dell'imbardata nel tessuto, 1/in: una piccola imbardata raddoppia ogni `yawDoubleIn` pollici. */
const yawGrowth = (tp: TerminalParams) => Math.LN2 / Math.max(0.05, tp.yawDoubleIn);

/**
 * Imbardata dopo `inches` di tessuto. Il momento che gira il proiettile è nullo di punta e di base e massimo di
 * traverso, e la densità del mezzo frena la rotazione: dθ/dx = k·sin θ, quindi tan(θ/2) cresce come e^(kx).
 * Non dipende dalla velocità, come nelle prove (Sturdivan, 1 HSCA 393). Tarata sulla gelatina: il proiettile del
 * Carcano fa 38 cm quasi dritto e comincia a girarsi solo alla fine; il 7,62 mm M80 è di traverso a circa 10 in.
 */
export function yawInTissue(yawDeg: number, inches: number, tp: TerminalParams): number {
  const y = (2 * Math.atan(Math.tan((Math.min(179.9, yawDeg) * RAD) / 2) * Math.exp(yawGrowth(tp) * inches))) / RAD;
  return Math.min(tp.yawMaxDeg, y);
}

/**
 * Imbardata in aria dopo un corpo, a `inches` dall'uscita. Il proiettile esce con la rotazione che aveva nel tessuto
 * (k·sin θ) e, senza un mezzo denso che lo freni, si comporta come una trottola libera: l'asse gira attorno al momento
 * angolare. Se la spinta è piccola ondeggia («a bobbing motion», Sturdivan, 1 HSCA 408), se è grande si capovolge.
 * Si trascura il momento dell'aria, piccolo nei pochi piedi dell'abitacolo.
 */
export function yawInAir(exitDeg: number, inches: number, tp: TerminalParams): number {
  const a = exitDeg * RAD;
  const q = yawGrowth(tp) * Math.sin(a);
  const spin = (2 * Math.PI) / (12 * Math.max(0.05, tp.nutationFt));
  // Asse n = (sin a, 0, cos a) e volo lungo z; momento angolare h = (spin·sin a, q, spin·cos a): rotazione di n attorno a h.
  const h = Math.hypot(q, spin);
  const c = Math.cos(h * inches);
  const along = (spin / h) * (1 - c);
  const z = Math.cos(a) * c - ((q / h) * Math.sin(a)) * Math.sin(h * inches) + (spin / h) * Math.cos(a) * along;
  return Math.min(tp.yawMaxDeg, Math.acos(Math.max(-1, Math.min(1, z))) / RAD);
}

/** Urto con un osso: deformazione e frattura assorbono energia; di traverso di più, e devia di più. */
export function boneHit(v: number, yawDeg: number, tp: TerminalParams): { v: number; sigmaDeg: number } {
  const sy = Math.sin(yawDeg * RAD) ** 2;
  return {
    v: v * Math.sqrt(1 - Math.min(0.95, tp.boneDeformLoss * (0.3 + 0.7 * sy))),
    sigmaDeg: tp.sigmaBoneDeg * (1 + tp.boneYawDeflectGain * sy),
  };
}

/**
 * Imbardata dopo il colpo radente sulla costola. Il dottor Shaw depose che il proiettile seguì la quinta costola e ne asportò
 * ~10 cm; l'osso è spugnoso e resiste poco. Il banco quindi non aggiunge resistenza lungo la costola: la perdita di
 * velocità viene dall'imbardata che il contatto innesca. La direzione della spinta non è nota: in media le due
 * imbardate si sommano ad angolo retto, nelle prove casuali con un angolo a caso.
 */
export function yawAfterRib(yawDeg: number, tp: TerminalParams, rand?: () => number): number {
  const a = yawDeg * RAD;
  const k = tp.ribYawDeg * RAD;
  const cos = Math.cos(a) * Math.cos(k) - (rand ? Math.sin(a) * Math.sin(k) * Math.cos(2 * Math.PI * rand()) : 0);
  return Math.min(tp.yawMaxDeg, Math.acos(Math.max(-1, Math.min(1, cos))) / RAD);
}

/** Il torace del Governatore è l'unico con una costola: le altre non sono documentate come colpite. */
const hasRib = (part: Part) => part.occupant.startsWith("Strapuntino destro") && (part.part === "torace" || part.part === "torace alto");

/** Cd secondo l'orientamento: di punta (0°) → di traverso (90°) → di base (180°). */
export function cdAt(yawDeg: number, tp: TerminalParams): number {
  const s2 = Math.sin((yawDeg * Math.PI) / 180) ** 2;
  return yawDeg <= 90 ? tp.cdStable + (tp.cdTumble - tp.cdStable) * s2 : tp.cdBase + (tp.cdTumble - tp.cdBase) * s2;
}

/**
 * Termine di Poncelet: decelerazione dovuta alla resistenza propria del mezzo, a = σ·A/m (ft/s²),
 * con l'area presentata che cresce di traverso (proiettile lungo ~4,6 calibri).
 */
export function strengthDecel(yawDeg: number, bone: boolean, tp: TerminalParams): number {
  const m = tp.grains * GRAIN_KG;
  const r = tp.caliberMm / 2000;
  const A = Math.PI * r * r * (1 + 4.8 * Math.sin((yawDeg * Math.PI) / 180) ** 2);
  const sigma = tp.tissueStrengthMPa * 1e6 * (bone ? tp.boneStrengthFactor : 1);
  return (sigma * A) / m / 0.3048;
}

/**
 * Velocità minima perché il proiettile intero perfori la pelle con quell'orientamento, ft/s. Soglia in energia per
 * area presentata (DiMaio e Copeland 1982: un .38 da 113 grani perfora a 58 m/s, 1,95 kgf·m/cm²); l'area cresce
 * di traverso come nella resistenza del tessuto. Per questo proiettile: ~118 ft/s di punta o di base, ~284 di traverso.
 */
export function vSkinAt(yawDeg: number, tp: TerminalParams): number {
  const m = tp.grains * GRAIN_KG;
  const r = tp.caliberMm / 2000;
  const A = Math.PI * r * r * (1 + 4.8 * Math.sin((yawDeg * Math.PI) / 180) ** 2);
  return Math.sqrt((2 * tp.skinEAJcm2 * 1e4 * A) / m) / 0.3048;
}

/** Soglia della pelle in densità d'energia, ft·lb/in² (per i frammenti, che hanno massa e area proprie). */
export function skinEAftlbIn2(tp: TerminalParams): number {
  return (tp.skinEAJcm2 * 1e4 * 0.737562) / 1550.0031;
}

/** Profondità d'arresto nel tessuto molle (pollici) per un ingresso a velocità v con orientamento fisso. */
export function stopDepthIn(v0: number, yawDeg: number, tp: TerminalParams = TERMINAL_DEFAULTS): number {
  let v = v0;
  const step = 0.005;
  let x = 0;
  const a = alphaPerFt(tp.tissueRho, cdAt(yawDeg, tp), tp);
  const b = strengthDecel(yawDeg, false, tp);
  while (v > tp.vStop && x < 10) {
    v *= Math.exp(-a * step);
    v -= (b / Math.max(v, 1)) * step;
    x += step;
  }
  return x * 12;
}

/** Velocità d'ingresso massima perché il proiettile si fermi entro `depthIn` pollici (ricerca binaria). */
export function vForDepth(depthIn: number, yawDeg: number, tp: TerminalParams = TERMINAL_DEFAULTS): number {
  let lo = tp.vStop;
  let hi = 3000;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (stopDepthIn(mid, yawDeg, tp) <= depthIn) lo = mid;
    else hi = mid;
  }
  return lo;
}

function energy(v: number, tp: TerminalParams) {
  return (v * v * tp.grains) / 450437;
}

interface Medium {
  part: Part;
  bone: boolean;
}

function mediumAt(p: Vec, parts: Part[], tp: TerminalParams): Medium | null {
  for (const part of parts) {
    if (!inside(p, part.shape)) continue;
    let bone = part.part === "polso destro";
    if (part.part === "capo" && part.shape.kind === "sfera") {
      const c = part.shape.c;
      const d = Math.hypot(p.s - c.s, p.y - c.y, p.z - c.z);
      bone = d > part.shape.r - tp.skullIn / 12;
    }
    return { part, bone };
  }
  return null;
}

function rotateRandom(d: Vec, sigmaRad: number, rand: () => number): Vec {
  if (sigmaRad <= 0) return d;
  // due direzioni perpendicolari a d
  const a = Math.abs(d.z) < 0.9 ? { s: 0, y: 0, z: 1 } : { s: 1, y: 0, z: 0 };
  let u = { s: d.y * a.z - d.z * a.y, y: d.z * a.s - d.s * a.z, z: d.s * a.y - d.y * a.s };
  const ul = Math.hypot(u.s, u.y, u.z);
  u = { s: u.s / ul, y: u.y / ul, z: u.z / ul };
  const w = { s: d.y * u.z - d.z * u.y, y: d.z * u.s - d.s * u.z, z: d.s * u.y - d.y * u.s };
  const g = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, rand()))) * Math.cos(2 * Math.PI * rand());
  const x = g() * sigmaRad;
  const y = g() * sigmaRad;
  const n = { s: d.s + u.s * x + w.s * y, y: d.y + u.y * x + w.y * y, z: d.z + u.z * x + w.z * y };
  const nl = Math.hypot(n.s, n.y, n.z);
  return { s: n.s / nl, y: n.y / nl, z: n.z / nl };
}

// ------------------------------------------------------------------ parabrezza

/**
 * Parabrezza, cornice cromata superiore e specchietto, nel sistema del banco.
 * Proporzioni dell'auto della scena: centro a 3,5 ft davanti al punto dorso, parabrezza
 * inclinato di 0,38 rad (sommità verso il retro), largo 5,8 ft, alto 1,45 ft.
 */
export interface CarGlass {
  bottom: Vec;
  top: Vec;
  halfW: number;
  /** normale del vetro, verso il davanti dell'auto */
  n: Vec;
  /** direzione "su" lungo il vetro */
  u: Vec;
  chromeR: number;
  /** altezza del vetro lungo l'inclinazione, ft */
  heightFt: number;
  /** asse dell'auto (y del banco) */
  cy: number;
  mirror: Vec;
  crack: Vec;
  dent: Vec;
  /** sedile anteriore: seduta e schienale */
  seat: { s0: number; s1: number; y0: number; y1: number; z0: number; z1: number }[];
  /** bordi metallici dell'abitacolo (capsule): rimbalzo */
  rails: CabinRail[];
  /** pannelli imbottiti delle portiere (piani verticali): arresto */
  panels: CabinPanel[];
}

export interface CabinRail {
  id: string;
  label: string;
  a: Vec;
  b: Vec;
  r: number;
}

export interface CabinPanel {
  label: string;
  /** piano y = y, lato verso l'esterno (+1 destra, −1 sinistra) */
  y: number;
  side: 1 | -1;
  s0: number;
  s1: number;
  z0: number;
  z1: number;
}

/**
 * Abitacolo schematico (ft, sistema dell'auto): larghezza esterna 80 in (museo Henry Ford), fiancate spesse
 * ~2,6 in, linea di cintura a 3,45 ft dal piano stradale, abitacolo da 6 ft dietro il centro fino al parabrezza.
 * Le posizioni sono quelle della scena, non misure documentate.
 */
export const CABIN = { innerHalfW: 3.115, railHalfW: 3.2, beltZ: 3.45, floorZ: 1.6, rearX: -6.0, railR: 0.06, postR: 0.05 };

/** Distanza da un segmento e punto più vicino. */
export function segClosest(p: Vec, a: Vec, b: Vec): { q: Vec; d: number } {
  const ab = { s: b.s - a.s, y: b.y - a.y, z: b.z - a.z };
  const l2 = ab.s * ab.s + ab.y * ab.y + ab.z * ab.z || 1e-9;
  const t = Math.max(0, Math.min(1, ((p.s - a.s) * ab.s + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / l2));
  const q = { s: a.s + ab.s * t, y: a.y + ab.y * t, z: a.z + ab.z * t };
  return { q, d: Math.hypot(p.s - q.s, p.y - q.y, p.z - q.z) };
}

/**
 * Asse dell'auto rispetto al punto dorso: il Presidente sedeva «all'estrema destra» (Rapporto Warren, cap. III).
 * Interno largo ~74 in (80 in esterni, museo Henry Ford): il dorso a ~10 in dal pannello porta = 2,25 ft a destra dell'asse.
 */
export const JFK_FROM_CENTER = 2.25;

/**
 * Strapuntino destro, dove sedeva il Governatore. Thomas J. Kelley (Servizi Segreti), udienze della Commissione
 * Warren vol. V pp. 131–132: bordo destro a 6 in dalla porta destra, 8 ½ in fra lo schienale dello strapuntino e il
 * bordo anteriore del sedile posteriore, strapuntino 3 in più basso del sedile posteriore (nella posizione più bassa).
 * Larghezza 20,5 in e profondità 22 in: disegno di carrozzeria Hess & Eisenhardt, letto da terzi (seconda mano).
 * Metà bacino seduto 7 in: schema.
 */
export const JUMP_SEAT = { rightClearanceIn: 6, widthIn: 20.5, depthIn: 22, gapToRearSeatIn: 8.5, lowerThanRearIn: 3, hipHalfIn: 7, backIn: 1 };

/**
 * Distanza fra il dorso del Presidente e quello del Governatore, pollici: profondità del sedile posteriore (non
 * documentata: 16–21 in, schema) + 8 ½ in fra i sedili (Kelley) + schienale dello strapuntino (~1 in, disegno Hess &
 * Eisenhardt), con entrambi appoggiati agli schienali.
 */
export const REAR_SEAT_DEPTH_IN = { min: 16, max: 21 };

/**
 * Posizione relativa dei due uomini secondo l'HSCA (vol. VI, analisi della traiettoria, Zapruder 190, foto Croft e
 * Betzner, coppie stereo): Governatore 10,2–20,3 cm a sinistra di una linea in avanti dal Presidente; ~60 cm dalla
 * ferita al collo del Presidente a quella al dorso del Governatore; ferita del Presidente 22,5 cm più alta rispetto
 * all'auto (14,5 cm di anatomia + 8 cm perché sedeva più in alto); busto del Governatore girato a destra di 30° o poco più.
 */
export const HSCA_POSITION = { leftCm: [10.2, 20.3] as const, neckToBackCm: 60, dropCm: 22.5, twistDeg: 30 };

/** Misure del modello confrontabili con l'HSCA: spostamento laterale, distanza e dislivello fra le due ferite (cm). */
export function hscaComparison(trace: BodyTrace, env: Environment) {
  const ps = trace.passages;
  const jfk = ps.find((p) => p.occupant.includes("JFK"));
  const con = ps.find((p) => p.occupant.startsWith("Strapuntino destro"));
  if (!jfk || !con || jfk.lodged) return null;
  const jfkMid = ((env.jfkFromCenter ?? JFK_FROM_CENTER) - (env.jfkMidlineLeftFt ?? 0)) * 12;
  const d = { s: con.entry.s - jfk.exit.s, y: con.entry.y - jfk.exit.y, z: con.entry.z - jfk.exit.z };
  return {
    leftCm: (jfkMid - connallyMidlineIn(env)) * 2.54,
    neckToBackCm: Math.hypot(d.s, d.y, d.z) * 30.48,
    dropCm: -d.z * 30.48,
    rightToLeftDeg: (Math.atan2(-d.y, d.s) * 180) / Math.PI,
    slopeDeg: (Math.atan2(-d.z, Math.hypot(d.s, d.y)) * 180) / Math.PI,
  };
}
export function backToBackBand() {
  const fixed = JUMP_SEAT.gapToRearSeatIn + JUMP_SEAT.backIn;
  return { minIn: REAR_SEAT_DEPTH_IN.min + fixed, maxIn: REAR_SEAT_DEPTH_IN.max + fixed };
}

/** Strapuntino destro nel sistema dell'auto: bordi e fascia ammessa per la linea mediana del Governatore, pollici a destra dell'asse. */
export function jumpSeatBand() {
  const right = CABIN.innerHalfW * 12 - JUMP_SEAT.rightClearanceIn;
  const left = right - JUMP_SEAT.widthIn;
  return { rightIn: right, leftIn: left, centerIn: (left + right) / 2, midMinIn: left + JUMP_SEAT.hipHalfIn, midMaxIn: right - JUMP_SEAT.hipHalfIn };
}

/** Linea mediana del Governatore, pollici a destra dell'asse dell'auto (prima della rotazione del busto, attorno alle anche). */
export function connallyMidlineIn(env: Environment): number {
  return ((env.jfkFromCenter ?? JFK_FROM_CENTER) + env.connallyLat) * 12 - (env.connallyWoundRightIn ?? 7.25);
}
export function carCenterY(env: Environment) {
  return env.yTrack - (env.jfkFromCenter ?? JFK_FROM_CENTER);
}

/**
 * Disposizione schematica nell'auto (ft dal centro dell'auto e dal piano stradale). Il bordo superiore del
 * parabrezza (cornice cromata) e la linea di cintura su cui poggia il bordo inferiore sono fissi; larghezza e
 * altezza del vetro vengono dai parametri, e l'inclinazione è quella che fa stare quell'altezza fra i due.
 */
export const CAR_LAYOUT = { centerFromRear: 3.5, wsTopX: 2.8, wsTopZ: 4.82, wsBaseZ: 3.45, chromeR: 0.06 };

export interface WsGeometry {
  /** inclinazione dalla verticale, radianti */
  tilt: number;
  heightFt: number;
  halfW: number;
  /** bordo superiore e inferiore nel sistema dell'auto: x avanti dal centro, z dal piano stradale */
  topX: number;
  topZ: number;
  bottomX: number;
  bottomZ: number;
}

export function wsGeometry(tp: Pick<TerminalParams, "wsWidthIn" | "wsHeightIn">): WsGeometry {
  const L = CAR_LAYOUT;
  const heightFt = tp.wsHeightIn / 12;
  const rise = L.wsTopZ - L.wsBaseZ;
  const tilt = Math.acos(Math.min(1, rise / heightFt));
  return {
    tilt,
    heightFt,
    halfW: tp.wsWidthIn / 24,
    topX: L.wsTopX,
    topZ: L.wsTopZ,
    bottomX: L.wsTopX + Math.sin(tilt) * heightFt,
    bottomZ: L.wsTopZ - Math.cos(tilt) * heightFt,
  };
}

export function carGlass(frame: number, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS): CarGlass {
  const L = CAR_LAYOUT;
  const cs = dorsoPoint(frame, env).s + L.centerFromRear;
  const pav = -cs * ANCHORS.tanGrade;
  const cy = carCenterY(env);
  const G = wsGeometry(tp);
  const { halfW, heightFt } = G;
  const u = { s: -Math.sin(G.tilt), y: 0, z: Math.cos(G.tilt) };
  const n = { s: Math.cos(G.tilt), y: 0, z: Math.sin(G.tilt) };
  const top = { s: cs + G.topX, y: 0, z: pav + G.topZ };
  const bottom = { s: cs + G.bottomX, y: 0, z: pav + G.bottomZ };
  const mirror = { s: top.s - u.s * 0.35 - n.s * 0.15, y: cy, z: top.z - u.z * 0.35 - n.z * 0.15 };
  // Misura di Frazier sul vetro del modello (dimensioni da wsGeometry): dal bordo sinistro e dal bordo superiore.
  const crack = { s: top.s - u.s * (tp.crackFromTopIn / 12), y: cy - halfW + tp.crackFromLeftIn / 12, z: top.z - u.z * (tp.crackFromTopIn / 12) };
  const dent = { s: top.s, y: cy + tp.dentRightIn / 12, z: top.z + L.chromeR };
  // Dalla scena: seduta x 0,72–2,72 ft dal centro, quota 1,75–2,35; schienale x 0,4–0,85, quota 1,9–3,6; larghezza 6 ft.
  const seat = [
    { s0: cs + 0.72, s1: cs + 2.72, y0: cy - 3, y1: cy + 3, z0: pav + 1.6, z1: pav + 2.35 },
    { s0: cs + 0.4, s1: cs + 0.85, y0: cy - 3, y1: cy + 3, z0: pav + 1.6, z1: pav + 3.6 },
  ];
  const C = CABIN;
  const front = cs + G.bottomX;
  const rear = cs + C.rearX;
  const rails: CabinRail[] = [
    { id: "portiera-dx", label: "bordo della portiera destra", a: { s: rear, y: cy + C.railHalfW, z: pav + C.beltZ }, b: { s: front, y: cy + C.railHalfW, z: pav + C.beltZ }, r: C.railR },
    { id: "portiera-sx", label: "bordo della portiera sinistra", a: { s: rear, y: cy - C.railHalfW, z: pav + C.beltZ }, b: { s: front, y: cy - C.railHalfW, z: pav + C.beltZ }, r: C.railR },
    { id: "montante-dx", label: "montante destro del parabrezza", a: { s: bottom.s, y: cy + halfW, z: bottom.z }, b: { s: top.s, y: cy + halfW, z: top.z }, r: C.postR },
    { id: "montante-sx", label: "montante sinistro del parabrezza", a: { s: bottom.s, y: cy - halfW, z: bottom.z }, b: { s: top.s, y: cy - halfW, z: top.z }, r: C.postR },
  ];
  const panels: CabinPanel[] = [1, -1].map((side) => ({
    label: side > 0 ? "pannello della portiera destra" : "pannello della portiera sinistra",
    y: cy + side * C.innerHalfW,
    side: side as 1 | -1,
    s0: rear,
    s1: front,
    z0: pav + C.floorZ,
    z1: pav + C.beltZ - C.railR,
  }));
  return { bottom, top, halfW, n, u, chromeR: L.chromeR, heightFt, cy, mirror, crack, dent, seat, rails, panels };
}

export interface MarkCheck {
  inCone: boolean;
  /** distanza del segno dall'asse del cono, pollici */
  offAxisIn: number;
  /** raggio del cono 3σ alla distanza del segno, pollici */
  coneRadiusIn: number;
}

function checkMark(cone: NonNullable<BodyTrace["cone"]>, m: Vec): MarkCheck {
  const v = { s: m.s - cone.from.s, y: m.y - cone.from.y, z: m.z - cone.from.z };
  const along = v.s * cone.dir.s + v.y * cone.dir.y + v.z * cone.dir.z;
  const perp = Math.hypot(v.s - cone.dir.s * along, v.y - cone.dir.y * along, v.z - cone.dir.z * along);
  const R = along > 0 ? Math.tan((3 * cone.sigmaDeg * Math.PI) / 180) * along : 0;
  return { inCone: along > 0 && perp <= R, offAxisIn: perp * 12, coneRadiusIn: R * 12 };
}

export interface CarHit {
  part: "parabrezza" | "cornice cromata" | "specchietto";
  point: Vec;
  v: number;
  energyFtLb: number;
  /** distanza dal segno documentato più vicino, pollici */
  toMarkIn: number;
  /** un proiettile intero a questa velocità avrebbe forato il vetro */
  wouldPierce: boolean;
}

function glassHit(a: Vec, b: Vec, g: CarGlass): Vec | null {
  const da = (a.s - g.bottom.s) * g.n.s + (a.z - g.bottom.z) * g.n.z;
  const db = (b.s - g.bottom.s) * g.n.s + (b.z - g.bottom.z) * g.n.z;
  if (da * db > 0) return null;
  const k = da / (da - db || 1e-9);
  const p = { s: a.s + (b.s - a.s) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
  const up = (p.s - g.bottom.s) * g.u.s + (p.z - g.bottom.z) * g.u.z;
  if (up < 0 || up > g.heightFt || Math.abs(p.y - g.cy) > g.halfW) return null;
  return p;
}

function chromeDist(p: Vec, g: CarGlass): number {
  if (Math.abs(p.y - g.cy) > g.halfW) return Infinity;
  return Math.hypot(p.s - g.top.s, p.z - (g.top.z + g.chromeR));
}

const d3 = (a: Vec, b: Vec) => Math.hypot(a.s - b.s, a.y - b.y, a.z - b.z);

interface Start {
  glass: CarGlass;
  p: Vec;
  dir: Vec;
  v: number;
  t: number;
  pre: Vec[];
  /** deviazione dedotta sull'osso del polso del Governatore */
  wristDeflect?: { leftDeg: number; downDeg: number };
}

/** Percorso fino al primo ingresso in un corpo, nel riferimento dell'auto. */
function approach(shot: ShotResult, env: Environment, parts: Part[], tp: TerminalParams): Start {
  const sImpact = station(shot.frame);
  // Dalla piazza al sistema dell'auto al fotogramma d'impatto: a ogni istante l'auto sta sulla curva di Elm con la
  // sua rotta; il punto si riporta rispetto all'auto di quell'istante e poi all'auto del fotogramma d'impatto.
  const impact = carPose(shot.frame, env);
  const toCar = (t: number, p: Vec): Vec => {
    const pose = carPose(shot.frame + (t - shot.tof) * env.fps, env);
    const dx = p.s - pose.world.s;
    const dy = p.y - pose.world.y;
    const c = Math.cos(-pose.psi);
    const sn = Math.sin(-pose.psi);
    return { s: impact.car.s + dx * c - dy * sn, y: impact.car.y + dx * sn + dy * c, z: impact.car.z + (p.z - pose.world.z) };
  };
  const pts: { t: number; p: Vec; v: number }[] = [];
  for (const smp of shot.samples) {
    if (smp.t > shot.tof) break;
    pts.push({ t: smp.t, p: smp.pos, v: Math.hypot(smp.vel.s, smp.vel.y, smp.vel.z) });
  }
  pts.push({ t: shot.tof, p: shot.target, v: shot.impactSpeed });
  const car = pts.map(({ t, p, v }) => ({ t, v, p: toCar(t, p) }));
  // Velocità dell'auto nel punto d'impatto: la direzione relativa all'auto ne tiene conto.
  const seg = env.fps * (station(shot.frame + 0.5) - station(shot.frame - 0.5));
  const lastW = shot.samples[shot.samples.length - 1]?.vel ?? { s: 1, y: 0, z: 0 };
  const cI = Math.cos(-impact.psi);
  const sI = Math.sin(-impact.psi);
  const last = { s: lastW.s * cI - lastW.y * sI, y: lastW.s * sI + lastW.y * cI, z: lastW.z };
  const rel = { s: last.s - seg, y: last.y, z: last.z };
  const rl = Math.hypot(rel.s, rel.y, rel.z) || 1;
  const relDir = { s: rel.s / rl, y: rel.y / rl, z: rel.z / rl };
  const pre: Vec[] = [];
  const near = (p: Vec) => Math.abs(p.s - sImpact) < 16 && Math.abs(p.y) < 7;
  for (let i = 1; i < car.length; i++) {
    const a = car[i - 1]!;
    const b = car[i]!;
    if (!near(b.p)) continue;
    const L = Math.hypot(b.p.s - a.p.s, b.p.y - a.p.y, b.p.z - a.p.z);
    const n = Math.max(1, Math.ceil(L / 0.02));
    for (let j = 0; j <= n; j++) {
      const k = j / n;
      const p = { s: a.p.s + (b.p.s - a.p.s) * k, y: a.p.y + (b.p.y - a.p.y) * k, z: a.p.z + (b.p.z - a.p.z) * k };
      pre.push(p);
      if (mediumAt(p, parts, tp)) {
        const d = { s: b.p.s - a.p.s, y: b.p.y - a.p.y, z: b.p.z - a.p.z };
        const dl = Math.hypot(d.s, d.y, d.z) || 1;
        return { glass: carGlass(shot.frame, env, tp), p, dir: { s: d.s / dl, y: d.y / dl, z: d.z / dl }, v: a.v + (b.v - a.v) * k, t: a.t + (b.t - a.t) * k, pre, wristDeflect: env.connallyWristDeflect };
      }
    }
  }
  return { glass: carGlass(shot.frame, env, tp), p: car[car.length - 1]!.p, dir: relDir, v: shot.impactSpeed, t: shot.tof, pre, wristDeflect: env.connallyWristDeflect };
}

interface Flight {
  passages: Passage[];
  path: PathPoint[];
  end: string;
  cone: BodyTrace["cone"];
  carHits: CarHit[];
}

/** Volo terminale a passi di 0,02 ft. Con `rand` applica le deviazioni casuali. */
/** Ruota una direzione di leftDeg verso sinistra (attorno alla verticale) e di downDeg verso il basso. */
export function deflectDir(d: Vec, leftDeg: number, downDeg: number): Vec {
  const az = Math.atan2(d.y, d.s) - (leftDeg * Math.PI) / 180;
  const h = Math.hypot(d.s, d.y);
  const el = Math.atan2(d.z, h) - (downDeg * Math.PI) / 180;
  return { s: Math.cos(el) * Math.cos(az), y: Math.cos(el) * Math.sin(az), z: Math.sin(el) };
}

/** Distanza minima fra un raggio (o, d, lunghezza L) e un segmento ab: parametri sul raggio e sul segmento. */
function raySegClosest(o: Vec, d: Vec, L: number, a: Vec, b: Vec): { dist: number; tRay: number; tSeg: number } {
  const u = { s: b.s - a.s, y: b.y - a.y, z: b.z - a.z };
  const w = { s: o.s - a.s, y: o.y - a.y, z: o.z - a.z };
  const A = 1, B = d.s * u.s + d.y * u.y + d.z * u.z, C = u.s * u.s + u.y * u.y + u.z * u.z;
  const D = d.s * w.s + d.y * w.y + d.z * w.z, E = u.s * w.s + u.y * w.y + u.z * w.z;
  const den = A * C - B * B;
  let t = den > 1e-9 ? (B * E - C * D) / den : 0;
  t = Math.max(0, Math.min(L, t));
  let k = C > 0 ? (E + B * t) / C : 0;
  k = Math.max(0, Math.min(1, k));
  t = Math.max(0, Math.min(L, B * k - D));
  const p = { s: o.s + d.s * t, y: o.y + d.y * t, z: o.z + d.z * t };
  const q = { s: a.s + u.s * k, y: a.y + u.y * k, z: a.z + u.z * k };
  return { dist: Math.hypot(p.s - q.s, p.y - q.y, p.z - q.z), tRay: t, tSeg: k };
}

/**
 * Schienale del sedile anteriore come materiale per il proiettile intero (imbottitura, molle, telaio):
 * capsule orizzontali che riempiono il volume della scena, con la densità del tessuto. Schema, non una misura.
 * I frammenti continuano a usare il volume del sedile come punto d'arrivo («sul sedile anteriore»).
 */
function seatBackParts(g: CarGlass): Part[] {
  const b = g.seat[1];
  if (!b) return [];
  const r = (b.s1 - b.s0) / 2;
  const sMid = (b.s0 + b.s1) / 2;
  const out: Part[] = [];
  for (let z = b.z0 + r; z <= b.z1 - r + 1e-6; z += r * 1.4) {
    out.push({ occupant: "Sedile anteriore", part: "schienale", schema: true, shape: { kind: "capsula", a: { s: sMid, y: b.y0 + r, z }, b: { s: sMid, y: b.y1 - r, z }, r } });
  }
  return out;
}

function fly(start: Start, shot: ShotResult, parts: Part[], tp: TerminalParams, rand?: () => number, maxFt = 26): Flight {
  const step = 0.02;
  const stepIn = step * 12;
  const sImpact = station(shot.frame);
  let p = { ...start.p };
  let dir = { ...start.dir };
  let v = start.v;
  let t = start.t;
  // Nelle prove con deviazioni casuali anche l'imbardata d'arrivo è casuale (Rayleigh con quella media).
  let yaw = rand ? Math.min(tp.yawMaxDeg, tp.yawStartDeg * Math.sqrt((-4 / Math.PI) * Math.log(1 - rand()))) : tp.yawStartDeg;
  /** uscita dall'ultimo corpo: imbardata e pollici percorsi in aria da allora */
  let air: { yaw: number; inches: number } | null = null;
  let sigma2 = 0;
  let current: { m: Medium; entry: Vec; vIn: number; t: number; sigmaIn: number; bone: boolean; rib: boolean; len: number; yawIn: number } | null = null;
  let lastBone = false;
  /** pollici di torace del Governatore percorsi: la costola si tocca una volta sola */
  let chestIn = 0;
  const passages: Passage[] = [];
  const path: PathPoint[] = start.pre.map((q) => ({ p: q, v: start.v }));
  let end = "esce dall'auto";
  let cone: BodyTrace["cone"] = null;
  const airAlpha = 7.0e-4;
  const carHits: CarHit[] = [];
  const g = start.glass;
  const seatBack = seatBackParts(g);
  let stopped = false;
  const close = (lodged: boolean) => {
    if (!current) return;
    const c = current;
    passages.push({
      occupant: c.m.part.occupant,
      part: c.m.part.part,
      schema: c.m.part.schema,
      entry: c.entry,
      exit: { ...p },
      lengthIn: c.len,
      tMs: (c.t - shot.tof) * 1000,
      vIn: c.vIn,
      vOut: lodged ? 0 : v,
      depositFtLb: energy(c.vIn, tp) - (lodged ? 0 : energy(v, tp)),
      yawOutDeg: yaw,
      yawInDeg: c.yawIn,
      sigmaInDeg: c.sigmaIn,
      bone: c.bone,
      rib: c.rib,
      lodged,
      fragmentRisk: c.bone && c.vIn > tp.vFrag,
    });
    if (!lodged && !cone && passages.length === 1) {
      cone = { from: { ...p }, dir: { ...dir }, sigmaDeg: Math.sqrt(sigma2), lengthFt: 0 };
    }
    current = null;
  };
  for (let travelled = 0; travelled < maxFt; travelled += step) {
    const m = mediumAt(p, parts, tp) ?? mediumAt(p, seatBack, tp);
    const samePiece = (a: Part, b: Part) => a === b || (a.occupant === "Sedile anteriore" && b.occupant === a.occupant && b.part === a.part);
    if (m && current && !samePiece(current.m.part, m.part)) close(false);
    if (m && !current) {
      if (v < vSkinAt(yaw, tp)) {
        end = `si arresta contro ${m.part.occupant} · ${m.part.part} (${Math.round(v)} ft/s, sotto la soglia della pelle)`;
        break;
      }
      current = { m, entry: { ...p }, vIn: v, t, sigmaIn: Math.sqrt(sigma2), bone: false, rib: false, len: 0, yawIn: yaw };
    }
    if (!m && current) close(false);
    if (m && current) {
      current.len += stepIn;
      if (m.bone) current.bone = true;
      if (m.bone && !lastBone && start.wristDeflect && m.part.part === "polso destro" && m.part.occupant.startsWith("Strapuntino destro")) {
        dir = deflectDir(dir, start.wristDeflect.leftDeg, start.wristDeflect.downDeg);
      }
      if (m.bone && !lastBone) {
        const b = boneHit(v, yaw, tp);
        v = b.v;
        sigma2 += b.sigmaDeg ** 2;
        if (rand) dir = rotateRandom(dir, b.sigmaDeg * RAD, rand);
      }
      if (hasRib(m.part)) {
        const before = chestIn;
        chestIn += stepIn;
        if (before < tp.ribAtIn && chestIn >= tp.ribAtIn) {
          const b = boneHit(v, yaw, tp);
          v = b.v;
          sigma2 += b.sigmaDeg ** 2;
          if (rand) dir = rotateRandom(dir, b.sigmaDeg * RAD, rand);
          yaw = yawAfterRib(yaw, tp, rand);
          current.rib = true;
        }
      }
      yaw = yawInTissue(yaw, stepIn, tp);
      air = { yaw, inches: 0 };
      const s2 = Math.sin((yaw * Math.PI) / 180) ** 2;
      const cd = cdAt(yaw, tp);
      v *= Math.exp(-alphaPerFt(m.bone ? tp.boneRho : tp.tissueRho, cd, tp) * step);
      v = Math.max(0, v - strengthDecel(yaw, m.bone, tp) / Math.max(v, 1) * step);
      const sStep = tp.sigmaTissueDeg * (1 + 3 * s2) * Math.sqrt(stepIn);
      sigma2 += sStep * sStep;
      if (rand) dir = rotateRandom(dir, (sStep * Math.PI) / 180, rand);
      if (v < tp.vStop) {
        close(true);
        end = `si ferma in ${m.part.occupant} · ${m.part.part}`;
        path.push({ p: { ...p }, v });
        break;
      }
    } else {
      if (air) {
        air.inches += stepIn;
        yaw = yawInAir(air.yaw, air.inches, tp);
      }
      const s2 = Math.sin((yaw * Math.PI) / 180) ** 2;
      v *= Math.exp(-airAlpha * (1 + 3 * s2) * step);
    }
    lastBone = !!m?.bone;
    const next = { s: p.s + dir.s * step, y: p.y + dir.y * step, z: p.z + dir.z * step };
    // Parabrezza, cornice cromata e specchietto (solo fuori dai corpi).
    if (!m) {
      const hit = (part: CarHit["part"], q: Vec, mark: Vec) => {
        carHits.push({ part, point: { ...q }, v, energyFtLb: energy(v, tp), toMarkIn: d3(q, mark) * 12, wouldPierce: v > tp.vGlass });
      };
      if (d3(next, g.mirror) < 0.18) {
        hit("specchietto", next, g.crack);
        end = "colpisce lo specchietto";
        stopped = true;
      } else if (chromeDist(next, g) < g.chromeR + 0.02) {
        hit("cornice cromata", next, g.dent);
        end = `colpisce la cornice cromata a ${Math.round(v)} ft/s`;
        stopped = true;
      } else {
        const gp = glassHit(p, next, g);
        if (gp) {
          hit("parabrezza", gp, g.crack);
          if (v <= tp.vGlass) {
            end = `si ferma sul parabrezza a ${Math.round(v)} ft/s, senza forarlo`;
            stopped = true;
          } else {
            v *= 0.85;
          }
        }
      }
    }
    if (stopped) {
      p = next;
      break;
    }
    p = next;
    t += step / Math.max(1, v);
    if (Math.round(travelled / step) % 5 === 0) path.push({ p: { ...p }, v });
    if (Math.abs(p.s - sImpact) > 18 || Math.abs(p.y) > 8 || p.z < -sImpact * 0.06 - 1) {
      end = p.z < -sImpact * 0.06 - 1 ? "finisce sul piano stradale o nella carrozzeria (non modellata)" : "esce dall'auto";
      break;
    }
  }
  if (current) close(false);
  if (cone) {
    const c = cone as NonNullable<BodyTrace["cone"]>;
    c.lengthFt = Math.max(1, Math.hypot(p.s - c.from.s, p.y - c.from.y, p.z - c.from.z));
  }
  path.push({ p: { ...p }, v });
  return { passages, path, end, cone, carHits };
}

/**
 * Segue il proiettile nel riferimento dell'auto (i corpi restano fermi al fotogramma d'impatto),
 * con il modello terminale. Il percorso è quello medio, senza deviazioni casuali.
 */
export function traceBodies(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS): BodyTrace {
  tp = bulletParams(shot, tp);
  const parts = allParts(shot.frame, env);
  const start = approach(shot, env, parts, tp);
  const f = fly(start, shot, parts, tp);
  const intended = INTENDED[shot.aim];
  const first = f.passages[0]?.occupant ?? null;
  return {
    id: shot.id,
    frame: shot.frame,
    passages: f.passages,
    intended,
    firstHit: first,
    firstIsIntended: shot.aim === "cordolo" ? first === null : first === intended,
    path: f.path,
    end: f.end,
    cone: f.cone,
    carHits: f.carHits,
    marks: f.cone ? { crack: checkMark(f.cone, start.glass.crack), dent: checkMark(f.cone, start.glass.dent) } : null,
  };
}

export interface Dispersion {
  runs: number;
  /** quota di deviazioni che toccano ciascun corpo · parte (esclusa la prima parte colpita) */
  reach: { key: string; share: number; meanVIn: number }[];
  /** quota in cui il proiettile si ferma dentro un corpo */
  lodgedShare: number;
  /** parabrezza / cornice / specchietto: quota di deviazioni che li toccano, velocità media, quota entro 3 in dal segno */
  car: { part: string; share: number; meanV: number; nearMarkShare: number }[];
}

/** Ripete il volo terminale con deviazioni casuali (passeggiata nel tessuto + salti nell'osso). */
export function dispersion(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS, runs = 150, seed = 22): Dispersion {
  tp = bulletParams(shot, tp);
  const parts = allParts(shot.frame, env);
  const start = approach(shot, env, parts, tp);
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const count = new Map<string, { n: number; v: number }>();
  let lodged = 0;
  const car = new Map<string, { n: number; v: number; near: number }>();
  for (let i = 0; i < runs; i++) {
    const f = fly(start, shot, parts, tp, rand);
    for (const h of f.carHits) {
      const c = car.get(h.part) ?? { n: 0, v: 0, near: 0 };
      c.n++;
      c.v += h.v;
      if (h.toMarkIn <= 3) c.near++;
      car.set(h.part, c);
    }
    const seen = new Set<string>();
    f.passages.forEach((p, k) => {
      if (k === 0) return;
      const key = `${p.occupant} · ${p.part}`;
      if (seen.has(key)) return;
      seen.add(key);
      const c = count.get(key) ?? { n: 0, v: 0 };
      c.n++;
      c.v += p.vIn;
      count.set(key, c);
    });
    if (f.passages.some((p) => p.lodged)) lodged++;
  }
  return {
    runs,
    reach: [...count.entries()].map(([key, c]) => ({ key, share: c.n / runs, meanVIn: c.v / c.n })).sort((x, y) => y.share - x.share),
    lodgedShare: lodged / runs,
    car: [...car.entries()].map(([part, c]) => ({ part, share: c.n / runs, meanV: c.v / c.n, nearMarkShare: c.near / runs })),
  };
}

// ------------------------------------------------------------------ frammenti

export type FragOutcome = "sul sedile anteriore" | "incrina il parabrezza" | "fora il parabrezza" | "segno lieve sul vetro" | "ammacca la cornice" | "tocca la cornice" | "specchietto" | "nel corpo" | "esce dall'auto" | "sul pianale" | "nella fiancata";

export interface FragmentPath {
  grains: number;
  outcome: FragOutcome;
  where: string;
  point: Vec;
  v: number;
  /** densità d'energia all'impatto finale, ft·lb/in² */
  ea: number;
  /** pollici dal segno documentato pertinente (parabrezza o cornice) */
  toMarkIn: number;
  path: Vec[];
  /** urti in ordine (cornice, specchietto, vetro), anche prima di fermarsi */
  events: ImpactEvent[];
}

export interface FragmentRun {
  origin: Vec;
  vAtBreak: number;
  fragments: FragmentPath[];
}

export interface FragmentStats {
  runs: number;
  /** il proiettile si rompe? (osso sopra vFrag) */
  breaks: boolean;
  vAtBreak: number;
  where: string;
  pCrack: number;
  pCrackNear: number;
  pPierce: number;
  pDent: number;
  pDentNear: number;
  /** incrinatura senza foro e ammaccatura nella stessa frammentazione */
  pEvidence: number;
  bodies: { key: string; share: number }[];
  /** un frammento ammacca la cornice e poi incrina il vetro (e vicino alla traccia) */
  pDentThenCrack: number;
  pDentThenCrackNear: number;
  /** un frammento rimbalza e finisce sul sedile anteriore */
  pBounceToSeat: number;
  /** entrambi i frammenti grandi finiscono sul sedile anteriore */
  pBigOnSeat: number;
  /** il grande più pesante a sinistra (lato autista) e il secondo a destra, come i reperti */
  pSidesMatch: number;
  /** rotture con una crepa entro nearIn dalla traccia, per ultimo urto prima della crepa ("diretto" = nessun urto) */
  nearVia: { via: string; share: number }[];
  /** dove i frammenti incrinano il vetro, nelle coordinate della deposizione (pollici dall'alto e da sinistra): media e dispersione */
  glassHits: { fromTop: number; fromLeft: number; sdTop: number; sdLeft: number; n: number } | null;
  /** masse simulate dei due frammenti grandi (media), grani */
  bigGrains: [number, number];
  representative: FragmentRun | null;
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

/** Avanza il proiettile intero dal primo ingresso fino al primo strato d'osso abbastanza veloce. */
function untilBreak(start: Start, parts: Part[], tp: TerminalParams): { p: Vec; dir: Vec; v: number; where: string } | null {
  let p = { ...start.p };
  const dir = start.dir;
  let v = start.v;
  let yaw = tp.yawStartDeg;
  let chestIn = 0;
  let passedSoft = false;
  for (let x = 0; x < 6; x += 0.02) {
    const m = mediumAt(p, parts, tp);
    if (m) {
      const exitOk = tp.fragAtExit < 0.5 || passedSoft;
      if (m.bone && v >= tp.vFrag && exitOk) return { p, dir, v, where: `${m.part.occupant} · ${m.part.part}${tp.fragAtExit >= 0.5 ? " (uscita)" : ""}` };
      if (!m.bone && m.part.part === "capo") passedSoft = true;
      if (hasRib(m.part)) {
        const before = chestIn;
        chestIn += 0.24;
        if (before < tp.ribAtIn && chestIn >= tp.ribAtIn) {
          v = boneHit(v, yaw, tp).v;
          yaw = yawAfterRib(yaw, tp);
        }
      }
      yaw = yawInTissue(yaw, 0.24, tp);
      v *= Math.exp(-alphaPerFt(m.bone ? tp.boneRho : tp.tissueRho, cdAt(yaw, tp), tp) * 0.02);
    }
    p = { s: p.s + dir.s * 0.02, y: p.y + dir.y * 0.02, z: p.z + dir.z * 0.02 };
  }
  return null;
}

function fragmentMasses(tp: TerminalParams, rand: () => number): number[] {
  const out = tp.grains * tp.fragRetained;
  const big = out * tp.fragBigShare;
  const a = 0.35 + 0.3 * rand();
  const masses = [big * a, big * (1 - a)];
  const nSmall = Math.max(0, Math.round(tp.fragCount) - 2);
  const w = Array.from({ length: nSmall }, () => Math.exp(rand() * 2.3));
  const sw = w.reduce((x, y) => x + y, 0) || 1;
  for (const x of w) masses.push(((out - big) * x) / sw);
  return masses;
}

export interface ImpactEvent {
  kind: "incrina il parabrezza" | "fora il parabrezza" | "segno lieve sul vetro" | "ammacca la cornice" | "tocca la cornice" | "specchietto" | "rimbalza nell'abitacolo";
  /** superficie dell'abitacolo, per i rimbalzi su bordi e montanti */
  surface?: string;
  point: Vec;
  v: number;
  ea: number;
  /** distanza dal segno pertinente (traccia nel vetro o ammaccatura), pollici */
  toMarkIn: number;
  /** angolo d'incidenza radente, gradi (0 = di striscio) */
  grazingDeg: number;
}

function flyFragment(
  p0: Vec,
  dir0: Vec,
  v0: number,
  grains: number,
  start: Start,
  parts: Part[],
  tp: TerminalParams,
  sImpact: number,
  skipPart: Part | null,
  rand: () => number,
): FragmentPath {
  const g = start.glass;
  const m = grains * GRAIN_KG;
  const vol = m / 11340;
  const dEq = Math.cbrt((6 * vol) / Math.PI);
  const A = (tp.fragShape * Math.PI * dEq * dEq) / 4;
  const ain2 = A * 1550;
  const alpha = (rho: number) => ((rho * tp.fragCd * A) / (2 * m)) * FT;
  const ea = (v: number) => (grains * v * v) / 450437 / ain2;
  let p = { ...p0 };
  let dir = { ...dir0 };
  let v = v0;
  let inside: Part | null = skipPart;
  let bounces = 0;
  const events: ImpactEvent[] = [];
  const path: Vec[] = [{ ...p }];
  const step = 0.02;
  const done = (outcome: FragOutcome, where: string, mark: Vec | null): FragmentPath => ({
    grains,
    outcome,
    where,
    point: { ...p },
    v,
    ea: ea(v),
    toMarkIn: mark ? d3(p, mark) * 12 : NaN,
    path: [...path, { ...p }],
    events,
  });
  /** Rimbalzo: uscita più radente (rapporto tp.ricochetRatio), velocità ridotta, piccola dispersione. */
  const bounce = (nrm: Vec, metal: boolean) => {
    const dn = dir.s * nrm.s + dir.y * nrm.y + dir.z * nrm.z;
    const grazing = (Math.asin(Math.min(1, Math.abs(dn))) * 180) / Math.PI;
    const t = { s: dir.s - nrm.s * dn, y: dir.y - nrm.y * dn, z: dir.z - nrm.z * dn };
    const out = { s: t.s + nrm.s * Math.abs(dn) * tp.ricochetRatio, y: t.y + nrm.y * Math.abs(dn) * tp.ricochetRatio, z: t.z + nrm.z * Math.abs(dn) * tp.ricochetRatio };
    const ol = Math.hypot(out.s, out.y, out.z) || 1;
    dir = rotateRandom({ s: out.s / ol, y: out.y / ol, z: out.z / ol }, (tp.ricochetScatterDeg * Math.PI) / 180, rand);
    const e = metal ? (grazing < tp.ricochetCritDeg ? 0.8 - 0.4 * (grazing / tp.ricochetCritDeg) : 0.3) : 0.25;
    v *= e;
    bounces++;
    p = { s: p.s + nrm.s * 0.03, y: p.y + nrm.y * 0.03, z: p.z + nrm.z * 0.03 };
    return grazing;
  };
  const canBounce = () => tp.ricochet >= 0.5 && bounces < 3 && v > 150;
  const grazingOf = (nrm: Vec) => (Math.asin(Math.min(1, Math.abs(dir.s * nrm.s + dir.y * nrm.y + dir.z * nrm.z))) * 180) / Math.PI;
  for (let x = 0; x < 30; x += step) {
    const med = mediumAt(p, parts, tp);
    if (med) {
      if (med.part !== inside && ea(v) < skinEAftlbIn2(tp)) return done("nel corpo", `${med.part.occupant} · ${med.part.part} (superficie)`, null);
      inside = med.part;
      v *= Math.exp(-alpha((med.bone ? tp.boneRho : tp.tissueRho) * 1000) * step);
      if (v < tp.vStop) return done("nel corpo", `${med.part.occupant} · ${med.part.part}`, null);
    } else {
      inside = null;
      v *= Math.exp(-alpha(1.2) * step);
      if (v < 60) return done("sul pianale", "perde velocità nell'abitacolo", null);
    }
    const next = { s: p.s + dir.s * step, y: p.y + dir.y * step, z: p.z + dir.z * step };
    if (!med) {
      const onSeat = g.seat.some((b) => next.s > b.s0 && next.s < b.s1 && next.y > b.y0 && next.y < b.y1 && next.z > b.z0 && next.z < b.z1);
      if (onSeat) {
        p = next;
        return done("sul sedile anteriore", p.y < g.cy ? "sedile anteriore, lato autista" : "sedile anteriore, lato destro", null);
      }
      const inward = { s: -g.n.s, y: 0, z: -g.n.z };
      if (d3(next, g.mirror) < 0.18) {
        p = next;
        events.push({ kind: "specchietto", point: { ...p }, v, ea: ea(v), toMarkIn: d3(p, g.crack) * 12, grazingDeg: grazingOf(inward) });
        if (!canBounce()) return done("specchietto", "specchietto", g.crack);
        bounce(inward, true);
        continue;
      }
      if (tp.cabinSurfaces >= 0.5) {
        const rail = g.rails.find((r) => segClosest(next, r.a, r.b).d < r.r + 0.02);
        if (rail) {
          p = next;
          const { q } = segClosest(p, rail.a, rail.b);
          const nl = Math.hypot(p.s - q.s, p.y - q.y, p.z - q.z) || 1;
          const nrm = { s: (p.s - q.s) / nl, y: (p.y - q.y) / nl, z: (p.z - q.z) / nl };
          events.push({ kind: "rimbalza nell'abitacolo", surface: rail.label, point: { ...p }, v, ea: ea(v), toMarkIn: d3(p, g.crack) * 12, grazingDeg: grazingOf(nrm) });
          if (!canBounce()) return done("nella fiancata", rail.label, null);
          bounce(nrm, true);
          continue;
        }
        const panel = g.panels.find((w) => (next.y - w.y) * w.side > 0 && (p.y - w.y) * w.side <= 0 && next.s > w.s0 && next.s < w.s1 && next.z > w.z0 && next.z < w.z1);
        if (panel) {
          p = next;
          return done("nella fiancata", panel.label, null);
        }
      }
      if (chromeDist(next, g) < g.chromeR + 0.02) {
        p = next;
        const ax = { s: g.top.s, z: g.top.z + g.chromeR };
        const nl = Math.hypot(p.s - ax.s, p.z - ax.z) || 1;
        const nrm = { s: (p.s - ax.s) / nl, y: 0, z: (p.z - ax.z) / nl };
        const kind = ea(v) >= tp.chromeDentEA ? "ammacca la cornice" : "tocca la cornice";
        events.push({ kind, point: { ...p }, v, ea: ea(v), toMarkIn: d3(p, g.dent) * 12, grazingDeg: grazingOf(nrm) });
        if (!canBounce()) return done(kind, "cornice cromata", g.dent);
        bounce(nrm, true);
        continue;
      }
      const gp = glassHit(p, next, g);
      if (gp) {
        p = gp;
        const e = ea(v);
        const kind = e >= tp.glassPierceEA ? "fora il parabrezza" : e >= tp.glassCrackEA ? "incrina il parabrezza" : "segno lieve sul vetro";
        events.push({ kind, point: { ...p }, v, ea: e, toMarkIn: d3(p, g.crack) * 12, grazingDeg: grazingOf(inward) });
        if (kind === "fora il parabrezza" || !canBounce()) return done(kind, "parabrezza", g.crack);
        bounce(inward, false);
        continue;
      }
    }
    p = next;
    if (Math.round(x / step) % 4 === 0) path.push({ ...p });
    if (Math.abs(p.s - sImpact) > 18 || Math.abs(p.y - g.cy) > 8) return done("esce dall'auto", "fuori dall'abitacolo", null);
    if (p.z < -sImpact * ANCHORS.tanGrade + 1.6) return done("sul pianale", "pianale o sedili", null);
  }
  return done("esce dall'auto", "fuori dall'abitacolo", null);
}

function fragmentOnce(start: Start, brk: { p: Vec; dir: Vec; v: number }, parts: Part[], tp: TerminalParams, sImpact: number, rand: () => number): FragmentRun {
  const masses = fragmentMasses(tp, rand);
  const breakPart = mediumAt(brk.p, parts, tp)?.part ?? null;
  // Nel capo del Presidente la rosa segue (in parte) il percorso anatomico ingresso → uscita.
  const axis =
    breakPart && breakPart.part === "capo" && breakPart.occupant.includes("JFK")
      ? sprayAxis(brk.dir, { yawDeg: tp.headYawDeg, pitchDeg: tp.headPitchDeg, rollDeg: tp.headRollDeg }, tp.sprayWeight, anatomyFor(tp.entryHigh))
      : brk.dir;
  const fragments = masses.map((grains, i) => {
    const big = i < 2;
    const sigma = ((big ? tp.fragSpreadDeg / 2 : tp.fragSpreadDeg) * Math.PI) / 180;
    const dir = rotateRandom(axis, sigma, rand);
    const v0 = brk.v * tp.fragSpeedFactor * (big ? 0.95 + 0.05 * rand() : 0.75 + 0.25 * rand());
    return flyFragment(brk.p, dir, v0, grains, start, parts, tp, sImpact, breakPart, rand);
  });
  return { origin: brk.p, vAtBreak: brk.v, fragments };
}

export interface ShedStats {
  runs: number;
  /** rotture con almeno una particella che incrina il vetro entro nearIn dalla traccia */
  pNear: number;
  pCrack: number;
  pPierce: number;
  /** punto medio delle crepe sul vetro: dal bordo superiore e dal bordo sinistro, pollici */
  glassMean: { fromTop: number; fromLeft: number; n: number } | null;
}

/**
 * Particelle staccate da un proiettile in un punto qualunque del suo percorso (per esempio sull'osso):
 * count particelle di massa fra grains[0] e grains[1], disperse di spreadDeg attorno alla direzione del
 * proiettile, con 70–100% della sua velocità. Volo, rimbalzi e reperti come per i frammenti del colpo al capo.
 */
export function shedFragments(
  shot: ShotResult,
  env: Environment,
  tp: TerminalParams,
  src: { p: Vec; dir: Vec; v: number },
  opts: { runs?: number; count?: number; grains?: [number, number]; spreadDeg?: number; seed?: number; nearIn?: number } = {},
): ShedStats {
  tp = bulletParams(shot, tp);
  const { runs = 1000, count = 4, grains = [0.2, 0.8], spreadDeg = 20, seed = 77, nearIn = 6 } = opts;
  const parts = allParts(shot.frame, env);
  const start = approach(shot, env, parts, tp);
  const g = start.glass;
  const sImpact = station(shot.frame);
  const skip = mediumAt(src.p, parts, tp)?.part ?? null;
  const rand = rng(seed);
  let near = 0, crack = 0, pierce = 0;
  const hits: [number, number][] = [];
  for (let i = 0; i < runs; i++) {
    let n = false, c = false, pc = false;
    for (let k = 0; k < count; k++) {
      const gr = grains[0] + (grains[1] - grains[0]) * rand();
      const dir = rotateRandom(src.dir, (spreadDeg * Math.PI) / 180, rand);
      const f = flyFragment(src.p, dir, src.v * (0.7 + 0.3 * rand()), gr, start, parts, tp, sImpact, skip, rand);
      for (const e of f.events) {
        if (e.kind === "fora il parabrezza") pc = true;
        if (e.kind !== "incrina il parabrezza") continue;
        c = true;
        if (e.toMarkIn <= nearIn) n = true;
        hits.push([((g.top.s - e.point.s) * g.u.s + (g.top.z - e.point.z) * g.u.z) * 12, (e.point.y - g.cy + g.halfW) * 12]);
      }
    }
    if (n) near++;
    if (c) crack++;
    if (pc) pierce++;
  }
  return {
    runs,
    pNear: near / runs,
    pCrack: crack / runs,
    pPierce: pierce / runs,
    glassMean: hits.length ? { fromTop: hits.reduce((a, h) => a + h[0], 0) / hits.length, fromLeft: hits.reduce((a, h) => a + h[1], 0) / hits.length, n: hits.length } : null,
  };
}

/**
 * Primo ostacolo lungo un segmento nel sistema dell'auto al fotogramma: un corpo (escluso l'occupante indicato),
 * il parabrezza o la cornice cromata. Serve per le linee di tiro ipotetiche (per esempio un colpo da davanti).
 */
export function firstObstacleInCar(frame: number, env: Environment, a: Vec, b: Vec, skipOccupant: string, tp: TerminalParams = TERMINAL_DEFAULTS): { what: string; at: Vec } | null {
  const parts = allParts(frame, env);
  const g = carGlass(frame, env, tp);
  const d = { s: b.s - a.s, y: b.y - a.y, z: b.z - a.z };
  const L = Math.hypot(d.s, d.y, d.z) || 1;
  let prev = { ...a };
  for (let x = 0.02; x <= L; x += 0.02) {
    const p = { s: a.s + (d.s * x) / L, y: a.y + (d.y * x) / L, z: a.z + (d.z * x) / L };
    const m = mediumAt(p, parts, tp);
    if (m && !m.part.occupant.startsWith(skipOccupant)) return { what: `${m.part.occupant} · ${m.part.part}`, at: p };
    if (glassHit(prev, p, g)) return { what: "parabrezza", at: p };
    if (chromeDist(p, g) < g.chromeR) return { what: "cornice cromata", at: p };
    prev = p;
  }
  return null;
}

/** Punto di rottura, asse della rosa e volumi dei corpi per un colpo: base comune delle analisi sui frammenti. */
export function fragmentOrigin(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS) {
  tp = bulletParams(shot, tp);
  const parts = allParts(shot.frame, env);
  const start = approach(shot, env, parts, tp);
  const brk = untilBreak(start, parts, tp);
  if (!brk) return null;
  const breakPart = mediumAt(brk.p, parts, tp)?.part ?? null;
  const axis =
    breakPart && breakPart.part === "capo" && breakPart.occupant.includes("JFK")
      ? sprayAxis(brk.dir, { yawDeg: tp.headYawDeg, pitchDeg: tp.headPitchDeg, rollDeg: tp.headRollDeg }, tp.sprayWeight, anatomyFor(tp.entryHigh))
      : brk.dir;
  /** il frammento è dentro un corpo diverso da quello della rottura? */
  const blockedAt = (q: Vec): string | null => {
    const m = mediumAt(q, parts, tp);
    return m && m.part !== breakPart ? `${m.part.occupant} · ${m.part.part}` : null;
  };
  /** densità d'energia d'impatto di un frammento, ft·lb/in² (come nel volo) */
  const energyDensity = (grains: number, v: number) => {
    const m = grains * GRAIN_KG;
    const dEq = Math.cbrt((6 * (m / 11340)) / Math.PI);
    const ain2 = ((tp.fragShape * Math.PI * dEq * dEq) / 4) * 1550;
    return (grains * v * v) / 450437 / ain2;
  };
  return { parts, glass: start.glass, p: brk.p, dir: brk.dir, v: brk.v, where: brk.where, axis, blockedAt, energyDensity };
}

/** Frammentazione Monte Carlo di un colpo: probabilità di riprodurre i reperti del parabrezza e della cornice. */
export function fragmentStats(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS, runs = 60, seed = 313, nearIn = 3): FragmentStats {
  tp = bulletParams(shot, tp);
  const parts = allParts(shot.frame, env);
  const start = approach(shot, env, parts, tp);
  const empty: FragmentStats = { runs: 0, breaks: false, vAtBreak: 0, where: "", pCrack: 0, pCrackNear: 0, pPierce: 0, pDent: 0, pDentNear: 0, pEvidence: 0, pDentThenCrack: 0, pDentThenCrackNear: 0, pBounceToSeat: 0, bodies: [], pBigOnSeat: 0, pSidesMatch: 0, nearVia: [], glassHits: null, bigGrains: [0, 0], representative: null };
  const brk = untilBreak(start, parts, tp);
  if (!brk) return empty;
  const sImpact = station(shot.frame);
  const rand = rng(seed);
  let crack = 0, crackNear = 0, pierce = 0, dent = 0, dentNear = 0, evidence = 0, bigSeat = 0, sides = 0;
  let dentThenCrack = 0, dentThenCrackNear = 0, bounceSeat = 0;
  let g1 = 0, g2 = 0;
  const hitsTL: [number, number][] = [];
  const gl = start.glass;
  const bodies = new Map<string, number>();
  const nearVia = new Map<string, number>();
  let representative: FragmentRun | null = null;
  for (let i = 0; i < runs; i++) {
    const run = fragmentOnce(start, brk, parts, tp, sImpact, rand);
    if (i === 0) representative = run;
    const f = run.fragments;
    const [b1, b2] = [f[0]!, f[1]!].sort((x, y) => y.grains - x.grains) as [FragmentPath, FragmentPath];
    g1 += b1.grains;
    g2 += b2.grains;
    if (b1.outcome === "sul sedile anteriore" && b2.outcome === "sul sedile anteriore") {
      bigSeat++;
      if (b1.point.y < gl.cy && b2.point.y > gl.cy) sides++;
    }
    const ev = f.flatMap((x) => x.events);
    const c = ev.some((e) => e.kind === "incrina il parabrezza");
    const pc = ev.some((e) => e.kind === "fora il parabrezza");
    const d = ev.some((e) => e.kind === "ammacca la cornice");
    for (const e of ev) {
      if (e.kind !== "incrina il parabrezza") continue;
      const fromLeft = (e.point.y - gl.cy + gl.halfW) * 12;
      const fromTop = ((gl.top.s - e.point.s) * gl.u.s + (gl.top.z - e.point.z) * gl.u.z) * 12;
      hitsTL.push([fromTop, fromLeft]);
    }
    if (c) crack++;
    if (ev.some((e) => e.kind === "incrina il parabrezza" && e.toMarkIn <= nearIn)) crackNear++;
    const vias = new Set<string>();
    for (const x of f) {
      const i = x.events.findIndex((e) => e.kind === "incrina il parabrezza" && e.toMarkIn <= nearIn);
      if (i < 0) continue;
      const prev = x.events[i - 1];
      vias.add(
        !prev ? "diretto" : prev.kind === "rimbalza nell'abitacolo" ? prev.surface ?? "abitacolo" : prev.kind === "specchietto" ? "specchietto" : prev.kind.includes("cornice") ? "cornice cromata" : "vetro",
      );
    }
    for (const k of vias) nearVia.set(k, (nearVia.get(k) ?? 0) + 1);
    if (pc) pierce++;
    if (d) dent++;
    if (ev.some((e) => e.kind === "ammacca la cornice" && e.toMarkIn <= nearIn)) dentNear++;
    if (c && d && !pc) evidence++;
    // Un solo frammento: prima ammacca la cornice, poi incrina il vetro.
    const chain = f.filter((x) => {
      const i = x.events.findIndex((e) => e.kind === "ammacca la cornice");
      return i >= 0 && x.events.slice(i + 1).some((e) => e.kind === "incrina il parabrezza");
    });
    if (chain.length) dentThenCrack++;
    if (chain.some((x) => x.events.some((e) => e.kind === "incrina il parabrezza" && e.toMarkIn <= nearIn))) dentThenCrackNear++;
    if (f.some((x) => x.events.length > 0 && x.outcome === "sul sedile anteriore")) bounceSeat++;
    const seen = new Set<string>();
    for (const x of f) if (x.outcome === "nel corpo") seen.add(x.where.replace(" (superficie)", ""));
    for (const k of seen) bodies.set(k, (bodies.get(k) ?? 0) + 1);
  }
  return {
    runs,
    breaks: true,
    vAtBreak: brk.v,
    where: brk.where,
    pCrack: crack / runs,
    pCrackNear: crackNear / runs,
    pPierce: pierce / runs,
    pDent: dent / runs,
    pDentNear: dentNear / runs,
    pEvidence: evidence / runs,
    pDentThenCrack: dentThenCrack / runs,
    pDentThenCrackNear: dentThenCrackNear / runs,
    pBounceToSeat: bounceSeat / runs,
    bodies: [...bodies.entries()].map(([key, n]) => ({ key, share: n / runs })).sort((a, b) => b.share - a.share),
    glassHits: hitsTL.length
      ? (() => {
          const mt = hitsTL.reduce((a, h) => a + h[0], 0) / hitsTL.length;
          const ml = hitsTL.reduce((a, h) => a + h[1], 0) / hitsTL.length;
          const sd = (k: 0 | 1, m: number) => Math.sqrt(hitsTL.reduce((a, h) => a + (h[k] - m) ** 2, 0) / hitsTL.length);
          return { fromTop: mt, fromLeft: ml, sdTop: sd(0, mt), sdLeft: sd(1, ml), n: hitsTL.length };
        })()
      : null,
    pBigOnSeat: bigSeat / runs,
    pSidesMatch: sides / runs,
    nearVia: [...nearVia.entries()].map(([via, k]) => ({ via, share: k / runs })).sort((a, b) => b.share - a.share),
    bigGrains: [g1 / runs, g2 / runs],
    representative,
  };
}

// ------------------------------------------------------------------ ferite del Governatore

export interface ConnallySequence {
  /** imbardata all'ingresso nel dorso, gradi (forma del foro della giacca: ~20°, stima) */
  chestYawInDeg: number;
  /** perdita di velocità nel torace, ft/s (prove: ~400 con proiettile intatto, di più se imbarda) */
  chestLoss: number;
  chestVOut: number;
  wrist: { vIn: number; vOut: number } | null;
  /** coscia colpita dopo il torace */
  thigh: { left: boolean; vIn: number; depthIn: number; lodged: boolean; aboveKneeIn: number } | null;
}

/** Torace, polso e coscia del Governatore lungo il percorso medio. */
export function connallySequence(trace: BodyTrace, frame: number, env: Environment): ConnallySequence | null {
  const ps = trace.passages;
  const own = (p: Passage) => p.occupant.startsWith("Strapuntino destro");
  const i0 = ps.findIndex((p) => own(p) && (p.part === "torace" || p.part === "torace alto"));
  if (i0 < 0) return null;
  let i1 = i0;
  while (i1 + 1 < ps.length && own(ps[i1 + 1]!) && (ps[i1 + 1]!.part === "torace" || ps[i1 + 1]!.part === "torace alto")) i1++;
  const after = ps.slice(i1 + 1).filter(own);
  const w = after.find((p) => p.part === "polso destro");
  const th = after.find((p) => p.part.includes("coscia"));
  let thigh: ConnallySequence["thigh"] = null;
  if (th) {
    // distanza dell'ingresso dal ginocchio lungo l'asse della coscia
    const part = allParts(frame, env).find((x) => x.occupant === th.occupant && x.part === th.part);
    let above = NaN;
    if (part && part.shape.kind === "capsula") {
      const a = part.shape.a;
      const b = part.shape.b;
      const ab = { s: b.s - a.s, y: b.y - a.y, z: b.z - a.z };
      const L = Math.hypot(ab.s, ab.y, ab.z) || 1;
      const t = ((th.entry.s - a.s) * ab.s + (th.entry.y - a.y) * ab.y + (th.entry.z - a.z) * ab.z) / L;
      above = (L - t) * 12;
    }
    thigh = { left: th.part === "coscia sinistra", vIn: th.vIn, depthIn: th.lengthIn, lodged: th.lodged, aboveKneeIn: above };
  }
  return {
    chestYawInDeg: ps[i0]!.yawInDeg,
    chestLoss: ps[i0]!.vIn - ps[i1]!.vOut,
    chestVOut: ps[i1]!.vOut,
    wrist: w ? { vIn: w.vIn, vOut: w.lodged ? 0 : w.vOut } : null,
    thigh,
  };
}

/**
 * Il polso non ha una posizione documentata: lo si colloca sul tragitto dopo l'uscita dal torace, nel primo
 * punto raggiungibile dalla spalla destra (≤ 2 ft) e sopra le cosce. Restituisce l'ambiente con quel polso.
 */
export interface LegPosture {
  /** rotazione delle gambe verso destra e salita delle ginocchia, gradi */
  yawDeg: number;
  riseDeg: number;
  /** deviazione sull'osso del polso: verso sinistra e verso il basso, gradi */
  leftDeg: number;
  downDeg: number;
  /** dispersione del modello sull'osso del polso per quell'imbardata, gradi (1σ) */
  sigmaDeg: number;
  /** ingresso nella coscia sinistra sopra il ginocchio, pollici (documentato: 5–6) */
  aboveKneeIn: number;
  /** spazio fra ginocchio e schienale anteriore, pollici (negativo = il ginocchio preme sull'imbottitura) */
  kneeClearIn: number;
  ok: boolean;
}

/**
 * Postura delle gambe del Governatore e deviazione sull'osso del polso, dedotte dal tragitto: la combinazione più
 * vicina a «gambe in avanti e orizzontali, nessuna deviazione» per cui il proiettile entra prima nella coscia sinistra,
 * 5–6 in sopra il ginocchio (Rapporto Warren cap. III). Rotazione delle gambe verso destra 0–40°, ginocchia da −5° a
 * +35°, deviazione sull'osso pesata con la dispersione del modello per quell'imbardata. Le cosce ruotano insieme.
 */
export function deduceLegs(shot: ShotResult, env: Environment, from: Vec, dir: Vec, sigmaDeg: number): LegPosture | null {
  const anchor = anteriorePoint(shot.frame, env);
  let d = anchor;
  if (shot.frame >= (env.slumpFrame ?? 9999)) d = add(d, -0.1, -(env.slumpLeft ?? 0), -(env.slumpDown ?? 0) * 0.5);
  const shift = -(env.connallyWoundRightIn ?? 7.25) / 12;
  const hipL = add(d, 0.6, -0.3 + shift, -1.55);
  const hipR = add(d, 0.6, 0.3 + shift, -1.55);
  const r = 0.27;
  const g = carGlass(shot.frame, env);
  const backS = g.seat[1]?.s0 ?? Infinity;
  let best: (LegPosture & { cost: number }) | null = null;
  for (let yaw = 0; yaw <= 40; yaw += 2) {
    for (let rise = -4; rise <= 34; rise += 2) {
      const e = { ...env, connallyLegYawDeg: yaw, connallyKneeRiseDeg: rise };
      const kL = thighKnee(hipL, e);
      const kR = thighKnee(hipR, e);
      const legCost = (yaw / 15) ** 2 + (rise / 15) ** 2;
      if (best && legCost >= best.cost) continue;
      for (let dl = -30; dl <= 30; dl += 1) {
        for (let dd = -30; dd <= 30; dd += 1) {
          const cost = legCost + (dl * dl + dd * dd) / (sigmaDeg * sigmaDeg);
          if (best && cost >= best.cost) continue;
          const dir2 = deflectDir(dir, dl, dd);
          const cl = raySegClosest(from, dir2, 3, hipL, kL);
          if (cl.dist > r * 0.9) continue;
          const cr = raySegClosest(from, dir2, 3, hipR, kR);
          if (cr.dist <= r && cr.tRay < cl.tRay) continue;
          const aboveKneeIn = (1 - cl.tSeg) * THIGH.lengthFt * 12;
          if (aboveKneeIn < 4.5 || aboveKneeIn > 6.5) continue;
          const kneeClearIn = (backS - Math.max(kL.s, kR.s) - r) * 12;
          best = { yawDeg: yaw, riseDeg: rise, leftDeg: dl, downDeg: dd, aboveKneeIn, kneeClearIn, sigmaDeg, ok: yaw <= 30 && rise <= 25 && Math.hypot(dl, dd) <= 2 * sigmaDeg, cost };
        }
      }
    }
  }
  if (!best) return null;
  const { cost: _c, ...leg } = best;
  return leg;
}

export function deduceWrist(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS): { env: Environment; reachFt: number; ok: boolean; legs: LegPosture | null } {
  tp = bulletParams(shot, tp);
  const away = { ...env, connallyWrist: { s: 40, y: 0, z: 0 } };
  const tr = traceBodies(shot, away, tp);
  const ps = tr.passages;
  const own = (p: Passage) => p.occupant.startsWith("Strapuntino destro");
  const i0 = ps.findIndex((p) => own(p) && (p.part === "torace" || p.part === "torace alto"));
  if (i0 < 0) return { env, reachFt: NaN, ok: false, legs: null };
  let i1 = i0;
  while (i1 + 1 < ps.length && own(ps[i1 + 1]!) && (ps[i1 + 1]!.part === "torace" || ps[i1 + 1]!.part === "torace alto")) i1++;
  const en = ps[i0]!.entry;
  const ex = ps[i1]!.exit;
  const dl = Math.hypot(ex.s - en.s, ex.y - en.y, ex.z - en.z) || 1;
  const dir = { s: (ex.s - en.s) / dl, y: (ex.y - en.y) / dl, z: (ex.z - en.z) / dl };
  const anchor = anteriorePoint(shot.frame, env);
  const fr = connallyFrame(shot.frame, env);
  const shoulder = fr.apply(add(anchor, 0.4, 0.55, 0.15));
  const lapTop = anchor.z - 1.55 + 0.27 + 0.1;
  let best: { q: Vec; reach: number } | null = null;
  for (let t = 0.2; t <= 4; t += 0.05) {
    const q = { s: ex.s + dir.s * t, y: ex.y + dir.y * t, z: ex.z + dir.z * t };
    const reach = Math.hypot(q.s - shoulder.s, q.y - shoulder.y, q.z - shoulder.z);
    if (q.z < lapTop) break;
    if (!best || reach < best.reach) best = { q, reach };
    if (reach <= 2.0) {
      best = { q, reach };
      break;
    }
  }
  if (!best) return { env, reachFt: NaN, ok: false, legs: null };
  const withWrist = { ...env, connallyWrist: { s: best.q.s - anchor.s, y: best.q.y - anchor.y, z: best.q.z - anchor.z } };
  // Gambe: dedotte solo se l'utente non le ha fissate.
  const yawAtWrist = ps[i1]!.yawOutDeg;
  const sigmaWrist = tp.sigmaBoneDeg * (1 + tp.boneYawDeflectGain * Math.sin((yawAtWrist * Math.PI) / 180) ** 2);
  const legs = env.connallyLegYawDeg == null && env.connallyKneeRiseDeg == null ? deduceLegs(shot, withWrist, best.q, dir, sigmaWrist) : null;
  return {
    env: legs ? { ...withWrist, connallyLegYawDeg: legs.yawDeg, connallyKneeRiseDeg: legs.riseDeg, connallyWristDeflect: { leftDeg: legs.leftDeg, downDeg: legs.downDeg } } : withWrist,
    reachFt: best.reach,
    ok: best.reach <= 2.0,
    legs,
  };
}

export interface ConnallyCheck {
  /** declinazione del tragitto nel torace rispetto al corpo, gradi (documentato ~25° da seduto eretto) */
  declBodyDeg: number;
  /** ingresso a destra della linea mediana, pollici (giacca: 7 ¼) */
  entryRightIn: number;
  /** uscita a destra della linea mediana, pollici (sotto il capezzolo destro: ~3–4, schema anatomico) */
  exitRightIn: number;
  wrist: boolean;
  thigh: boolean;
}

export function connallyCheck(trace: BodyTrace, frame: number, env: Environment): ConnallyCheck | null {
  // Tratti consecutivi nel torace (le due metà, il torace alto) = un solo attraversamento.
  const ps = trace.passages;
  const i0 = ps.findIndex((p) => p.occupant.startsWith("Strapuntino destro") && (p.part === "torace" || p.part === "torace alto"));
  if (i0 < 0) return null;
  let i1 = i0;
  while (i1 + 1 < ps.length && ps[i1 + 1]!.occupant === ps[i0]!.occupant && (ps[i1 + 1]!.part === "torace" || ps[i1 + 1]!.part === "torace alto")) i1++;
  const chest = { entry: ps[i0]!.entry, exit: ps[i1]!.exit };
  const fr = connallyFrame(frame, env);
  const d = { s: chest.exit.s - chest.entry.s, y: chest.exit.y - chest.entry.y, z: chest.exit.z - chest.entry.z };
  const L = Math.hypot(d.s, d.y, d.z) || 1;
  const dot = (a: Vec, b: Vec) => a.s * b.s + a.y * b.y + a.z * b.z;
  const rel = (p: Vec) => ({ s: p.s - fr.mid.s, y: p.y - fr.mid.y, z: p.z - fr.mid.z });
  const own = trace.passages.filter((p) => p.occupant.startsWith("Strapuntino destro"));
  return {
    declBodyDeg: (Math.asin(Math.max(-1, Math.min(1, -dot(d, fr.U) / L))) * 180) / Math.PI,
    entryRightIn: dot(rel(chest.entry), fr.R) * 12,
    exitRightIn: dot(rel(chest.exit), fr.R) * 12,
    wrist: own.some((p) => p.part === "polso destro"),
    thigh: own.some((p) => p.part === "cosce"),
  };
}

export interface ThighRequirement {
  /** deviazione necessaria all'uscita dal polso per arrivare alla ferita della coscia, gradi */
  deflectionDeg: number;
  /** distanza dal polso al punto della coscia, ft */
  distFt: number;
  /** velocità con cui il proiettile arriverebbe alla coscia (dopo il polso, perdite in aria), ft/s */
  vArrive: number;
  /** probabilità di una deviazione almeno così grande con la deviazione per strato d'osso (Rayleigh) */
  pDeflect: number;
}

/** Cosa servirebbe per arrivare alla ferita della coscia sinistra (5,5 in sopra il ginocchio) dal polso. */
export function thighRequirement(trace: BodyTrace, frame: number, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS): ThighRequirement | null {
  const wp = trace.passages.find((p) => p.occupant.startsWith("Strapuntino destro") && p.part === "polso destro");
  if (!wp) return null;
  const thigh = allParts(frame, env).find((x) => x.occupant.startsWith("Strapuntino destro") && x.part === "coscia sinistra");
  if (!thigh || thigh.shape.kind !== "capsula") return null;
  const { a, b, r } = thigh.shape;
  const ab = { s: b.s - a.s, y: b.y - a.y, z: b.z - a.z };
  const L = Math.hypot(ab.s, ab.y, ab.z) || 1;
  const k = (L - 5.5 / 12) / L;
  const target = { s: a.s + ab.s * k, y: a.y + ab.y * k, z: a.z + ab.z * k + r };
  const ex = wp.exit;
  const en = wp.entry;
  const dl = Math.hypot(ex.s - en.s, ex.y - en.y, ex.z - en.z) || 1;
  const dir = { s: (ex.s - en.s) / dl, y: (ex.y - en.y) / dl, z: (ex.z - en.z) / dl };
  const tv = { s: target.s - ex.s, y: target.y - ex.y, z: target.z - ex.z };
  const dist = Math.hypot(tv.s, tv.y, tv.z) || 1;
  const cos = (dir.s * tv.s + dir.y * tv.y + dir.z * tv.z) / dist;
  const defl = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  const vArrive = wp.vOut * Math.exp(-7e-4 * 4 * dist);
  return { deflectionDeg: defl, distFt: dist, vArrive, pDeflect: Math.exp(-(defl * defl) / (2 * tp.sigmaBoneDeg * tp.sigmaBoneDeg)) };
}

export interface ThighWindow {
  orientation: string;
  /** sotto questa velocità non perfora la pelle (nessuna puntura), ft/s */
  vSkin: number;
  /** sopra questa velocità non si ferma entro 1,5 in, ft/s */
  vStop15: number;
  open: boolean;
}

export interface ThighLever {
  label: string;
  needs: string;
  now: string;
  cost: string;
}

export interface ThighBudget {
  windows: ThighWindow[];
  /** velocità all'ingresso nella coscia sinistra nel percorso medio, ft/s (NaN se non la raggiunge) */
  vThigh: number;
  vChestIn: number;
  vChestOut: number;
  vWristIn: number;
  vWristOut: number;
  /** finestra più larga: velocità d'ingresso massima compatibile con la ferita, ft/s */
  vTarget: number;
  levers: ThighLever[];
}

/**
 * Bilancio della velocità sulla coscia del Governatore: la finestra di velocità compatibile con la ferita
 * (perfora la pelle ma si ferma entro 1,5 in) per ogni orientamento, la velocità del modello, e che cosa
 * servirebbe per entrare nella finestra (più energia persa nel polso o nel torace, tessuto più resistente).
 */
export function thighBudget(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS): ThighBudget | null {
  tp = bulletParams(shot, tp);
  const tr = traceBodies(shot, env, tp);
  const own = (p: Passage) => p.occupant.startsWith("Strapuntino destro");
  const chest = tr.passages.filter((p) => own(p) && (p.part === "torace" || p.part === "torace alto"));
  const wrist = tr.passages.find((p) => own(p) && p.part === "polso destro");
  const thigh = tr.passages.find((p) => own(p) && p.part === "coscia sinistra");
  if (!chest.length || !wrist) return null;
  const windows: ThighWindow[] = [
    { orientation: "di punta", yaw: 0 },
    { orientation: "di traverso", yaw: 90 },
    { orientation: "di base", yaw: 180 },
  ].map(({ orientation, yaw }) => {
    const vSkin = vSkinAt(yaw, tp);
    const vStop15 = vForDepth(1.5, yaw, tp);
    return { orientation, vSkin, vStop15, open: vStop15 > vSkin };
  });
  const vTarget = Math.max(...windows.filter((w) => w.open).map((w) => w.vStop15), 0);
  const vChestIn = chest[0]!.vIn;
  const vChestOut = chest[chest.length - 1]!.vOut;
  const vThigh = thigh ? thigh.vIn : NaN;
  const keepW = (wrist.vOut / wrist.vIn) ** 2;
  const lossW = 1 - (vTarget / wrist.vIn) ** 2;
  // tessuto: resistenza che ferma entro 1,5 in il proiettile alla velocità del modello, nell'orientamento più favorevole
  let mpa = NaN;
  if (Number.isFinite(vThigh) && vTarget > 0) {
    let lo = tp.tissueStrengthMPa, hi = 400;
    const best = windows.filter((w) => w.open).sort((a, b) => b.vStop15 - a.vStop15)[0]!;
    const yaw = best.orientation === "di base" ? 180 : best.orientation === "di traverso" ? 90 : 0;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (stopDepthIn(vThigh, yaw, { ...tp, tissueStrengthMPa: mid }) <= 1.5) hi = mid;
      else lo = mid;
    }
    mpa = hi;
  }
  const f0 = (x: number) => x.toFixed(0);
  const pct = (x: number) => `${(100 * x).toFixed(0)}%`;
  const levers: ThighLever[] = vTarget > 0
    ? [
        {
          label: "Più energia persa nel polso",
          needs: `${pct(lossW)} dell'energia con cui entra (esce a ≤ ${f0(vTarget)} ft/s)`,
          now: `${pct(1 - keepW)} (da ${f0(wrist.vIn)} a ${f0(wrist.vOut)} ft/s)`,
          cost: "un assorbimento così alto deforma molto il proiettile; quello della barella pesa 158,6 grani su 160–161 ed era meno appiattito di quello delle prove",
        },
        {
          label: "Più velocità persa nel torace",
          needs: `uscita dal torace a ~${f0(vTarget / Math.sqrt(keepW))} ft/s: perdita di ${f0(vChestIn - vTarget / Math.sqrt(keepW))} ft/s`,
          now: `${f0(vChestIn - vChestOut)} ft/s (da ${f0(vChestIn)} a ${f0(vChestOut)})`,
          cost: "le prove dell'esercito danno ~400 ft/s con proiettile intatto, «di più» se imbarda: non ~4 volte tanto",
        },
        {
          label: "Tessuto della coscia più resistente",
          needs: Number.isFinite(mpa) ? `resistenza di ~${mpa.toFixed(0)} MPa invece di ${tp.tissueStrengthMPa}` : "—",
          now: `${tp.tissueStrengthMPa} MPa (stima del modello per il tessuto molle)`,
          cost: "valori di quell'ordine sono da osso o da materiali rigidi, non da pelle e muscolo",
        },
      ]
    : [];
  return { windows, vThigh, vChestIn, vChestOut, vWristIn: wrist.vIn, vWristOut: wrist.vOut, vTarget, levers };
}

export interface ThighStats {
  runs: number;
  /** il proiettile attraversa il polso */
  pWrist: number;
  /** coscia sinistra colpita nella zona documentata (2,5–8,5 in sopra il ginocchio) */
  pThighZone: number;
  /** ...e si ferma entro 1,5 in: «bassa velocità, fermato dopo la pelle» */
  pSlow: number;
  /** quota di ingressi nella coscia di base (imbardata > 135°) */
  pBaseFirst: number;
  /** ...oppure la sfiora (tratto ≤ 1 in): «ferita tangente» */
  pTangent: number;
  /** velocità media all'ingresso nella coscia sinistra, quando la colpisce */
  meanVThigh: number;
  /** velocità media all'uscita dal polso */
  meanVWrist: number;
}

/** Monte Carlo del colpo al dorso dopo il torace del Governatore: polso e coscia sinistra. */
export function thighStats(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS, runs = 300, seed = 231): ThighStats {
  tp = bulletParams(shot, tp);
  const parts = allParts(shot.frame, env);
  const start = approach(shot, env, parts, tp);
  const rand = rng(seed);
  const thigh = parts.find((x) => x.occupant.startsWith("Strapuntino destro") && x.part === "coscia sinistra");
  let wrist = 0, zone = 0, slow = 0, tangent = 0, vSum = 0, vN = 0, wSum = 0, base = 0;
  for (let i = 0; i < runs; i++) {
    const f = fly(start, shot, parts, tp, rand);
    const own = f.passages.filter((p) => p.occupant.startsWith("Strapuntino destro"));
    const wp = own.find((p) => p.part === "polso destro");
    if (wp) {
      wrist++;
      wSum += wp.lodged ? 0 : wp.vOut;
    }
    const th = own.find((p) => p.part === "coscia sinistra");
    if (!th || !thigh || thigh.shape.kind !== "capsula") continue;
    vSum += th.vIn;
    vN++;
    const { a, b } = thigh.shape;
    const ab = { s: b.s - a.s, y: b.y - a.y, z: b.z - a.z };
    const L = Math.hypot(ab.s, ab.y, ab.z) || 1;
    const t = ((th.entry.s - a.s) * ab.s + (th.entry.y - a.y) * ab.y + (th.entry.z - a.z) * ab.z) / L;
    const above = (L - t) * 12;
    if (above < 2.5 || above > 8.5) continue;
    zone++;
    if (th.yawInDeg > 135) base++;
    if (th.lodged && th.lengthIn <= 1.5) slow++;
    else if (th.lengthIn <= 1 && !th.lodged) tangent++;
  }
  return {
    runs,
    pWrist: wrist / runs,
    pThighZone: zone / runs,
    pSlow: slow / runs,
    pBaseFirst: zone ? base / zone : 0,
    pTangent: tangent / runs,
    meanVThigh: vN ? vSum / vN : NaN,
    meanVWrist: wrist ? wSum / wrist : NaN,
  };
}
