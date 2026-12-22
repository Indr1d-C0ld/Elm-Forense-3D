/**
 * Valutazione delle ricostruzioni: quanto una simulazione si discosta dai dati
 * documentati (realismo) e quanto una tesi rispetta i vincoli (aderenza).
 *
 * Ogni criterio ha uno scarto normalizzato `dev`: 0 = coincide col riferimento,
 * 1 = sul limite della tolleranza. dev ≤ 1 dentro, ≤ 2 bordo, oltre fuori.
 * Il punteggio di un criterio è exp(−dev²/2); l'indice è la media pesata × 100.
 * È un indice di coerenza con i vincoli scelti, non una probabilità di verità.
 */
import { weaponOf } from "./armi.ts";
import { ENGINE_2004, shot2004 } from "./engine2004.ts";
import { HSCA_POSITION, TERMINAL_DEFAULTS, backToBackBand, connallyCheck, hscaComparison, connallyMidlineIn, connallySequence, deduceWrist, jumpSeatBand, fragmentStats, thighRequirement, traceBodies, vForDepth, vSkinAt, type TerminalParams } from "./body.ts";
import { buildingBoxes, lineBlocked } from "./obstacles.ts";
import { EVIDENCE_REF } from "./evidence.ts";
import { ANATOMY_DEFAULT, ANATOMY_HIGH, anatomyFor, anatomyLabel, entryMismatchDeg } from "./head.ts";
import { capoCar as capoPoint, dirToCar, worldToCar } from "./model.ts";
import {
  ANCHORS,
  PUBLISHED,
  type Environment,
  type Plaza,
  type ShotResult,
  type Thesis,
  type ThesisResult,
  segmentAt,
  plazaOf,
} from "./model.ts";

export type Status = "dentro" | "bordo" | "fuori";

export interface Criterion {
  group: string;
  label: string;
  value: string;
  reference: string;
  dev: number;
  status: Status;
  weight: number;
  /** Vincolo netto: se è fuori, la tesi non chiude. */
  hard: boolean;
  note?: string;
}

export interface Rating {
  index: number;
  criteria: Criterion[];
  hardOutside: number;
}

const INF = 99;

function status(dev: number): Status {
  return dev <= 1 ? "dentro" : dev <= 2 ? "bordo" : "fuori";
}

function crit(c: Omit<Criterion, "status">): Criterion {
  return { ...c, dev: Math.min(INF, Math.abs(c.dev)), status: status(Math.abs(c.dev)) };
}

function summarize(criteria: Criterion[]): Rating {
  let w = 0;
  let s = 0;
  for (const c of criteria) {
    w += c.weight;
    s += c.weight * Math.exp(-0.5 * c.dev * c.dev);
  }
  return {
    index: w > 0 ? Math.round((100 * s) / w) : 0,
    criteria,
    hardOutside: criteria.filter((c) => c.hard && c.status === "fuori").length,
  };
}

const f = (x: number, d = 1) =>
  Number.isFinite(x) ? x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false }) : "—";

/** Riferimenti documentati per i parametri fisici, con la tolleranza usata. */
export const PARAM_REFS = {
  fps: { ref: 18.3, tol: 0.2, src: "FBI, cinepresa Zapruder: 18,3 fps (fascia 18,0–18,5)" },
  v0: { ref: 2160, tol: 40, src: "prove FBI sulla stessa arma: 2160 ft/s" },
  v180: { ref: PUBLISHED.v180, tol: 15, src: "prove FBI: 1904 ft/s a 180 ft" },
  tempF: { ref: 65, tol: 3, src: "Love Field: 63 °F alle 12, 67 °F alle 13" },
  windMph: { ref: 16, tol: 5, src: "Love Field: 15 mph alle 12, 20 mph alle 13" },
  windFromDeg: { ref: 250, tol: 25, src: "Love Field: da OSO alle 12, da ONO alle 13" },
  boltMinS: { ref: 2.3, tol: 0.3, src: "Commissione: 2,3 s minimi per due colpi mirati" },
};

