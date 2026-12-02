/**
 * Ferite del Presidente dal referto d'autopsia (Bethesda, 22 novembre 1963; Humes, Boswell, Finck), Commission
 * Exhibit 387, riprodotto nell'Appendice IX del Rapporto Warren. Documento del governo federale.
 * https://www.archives.gov/research/jfk/warren-commission-report/appendix9.html
 *
 * Le misure del referto stanno in AUTOPSY. Per posarle sui volumi semplificati del banco servono punti di repere
 * anatomici (protuberanza occipitale, mastoide, acromion) che il referto non colloca: le loro posizioni sono in
 * LANDMARKS, una stima antropometrica per un uomo di 72 ½ in, dichiarata come schema.
 */
import type { HeadAnatomy } from "./head.ts";

export const AUTOPSY = {
  statureIn: 72.5,
  head: {
    /** foro d'ingresso nel cuoio capelluto posteriore: ~2,5 cm a destra e «leggermente sopra» la protuberanza occipitale esterna */
    entryRightOfEopCm: 2.5,
    entryMm: [15, 6] as const,
    /** grande difetto a destra, soprattutto parietale, esteso a temporale e occipitale */
    defectCm: 13,
  },
  back: {
    /** ferita ovale sul dorso superiore destro, appena sopra il margine superiore della scapola */
    mm: [7, 4] as const,
    belowMastoidCm: 14,
    fromAcromionCm: 14,
  },
  /** uscita presunta nel collo anteriore basso, al livello del 3° e 4° anello tracheale (poi tracheotomia) */
  neckExit: "3° e 4° anello tracheale",
  /** riesame del comitato della Camera (HSCA, vol. VI, analisi della traiettoria): ingresso 9,0 cm sopra la
   *  protuberanza occipitale e 1,8 cm a destra del piano mediano, misurati sulle radiografie */
  hscaEntryAboveEopCm: 9.0,
  hscaEntryRightCm: 1.8,
  /** Humes al gruppo di patologia forense dell'HSCA, 16 settembre 1977 (citato nella deposizione all'ARRB):
   *  «sotto la protuberanza occipitale esterna … a destra e inferiore»; nessuna misura: 2 cm sotto è uno schema */
  humes1977AboveEopCm: -2,
};

/** Schema antropometrico (non nel referto): posizioni dei punti di repere sui volumi del banco. */
export const LANDMARKS = {
  /** raggio della sfera del capo nel banco (0,31 ft) */
  headRadiusCm: 0.31 * 30.48,
  /** «leggermente sopra» la protuberanza: 1 cm */
  entryAboveEopCm: 1,
  /** protuberanza occipitale: dietro, 10° sotto l'orizzontale per il centro della sfera */
  eopElevationDeg: -10,
  /** punta della mastoide: 4,5 cm sotto il centro del capo, 5 cm a destra della linea mediana */
  mastoidBelowCenterCm: 4.5,
  mastoidRightCm: 5,
  /** punta dell'acromion: 19,5 cm a destra della linea mediana, 17 cm sotto la punta della mastoide */
  acromionRightCm: 19.5,
  acromionBelowMastoidCm: 17,
  /** centro del grande difetto: a destra, 10° dietro il piano frontale, 30° sopra l'orizzontale (parietale) */
  defectBehindDeg: 10,
  defectElevationDeg: 30,
};

const R = Math.PI / 180;

/** Direzione dal centro del capo verso un punto della sfera: azimut verso destra dal dietro, elevazione. */
function onSphereFromBack(rightDeg: number, elevDeg: number) {
  return { F: -Math.cos(elevDeg * R) * Math.cos(rightDeg * R), R: Math.cos(elevDeg * R) * Math.sin(rightDeg * R), U: Math.sin(elevDeg * R) };
}

