/**
 * Traccia sul parabrezza da un altro colpo: per ogni colpo che non è quello al capo, il passaggio più vicino
 * alla traccia e le particelle che il proiettile può staccare lungo il percorso nei corpi.
 *
 * Vincolo documentato (Rapporto Warren, cap. III): il proiettile della barella pesa 158,6 grani contro 160–161
 * di uno intero, quindi il colpo al dorso perse al più 1,4–2,4 grani; nel polso del Governatore restarono
 * frammenti di metallo. Le particelle simulate stanno dentro quel bilancio: 4 particelle da 0,2–0,6 grani.
 */
import { TERMINAL_DEFAULTS, carGlass, deduceWrist, shedFragments, traceBodies, type ShedStats, type TerminalParams } from "./body.ts";
import { evaluateThesis, plazaOf, type Environment, type Thesis, type Vec } from "./model.ts";

export interface ShedSource {
  label: string;
  /** reperto documentato in quel punto (osso, frammenti) */
  documented: string | null;
  vOut: number;
  /** angolo fra la direzione del proiettile e la direzione verso la traccia, gradi */
  deviationDeg: number;
  distFt: number;
  stats: ShedStats;
}

export interface OtherShotRow {
  thesis: string;
  shotId: string;
  frame: number;
  label: string;
  /** distanza minima del percorso del proiettile dalla traccia, pollici */
  closestIn: number;
  end: string;
  sources: ShedSource[];
}

const sub = (a: Vec, b: Vec): Vec => ({ s: a.s - b.s, y: a.y - b.y, z: a.z - b.z });
const len = (a: Vec) => Math.hypot(a.s, a.y, a.z);
const norm = (a: Vec): Vec => {
  const l = len(a) || 1;
  return { s: a.s / l, y: a.y / l, z: a.z / l };
};
const angle = (a: Vec, b: Vec) => (Math.acos(Math.max(-1, Math.min(1, a.s * b.s + a.y * b.y + a.z * b.z))) * 180) / Math.PI;

export const SHED = { count: 4, grains: [0.2, 0.6] as [number, number], spreadDeg: 20 };

const DOCUMENTED: { part: string; what: string }[] = [
  { part: "polso destro", what: "frammenti di metallo sull'osso (documentati)" },
  { part: "torace", what: "quinta costola fratturata (documentata)" },
];

export function* otherShotSources(theses: Thesis[], env: Environment, tp: TerminalParams = TERMINAL_DEFAULTS, runs = 600): Generator<OtherShotRow> {
  for (const th of theses) {
    const res = evaluateThesis(th, env, plazaOf(env));
    for (const shot of res.shots) {
      if (shot.aim === "capo") continue;
      const e = shot.aim === "dorso" ? deduceWrist(shot, env, tp).env : env;
      const tr = traceBodies(shot, e, tp);
      const g = carGlass(shot.frame, e, tp);
      let closest = Infinity;
      for (const q of tr.path) closest = Math.min(closest, len(sub(q.p, g.crack)));
      const sources: ShedSource[] = [];
      for (const p of tr.passages) {
        const dir = norm(sub(p.exit, p.entry));
        const toMark = sub(g.crack, p.exit);
        const own = p.occupant.startsWith("Strapuntino destro");
        sources.push({
          label: `${p.occupant} · ${p.part}${p.bone ? " (osso)" : p.rib ? " (costola)" : ""}`,
          documented: own ? DOCUMENTED.find((d) => d.part === p.part)?.what ?? null : null,
          vOut: p.vOut,
          deviationDeg: angle(dir, norm(toMark)),
          distFt: len(toMark),
          stats: shedFragments(shot, e, tp, { p: p.exit, dir, v: p.vOut }, { runs, count: SHED.count, grains: SHED.grains, spreadDeg: SHED.spreadDeg, seed: 17 }),
        });
      }
      yield { thesis: th.name, shotId: shot.id, frame: shot.frame, label: `${shot.shooterLabel} → ${shot.aimLabel}`, closestIn: closest * 12, end: tr.end, sources };
    }
  }
}