/** Realismo della ricostruzione: parametri fisici e chiusura sul rilievo del 1964. */
export function rateReconstruction(env: Environment, plaza: Plaza): Rating {
  const P = PARAM_REFS;
  const c: Criterion[] = [
    crit({ group: "Parametri", label: "Cadenza della cinepresa", value: `${f(env.fps, 1)} fps`, reference: P.fps.src, dev: (env.fps - P.fps.ref) / P.fps.tol, weight: 2, hard: false }),
    crit({ group: "Parametri", label: "Velocità alla volata", value: `${f(env.v0, 0)} ft/s`, reference: P.v0.src, dev: (env.v0 - P.v0.ref) / P.v0.tol, weight: 2, hard: false }),
    crit({ group: "Parametri", label: "Resistenza dell'aria", value: `${f(plaza.v180Still, 0)} ft/s a 180 ft`, reference: P.v180.src, dev: (plaza.v180Still - P.v180.ref) / P.v180.tol, weight: 1.5, hard: false }),
    crit({ group: "Parametri", label: "Temperatura", value: `${f(env.tempF, 0)} °F`, reference: P.tempF.src, dev: (env.tempF - P.tempF.ref) / P.tempF.tol, weight: 0.5, hard: false }),
    crit({ group: "Parametri", label: "Vento", value: `${f(env.windMph, 0)} mph`, reference: P.windMph.src, dev: (env.windMph - P.windMph.ref) / P.windMph.tol, weight: 0.5, hard: false }),
    crit({ group: "Parametri", label: "Direzione del vento", value: `da ${f(env.windFromDeg, 0)}°`, reference: P.windFromDeg.src, dev: angleDiff(env.windFromDeg, P.windFromDeg.ref) / P.windFromDeg.tol, weight: 0.5, hard: false }),
    crit({ group: "Parametri", label: "Soglia dell'otturatore", value: `${f(env.boltMinS, 1)} s`, reference: P.boltMinS.src, dev: (env.boltMinS - P.boltMinS.ref) / P.boltMinS.tol, weight: 2, hard: false }),
    crit({ group: "Rilievo", label: "Pendenza di Elm", value: `${f(ANCHORS.gradeDeg, 2)}°`, reference: `Commissione ${f(PUBLISHED.gradeDeg, 2)}°`, dev: (ANCHORS.gradeDeg - PUBLISHED.gradeDeg) / 0.15, weight: 1, hard: false }),
    crit({ group: "Rilievo", label: "Gittata a Z207", value: `${f(plaza.predictedSlant207)} ft`, reference: `rilievo ${f(PUBLISHED.slant207)} ft`, dev: (plaza.predictedSlant207 - PUBLISHED.slant207) / 3, weight: 1, hard: false }),
    crit({ group: "Rilievo", label: "Declinazione a Z210", value: `${f(plaza.predictedDeg210, 2)}°`, reference: `rilievo ${f(PUBLISHED.deg210, 2)}°`, dev: (plaza.predictedDeg210 - PUBLISHED.deg210) / 0.4, weight: 1, hard: false }),
    crit({ group: "Rilievo", label: "Gittata a Z161", value: `${f(plaza.predictedSlant161)} ft`, reference: `rilievo ${f(PUBLISHED.slant161)} ft`, dev: (plaza.predictedSlant161 - PUBLISHED.slant161) / 4, weight: 1, hard: false }),
    crit({ group: "Rilievo", label: "Declinazione a Z161", value: `${f(plaza.predictedDeg161, 2)}°`, reference: `rilievo ${f(PUBLISHED.deg161, 2)}°`, dev: (plaza.predictedDeg161 - PUBLISHED.deg161) / 0.6, weight: 1, hard: false }),
    crit({ group: "Rilievo", label: "Cinepresa–capo a Z313", value: `${f(plaza.camera.distToHead)} ft`, reference: `laser 2013: ${PUBLISHED.cameraFt} ft`, dev: (plaza.camera.distToHead - PUBLISHED.cameraFt) / 1, weight: 0.5, hard: false }),
  ];
  return summarize(c);
}

/** Lo stesso metro applicato ai parametri del motore del 2004. */
export function rateEngine2004(): Rating {
  const P = PARAM_REFS;
  const E = ENGINE_2004;
  const c: Criterion[] = [
    crit({ group: "Parametri", label: "Velocità alla volata", value: `${f(E.v0Fps, 0)} ft/s`, reference: P.v0.src, dev: (E.v0Fps - P.v0.ref) / P.v0.tol, weight: 2, hard: false }),
    crit({ group: "Parametri", label: "Resistenza dell'aria", value: `assente: ${f(E.v0Fps, 0)} ft/s a 180 ft`, reference: P.v180.src, dev: (E.v0Fps - P.v180.ref) / P.v180.tol, weight: 1.5, hard: false, note: "vicino a 1904 solo perché parte già lenta" }),
    crit({ group: "Parametri", label: "Vento", value: "assente", reference: P.windMph.src, dev: (0 - P.windMph.ref) / P.windMph.tol, weight: 0.5, hard: false }),
    crit({ group: "Parametri", label: "Soglia dell'otturatore", value: `${f(E.boltS, 1)} s`, reference: P.boltMinS.src, dev: (E.boltS - P.boltMinS.ref) / P.boltMinS.tol, weight: 2, hard: false }),
    crit({ group: "Parametri", label: "Passo di integrazione", value: `${f(E.dt * 1000, 0)} ms, Eulero`, reference: "≤ 1 ms per risolvere 0,1 s di volo", dev: (E.dt - 0.001) / 0.01, weight: 0.5, hard: false }),
  ];
  return summarize(c);
}

