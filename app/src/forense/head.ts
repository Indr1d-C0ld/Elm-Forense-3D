/**
 * Postura della testa del Presidente e geometria anatomica del colpo al capo.
 *
 * Documentato (Rapporto Warren, cap. III, «The President's Head Wounds»): foro piccolo nella parte
 * posteriore del cranio = ingresso; grande apertura sul lato destro della testa = uscita; colpo «da
 * dietro e dall'alto», tangente. Le direzioni anatomiche precise qui sotto sono uno schema regolabile
 * dal referto d'autopsia (CE 387, autopsy.ts), con i punti di repere anatomici stimati.
 *
 * Sistema della testa: F avanti, R destra, U alto. Postura: rotazione (+ = volto verso la sua sinistra),
 * flessione (+ = mento in basso), inclinazione (+ = orecchio sinistro verso la spalla sinistra).
 */
import type { Vec } from "./model.ts";
import { AUTOPSY, autopsyAnatomy, parklandAnatomy } from "./autopsy.ts";

export interface HeadPose {
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}

export interface HeadAnatomy {
  /** ingresso: componenti nel sistema della testa (dietro, un poco a destra) */
  entryF: number;
  entryR: number;
  entryU: number;
  /** uscita: lato destro, un poco avanti e in alto */
  exitF: number;
  exitR: number;
  exitU: number;
}

/** Dal referto d'autopsia (CE 387): ingresso ~2,5 cm a destra e poco sopra la protuberanza occipitale; uscita nel grande difetto parietale destro (autopsy.ts). */
export const ANATOMY_DEFAULT: HeadAnatomy = autopsyAnatomy();
/** variante del riesame HSCA: ingresso 9,0 cm sopra la protuberanza occipitale e 1,8 cm a destra, per confronto */
export const ANATOMY_HIGH: HeadAnatomy = autopsyAnatomy(AUTOPSY.hscaEntryAboveEopCm, AUTOPSY.hscaEntryRightCm);
/** variante di Humes al gruppo dell'HSCA nel 1977: ingresso sotto la protuberanza occipitale (2 cm, schema), 2,5 cm a destra come nel referto */
export const ANATOMY_HUMES_1977: HeadAnatomy = autopsyAnatomy(AUTOPSY.humes1977AboveEopCm);
/** lettura dei rapporti di Parkland: grande ferita dietro a destra come uscita, tempia sinistra (McClelland) come ingresso */
export const ANATOMY_PARKLAND: HeadAnatomy = parklandAnatomy();

/**
 * Posizione dell'ingresso nel capo secondo il parametro terminale entryHigh:
 * 0 = referto di Bethesda (1963); 1 = gruppo HSCA, accettata da Humes in udienza nel 1978 («cowlick»);
 * 2 = Humes al gruppo dell'HSCA nel 1977 (sotto la protuberanza occipitale, a destra);
 * 3 = lettura dei rapporti di Parkland (grande ferita dietro a destra come uscita, tempia sinistra come ingresso).
 */
export function anatomyFor(variant: number): HeadAnatomy {
  return variant >= 2.5 ? ANATOMY_PARKLAND : variant >= 1.5 ? ANATOMY_HUMES_1977 : variant >= 0.5 ? ANATOMY_HIGH : ANATOMY_DEFAULT;
}
export function anatomyLabel(variant: number): string {
  return variant >= 2.5 ? "lettura di Parkland" : variant >= 1.5 ? "Humes all'HSCA, 1977" : variant >= 0.5 ? "HSCA (Humes in udienza, 1978)" : "referto di Bethesda";
}

const R = Math.PI / 180;
const norm = (a: Vec): Vec => {
  const l = Math.hypot(a.s, a.y, a.z) || 1;
  return { s: a.s / l, y: a.y / l, z: a.z / l };
};
const comb = (a: Vec, ka: number, b: Vec, kb: number, c?: Vec, kc = 0): Vec => ({
  s: a.s * ka + b.s * kb + (c ? c.s * kc : 0),
  y: a.y * ka + b.y * kb + (c ? c.y * kc : 0),
  z: a.z * ka + b.z * kb + (c ? c.z * kc : 0),
});
const dot = (a: Vec, b: Vec) => a.s * b.s + a.y * b.y + a.z * b.z;

