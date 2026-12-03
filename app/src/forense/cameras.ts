/**
 * Filmati e fotografie dell'evento come camere virtuali: posizione dell'obiettivo, focale equivalente 35 mm,
 * punti di sincronia con il filmato Zapruder e fonti. Le immagini originali non sono incluse (diritti dei
 * titolari): la scena mostra la vista ricostruita da quel punto, nell'istante scelto.
 *
 * Stato: "documentato" = posizione o sincronia scritte in una fonte ufficiale (Commissione Warren, HSCA, FBI);
 * "ricercatore" = ricavate da studi successivi (soprattutto D. Myers, «Secrets of a Homicide», che colloca le
 * camere adattando un modello 3D ai filmati); "stima" = scelta nostra dove nessuna fonte dà un numero.
 * Le posizioni sono nel sistema del banco, sulla piazza di OpenStreetMap (osmplaza.ts).
 */
import { onElm } from "./elmcurve.ts";
import { TSBD_CORNER, TSBD_PTS } from "./plazaosm.ts";
import { STREET_HALF, terrainZ } from "./terrain.ts";
import type { Vec } from "./model.ts";

export type CameraStatus = "documentato" | "ricercatore" | "stima";

export interface EventCamera {
  id: string;
  label: string;
  kind: "filmato" | "foto";
  /** dove stava e come lo sappiamo */
  where: string;
  whereStatus: CameraStatus;
  /** focale equivalente 35 mm usata per la vista */
  focalMm: number;
  lens: string;
  /** istanti utili: fotogramma Zapruder (anche fuori dal filmato, come orologio esteso) */
  syncs: { label: string; frame: number; status: CameraStatus }[];
  source: string;
  url: string;
  /** posizione dell'obiettivo (s, y in pianta; quota dal suolo) */
  at: (overpassS: number) => Vec;
}

const R = 313;
/** secondi prima di Z313 → fotogramma (18,3 fps) */
const before = (sec: number) => Math.round(R - sec * 18.3);

/** Incrocio Main–Houston (mezzerie OSM) e direzione di Main verso ovest, normale verso sud. */
const MH = { s: 155.1, y: -255.0 };
const MAIN_W = { s: 0.736, y: 0.677 };
const MAIN_S = { s: 0.677, y: -0.736 };
const onMain = (west: number, south: number) => ({ s: MH.s + MAIN_W.s * west + MAIN_S.s * south, y: MH.y + MAIN_W.y * west + MAIN_S.y * south });
/** cordolo sud di Elm alla stazione st (y verso sinistra dell'auto) */
const elmSouth = (st: number, extra = 3) => {
  const q = onElm(st, -(STREET_HALF + extra));
  return { s: q.s, y: q.y };
};
const ground = (p: { s: number; y: number }, over: number) => terrainZ(Math.max(p.s, -46), p.y, over);
const eye = (p: { s: number; y: number }, h: number) => (over: number): Vec => ({ ...p, z: ground(p, over) + h });

/** Altgens fermo nel punto 3 di CE 354: ~30 ft dall'auto a Z255 e ~15 ft a Z313 (deposizione). */
function altgensPoint() {
  // corsia dell'auto alle due stazioni (station Z255 ≈ 180,6; Z313 = 230,8)
  const car255 = onElm(180.6, 0);
  const car313 = onElm(230.8, 0);
  let best = { s: 0, y: 0 };
  let err = Infinity;
  for (let st = 180; st <= 280; st += 0.5) {
    const p = elmSouth(st, 2);
    const e = (Math.hypot(p.s - car313.s, p.y - car313.y) - 15) ** 2 + (Math.hypot(p.s - car255.s, p.y - car255.y) - 30) ** 2;
    if (e < err) {
      err = e;
      best = p;
    }
  }
  return best;
}