function angleDiff(a: number, b: number): number {
  const d = ((((a - b) % 360) + 540) % 360) - 180;
  return d;
}

const rated = new WeakMap<ThesisResult, { env: Environment; tp: TerminalParams; rating: Rating }>();

/** Valutazione intera della tesi, rifatta solo se cambiano risultati o parametri: pagina e rapporto usano la stessa. */
export function thesisRating(thesis: Thesis, result: ThesisResult, env: Environment, tp: TerminalParams): Rating {
  const old = rated.get(result);
  if (old && old.env === env && old.tp === tp) return old.rating;
  const rating = rateThesis(thesis, result, env, tp);
  rated.set(result, { env, tp, rating });
  return rating;
}

/** Aderenza di una tesi ai vincoli del banco. I vincoli netti sono gli stessi che Elm conta come "fuori fascia". */
export function rateThesis(
  thesis: Thesis,
  result: ThesisResult,
  env: Environment,
  tp: TerminalParams = TERMINAL_DEFAULTS,
  opts: { fragments?: boolean; fragmentRuns?: number } = {},
): Rating {
  const c: Criterion[] = [];
  const boxes = buildingBoxes(plazaOf(env), env).filter((b) => b.name !== "deposito");
  for (const shot of result.shots) {
    const tag = `Z${shot.frame}`;
    c.push(
      crit({
        group: tag,
        label: "Traiettoria risolta",
        value: shot.solved ? "sì" : "no",
        reference: "scarto < 0,35 ft",
        dev: shot.solved ? 0 : INF,
        weight: 2,
        hard: true,
      }),
    );
    if (shot.aim !== "cordolo") {
      // Chioma: oltre 0,5 ft d'aria è libera; sotto −0,5 ft è ostruita.
      const dev = shot.gapFt >= 0.5 ? 0 : 1 + (0.5 - shot.gapFt) * 1.0;
      c.push(
        crit({
          group: tag,
          label: "Chioma della quercia",
          value: shot.gapFt >= 0 ? `${f(shot.gapFt)} ft d'aria` : `${f(-shot.gapFt)} ft dentro`,
          reference: "linea di mira libera",
          dev: shot.occlusion === "ostruita" ? Math.max(dev, 2.01) : shot.occlusion === "bordo" ? 1.5 : 0,
          weight: shot.shooter === "finestra" ? 2 : 0.5,
          hard: shot.shooter === "finestra",
          note: shot.shooter !== "finestra" ? "chioma tarata dalla finestra" : undefined,
        }),
      );
    }
    c.push(
      crit({
        group: tag,
        label: "Deposito in pianta",
        value: shot.throughBuilding ? "il raggio lo attraversa" : "non lo attraversa",
        reference: "il raggio non attraversa muri",
        dev: shot.throughBuilding ? INF : 0,
        weight: 2,
        hard: true,
      }),
    );
    if (shot.weapon !== "carcano" && shot.aim !== "cordolo") {
      const w = weaponOf(shot.weapon);
      const other = result.shots.some((x) => x.weapon === "carcano" && x.aim !== "cordolo");
      c.push(
        crit({
          group: tag,
          label: "Arma e proiettili recuperati",
          value: `${w.name}, ${f(w.grains, 0)} gr`,
          reference: "CE 399, 567 e 569: sparati dall'arma C2766, a esclusione di altre (Nicol)",
          dev: other ? 1.5 : 3,
          weight: 2,
          hard: false,
          note: other ? "di quest'altra arma non c'è nessun frammento attribuito" : "nessun colpo della tesi spiega i proiettili recuperati",
        }),
      );
    }
    if (shot.connallyMissIn !== null) {
      c.push(
        crit({
          group: tag,
          label: "Allineamento sul passeggero anteriore",
          value: `${f(shot.connallyMissIn)} in`,
          reference: `fascia ±${f(env.toleranceIn, 0)} in`,
          dev: Math.abs(shot.connallyMissIn) / env.toleranceIn <= 1 ? Math.abs(shot.connallyMissIn) / env.toleranceIn : 2.01 + Math.abs(shot.connallyMissIn) / env.toleranceIn - 1,
          weight: 1.5,
          hard: true,
        }),
      );
    }
    const blk = lineBlocked(shot.muzzle, shot.target, boxes);
    c.push(
      crit({
        group: tag,
        label: "Altri edifici sulla linea di tiro",
        value: blk.blocked ? `attraversa ${blk.by}` : blk.window ? `libera, da una finestra di ${blk.window}` : "libera",
        reference: "edifici del 1963 da OSM (deposito escluso: Dal-Tex e isolato, County Records, isolato Elm–Houston sud-est, Old Red, Purse), sottopasso",
        dev: blk.blocked ? INF : 0,
        weight: 2,
        hard: true,
      }),
    );
    if (shot.aim === "capo") {
      const c0 = capoPoint(shot.frame, env);
      const v = dirToCar(shot.frame, env, shot.samples[shot.samples.length - 1]?.vel ?? { s: 1, y: 0, z: 0 });
      const vl = Math.hypot(v.s, v.y, v.z) || 1;
      const mis = entryMismatchDeg({ s: v.s / vl, y: v.y / vl, z: v.z / vl }, worldToCar(shot.frame, env, shot.target), { s: c0.s + 0.05, y: c0.y, z: c0.z }, 0.31, { yawDeg: tp.headYawDeg, pitchDeg: tp.headPitchDeg, rollDeg: tp.headRollDeg }, anatomyFor(tp.entryHigh));
      c.push(
        crit({
          group: tag,
          label: "Ingresso nel cranio coerente con l'autopsia",
          value: `${f(mis, 0)}° dal foro anatomico (${anatomyLabel(tp.entryHigh)}; testa: rotazione ${f(tp.headYawDeg, 0)}°, flessione ${f(tp.headPitchDeg, 0)}°)`,
          reference: "foro d'ingresso nella parte posteriore del cranio, uscita sul lato destro",
          dev: mis / 20,
          weight: 1.5,
          hard: false,
          note: "posizione anatomica dei fori: schema; postura regolabile, cerca con «Analisi dello scarto»",
        }),
      );
    }
    const body = traceBodies(shot, env, tp);
    if (shot.aim === "dorso" && body.passages[0] && !body.passages[0].lodged) {
      const vOut = body.passages[0].vOut;
      const mid = (EVIDENCE_REF.neckExitLo + EVIDENCE_REF.neckExitHi) / 2;
      c.push(
        crit({
          group: tag,
          label: "Velocità all'uscita dal primo corpo",
          value: `${f(vOut, 0)} ft/s`,
          reference: `Commissione: ${EVIDENCE_REF.neckExitLo}–${EVIDENCE_REF.neckExitHi} ft/s`,
          dev: Math.max(0, Math.abs(vOut - mid) - 3.5) / 40,
          weight: 1,
          hard: false,
          note: "taratura del modello terminale: Cd stabile 0,26 su un tragitto di ~6 in (Rapporto: ~5½ in)",
        }),
      );
      // Uscita dal collo: il referto la pone sul 3°–4° anello tracheale, cioè sulla linea mediana (trachea larga ~1 in).
      if (body.passages[0].occupant.includes("JFK")) {
        const midY = env.yTrack - (env.jfkMidlineLeftFt ?? 0);
        const exitIn = (body.passages[0].exit.y - midY) * 12;
        c.push(
          crit({
            group: tag,
            label: "Uscita dal collo sulla linea mediana",
            value: `${f(Math.abs(exitIn), 1)} in a ${exitIn >= 0 ? "destra" : "sinistra"} della linea mediana`,
            reference: "referto d'autopsia: collo anteriore basso, al livello del 3° e 4° anello tracheale (poi tracheotomia)",
            dev: Math.max(0, Math.abs(exitIn) - 0.5) / 1.5,
            weight: 1,
            hard: false,
            note: "linea mediana 5,8 cm a sinistra della ferita al dorso: dalle distanze del referto da mastoide e acromion, con punti di repere stimati",
          }),
        );
      }
      // Il Governatore deve stare seduto sul suo strapuntino (Kelley: bordo destro a 6 in dalla porta; larghezza 20,5 in).
      {
        const band = jumpSeatBand();
        const mid = connallyMidlineIn(env);
        const out = mid < band.midMinIn ? band.midMinIn - mid : mid > band.midMaxIn ? mid - band.midMaxIn : 0;
        c.push(
          crit({
            group: tag,
            label: "Governatore seduto sullo strapuntino",
            value: `linea mediana ${f(mid, 1)} in a destra dell'asse dell'auto${out > 0 ? `, ${f(out, 1)} in fuori` : ""}`,
            reference: `strapuntino da ${f(band.leftIn, 1)} a ${f(band.rightIn, 1)} in: bordo destro a 6 in dalla porta (Kelley), larghezza 20,5 in (disegno Hess & Eisenhardt, seconda mano); bacino ±7 in`,
            dev: out / 2,
            weight: 1,
            hard: false,
            note: "interno largo ~74,8 in (schema dalla larghezza esterna del museo)",
          }),
        );
      }
      // Distanza fra i due dorsi lungo l'auto: sedile posteriore + 8 ½ in fra i sedili (Kelley) + schienale dello strapuntino.
      {
        const bb = backToBackBand();
        const d = env.connallyFwd * 12;
        const out = d < bb.minIn ? bb.minIn - d : d > bb.maxIn ? d - bb.maxIn : 0;
        c.push(
          crit({
            group: tag,
            label: "Distanza fra i dorsi del Presidente e del Governatore",
            value: `${f(d, 1)} in${out > 0 ? `, ${f(out, 1)} in fuori` : ""}`,
            reference: `${f(bb.minIn, 1)}–${f(bb.maxIn, 1)} in: sedile posteriore 16–21 in (non documentato) + 8 ½ in fra i sedili (Kelley) + schienale dello strapuntino ~1 in`,
            dev: out / 2,
            weight: 1,
            hard: false,
            note: "con entrambi appoggiati agli schienali",
          }),
        );
      }
      // Posizione relativa dei due uomini misurata dall'HSCA sulle fotografie.
      {
        const h = hscaComparison(body, env);
        if (h) {
          const H = HSCA_POSITION;
          const latOut = h.leftCm < H.leftCm[0] ? H.leftCm[0] - h.leftCm : h.leftCm > H.leftCm[1] ? h.leftCm - H.leftCm[1] : 0;
          c.push(
            crit({
              group: tag,
              label: "Posizione relativa dei due uomini (HSCA)",
              value: `Governatore ${f(h.leftCm, 1)} cm a sinistra; dalla gola al dorso ${f(h.neckToBackCm, 0)} cm, dislivello ${f(h.dropCm, 1)} cm`,
              reference: `HSCA (vol. VI): ${f(H.leftCm[0], 1)}–${f(H.leftCm[1], 1)} cm a sinistra di una linea in avanti dal Presidente; ~${H.neckToBackCm} cm; ${f(H.dropCm, 1)} cm`,
              dev: Math.max(latOut / 5, Math.abs(h.neckToBackCm - H.neckToBackCm) / 6, Math.abs(h.dropCm - H.dropCm) / 4),
              weight: 1,
              hard: false,
              note: `misure fotogrammetriche dell'HSCA a Zapruder 190; nel modello il colpo al dorso è a Z${shot.frame}`,
            }),
          );
        }
      }
      const cc = connallyCheck(body, shot.frame, env);
      // Il colpo al dorso deve attraversare il torace del Governatore (Rapporto Warren: quinta costola, uscita sotto il
      // capezzolo destro). Senza questo criterio, una ricostruzione che lo manca perderebbe solo i criteri che non si
      // possono più calcolare e salirebbe di indice.
      c.push(
        crit({
          group: tag,
          label: "Torace del Governatore attraversato",
          value: cc ? "sì" : "mancato: il proiettile non attraversa il torace del Governatore",
          reference: "ferita d'ingresso sul dorso, quinta costola fratturata, uscita sotto il capezzolo destro",
          dev: cc ? 0 : 3,
          weight: 2,
          hard: false,
        }),
      );
      if (cc) {
        c.push(
          crit({
            group: tag,
            label: "Declinazione nel torace del Governatore (rispetto al corpo)",
            value: `${f(cc.declBodyDeg, 1)}° (busto: rotazione ${f(env.connallyYawDeg ?? 0, 0)}°, inclinazione ${f(env.connallyLeanDeg ?? 0, 0)}°)`,
            reference: "medici: ~25° dall'ingresso sul dorso all'uscita, misurati da seduto eretto",
            dev: Math.abs(cc.declBodyDeg - 25) / 5,
            weight: 1,
            hard: false,
            note: "la Commissione ammette una leggera deviazione sulla quinta costola o un'inclinazione all'indietro",
          }),
        );
        c.push(
          crit({
            group: tag,
            label: "Ingresso nel dorso del Governatore",
            value: `${f(cc.entryRightIn, 1)} in a destra della linea mediana`,
            reference: "foro della giacca: 7 ¼ in a destra della linea mediana",
            dev: Math.abs(cc.entryRightIn - 7.25) / 3,
            weight: 1,
            hard: false,
          }),
        );
        c.push(
          crit({
            group: tag,
            label: "Uscita sotto il capezzolo destro",
            value: `${f(cc.exitRightIn, 1)} in a destra della linea mediana`,
            reference: "sotto il capezzolo destro (~3–4 in a destra: schema anatomico)",
            dev: Math.abs(cc.exitRightIn - 3.5) / 3,
            weight: 1,
            hard: false,
          }),
        );
        // Polso (posizione dedotta dal tragitto) e coscia sinistra.
        const dw = deduceWrist(shot, env, tp);
        const tr2 = traceBodies(shot, dw.env, tp);
        const sq = connallySequence(tr2, shot.frame, dw.env);
        if (sq) {
          c.push(
            crit({
              group: tag,
              label: "Imbardata all'ingresso nel Governatore",
              value: `${f(sq.chestYawInDeg, 0)}°`,
              reference: "foro della giacca 5/8 × 1/4 in, allungato: ~20° (stima); la Commissione: il proiettile imbardava fra i due uomini",
              dev: Math.abs(sq.chestYawInDeg - 20) / 10,
              weight: 0.5,
              hard: false,
            }),
          );
          c.push(
            crit({
              group: tag,
              label: "Perdita di velocità nel torace del Governatore",
              value: `${f(sq.chestLoss, 0)} ft/s (esce a ${f(sq.chestVOut, 0)})`,
              reference: "prove: ~400 ft/s con proiettile intatto, di più se imbarda",
              dev: Math.max(0, 400 - sq.chestLoss) / 100,
              weight: 1,
              hard: false,
              note: "quinta costola tarata sulle capre: 265 ft/s persi con una costola colpita (Olivier, 5 H 80); lo spessore della capra è dedotto",
            }),
          );
          c.push(
            crit({
              group: tag,
              label: "Polso destro sul tragitto",
              value: dw.ok ? `raggiungibile: ${f(dw.reachFt * 12, 0)} in dalla spalla destra` : `fuori portata: ${f(dw.reachFt * 12, 0)} in dalla spalla`,
              reference: "ingresso sul dorso del polso, uscita sul palmo; posizione del polso non documentata (dedotta)",
              dev: dw.ok ? 0 : 2.5,
              weight: 1,
              hard: false,
            }),
          );
          const req = thighRequirement(tr2, shot.frame, dw.env, tp);
          const thighHit = sq.thigh?.left;
          const vth = thighHit ? sq.thigh!.vIn : req?.vArrive ?? NaN;
          // velocità d'ingresso perché si fermi entro 1,5 in, di traverso (il caso più favorevole)
          const vMax = vForDepth(1.5, 90, tp);
          const shallow = thighHit && sq.thigh!.lodged && sq.thigh!.depthIn <= 1.5;
          c.push(
            crit({
              group: tag,
              label: "Coscia sinistra: fermato a poca profondità",
              value: thighHit
                ? `colpita a ${f(vth, 0)} ft/s, ${shallow ? "fermato" : "penetra"} (${f(sq.thigh!.depthIn, 1)} in)`
                : req
                  ? `servirebbe una deviazione di ${f(req.deflectionDeg, 0)}° sul polso; arriverebbe a ~${f(vth, 0)} ft/s`
                  : "il tragitto non arriva al polso",
              reference: `puntura 5–6 in sopra il ginocchio sinistro, poco danno, «fermato dopo la pelle»: ingresso fra ~${f(vSkinAt(180, tp), 0)} e ~${f(vForDepth(1.5, 180, tp), 0)} ft/s di base (perfora la pelle ma si ferma entro 1,5 in), sotto ~${f(vMax, 0)} di traverso`,
              dev: shallow ? 0 : !Number.isFinite(vth) ? 2.5 : 1.5 + Math.min(1.5, (vth - vMax) / 500),
              weight: 1,
              hard: false,
              note: "velocità d'arresto dal modello di Poncelet (resistenza del tessuto 1 MPa): stima",
            }),
          );
        }
      }
    }
    c.push(
      crit({
        group: tag,
        label: "Primo corpo colpito",
        value: body.firstHit ? `${body.firstHit}, ${body.passages[0]!.part}` : "nessuno",
        reference: shot.aim === "cordolo" ? "nessun occupante sul percorso" : `mirato: ${body.intended}`,
        dev: body.firstIsIntended ? 0 : 2.5,
        weight: 1.5,
        hard: false,
        note: body.passages.length > 1 ? `poi ${body.passages.slice(1).map((p) => `${p.occupant.split(" (")[0]} · ${p.part}`).join(", ")}` : undefined,
      }),
    );
    c.push(
      crit({
        group: tag,
        label: "Postazione",
        value: shot.shooterLabel,
        reference: "rilevata nel 1964 o derivata da misure pubblicate",
        dev: shot.shooter === "finestra" || shot.shooter === "staccionata" ? 0 : 1.5,
        weight: 0.5,
        hard: false,
        note: shot.shooter === "daltex" ? "schema, non rilievo" : shot.shooter === "libero" ? "punto posato a mano" : undefined,
      }),
    );
    c.push(
      crit({
        group: tag,
        label: "Posizione dell'auto",
        value: shot.extrapolated ? "estrapolata" : "fra stazioni misurate",
        reference: "Z161–Z313",
        dev: shot.extrapolated ? 1.5 : 0,
        weight: 0.5,
        hard: false,
      }),
    );
  }
  // Reperti dell'auto: incrinatura interna del parabrezza (senza foro) e ammaccatura della cornice.
  {
    const traces = result.shots.map((shot) => ({ shot, tr: traceBodies(shot, env, tp) })).filter((x) => x.tr.marks);
    if (traces.length) {
      const hits = traces.filter((x) => x.tr.marks!.crack.inCone || x.tr.marks!.dent.inCone);
      const best = traces
        .map((x) => Math.min(x.tr.marks!.crack.offAxisIn - x.tr.marks!.crack.coneRadiusIn, x.tr.marks!.dent.offAxisIn - x.tr.marks!.dent.coneRadiusIn))
        .reduce((a, b) => Math.min(a, b), Infinity);
      c.push(
        crit({
          group: "Reperti dell'auto",
          label: "Parabrezza e cornice cromata",
          value: hits.length ? `nel cono di ${hits.map((x) => `Z${x.shot.frame}`).join(", ")}` : `fuori da ogni cono (≥ ${f(Math.max(0, best), 0)} in oltre il bordo)`,
          reference: "i segni devono stare nel cono 3σ di almeno un colpo (posizioni dei segni schematiche: al massimo «bordo»)",
          dev: hits.length ? 0 : 1.5 + Math.min(0.45, Math.max(0, best) / 24),
          weight: 1,
          hard: false,
          note: "senza foro: compatibile solo con un frammento lento, non con un proiettile intero",
        }),
      );
    }
  }
  // Frammenti: un colpo che si rompe nell'osso deve poter incrinare il parabrezza senza forarlo.
  {
    const frag = opts.fragments === false ? [] : result.shots.map((shot) => ({ shot, f: fragmentStats(shot, env, tp, opts.fragmentRuns ?? 30) })).filter((x) => x.f.breaks);
    if (frag.length) {
      const best = frag.reduce((a, b) => (b.f.pCrack * (1 - b.f.pPierce) > a.f.pCrack * (1 - a.f.pPierce) ? b : a));
      const q = best.f.pCrack * (1 - best.f.pPierce);
      c.push(
        crit({
          group: "Reperti dell'auto",
          label: "Frammenti sul parabrezza e sulla cornice",
          value: `Z${best.shot.frame}: incrina ${f(100 * best.f.pCrack, 0)}%, fora ${f(100 * best.f.pPierce, 0)}%, ammacca la cornice ${f(100 * best.f.pDent, 0)}%`,
          reference: "almeno un frammento incrina il vetro senza forarlo",
          dev: q >= 0.1 ? 0 : q >= 0.02 ? 1.5 : 2.5,
          weight: 1.5,
          hard: false,
          note: "30 frammentazioni casuali; parametri della frammentazione modificabili",
        }),
      );
      // La traccia sul vetro è un piccolo residuo: conta se almeno un frammento incrina il vetro vicino al punto
      // misurato, non dove cade la media (dominata dai frammenti grandi, che secondo i reperti finirono sul sedile).
      {
        const near = frag.map((x) => ({ x, f6: fragmentStats(x.shot, env, tp, 40, 313, 6) })).reduce((p, q) => (q.f6.pCrackNear > p.f6.pCrackNear ? q : p));
        const pn = near.f6.pCrackNear;
        c.push(
          crit({
            group: "Reperti dell'auto",
            label: "Traccia nel punto misurato da Frazier",
            value: `Z${near.x.shot.frame}: un frammento incrina il vetro entro 6 in dal punto nel ${f(100 * pn, 1)}% delle rotture`,
            reference: `Frazier: ${f(tp.crackFromTopIn, 1)} in dall'alto, ${f(tp.crackFromLeftIn, 0)} in dal lato guida`,
            dev: pn >= 0.05 ? 0 : pn > 0 ? 1.5 : 2,
            weight: 1,
            hard: false,
            note: "40 rotture: stima grezza; «Analizza lo scarto» ne usa 400. Vetro di dimensioni schematiche",
          }),
        );
      }
      const seat = frag.reduce((a, b) => (b.f.pBigOnSeat > a.f.pBigOnSeat ? b : a));
      c.push(
        crit({
          group: "Reperti dell'auto",
          label: "Frammenti grandi sul sedile anteriore",
          value: `Z${seat.shot.frame}: entrambi sul sedile ${f(100 * seat.f.pBigOnSeat, 0)}%, sui lati dei reperti ${f(100 * seat.f.pSidesMatch, 0)}%`,
          reference: `${f(EVIDENCE_REF.noseGrains, 1)} gr accanto all'autista e ${f(EVIDENCE_REF.baseGrains, 1)} gr lungo il lato destro`,
          dev: seat.f.pBigOnSeat >= 0.2 ? 0 : seat.f.pBigOnSeat >= 0.03 ? 1.5 : 2.5,
          weight: 1,
          hard: false,
          note: "dipende dall'ipotesi di postura del passeggero anteriore e dagli schemi dei sedili",
        }),
      );
    }
  }
  for (const bolt of result.bolts) {
    c.push(
      crit({
        group: "Otturatore",
        label: `${bolt.a} → ${bolt.b}`,
        value: `${f(bolt.dt, 2)} s`,
        reference: `soglia ${f(env.boltMinS, 1)} s`,
        dev: bolt.status === "sopra" ? 0 : bolt.status === "cavallo" ? 1.5 : 2.01 + (env.boltMinS - bolt.dt) / 0.3,
        weight: 2,
        hard: true,
      }),
    );
  }
  void thesis;
  return summarize(c);
}