/** Assi della testa nel sistema del banco (s avanti lungo Elm, y a destra, z in alto). */
export function headAxes(p: HeadPose): { F: Vec; Rt: Vec; U: Vec } {
  const F0 = { s: 1, y: 0, z: 0 };
  const R0 = { s: 0, y: 1, z: 0 };
  const U0 = { s: 0, y: 0, z: 1 };
  // rotazione verso sinistra: F gira verso −R
  const cy = Math.cos(p.yawDeg * R);
  const sy = Math.sin(p.yawDeg * R);
  let F = comb(F0, cy, R0, -sy);
  let Rt = comb(R0, cy, F0, sy);
  let U = U0;
  // flessione: F scende verso −U
  const cp = Math.cos(p.pitchDeg * R);
  const sp = Math.sin(p.pitchDeg * R);
  const F2 = comb(F, cp, U, -sp);
  const U2 = comb(U, cp, F, sp);
  F = F2;
  U = U2;
  // inclinazione: la sommità va verso −R
  const cr = Math.cos(p.rollDeg * R);
  const sr = Math.sin(p.rollDeg * R);
  const U3 = comb(U, cr, Rt, -sr);
  const R3 = comb(Rt, cr, U, sr);
  return { F: norm(F), Rt: norm(R3), U: norm(U3) };
}

export function anatomicalDirs(p: HeadPose, a: HeadAnatomy = ANATOMY_DEFAULT): { entry: Vec; exit: Vec } {
  const { F, Rt, U } = headAxes(p);
  return {
    entry: norm(comb(F, a.entryF, Rt, a.entryR, U, a.entryU)),
    exit: norm(comb(F, a.exitF, Rt, a.exitR, U, a.exitU)),
  };
}

/** Punto in cui la retta (origine, direzione) entra nella sfera; null se non la tocca. */
export function sphereEntry(o: Vec, d: Vec, c: Vec, r: number): Vec | null {
  const oc = { s: o.s - c.s, y: o.y - c.y, z: o.z - c.z };
  const b = dot(oc, d);
  const cc = dot(oc, oc) - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return { s: o.s + d.s * t, y: o.y + d.y * t, z: o.z + d.z * t };
}

/**
 * Scarto angolare fra il punto dove la traiettoria entra nel capo e l'ingresso anatomico,
 * con la testa in quella postura. 0° = entra esattamente nel foro descritto.
 */
export function entryMismatchDeg(bulletDir: Vec, target: Vec, c: Vec, r: number, p: HeadPose, a: HeadAnatomy = ANATOMY_DEFAULT): number {
  const far = { s: target.s - bulletDir.s * 50, y: target.y - bulletDir.y * 50, z: target.z - bulletDir.z * 50 };
  const hit = sphereEntry(far, bulletDir, c, r);
  const n = hit ? norm({ s: hit.s - c.s, y: hit.y - c.y, z: hit.z - c.z }) : { s: -bulletDir.s, y: -bulletDir.y, z: -bulletDir.z };
  const { entry } = anatomicalDirs(p, a);
  return Math.acos(Math.max(-1, Math.min(1, dot(n, entry)))) / R;
}

/**
 * Asse della rosa dei frammenti: fra la direzione del proiettile (peso 0) e il percorso anatomico
 * ingresso → uscita (peso 1). Il peso è un'ipotesi: quanto il percorso nel cranio piega i frammenti.
 */
export function sprayAxis(bulletDir: Vec, p: HeadPose, weight: number, a: HeadAnatomy = ANATOMY_DEFAULT): Vec {
  const { entry, exit } = anatomicalDirs(p, a);
  const path = norm({ s: exit.s - entry.s, y: exit.y - entry.y, z: exit.z - entry.z });
  return norm(comb(bulletDir, 1 - weight, path, weight));
}