/** Moorman: sul cordolo sud, sulla linea da Zapruder all'auto a Z315 (resta nel campo del filmato fino a Z316). */
function moormanPoint() {
  const z = { s: 271.8, y: 58 };
  const car = onElm(232.6, 0);
  const curbY = elmSouth(232.6, 2).y;
  const t = (z.y - curbY) / (z.y - car.y);
  return { s: z.s + (car.s - z.s) * t, y: curbY };
}

/** Finestra del quarto piano del deposito, sulla facciata sud (la finestra esatta non è documentata). */
function dormanPoint(over: number): Vec {
  const c = TSBD_CORNER;
  const i = TSBD_PTS.indexOf(c);
  const n1 = TSBD_PTS[(i + 1) % TSBD_PTS.length]!;
  const n2 = TSBD_PTS[(i + TSBD_PTS.length - 1) % TSBD_PTS.length]!;
  const u = (q: [number, number]) => {
    const L = Math.hypot(q[0] - c[0], q[1] - c[1]);
    return { s: (q[0] - c[0]) / L, y: (q[1] - c[1]) / L };
  };
  const a = u(n1);
  const b = u(n2);
  const along = a.s * 0.74 + a.y * 0.67 > b.s * 0.74 + b.y * 0.67 ? a : b;
  const inward = along === a ? b : a;
  const p = { s: c[0] + along.s * 24 - inward.s * 0.8, y: c[1] + along.y * 24 - inward.y * 0.8 };
  return { ...p, z: ground({ s: c[0], y: c[1] }, over) + 37 };
}