export interface Compare2004 {
  id: string;
  frame: number;
  tofElm: number;
  tof2004: number;
  speedElm: number;
  speed2004: number;
  energyElm: number;
  energy2004: number;
  /** Quanto sotto il punto mirato arriva il colpo mirando dritto: modello Elm in aria ferma vs 2004. */
  dropElmIn: number;
  drop2004In: number;
  leadElmFt: number;
  lead2004Ft: number;
  path2004: ReturnType<typeof shot2004>["path"];
}

/** Rifà gli stessi colpi con la fisica del gioco del 2004. */
export function compareWith2004(result: ThesisResult, env: Environment): Compare2004[] {
  return result.shots.map((shot: ShotResult) => {
    const g = shot2004(shot.muzzle, shot.target);
    const moving = shot.aim !== "cordolo";
    return {
      id: shot.id,
      frame: shot.frame,
      tofElm: shot.tof,
      tof2004: g.tof,
      speedElm: shot.impactSpeed,
      speed2004: g.impactSpeed,
      energyElm: shot.energyFtLb,
      energy2004: g.energyFtLb,
      dropElmIn: -Math.tan((shot.holdoverMoa / 60) * (Math.PI / 180)) * shot.slantFt * 12,
      drop2004In: g.dropIn,
      leadElmFt: shot.leadFt,
      lead2004Ft: moving ? g.tof * segmentAt(shot.frame).feetPerFrame * env.fps : 0,
      path2004: g.path,
    };
  });
}

/** Coppie di colpi che il gioco permetteva ma la soglia documentata no. */
export function boltsAllowedOnlyBy2004(result: ThesisResult): string[] {
  return result.bolts
    .filter((b) => b.dt >= ENGINE_2004.boltS && b.dt < PARAM_REFS.boltMinS.ref)
    .map((b) => `${b.a} → ${b.b}`);
}
