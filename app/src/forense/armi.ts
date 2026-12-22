/**
 * Armi e munizioni a confronto: dati di fabbrica o d'epoca, legge di resistenza G1, stabilità giroscopica.
 *
 * L'arma C2766 usa la taratura del banco (velocità e perdita misurate nel 1964). Le altre usano la tabella G1 con il
 * coefficiente balistico (BC) della fonte indicata. Un dato senza fonte è segnato in `stime` e si legge come ipotesi.
 */
import type { TerminalParams } from "./body.ts";

export type WeaponId = "carcano" | "mauser765" | "garand" | "winchester" | "ar15" | "xp100";

export interface Weapon {
  id: WeaponId;
  name: string;
  ammo: string;
  /** perché è nel confronto */
  why: string;
  grains: number;
  /** diametro e lunghezza del proiettile, pollici */
  diameterIn: number;
  lengthIn: number;
  v0: number;
  bcG1: number;
  /** passo di rigatura, pollici per giro */
  twistIn: number;
  /** spara di nuovo senza manovrare l'otturatore */
  semiauto: boolean;
  /** proiettile da caccia a punta molle: si espande, e il banco non lo calcola */
  expands: boolean;
  /** comportamento nei tessuti diverso dal proiettile del Carcano */
  terminal: Partial<TerminalParams>;
  terminalNote: string;
  /** dati senza fonte, dichiarati come ipotesi */
  stime: ("BC" | "lunghezza" | "passo")[];
  source: string;
  url: string;
}

const TESTIMONY = "https://www.jfk-assassination.net/russ/testimony";
const WIKI = "https://en.wikipedia.org/wiki";
export const STURDIVAN_URL = "https://aarclibrary.org/publib/jfk/hsca/reportvols/vol1/pdf/HSCA_Vol1_0908_3_Sturdivan.pdf";