/**
 * Lettura dei rapporti di Parkland (Appendice VIII del Rapporto Warren). I medici di Dallas non girarono il Presidente
 * e non descrissero un ingresso nel capo. Descrissero una grande ferita «nella regione occipito-parietale destra»
 * (Clark), «del cranio posteriore destro», con ossa temporale e occipitale destre mancanti e cervelletto esposto, e una
 * piccola ferita penetrante sulla linea mediana del collo. L'unico accenno a un ingresso è nella nota di McClelland:
 * causa di morte «ferita d'arma da fuoco della tempia sinistra», menzione isolata e di solito ritenuta un errore.
 * Variante: grande ferita = uscita dietro a destra; ingresso = tempia sinistra. Direzioni: schema.
 */
export const PARKLAND = {
  /** centro della grande ferita: a destra, 50° dietro il piano frontale, 15° sopra l'orizzontale (occipito-parietale) */
  defectBehindDeg: 50,
  defectElevationDeg: 15,
  /** tempia sinistra: 55° davanti al piano frontale, a sinistra, 10° sopra l'orizzontale */
  templeForwardDeg: 55,
  templeElevationDeg: 10,
};

export function parklandAnatomy(): HeadAnatomy {
  const P = PARKLAND;
  const e = { F: Math.cos(P.templeElevationDeg * R) * Math.sin(P.templeForwardDeg * R), R: -Math.cos(P.templeElevationDeg * R) * Math.cos(P.templeForwardDeg * R), U: Math.sin(P.templeElevationDeg * R) };
  const x = { F: -Math.cos(P.defectElevationDeg * R) * Math.sin(P.defectBehindDeg * R), R: Math.cos(P.defectElevationDeg * R) * Math.cos(P.defectBehindDeg * R), U: Math.sin(P.defectElevationDeg * R) };
  return { entryF: e.F, entryR: e.R, entryU: e.U, exitF: x.F, exitR: x.R, exitU: x.U };
}

/** Ingresso e uscita nel sistema della testa dalle misure del referto (aboveEopCm: «leggermente sopra» o 10 cm per l'HSCA). */
export function autopsyAnatomy(aboveEopCm: number = LANDMARKS.entryAboveEopCm, rightCm: number = AUTOPSY.head.entryRightOfEopCm): HeadAnatomy {
  const r = LANDMARKS.headRadiusCm;
  const entry = onSphereFromBack(rightCm / r / R, LANDMARKS.eopElevationDeg + aboveEopCm / r / R);
  const ex = { F: -Math.cos(LANDMARKS.defectElevationDeg * R) * Math.sin(LANDMARKS.defectBehindDeg * R), R: Math.cos(LANDMARKS.defectElevationDeg * R) * Math.cos(LANDMARKS.defectBehindDeg * R), U: Math.sin(LANDMARKS.defectElevationDeg * R) };
  return { entryF: entry.F, entryR: entry.R, entryU: entry.U, exitF: ex.F, exitR: ex.R, exitU: ex.U };
}

/**
 * Ferita al dorso rispetto al capo e alla linea mediana: 14 cm sotto la punta della mastoide, 14 cm dalla punta
 * dell'acromion. Restituisce di quanto il centro del capo sta sopra la ferita e di quanto la linea mediana sta a
 * sinistra, in piedi.
 */
export function backWoundGeometry() {
  const L = LANDMARKS;
  const B = AUTOPSY.back;
  const aboveAcromion = L.acromionBelowMastoidCm - B.belowMastoidCm;
  const lateralFromAcromion = Math.sqrt(Math.max(0, B.fromAcromionCm ** 2 - aboveAcromion ** 2));
  const rightOfMidlineCm = L.acromionRightCm - lateralFromAcromion;
  const headAboveCm = B.belowMastoidCm + L.mastoidBelowCenterCm;
  return { rightOfMidlineCm, headAboveCm, headAboveFt: headAboveCm / 30.48, midlineLeftFt: rightOfMidlineCm / 30.48 };
}