export const EVENT_CAMERAS: EventCamera[] = [
  {
    id: "nix",
    label: "Nix (filmato)",
    kind: "filmato",
    where: "Cordolo sud di Main, 20–60 ft a ovest di Houston (Trask); posizione ristabilita dall'FBI nel 1964 con la sua cinepresa, senza coordinate pubblicate. Qui: 40 ft a ovest, sul cordolo.",
    whereStatus: "stima",
    focalMm: 60,
    lens: "Keystone K-810 con zoom, 18,5 fps (FBI); focale usata: stima",
    syncs: [
      { label: "Svolta su Houston (sequenza 1)", frame: before(31), status: "ricercatore" },
      { label: "Sequenza 2 = Z291–Z411", frame: 291, status: "ricercatore" },
      { label: "Colpo al capo (Nix 24)", frame: 313, status: "documentato" },
    ],
    source: "Deposizione di L. Shaneyfelt (Commissione Warren, vol. V); D. Myers",
    url: "https://www.jfk-assassination.net/russ/testimony/shaneyf2.htm",
    at: eye(onMain(40, 26), 5.2),
  },
  {
    id: "muchmore",
    label: "Muchmore (filmato)",
    kind: "filmato",
    where: "Prima su Houston vicino a Main, lato ovest; poi sul prato (posizione segnata su CE 883, non letta). Qui: sul prato a ~138 ft dall'auto a Z313, verso l'angolo Main–Houston.",
    whereStatus: "stima",
    focalMm: 55,
    lens: "Keystone K-7 con zoom, ~18,5 fps (FBI); focale usata: stima",
    syncs: [
      { label: "Svolta su Houston (sequenza 5)", frame: before(31), status: "ricercatore" },
      { label: "Sequenza 7 = Z272–Z337", frame: 272, status: "ricercatore" },
      { label: "Colpo al capo (Muchmore 42)", frame: 313, status: "documentato" },
    ],
    source: "Deposizione di L. Shaneyfelt; D. Myers",
    url: "https://www.jfk-assassination.net/russ/testimony/shaneyf2.htm",
    at: eye({ s: 191.8, y: -130.7 }, 5.0),
  },
  {
    id: "bronson",
    label: "Bronson (filmato)",
    kind: "filmato",
    where: "Su un piedistallo di cemento all'angolo sud-ovest di Main e Houston (memoria Groden nell'HSCA vol. VI); Myers lo pone a ~221 ft dall'auto su Elm, qui ne risultano ~260.",
    whereStatus: "stima",
    focalMm: 70,
    lens: "Keystone (modello incerto), 12 fps",
    syncs: [
      { label: "Bronson 243–268 ≈ Z296–Z334", frame: 296, status: "ricercatore" },
    ],
    source: "HSCA vol. VI (memorie Groden); D. Myers",
    url: "https://www.jfk-assassination.net/russ/infojfk/jfk6/grodn.htm",
    at: eye(onMain(30, 30), 8.5),
  },
  {
    id: "hughes",
    label: "Hughes (filmato)",
    kind: "filmato",
    where: "8,83 ft a sud della mezzeria di Main e 15,5 ft a ovest di quella di Houston (D. Myers, adattamento 3D); HSCA: vicino all'angolo sud-ovest.",
    whereStatus: "ricercatore",
    focalMm: 50,
    lens: "modello non trovato; ~18,3 fps rispetto a Zapruder",
    syncs: [
      { label: "Svolta su Houston (H370–455)", frame: before(31), status: "ricercatore" },
      { label: "Svolta su Elm (H526–535)", frame: before(17.5), status: "ricercatore" },
      { label: "H648 = Z150", frame: 150, status: "ricercatore" },
    ],
    source: "D. Myers, Secrets of a Homicide; HSCA vol. VI",
    url: "https://jfkfiles.com/jfk/html/acoustics_7.htm",
    at: eye(onMain(15.5, 8.83), 5.3),
  },
  {
    id: "dorman",
    label: "Dorman (filmato, 4° piano del deposito)",
    kind: "filmato",
    where: "Finestra del quarto piano del deposito (ufficio Scott-Foresman); la finestra esatta non è documentata. Qui: facciata sud, 24 ft dall'angolo sud-est.",
    whereStatus: "stima",
    focalMm: 40,
    lens: "Kodak Brownie 8 mm; 16 fps (museo) o 16,8 (Myers)",
    syncs: [
      { label: "Svolta su Houston (D001–D046)", frame: before(31), status: "ricercatore" },
      { label: "Svolta su Elm (D204–D307)", frame: before(15), status: "ricercatore" },
    ],
    source: "D. Myers; Sixth Floor Museum",
    url: "https://jfkfiles.com/jfk/html/acoustics_9.htm",
    at: dormanPoint,
  },
  {
    id: "towner",
    label: "Tina Towner (filmato)",
    kind: "filmato",
    where: "Angolo sud-ovest di Elm e Houston, di fronte all'ingresso del deposito (Sixth Floor Museum); punto ricavato da Myers per incrocio di linee di vista. Qui: cordolo sud di Elm all'inizio della curva.",
    whereStatus: "stima",
    focalMm: 45,
    lens: "cinepresa di famiglia, ~22,8 fps rispetto a Zapruder",
    syncs: [{ label: "Svolta su Elm (T001–T160 ≈ −15…Z118)", frame: before(17.9), status: "ricercatore" }],
    source: "D. Myers; Sixth Floor Museum",
    url: "https://jfkfiles.com/jfk/html/acoustics_9.htm",
    at: eye(elmSouth(-5, 6), 4.6),
  },
  {
    id: "altgens",
    label: "Altgens (foto 6 e 7)",
    kind: "foto",
    where: "Cordolo sud di Elm, punto 3 di CE 354, fermo per tutti gli spari; ~30 ft dall'auto per la foto 6 e ~15 ft al colpo al capo (deposizione). Qui: il punto del cordolo che rispetta le due distanze.",
    whereStatus: "documentato",
    focalMm: 105,
    lens: "Nikkorex-F 35 mm con teleobiettivo 105 mm (Trask)",
    syncs: [
      { label: "Altgens 5: svolta su Houston (da Main e Houston)", frame: before(31), status: "documentato" },
      { label: "Altgens 6 ≈ Z255", frame: 255, status: "documentato" },
      { label: "Altgens 7 ≈ Z365", frame: 365, status: "stima" },
    ],
    source: "Rapporto Warren, cap. III; deposizione di J. Altgens (vol. VII)",
    url: "https://www.jfk-assassination.net/russ/testimony/altgens.htm",
    at: eye(altgensPoint(), 5.3),
  },
  {
    id: "moorman",
    label: "Moorman (Polaroid n. 5)",
    kind: "foto",
    where: "Cordolo sud di Elm, a metà fra Houston e il sottopasso (HSCA), di fronte alla pergola; resta nel campo di Zapruder fino a Z316. Qui: sul cordolo, sulla linea da Zapruder all'auto a Z315.",
    whereStatus: "documentato",
    focalMm: 42,
    lens: "Polaroid (Highlander 80A secondo fonti secondarie); focale equivalente: stima",
    syncs: [{ label: "Moorman 5 ≈ Z313–Z315", frame: 315, status: "documentato" }],
    source: "HSCA vol. VI, gruppo fotografico",
    url: "https://www.jfk-assassination.net/russ/infojfk/jfk6/hscoth.htm",
    at: eye(moormanPoint(), 5.0),
  },
  {
    id: "willis",
    label: "Willis (diapositiva 5)",
    kind: "foto",
    where: "Lato sud di Elm, vicino all'incrocio con Houston, sul cordolo di fronte al deposito (HSCA, deposizione); visibile in Zapruder fino a Z206. Qui: cordolo sud alla stazione 110.",
    whereStatus: "stima",
    focalMm: 50,
    lens: "Argus Autronic I, 35 mm",
    syncs: [
      { label: "Willis 5 ≈ Z202 (HSCA)", frame: 202, status: "documentato" },
      { label: "Willis 5 ≈ Z210 (Rapporto Warren)", frame: 210, status: "documentato" },
    ],
    source: "HSCA vol. VI; Rapporto Warren, cap. III",
    url: "https://www.jfk-assassination.net/russ/infojfk/jfk6/hscoth.htm",
    at: eye(elmSouth(110, 3), 5.4),
  },
  {
    id: "betzner",
    label: "Betzner (foto 3)",
    kind: "foto",
    where: "Dietro e a sinistra dell'auto, da un punto simile a Willis 5 (HSCA); dall'angolo sud-ovest «un po' più giù» su Elm (dichiarazione del 22 novembre). Qui: cordolo sud alla stazione 85.",
    whereStatus: "stima",
    focalMm: 45,
    lens: "macchina a rullo (modello non verificato)",
    syncs: [{ label: "Betzner 3 ≈ Z186", frame: 186, status: "documentato" }],
    source: "HSCA vol. VI, analisi della traiettoria",
    url: "https://www.jfk-assassination.net/russ/infojfk/jfk6/traj.htm",
    at: eye(elmSouth(85, 3), 5.4),
  },
  {
    id: "croft",
    label: "Croft (foto)",
    kind: "foto",
    where: "Cordolo sud di Elm, dal lato dell'autista, rivolto verso il deposito; visibile nel filmato Zapruder (HSCA). Qui: cordolo sud alla stazione 150.",
    whereStatus: "stima",
    focalMm: 50,
    lens: "Argus C3, 35 mm",
    syncs: [{ label: "Croft ≈ Z161", frame: 161, status: "documentato" }],
    source: "HSCA vol. VI, analisi della traiettoria",
    url: "https://www.jfk-assassination.net/russ/infojfk/jfk6/traj.htm",
    at: eye(elmSouth(150, 3), 5.4),
  },
];

/** Confronto della cronologia del percorso con i tempi dei filmati (D. Myers). */
export const TIMELINE_CHECKS = [
  { what: "svolta da Main su Houston", films: "Dorman D045, Hughes, Muchmore", secondsBeforeZ313: 31 },
  { what: "inizio della svolta su Elm", films: "Towner T006–T032", secondsBeforeZ313: 17.7 },
];
