/**
 * Analisi dello scarto fra i frammenti simulati del colpo alla testa e la traccia di piombo
 * misurata da Frazier sul parabrezza.
 *
 *  1. Retroproiezione: la retta dalla traccia attraverso la testa, prolungata all'indietro, dice da
 *     dove dovrebbe venire un frammento che viaggia dritto fino alla traccia; cosa incontra.
 *  2. Deviazione richiesta: angolo fra la direzione del proiettile all'impatto e la direzione
 *     testa → traccia; probabilità con la rosa dei frammenti (Rayleigh: P(θ ≥ x) = e^(−x²/2σ²)).
 *  3. Sensibilità: un parametro alla volta, punto medio d'impatto dei frammenti sul vetro.
 */
import { TERMINAL_DEFAULTS, carCenterY, carGlass, connallyCheck, firstObstacleInCar, fragmentStats, traceBodies, type TerminalParams } from "./body.ts";
import { ANCHORS, capoCar as capoPoint, carToWorld, dirToCar, dorsoCar, evaluateThesis, n, plazaOf, worldToCar, type Environment, type ShotResult, type Thesis, type Vec } from "./model.ts";
import { buildingBoxes } from "./obstacles.ts";
import { elmAtChord } from "./elmcurve.ts";
import { ANATOMY_DEFAULT, ANATOMY_HIGH, anatomyFor, entryMismatchDeg, sprayAxis } from "./head.ts";
import { terrainZ } from "./terrain.ts";

const sub = (a: Vec, b: Vec): Vec => ({ s: a.s - b.s, y: a.y - b.y, z: a.z - b.z });
const len = (a: Vec) => Math.hypot(a.s, a.y, a.z);
const norm = (a: Vec): Vec => {
  const l = len(a) || 1;
  return { s: a.s / l, y: a.y / l, z: a.z / l };
};
const dot = (a: Vec, b: Vec) => a.s * b.s + a.y * b.y + a.z * b.z;
const deg = (r: number) => (r * 180) / Math.PI;

export interface BackHit {
  /** ostacolo; `what` aggiunge il piano */
  name: string;
  what: string;
  at: Vec;
  distFt: number;
}

export interface BackProjection {
  frame: number;
  mark: Vec;
  head: Vec;
  /** direzione richiesta testa → traccia */
  toMark: Vec;
  /** direzione del proiettile all'impatto */
  bulletDir: Vec;
  /** angolo fra le due, gradi */
  deflectionDeg: number;
  /** componente orizzontale (− = verso sinistra dell'auto, cioè verso −y) e verticale (− = verso il basso) */
  deflLeftRightDeg: number;
  deflUpDownDeg: number;
  /** probabilità che un frammento devii almeno tanto: grandi (σ/2) e piccoli (σ) */
  pBig: number;
  pSmall: number;
  /** retta all'indietro: azimut sulla pianta del banco e elevazione */
  azimuthDeg: number;
  elevationDeg: number;
  firstHit: BackHit | null;
  /** distanza minima della retta dalle postazioni note */
  nearest: { name: string; missFt: number; along: number }[];
  /** con il punto d'uscita ovunque nel capo: cosa incontrano le rette (quote) */
  spread: { what: string; share: number }[];
  /** punti della retta da disegnare (dalla traccia al primo ostacolo) */
  line: Vec[];
}

function firstObstacle(from: Vec, dir: Vec, env: Environment, maxFt = 1200): BackHit | null {
  const plaza = plazaOf(env);
  const boxes = buildingBoxes(plaza, env);
  for (let t = 2; t < maxFt; t += 0.5) {
    const p = { s: from.s + dir.s * t, y: from.y + dir.y * t, z: from.z + dir.z * t };
    if (p.z < terrainZ(p.s, p.y, plaza.overpassS)) return { name: "terreno", what: "terreno", at: p, distFt: t };
    for (const b of boxes) {
      if (p.s > b.s0 && p.s < b.s1 && p.y > b.y0 && p.y < b.y1 && p.z > b.z0 && p.z < b.z1) {
        const floor = Math.max(1, Math.round((p.z - b.z0) / 12));
        return { name: b.name, what: `${b.name}${b.name === "deposito" || b.name === "Dal-Tex" ? `, ~${floor}° piano` : ""}`, at: p, distFt: t };
      }
    }
  }
  return null;
}