export const WEAPONS: Weapon[] = [
  {
    id: "carcano",
    name: "Carcano M91/38 (C2766)",
    ammo: "6,5 × 52 mm Western, 160 gr blindato",
    why: "L'arma trovata al sesto piano: i proiettili CE 399, 567 e 569 vengono da qui (Nicol, Frazier).",
    grains: 160, diameterIn: 0.267, lengthIn: 1.185, v0: 2160, bcG1: 0.26, twistIn: 8.47, semiauto: false, expands: false,
    terminal: {},
    terminalNote: "Uno dei proiettili più stabili mai provati: 38 cm di gelatina quasi senza imbardata (Sturdivan).",
    stime: ["passo"],
    source: "Frazier (massa, misure, 2165 ft/s su sette colpi), Olivier (2160 ft/s), Simmons (BC ricavato da 2200 → 2000 ft/s a 200 ft). Passo da fonti di collezionisti.",
    url: `${TESTIMONY}/frazr1.htm`,
  },
  {
    id: "mauser765",
    name: "Mauser 7,65 mm",
    ammo: "7,65 × 53 mm, 154 gr blindato",
    why: "Il 22 novembre il fucile del sesto piano fu descritto a prima vista come un Mauser 7,65.",
    grains: 154, diameterIn: 0.313, lengthIn: 1.12, v0: 2723, bcG1: 0.34, twistIn: 11.02, semiauto: false, expands: false,
    terminal: { grains: 154, caliberMm: 7.94, yawDoubleIn: 1.45, nutationFt: 8.3, vFrag: 1400 },
    terminalNote: "Imbardata presa dal 7,62 mm M80, di traverso a circa 10 in di gelatina (Sturdivan): ipotesi.",
    stime: ["lunghezza"],
    source: "Scheda della cartuccia 7,65 × 53 mm: 830 m/s con canna da 589 mm, BC stimato dalle traiettorie.",
    url: `${WIKI}/7.65%C3%9753mm_Mauser`,
  },
  {
    id: "garand",
    name: "M1 Garand",
    ammo: ".30-06 M2 Ball, 152 gr blindato",
    why: "Fucile militare americano semiautomatico, venduto anche come residuato.",
    grains: 152, diameterIn: 0.308, lengthIn: 1.12, v0: 2805, bcG1: 0.387, twistIn: 10, semiauto: true, expands: false,
    terminal: { grains: 152, caliberMm: 7.82, yawDoubleIn: 1.45, nutationFt: 7.8, vFrag: 1400 },
    terminalNote: "Imbardata presa dal 7,62 mm M80, di traverso a circa 10 in di gelatina (Sturdivan): ipotesi.",
    stime: ["lunghezza"],
    source: "Scheda della cartuccia .30-06 (M2 Ball, 2805 ft/s, passo 10 in); BC 0,387 da Hatcher, citato di seconda mano.",
    url: `${WIKI}/.30-06_Springfield`,
  },
  {
    id: "winchester",
    name: "Winchester 94",
    ammo: ".30-30, 170 gr a punta molle",
    why: "Carabina da caccia comunissima negli Stati Uniti: palla lenta e pesante, che si espande.",
    grains: 170, diameterIn: 0.308, lengthIn: 1.0, v0: 2200, bcG1: 0.254, twistIn: 12, semiauto: false, expands: true,
    terminal: { grains: 170, caliberMm: 7.82, yawDoubleIn: 1.45, nutationFt: 7.5, vFrag: 1000 },
    terminalNote: "Un proiettile da caccia si deforma subito (Sturdivan): il banco non calcola l'espansione e sottostima la velocità persa.",
    stime: ["lunghezza", "passo"],
    source: "Scheda della cartuccia .30-30: 2200 ft/s con canna da 24 in; BC 0,254 dai cataloghi Remington e Federal.",
    url: `${WIKI}/.30-30_Winchester`,
  },
  {
    id: "ar15",
    name: "AR-15 / M16",
    ammo: "5,56 mm M193, 55 gr blindato",
    why: "Un AR-15 era sull'auto della scorta. Palla leggera e molto veloce, che si rompe facilmente.",
    grains: 55, diameterIn: 0.224, lengthIn: 0.74, v0: 3250, bcG1: 0.243, twistIn: 12, semiauto: true, expands: false,
    terminal: { grains: 55, caliberMm: 5.69, yawDoubleIn: 0.65, nutationFt: 7.8, vFrag: 1000 },
    terminalNote: "Imbarda quasi subito e si rompe sopra circa 1000 ft/s, anche nei tessuti molli (Sturdivan). Il banco calcola la rottura solo nell'osso.",
    stime: ["lunghezza"],
    source: "Scheda della cartuccia 5,56 × 45 mm: 3250 ft/s all'adozione del 1963, passo 12 in; BC 0,243 dai cataloghi.",
    url: `${WIKI}/5.56%C3%9745mm_NATO`,
  },
  {
    id: "xp100",
    name: "Remington XP-100",
    ammo: ".221 Fireball, 50 gr a punta molle",
    why: "Pistola a colpo singolo in vendita dal 1963, citata in alcune ipotesi di un tiro dalla staccionata.",
    grains: 50, diameterIn: 0.224, lengthIn: 0.68, v0: 2650, bcG1: 0.2, twistIn: 12, semiauto: false, expands: true,
    terminal: { grains: 50, caliberMm: 5.69, yawDoubleIn: 0.65, nutationFt: 6.6, vFrag: 1000 },
    terminalNote: "Un proiettile da caccia si deforma subito (Sturdivan): il banco non calcola l'espansione e sottostima la velocità persa.",
    stime: ["BC", "lunghezza"],
    source: "Schede dell'arma e della cartuccia .221 Fireball: 2650 ft/s con canna da 10,75 in, passo 12 in.",
    url: `${WIKI}/Remington_XP-100`,
  },
];

export const WEAPON_IDS = WEAPONS.map((w) => w.id);
export const weaponOf = (id: WeaponId | undefined): Weapon => WEAPONS.find((w) => w.id === id) ?? WEAPONS[0]!;