export function backProject(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS, seed = 5): BackProjection {
  const g = carGlass(shot.frame, env, tp);
  const plaza = plazaOf(env);
  // Deviazione nel sistema dell'auto; retta all'indietro e ostacoli nella piazza.
  const headCar = capoPoint(shot.frame, env);
  const markCar = g.crack;
  const toMark = norm(sub(markCar, headCar));
  const last = shot.samples[shot.samples.length - 1]?.vel ?? sub(shot.target, shot.muzzle);
  const bulletDir = norm(dirToCar(shot.frame, env, last));
  const head = carToWorld(shot.frame, env, headCar);
  const mark = carToWorld(shot.frame, env, markCar);
  const toMarkW = norm(sub(mark, head));
  const back = { s: -toMarkW.s, y: -toMarkW.y, z: -toMarkW.z };
  const deflection = deg(Math.acos(Math.max(-1, Math.min(1, dot(bulletDir, toMark)))));
  const azB = Math.atan2(bulletDir.y, bulletDir.s);
  const azM = Math.atan2(toMark.y, toMark.s);
  let lr = deg(azM - azB);
  lr = ((lr % 360) + 540) % 360 - 180;
  const elB = Math.asin(bulletDir.z);
  const elM = Math.asin(toMark.z);
  const sigma = tp.fragSpreadDeg;
  const ray = (x: number, s: number) => Math.exp(-(x * x) / (2 * s * s));
  const hit = firstObstacle(head, back, env);
  const known = [
    { name: "finestra SE del 6° piano", pos: plaza.muzzle },
    { name: "staccionata", pos: plaza.fence.pos },
    { name: "Dal-Tex (schema)", pos: { s: env.daltexS, y: env.daltexY, z: env.daltexZ } },
  ];
  const nearest = known.map((k) => {
    const v = sub(k.pos, head);
    const along = dot(v, back);
    const miss = len(sub(v, { s: back.s * along, y: back.y * along, z: back.z * along }));
    return { name: k.name, missFt: along > 0 ? miss : Infinity, along };
  });
  // Punto di uscita incerto: campioni nel capo (raggio 0,31 ft).
  let r = seed >>> 0;
  const rand = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  const count = new Map<string, number>();
  const N = 120;
  for (let i = 0; i < N; i++) {
    let q: Vec;
    do q = { s: rand() * 2 - 1, y: rand() * 2 - 1, z: rand() * 2 - 1 };
    while (len(q) > 1);
    const h = { s: head.s + q.s * 0.31, y: head.y + q.y * 0.31, z: head.z + q.z * 0.31 };
    const d = norm(sub(h, mark));
    const fh = firstObstacle(h, d, env);
    const k = fh ? fh.name : "nessun ostacolo entro 1200 ft (cielo)";
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const end = hit ? hit.at : { s: head.s + back.s * 600, y: head.y + back.y * 600, z: head.z + back.z * 600 };
  return {
    frame: shot.frame,
    mark,
    head,
    toMark,
    bulletDir,
    deflectionDeg: deflection,
    deflLeftRightDeg: lr,
    deflUpDownDeg: deg(elM - elB),
    pBig: ray(deflection, sigma / 2),
    pSmall: ray(deflection, sigma),
    azimuthDeg: deg(Math.atan2(back.y, back.s)),
    elevationDeg: deg(Math.asin(back.z)),
    firstHit: hit,
    nearest: nearest.sort((a, b) => a.missFt - b.missFt),
    spread: [...count.entries()].map(([what, n]) => ({ what, share: n / N })).sort((a, b) => b.share - a.share),
    line: [mark, head, end],
  };
}

export interface SensRow {
  label: string;
  fromTop: number;
  fromLeft: number;
  dist: number;
  pCrack: number;
  pNear: number;
  pPierce: number;
}

/** Un parametro alla volta; ogni riga è la frammentazione rifatta con quella sola modifica. */
export function* sensitivity(thesis: Thesis, shotId: string, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS, runs = 200): Generator<SensRow> {
  const variants: { label: string; env?: Partial<Environment>; tp?: Partial<TerminalParams>; frame?: number }[] = [
    { label: "Valori correnti" },
    { label: "JFK a 1,6 ft dall'asse (più verso il centro)", env: { jfkFromCenter: 1.6 } },
    { label: "JFK a 2,6 ft dall'asse (contro la porta)", env: { jfkFromCenter: 2.6 } },
    { label: "Auto 0,5 ft più a nord sulla strada", env: { yTrack: env.yTrack + 0.5 } },
    { label: "Auto 0,5 ft più a sud sulla strada", env: { yTrack: env.yTrack - 0.5 } },
    { label: "Parabrezza largo 60 in", tp: { wsWidthIn: 60 } },
    { label: "Parabrezza largo 66 in (grezzo intero)", tp: { wsWidthIn: 66 } },
    { label: "Parabrezza alto 17,4 in (quasi verticale)", tp: { wsHeightIn: 17.4 } },
    { label: "Parabrezza alto 28 in (molto inclinato)", tp: { wsHeightIn: 28 } },
    { label: "Rosa dei frammenti 6°", tp: { fragSpreadDeg: 6 } },
    { label: "Rosa dei frammenti 25°", tp: { fragSpreadDeg: 25 } },
    { label: "Rosa dei frammenti 40°", tp: { fragSpreadDeg: 40 } },
    { label: "Rottura all'uscita dal cranio", tp: { fragAtExit: 1 } },
    { label: "Passeggero anteriore eretto (nessuna postura)", env: { slumpFrame: 9999 } },
    { label: "Combinazione: rosa 25°, vetro 60 in, JFK a 1,6 ft", env: { jfkFromCenter: 1.6 }, tp: { fragSpreadDeg: 25, wsWidthIn: 60 } },
    { label: "Colpo a Z312", frame: -1 },
    { label: "Colpo a Z314", frame: 1 },
  ];
  for (const v of variants) {
    const e = { ...env, ...v.env } as Environment;
    const t = { ...tp, ...v.tp };
    const th: Thesis = {
      ...thesis,
      shots: thesis.shots.map((s) => (s.id === shotId && v.frame ? { ...s, frame: s.frame + v.frame } : s)),
    };
    const res = evaluateThesis(th, e, plazaOf(e));
    const shot = res.shots.find((s) => s.id === shotId)!;
    const f = fragmentStats(shot, e, t, runs, 99, 6);
    const gh = f.glassHits;
    yield {
      label: v.label,
      fromTop: gh?.fromTop ?? NaN,
      fromLeft: gh?.fromLeft ?? NaN,
      dist: gh ? Math.hypot(gh.fromTop - t.crackFromTopIn, gh.fromLeft - t.crackFromLeftIn) : NaN,
      pCrack: f.pCrack,
      pNear: f.pCrackNear,
      pPierce: f.pPierce,
    };
  }
}

export interface PoseCell {
  yaw: number;
  pitch: number;
  /** scarto dell'ingresso dal foro anatomico, gradi */
  entryDeg: number;
  /** distanza dalla traccia del punto in cui l'asse della rosa incontra il vetro, pollici (Infinity se non lo incontra) */
  markIn: number;
}

export interface PoseSearch {
  yaws: number[];
  pitches: number[];
  cells: PoseCell[];
  /** migliore postura con ingresso coerente (entro entryTolDeg) */
  best: PoseCell | null;
  /** postura con ingresso più coerente in assoluto */
  bestEntry: PoseCell;
  entryTolDeg: number;
}

/** Griglia rotazione × flessione: coerenza dell'ingresso e direzione della rosa verso la traccia. */
export function poseSearch(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS, entryTolDeg = 20): PoseSearch {
  const g = carGlass(shot.frame, env, tp);
  const c = capoPoint(shot.frame, env);
  const center = { s: c.s + 0.05, y: c.y, z: c.z };
  const last = shot.samples[shot.samples.length - 1]?.vel ?? sub(shot.target, shot.muzzle);
  const bd = norm(dirToCar(shot.frame, env, last));
  const targetCar = worldToCar(shot.frame, env, shot.target);
  const anat = anatomyFor(tp.entryHigh);
  const yaws: number[] = [];
  const pitches: number[] = [];
  for (let y = -90; y <= 90; y += 5) yaws.push(y);
  for (let p = -30; p <= 50; p += 5) pitches.push(p);
  const cells: PoseCell[] = [];
  for (const pitch of pitches) {
    for (const yaw of yaws) {
      const pose = { yawDeg: yaw, pitchDeg: pitch, rollDeg: tp.headRollDeg };
      const entryDeg = entryMismatchDeg(bd, targetCar, center, 0.31, pose, anat);
      const ax = sprayAxis(bd, pose, tp.sprayWeight, anat);
      // intersezione dell'asse con il piano del vetro
      const dn = ax.s * g.n.s + ax.z * g.n.z;
      let markIn = Infinity;
      if (dn > 1e-6) {
        const t = ((g.bottom.s - center.s) * g.n.s + (g.bottom.z - center.z) * g.n.z) / dn;
        if (t > 0) {
          const p = { s: center.s + ax.s * t, y: center.y + ax.y * t, z: center.z + ax.z * t };
          const up = (p.s - g.bottom.s) * g.u.s + (p.z - g.bottom.z) * g.u.z;
          if (up >= -0.5 && up <= g.heightFt + 0.5 && Math.abs(p.y - g.cy) <= g.halfW + 0.5) markIn = len(sub(p, g.crack)) * 12;
        }
      }
      cells.push({ yaw, pitch, entryDeg, markIn });
    }
  }
  const ok = cells.filter((x) => x.entryDeg <= entryTolDeg && Number.isFinite(x.markIn));
  const best = ok.length ? ok.reduce((a, b) => (b.markIn < a.markIn ? b : a)) : null;
  const bestEntry = cells.reduce((a, b) => (b.entryDeg < a.entryDeg ? b : a));
  return { yaws, pitches, cells, best, bestEntry, entryTolDeg };
}

export interface TorsoCell {
  yaw: number;
  lean: number;
  hit: boolean;
  declBodyDeg: number;
  entryRightIn: number;
  exitRightIn: number;
  wrist: boolean;
  thigh: boolean;
  /** somma degli scarti normalizzati (più basso = più coerente); Infinity se il torace non è colpito */
  score: number;
}

export interface TorsoSearch {
  yaws: number[];
  leans: number[];
  cells: TorsoCell[];
  best: TorsoCell | null;
  frame: number;
}

/** Griglia rotazione × inclinazione del busto del Governatore per il colpo al dorso. */
export function torsoSearch(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS): TorsoSearch {
  const yaws: number[] = [];
  const leans: number[] = [];
  for (let y = -20; y <= 70; y += 5) yaws.push(y);
  for (let l = -20; l <= 30; l += 5) leans.push(l);
  const cells: TorsoCell[] = [];
  for (const lean of leans) {
    for (const yaw of yaws) {
      const e = { ...env, connallyYawDeg: yaw, connallyLeanDeg: lean };
      const tr = traceBodies(shot, e, tp);
      const cc = connallyCheck(tr, shot.frame, e);
      if (!cc) {
        cells.push({ yaw, lean, hit: false, declBodyDeg: NaN, entryRightIn: NaN, exitRightIn: NaN, wrist: false, thigh: false, score: Infinity });
        continue;
      }
      const score = Math.abs(cc.declBodyDeg - 25) / 5 + Math.abs(cc.entryRightIn - 7.25) / 3 + Math.abs(cc.exitRightIn - 3.5) / 3 + (cc.wrist ? 0 : 0.75) + (cc.thigh ? 0 : 0.75);
      cells.push({ yaw, lean, hit: true, ...cc, score });
    }
  }
  const hits = cells.filter((c) => c.hit);
  return { yaws, leans, cells, best: hits.length ? hits.reduce((a, b) => (b.score < a.score ? b : a)) : null, frame: shot.frame };
}

// ------------------------------------------------------------------ direzione dei frammenti

export interface DirectionLever {
  label: string;
  /** cosa servirebbe */
  needs: string;
  /** gradi di scarto chiusi con il valore indicato */
  closesDeg: number;
  /** prezzo rispetto ad altri reperti */
  cost: string;
}

export interface DirectionBudget {
  /** posizione laterale della testa e della traccia rispetto all'asse dell'auto, pollici (+ = destra) */
  headLatIn: number;
  markLatIn: number;
  /** distanza in avanti dalla testa alla traccia, ft */
  aheadFt: number;
  /** azimut nel sistema dell'auto, gradi (+ = verso destra, 0 = dritto avanti) */
  bulletAzDeg: number;
  pathAzDeg: number;
  axisAzDeg: number;
  needAzDeg: number;
  /** elevazioni, gradi */
  axisElDeg: number;
  needElDeg: number;
  /** asse della rosa meno direzione richiesta: + = la rosa va troppo a destra */
  gapDeg: number;
  levers: DirectionLever[];
}

const it = (x: number, d = 0) => n(x, d);
const latIn = (x: number) => (Math.abs(x) < 0.5 ? "sull'asse" : `${it(Math.abs(x))} in a ${x < 0 ? "sinistra" : "destra"} dell'asse`);
const azOf = (v: Vec) => deg(Math.atan2(v.y, v.s));
const elOf = (v: Vec) => deg(Math.asin(Math.max(-1, Math.min(1, v.z / (len(v) || 1)))));

/**
 * Bilancio della direzione: dove punta la rosa dei frammenti rispetto alla traccia di Frazier, e quanto
 * ognuna delle leve possibili (posizione del Presidente, rotazione della testa, piega verso l'uscita,
 * assetto dell'auto) chiude lo scarto, con il prezzo che paga sugli altri reperti.
 */
export function directionBudget(shot: ShotResult, env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS): DirectionBudget {
  const g = carGlass(shot.frame, env, tp);
  const c = capoPoint(shot.frame, env);
  const center = { s: c.s + 0.05, y: c.y, z: c.z };
  const cy = carCenterY(env);
  const last = shot.samples[shot.samples.length - 1]?.vel ?? sub(shot.target, shot.muzzle);
  const bd = norm(dirToCar(shot.frame, env, last));
  const targetCar = worldToCar(shot.frame, env, shot.target);
  const anat = anatomyFor(tp.entryHigh);
  const pose = { yawDeg: tp.headYawDeg, pitchDeg: tp.headPitchDeg, rollDeg: tp.headRollDeg };
  const axis = sprayAxis(bd, pose, tp.sprayWeight, anat);
  const path = sprayAxis(bd, pose, 1, anat);
  const toMark = sub(g.crack, center);
  const need = azOf(toMark);
  const ax = azOf(axis);
  const gap = ax - need;
  const aheadFt = toMark.s;
  const markLat = g.crack.y - cy;
  const headLat = center.y - cy;
  const entryNow = entryMismatchDeg(bd, targetCar, center, 0.31, pose, anat);
  const levers: DirectionLever[] = [];

  // 1. Presidente più a sinistra (verso il centro dell'auto): la testa che serve perché la rosa arrivi alla traccia.
  const headLatNeeded = markLat - aheadFt * Math.tan((ax * Math.PI) / 180);
  const leanIn = (headLat - headLatNeeded) * 12;
  levers.push({
    label: "Presidente più verso il centro",
    needs: `testa ${latIn(headLatNeeded * 12)} invece che ${latIn(headLat * 12)}: ${it(leanIn)} in più a sinistra`,
    closesDeg: gap,
    cost:
      headLatNeeded * 12 < 6
        ? "porta la testa sull'asse dell'auto o oltre: oltre lo spazio del sedile destro"
        : "una piegatura laterale così ampia andrebbe vista nel filmato Zapruder",
  });

  // 2. Rotazione della testa con la piega attuale della rosa.
  let bestYaw = { yaw: tp.headYawDeg, d: Math.abs(gap) };
  for (let y = -90; y <= 90; y++) {
    const a = azOf(sprayAxis(bd, { ...pose, yawDeg: y }, tp.sprayWeight, anat));
    const d = Math.abs(a - need);
    if (d < bestYaw.d) bestYaw = { yaw: y, d };
  }
  const entryYaw = entryMismatchDeg(bd, targetCar, center, 0.31, { ...pose, yawDeg: bestYaw.yaw }, anat);
  levers.push({
    label: `Rotazione della testa (piega ${it(tp.sprayWeight, 2)})`,
    needs: `${bestYaw.yaw > 0 ? "verso sinistra" : "verso destra"} di ${Math.abs(bestYaw.yaw)}°`,
    closesDeg: Math.abs(gap) - bestYaw.d,
    cost: `con la piega attuale la rosa si sposta poco; ingresso a ${it(entryYaw)}° dal foro (ora ${it(entryNow)}°)`,
  });

  // 3. Rotazione e piega insieme: la combinazione che arriva alla traccia con l'ingresso più coerente.
  let best: { yaw: number; w: number; entry: number } | null = null;
  for (let y = -90; y <= 90; y += 2) {
    for (let w = 0; w <= 1.0001; w += 0.05) {
      const a = azOf(sprayAxis(bd, { ...pose, yawDeg: y }, w, anat));
      if (Math.abs(a - need) > 2) continue;
      const e = entryMismatchDeg(bd, targetCar, center, 0.31, { ...pose, yawDeg: y }, anat);
      if (!best || e < best.entry) best = { yaw: y, w, entry: e };
    }
  }
  levers.push({
    label: "Rotazione della testa e piega verso l'uscita",
    needs: best ? `testa ${best.yaw > 0 ? "a sinistra" : "a destra"} di ${Math.abs(best.yaw)}°, piega ${it(best.w, 2)}` : "nessuna combinazione arriva alla traccia",
    closesDeg: best ? Math.abs(gap) : 0,
    cost: best
      ? `ingresso a ${it(best.entry)}° dal foro (ora ${it(entryNow)}°); una piega forte toglie i frammenti grandi dal sedile anteriore`
      : "—",
  });

  // 4. Assetto dell'auto: muso ruotato verso destra rispetto all'asse di Elm.
  levers.push({
    label: "Auto non parallela alla sua corsia",
    needs: `muso ${gap > 0 ? "verso destra" : "verso sinistra"} di altri ~${it(Math.abs(gap))}° rispetto alla strada`,
    closesDeg: gap,
    cost: "l'auto segue già la curva vera di Elm (rotta della corsia al fotogramma); uno sbandamento di più di pochi gradi a 11 mph andrebbe visto nel filmato",
  });

  return {
    headLatIn: headLat * 12,
    markLatIn: markLat * 12,
    aheadFt,
    bulletAzDeg: azOf(bd),
    pathAzDeg: azOf(path),
    axisAzDeg: ax,
    needAzDeg: need,
    axisElDeg: elOf(axis),
    needElDeg: elOf(toMark),
    gapDeg: gap,
    levers,
  };
}

// ------------------------------------------------------------------ ferita al collo come ingresso (Perry)

export interface ThroatShot {
  frame: number;
  /** linea libera fino alla gola, oppure primo ostacolo */
  blockedBy: string | null;
  /** direzione di provenienza nel sistema dell'auto: 0 = da dritto davanti, + = da destra; elevazione sopra l'orizzontale */
  fromDeg: number;
  elevDeg: number;
}
export interface ThroatRow {
  shooter: string;
  shots: ThroatShot[];
}
export interface ThroatAnalysis {
  rows: ThroatRow[];
  /** la retta dalla ferita al dorso alla gola, prolungata in avanti: dove va */
  reverse: { elevDeg: number; fromDeg: number; hits: string | null };
}

/**
 * Ipotesi di Perry (conferenza stampa del 22 novembre 1963): la piccola ferita alla gola, sulla linea mediana sotto il
 * pomo d'Adamo, come ingresso di un colpo da davanti. Per ogni postazione frontale e fotogramma controlla se la linea
 * di tiro arriva alla gola libera, o se prima attraversa il parabrezza (non forato), la cornice o un altro occupante.
 * Gola: linea mediana, davanti alla base del collo, ~2 in sotto la ferita al dorso (schema dal tragitto del modello).
 */
export function throatEntryAnalysis(env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS, frames: number[] = [190, 195, 200, 205, 210, 215, 220, 225]): ThroatAnalysis {
  const plaza = plazaOf(env);
  const over = plaza.overpassS;
  const throatOf = (f: number): Vec => {
    const d = dorsoCar(f, env);
    return { s: d.s + 0.46, y: d.y - (env.jfkMidlineLeftFt ?? 0), z: d.z - 0.18 };
  };
  const shooters: { name: string; pos: Vec }[] = [
    { name: "staccionata (punto del banco)", pos: plaza.fence.pos },
    { name: "sottopasso, sopra Elm", pos: { s: over, y: elmAtChord(over).y, z: -over * ANCHORS.tanGrade + 25 } },
    { name: "sottopasso, sopra la corsia sud", pos: { s: over, y: elmAtChord(over).y - 40, z: -over * ANCHORS.tanGrade + 25 } },
  ];
  const rows: ThroatRow[] = shooters.map((sh) => ({
    shooter: sh.name,
    shots: frames.map((f) => {
      const throat = throatOf(f);
      const from = worldToCar(f, env, sh.pos);
      const v = sub(throat, from);
      const L = len(v);
      const stop = { s: throat.s - (v.s / L) * 0.08, y: throat.y - (v.y / L) * 0.08, z: throat.z - (v.z / L) * 0.08 };
      const hit = firstObstacleInCar(f, env, from, stop, "Posteriore destro (JFK)", tp);
      return { frame: f, blockedBy: hit?.what ?? null, fromDeg: deg(Math.atan2(-v.y, -v.s)), elevDeg: deg(Math.asin(-v.z / L)) };
    }),
  }));
  // Retta inversa: dalla ferita al dorso alla gola e oltre, in avanti.
  const f0 = 210;
  const back = dorsoCar(f0, env);
  const th = throatOf(f0);
  const dv = norm(sub(th, back));
  const far = { s: th.s + dv.s * 12, y: th.y + dv.y * 12, z: th.z + dv.z * 12 };
  const hit = firstObstacleInCar(f0, env, { s: th.s + dv.s * 0.1, y: th.y + dv.y * 0.1, z: th.z + dv.z * 0.1 }, far, "Posteriore destro (JFK)", tp);
  return { rows, reverse: { elevDeg: deg(Math.asin(dv.z)), fromDeg: deg(Math.atan2(dv.y, dv.s)), hits: hit?.what ?? null } };
}