/** Funzione di resistenza G1 (proiettile di riferimento a base piatta): Mach, Cd. Tabella standard, da py-ballisticcalc. */
const G1: readonly (readonly [number, number])[] = [
  [0, 0.2629], [0.05, 0.2558], [0.1, 0.2487], [0.15, 0.2413], [0.2, 0.2344], [0.25, 0.2278], [0.3, 0.2214], [0.35, 0.2155],
  [0.4, 0.2104], [0.45, 0.2061], [0.5, 0.2032], [0.55, 0.202], [0.6, 0.2034], [0.7, 0.2165], [0.725, 0.223], [0.75, 0.2313],
  [0.775, 0.2417], [0.8, 0.2546], [0.825, 0.2706], [0.85, 0.2901], [0.875, 0.3136], [0.9, 0.3415], [0.925, 0.3734], [0.95, 0.4084],
  [0.975, 0.4448], [1, 0.4805], [1.025, 0.5136], [1.05, 0.5427], [1.075, 0.5677], [1.1, 0.5883], [1.125, 0.6053], [1.15, 0.6191],
  [1.2, 0.6393], [1.25, 0.6518], [1.3, 0.6589], [1.35, 0.6621], [1.4, 0.6625], [1.45, 0.6607], [1.5, 0.6573], [1.55, 0.6528],
  [1.6, 0.6474], [1.65, 0.6413], [1.7, 0.6347], [1.75, 0.628], [1.8, 0.621], [1.85, 0.6141], [1.9, 0.6072], [1.95, 0.6003],
  [2, 0.5934], [2.05, 0.5867], [2.1, 0.5804], [2.15, 0.5743], [2.2, 0.5685], [2.25, 0.563], [2.3, 0.5577], [2.35, 0.5527],
  [2.4, 0.5481], [2.45, 0.5438], [2.5, 0.5397], [2.6, 0.5325], [2.7, 0.5264], [2.8, 0.5211], [2.9, 0.5168], [3, 0.5133],
  [3.1, 0.5105], [3.2, 0.5084], [3.3, 0.5067], [3.4, 0.5054], [3.5, 0.504], [3.6, 0.503], [3.7, 0.5022], [3.8, 0.5016],
  [3.9, 0.501], [4, 0.5006], [4.2, 0.4998], [4.4, 0.4995], [4.6, 0.4992], [4.8, 0.499], [5, 0.4988],
];

export function cdG1(mach: number): number {
  if (mach >= 5) return 0.4988;
  let lo = 0;
  let hi = G1.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (G1[mid]![0] <= mach) lo = mid;
    else hi = mid;
  }
  const [m0, c0] = G1[lo]!;
  const [m1, c1] = G1[hi]!;
  return c0 + ((c1 - c0) * (mach - m0)) / (m1 - m0);
}

/** Decelerazione divisa per v², in 1/ft: un numero (legge esponenziale del banco) o una funzione della velocità. */
export type Drag = number | ((speed: number) => number);
export const dragAt = (d: Drag, speed: number): number => (typeof d === "number" ? d : d(speed));

/** ρ₀·π/(8·144) con ρ₀ = 0,0764742 lb/ft³: aria standard a 59 °F e 29,92 inHg. */
const K = (0.0764742 * Math.PI) / 1152;

/** Resistenza G1: `density` è il rapporto con l'aria standard, `sound` la velocità del suono in ft/s. */
export function dragG1(bc: number, density: number, sound: number): Drag {
  const k = (K * density) / bc;
  return (v) => k * cdG1(v / sound);
}

/** Velocità dopo `ft` piedi di volo teso, senza vento. */
export function speedAfter(v0: number, drag: Drag, ft: number): number {
  const steps = Math.max(1, Math.ceil(ft / 2));
  const h = ft / steps;
  let v = v0;
  for (let i = 0; i < steps; i++) {
    const mid = v - dragAt(drag, v) * v * (h / 2);
    v -= dragAt(drag, mid) * mid * h;
  }
  return v;
}

/** BC G1 che spiega due velocità misurate, in aria standard. */
export function fitBc(v0: number, ft: number, v1: number, density = 1, sound = 1116.4): number {
  let lo = 0.03;
  let hi = 2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (speedAfter(v0, dragG1(mid, density, sound), ft) < v1) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Piedi percorsi in un'oscillazione completa dell'asse dopo una spinta (trottola libera): il passo di rigatura per il
 * rapporto fra i momenti d'inerzia trasversale e assiale, presi da un cilindro omogeneo con le misure del proiettile.
 */
export function nutationFtOf(w: Pick<Weapon, "diameterIn" | "lengthIn" | "twistIn">): number {
  const d2 = w.diameterIn ** 2;
  return (w.twistIn * (d2 / 16 + w.lengthIn ** 2 / 12)) / (d2 / 8) / 12;
}

/** Fattore di stabilità giroscopica di Miller: sotto 1 il proiettile non è stabile, sopra 1,4 lo è con margine. */
export function stability(w: Weapon, v0: number, tempF: number, pressureInHg: number): number {
  const t = w.twistIn / w.diameterIn;
  const l = w.lengthIn / w.diameterIn;
  const sg = (30 * w.grains) / (t * t * w.diameterIn ** 3 * l * (1 + l * l));
  return sg * Math.cbrt(v0 / 2800) * ((tempF + 459.67) / 518.67) * (29.92 / pressureInHg);
}
