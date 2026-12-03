import { useState } from "react";
import { backProject, directionBudget, throatEntryAnalysis, type ThroatAnalysis, poseSearch, sensitivity, torsoSearch, type BackProjection, type DirectionBudget, type PoseSearch, type SensRow, type TorsoSearch } from "@/forense/analysis";
import { deduceWrist, fragmentStats, thighBudget, thighStats, type ThighBudget, type ThighStats, type TerminalParams } from "@/forense/body";
import { bounceSearch, type BounceSearch } from "@/forense/ricochet";
import { SHED, otherShotSources, type OtherShotRow } from "@/forense/othershot";
import { evaluateThesis, n, plazaOf, type Environment, type Thesis, type Vec } from "@/forense/model";

export function GapAnalysis({
  env,
  tp,
  theses,
  onLine,
  setTp,
}: {
  env: Environment;
  tp: TerminalParams;
  theses: { side: "a" | "b"; thesis: Thesis }[];
  onLine: (l: { frame: number; pts: Vec[] } | null) => void;
  setTp?: (t: TerminalParams) => void;
}) {
  const [side, setSide] = useState<"a" | "b">("a");
  const thesis = theses.find((t) => t.side === side)!.thesis;
  const head = thesis.shots.find((s) => s.aim === "capo");
  const [bp, setBp] = useState<BackProjection | null>(null);
  const [rows, setRows] = useState<SensRow[]>([]);
  const [near, setNear] = useState<{ p: number; pierce: number; crack: number; via: { via: string; share: number }[] } | null>(null);
  const [bounces, setBounces] = useState<BounceSearch | null>(null);
  const [others, setOthers] = useState<OtherShotRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [poses, setPoses] = useState<PoseSearch | null>(null);
  const [budget, setBudget] = useState<DirectionBudget | null>(null);

  const run = () => {
    if (!head) return;
    setBusy(true);
    setRows([]);
    const res = evaluateThesis(thesis, env, plazaOf(env));
    const shot = res.shots.find((s) => s.id === head.id)!;
    const b = backProject(shot, env, tp);
    setBp(b);
    setPoses(poseSearch(shot, env, tp));
    setBudget(directionBudget(shot, env, tp));
    setBounces(bounceSearch(shot, env, tp));
    setOthers(null);
    onLine({ frame: shot.frame, pts: b.line });
    window.setTimeout(() => {
      const f = fragmentStats(shot, env, tp, 400, 99, 6);
      setNear({ p: f.pCrackNear, pierce: f.pPierce, crack: f.pCrack, via: f.nearVia });
      const it = sensitivity(thesis, head.id, env, tp);
      const step = () => {
        const r = it.next();
        if (r.done) {
          // Poi gli altri colpi delle due tesi, uno alla volta.
          const oth = otherShotSources(theses.map((t) => t.thesis), env, tp, 400);
          setOthers([]);
          const stepO = () => {
            const o = oth.next();
            if (o.done) {
              setBusy(false);
              return;
            }
            setOthers((prev) => [...(prev ?? []), o.value]);
            window.setTimeout(stepO, 0);
          };
          stepO();
          return;
        }
        setRows((prev) => [...prev, r.value]);
        window.setTimeout(step, 0);
      };
      step();
    }, 20);
  };

  return (
    <article className="border-rule bg-sheet border p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="font-serif text-xl">Analisi dello scarto sul parabrezza</h3>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select className="border-rule bg-paper min-h-9 border px-2" value={side} onChange={(e) => setSide(e.target.value as "a" | "b")}>
            {theses.map((t) => (
              <option key={t.side} value={t.side}>
                {t.side.toUpperCase()} · {t.thesis.name}
              </option>
            ))}
          </select>
          <button type="button" className="border-ink bg-ink text-paper min-h-9 border px-3" onClick={run} disabled={busy || !head}>
            {busy ? "Analisi…" : head ? `Analizza Z${head.frame}` : "Nessun colpo al capo"}
          </button>
          {bp && (
            <button type="button" className="border-rule min-h-9 border px-2.5" onClick={() => onLine(null)}>
              Nascondi la retta
            </button>
          )}
        </div>
      </header>
      <p className="text-mute mt-1 text-sm text-pretty">
        Confronta il colpo al capo con il piombo misurato da Frazier sul parabrezza. Retroproiezione: la retta dalla traccia
        attraverso la testa, all'indietro (in magenta nella scena). Deviazione: quanto un frammento deve scostarsi dall'asse del
        colpo per arrivare alla traccia. Sensibilità: un parametro alla volta, 200 rotture per riga.
      </p>
      {bp && (
        <div className="mt-3 grid gap-3 text-sm lg:grid-cols-2">
          <div>
            <p className="font-medium">Deviazione richiesta: {n(bp.deflectionDeg, 1)}°</p>
            <p className="text-mute">
              {n(Math.abs(bp.deflLeftRightDeg), 1)}° verso {bp.deflLeftRightDeg < 0 ? "sinistra" : "destra"} dell'auto e {n(Math.abs(bp.deflUpDownDeg), 1)}° verso{" "}
              {bp.deflUpDownDeg > 0 ? "l'alto" : "il basso"} rispetto alla direzione del proiettile all'impatto. Probabilità di deviare almeno tanto: frammento grande{" "}
              {n(100 * bp.pBig, 2)}%, piccolo {n(100 * bp.pSmall, 1)}% (rosa {n(tp.fragSpreadDeg, 0)}°).
            </p>
            {near && (
              <p className="mt-2">
                Con 400 rotture: un frammento incrina il vetro entro 6 in dalla traccia nel <b>{n(100 * near.p, 1)}%</b>; incrina il vetro ovunque nel{" "}
                {n(100 * near.crack, 0)}%; lo fora nel {n(100 * near.pierce, 0)}%{near.pierce > 0.05 ? " (incompatibile con il vetro non forato)" : ""}.
              </p>
            )}
          </div>
          <div>
            <p className="font-medium">
              Retta all'indietro: elevazione {n(bp.elevationDeg, 1)}°, {bp.firstHit ? `incontra ${bp.firstHit.what} a ${n(bp.firstHit.distFt, 0)} ft (quota ${n(bp.firstHit.at.z, 0)} ft)` : "nessun ostacolo entro 1200 ft"}
            </p>
            <p className="text-mute">
              Passa a {bp.nearest.map((x) => `${Number.isFinite(x.missFt) ? n(x.missFt, 0) : "—"} ft da ${x.name}`).join(", ")}. Con il punto d'uscita ovunque
              nel capo: {bp.spread.map((x) => `${x.what} ${n(100 * x.share, 0)}%`).join(" · ")}.
            </p>
            <p className="text-mute mt-1 text-xs">
              Un frammento che va dritto dalla testa alla traccia verrebbe da questa direzione. Se nessuna postazione plausibile sta sulla retta, la traccia
              richiede una deviazione nella testa: è il caso di un frammento piccolo, non di uno grande.
            </p>
          </div>
        </div>
      )}
      {budget && <DirectionCard b={budget} />}
      {bounces && <BounceCard b={bounces} near={near} cabin={tp.cabinSurfaces >= 0.5 && tp.ricochet >= 0.5} />}
      {others && <OtherShotCard rows={others} />}
      {poses && <PoseMap ps={poses} current={{ yaw: tp.headYawDeg, pitch: tp.headPitchDeg }} onApply={setTp ? (yaw, pitch) => setTp({ ...tp, headYawDeg: yaw, headPitchDeg: pitch }) : undefined} />}
      {rows.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm tabular-nums">
            <thead className="text-mute text-left text-xs">
              <tr>
                <th className="py-1 font-normal">Variante</th>
                <th className="font-normal">Media dall'alto / da sinistra</th>
                <th className="font-normal">Scarto della media</th>
                <th className="font-normal">Incrina entro 6 in</th>
                <th className="font-normal">Fora</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-rule border-t">
                  <td className="py-1">{r.label}</td>
                  <td>
                    {n(r.fromTop, 0)} / {n(r.fromLeft, 0)} in
                  </td>
                  <td>{n(r.dist, 0)} in</td>
                  <td>{n(100 * r.pNear, 1)}%</td>
                  <td className={r.pPierce > 0.05 ? "text-oxide" : ""}>{n(100 * r.pPierce, 0)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-mute mt-1 text-xs">Misura di Frazier: 13 ½ in dall'alto, 23 in da sinistra. Una variante che fora il vetro contraddice il reperto.</p>
        </div>
      )}
    </article>
  );
}

function PoseMap({ ps, current, onApply }: { ps: PoseSearch; current: { yaw: number; pitch: number }; onApply?: (yaw: number, pitch: number) => void }) {
  const cw = 14;
  const ch = 14;
  const W = ps.yaws.length * cw + 50;
  const H = ps.pitches.length * ch + 40;
  const x = (yaw: number) => 44 + ps.yaws.indexOf(yaw) * cw;
  const y = (pitch: number) => 6 + (ps.pitches.length - 1 - ps.pitches.indexOf(pitch)) * ch;
  const color = (c: PoseSearch["cells"][number]) => {
    const k = Math.min(1, c.entryDeg / 90);
    const ok = c.entryDeg <= ps.entryTolDeg;
    if (ok) return Number.isFinite(c.markIn) ? `rgb(${Math.round(60 + Math.min(1, c.markIn / 60) * 160)},${Math.round(170 - Math.min(1, c.markIn / 60) * 60)},90)` : "rgb(120,170,110)";
    return `rgb(${Math.round(230 - k * 120)},${Math.round(225 - k * 140)},${Math.round(212 - k * 150)})`;
  };
  return (
    <div className="mt-4">
      <p className="font-medium text-sm">Postura della testa: rotazione × flessione</p>
      <p className="text-mute text-xs text-pretty">
        Chiaro → scuro: l'ingresso della traiettoria si allontana dal foro anatomico. Verde: ingresso entro {ps.entryTolDeg}°; più verde = l'asse della rosa
        dei frammenti arriva più vicino alla traccia sul vetro. Clicca una casella per applicare la postura.
        {ps.best
          ? ` Migliore con ingresso coerente: rotazione ${ps.best.yaw}°, flessione ${ps.best.pitch}°, asse a ${n(ps.best.markIn, 0)} in dalla traccia.`
          : " Nessuna postura con ingresso coerente porta l'asse dei frammenti sul vetro."}{" "}
        Ingresso più coerente in assoluto: rotazione {ps.bestEntry.yaw}°, flessione {ps.bestEntry.pitch}° ({n(ps.bestEntry.entryDeg, 0)}°).
      </p>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: W, maxWidth: "100%" }} role="img" aria-label="Mappa delle posture della testa">
          {ps.cells.map((c) => (
            <rect
              key={`${c.yaw}:${c.pitch}`}
              x={x(c.yaw)}
              y={y(c.pitch)}
              width={cw - 1}
              height={ch - 1}
              fill={color(c)}
              stroke={c.yaw === current.yaw && c.pitch === current.pitch ? "var(--color-ink)" : "none"}
              strokeWidth={2}
              style={{ cursor: onApply ? "pointer" : "default" }}
              onClick={() => onApply?.(c.yaw, c.pitch)}
            >
              <title>{`rotazione ${c.yaw}°, flessione ${c.pitch}°: ingresso a ${Math.round(c.entryDeg)}°${Number.isFinite(c.markIn) ? `, asse a ${Math.round(c.markIn)} in dalla traccia` : ", asse fuori dal vetro"}`}</title>
            </rect>
          ))}
          {ps.pitches.filter((p) => p % 20 === 0).map((p) => (
            <text key={p} x={4} y={y(p) + 11} fontSize="10" fill="var(--color-mute)">
              {p}°
            </text>
          ))}
          {ps.yaws.filter((v) => v % 30 === 0).map((v) => (
            <text key={v} x={x(v)} y={H - 18} fontSize="10" fill="var(--color-mute)">
              {v}°
            </text>
          ))}
          <text x={44} y={H - 4} fontSize="10" fill="var(--color-mute)">
            rotazione (− verso la sua destra, + verso la sua sinistra) · in verticale la flessione (+ mento in basso)
          </text>
        </svg>
      </div>
    </div>
  );
}

export function TorsoAnalysis({
  env,
  tp,
  theses,
  setEnv,
}: {
  env: Environment;
  tp: TerminalParams;
  theses: { side: "a" | "b"; thesis: Thesis }[];
  setEnv: (p: Partial<Environment>) => void;
}) {
  const [side, setSide] = useState<"a" | "b">("a");
  const thesis = theses.find((t) => t.side === side)!.thesis;
  const back = thesis.shots.find((s) => s.aim === "dorso");
  const [ts, setTs] = useState<TorsoSearch | null>(null);
  const [busy, setBusy] = useState(false);
  const [thigh, setThigh] = useState<{ loss: number; st: ThighStats }[]>([]);
  const [busyT, setBusyT] = useState(false);
  const [tb, setTb] = useState<ThighBudget | null>(null);
  const [throat, setThroat] = useState<ThroatAnalysis | null>(null);
  const runThigh = () => {
    if (!back) return;
    setBusyT(true);
    setThigh([]);
    const shot = evaluateThesis(thesis, env, plazaOf(env)).shots.find((s) => s.id === back.id)!;
    setTb(thighBudget(shot, deduceWrist(shot, env, tp).env, tp));
    const losses = [tp.boneDeformLoss, 0.4, 0.8, 0.9, 0.97].filter((v, i, a) => a.indexOf(v) === i);
    let i = 0;
    const step = () => {
      if (i >= losses.length) {
        setBusyT(false);
        return;
      }
      const t2 = { ...tp, boneDeformLoss: losses[i]! };
      const e2 = deduceWrist(shot, env, t2).env;
      const st = thighStats(shot, e2, t2, 300);
      const loss = losses[i]!;
      setThigh((prev) => [...prev, { loss, st }]);
      i++;
      window.setTimeout(step, 0);
    };
    window.setTimeout(step, 20);
  };
  const run = () => {
    if (!back) return;
    setBusy(true);
    window.setTimeout(() => {
      const shot = evaluateThesis(thesis, env, plazaOf(env)).shots.find((s) => s.id === back.id)!;
      setTs(torsoSearch(shot, env, tp));
      setBusy(false);
    }, 20);
  };
  const cw = 18;
  const ch = 16;
  const W = ts ? ts.yaws.length * cw + 50 : 0;
  const H = ts ? ts.leans.length * ch + 40 : 0;
  const col = (c: TorsoSearch["cells"][number]) => {
    if (!c.hit) return "rgb(226,220,210)";
    const k = Math.min(1, c.score / 6);
    return `rgb(${Math.round(70 + k * 160)},${Math.round(170 - k * 90)},${Math.round(100 - k * 40)})`;
  };
  return (
    <article className="border-rule bg-sheet border p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="font-serif text-xl">Postura del Governatore al colpo al dorso</h3>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select className="border-rule bg-paper min-h-9 border px-2" value={side} onChange={(e) => setSide(e.target.value as "a" | "b")}>
            {theses.map((t) => (
              <option key={t.side} value={t.side}>
                {t.side.toUpperCase()} · {t.thesis.name}
              </option>
            ))}
          </select>
          <button type="button" className="border-ink bg-ink text-paper min-h-9 border px-3" onClick={run} disabled={busy || !back}>
            {busy ? "Ricerca…" : back ? `Cerca la postura per Z${back.frame}` : "Nessun colpo al dorso"}
          </button>
        </div>
      </header>
      <p className="text-mute mt-1 text-sm text-pretty">
        Per ogni rotazione del busto (verso destra) e inclinazione (all'indietro) segue il proiettile uscito dal collo del Presidente nel torace del
        Governatore e lo confronta con le ferite documentate: declinazione ~25° rispetto al corpo, ingresso 7 ¼ in a destra della linea mediana (foro
        della giacca), uscita sotto il capezzolo destro, poi polso e coscia. Verde = più coerente; grigio = torace mancato. Clicca per applicare.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="border-ink min-h-9 border px-3" onClick={runThigh} disabled={busyT || !back}>
          {busyT ? "Monte Carlo…" : "Polso e coscia: Monte Carlo con la deformazione sull'osso"}
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="border-ink min-h-9 border px-3" onClick={() => setThroat(throatEntryAnalysis(env, tp))}>
          Ferita al collo come ingresso (Perry): linee di tiro da davanti
        </button>
      </div>
      {throat && <ThroatCard a={throat} />}
      {tb && <ThighBudgetCard b={tb} />}
      {thigh.length > 0 && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm tabular-nums">
            <thead className="text-mute text-left text-xs">
              <tr>
                <th className="py-1 font-normal">Energia assorbita sull'osso (di traverso)</th>
                <th className="font-normal">Polso attraversato · velocità all'uscita</th>
                <th className="font-normal">Coscia sinistra nella zona</th>
                <th className="font-normal">Fermato entro 1,5 in</th>
                <th className="font-normal">Di base</th>
                <th className="font-normal">Tangente</th>
              </tr>
            </thead>
            <tbody>
              {thigh.map(({ loss, st }) => (
                <tr key={loss} className="border-rule border-t">
                  <td className="py-1">
                    {n(100 * loss, 0)}%{loss === tp.boneDeformLoss ? " (attuale)" : ""}
                  </td>
                  <td>
                    {n(100 * st.pWrist, 0)}% · {n(st.meanVWrist, 0)} ft/s
                  </td>
                  <td>{n(100 * st.pThighZone, 1)}%</td>
                  <td className={st.pSlow > 0 ? "" : "text-oxide"}>{n(100 * st.pSlow, 1)}%</td>
                  <td>{n(100 * st.pBaseFirst, 0)}%</td>
                  <td>{n(100 * st.pTangent, 1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-mute mt-1 text-xs text-pretty">
            300 percorsi con deviazioni casuali per riga; polso dedotto sul tragitto. La ferita documentata alla coscia (5–6 in sopra il ginocchio, poco danno)
            è un ingresso lento o un colpo tangente. Il proiettile trovato pesava 158,6 grani su 160–161 ed era meno appiattito di quello delle prove: un
            assorbimento d'energia molto alto sull'osso implicherebbe una deformazione forte.
          </p>
        </div>
      )}
      {ts && (
        <>
          <p className="mt-2 text-sm">
            {ts.best
              ? `Migliore: rotazione ${ts.best.yaw}°, inclinazione ${ts.best.lean}° → declinazione ${n(ts.best.declBodyDeg, 1)}°, ingresso ${n(ts.best.entryRightIn, 1)} in e uscita ${n(ts.best.exitRightIn, 1)} in a destra della mediana${ts.best.wrist ? ", polso" : ""}${ts.best.thigh ? ", coscia" : ""}.`
              : "Nessuna postura porta il proiettile nel torace: controlla la posizione laterale del Governatore («Anteriore, verso nord» nel Banco)."}
          </p>
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: W, maxWidth: "100%" }} role="img" aria-label="Mappa delle posture del Governatore">
              {ts.cells.map((c) => (
                <rect
                  key={`${c.yaw}:${c.lean}`}
                  x={44 + ts.yaws.indexOf(c.yaw) * cw}
                  y={6 + (ts.leans.length - 1 - ts.leans.indexOf(c.lean)) * ch}
                  width={cw - 1}
                  height={ch - 1}
                  fill={col(c)}
                  stroke={c.yaw === (env.connallyYawDeg ?? 0) && c.lean === (env.connallyLeanDeg ?? 0) ? "var(--color-ink)" : "none"}
                  strokeWidth={2}
                  style={{ cursor: "pointer" }}
                  onClick={() => setEnv({ connallyYawDeg: c.yaw, connallyLeanDeg: c.lean })}
                >
                  <title>{c.hit ? `rotazione ${c.yaw}°, inclinazione ${c.lean}°: declinazione ${Math.round(c.declBodyDeg)}°, ingresso ${c.entryRightIn.toFixed(1)} in, uscita ${c.exitRightIn.toFixed(1)} in` : `rotazione ${c.yaw}°, inclinazione ${c.lean}°: torace mancato`}</title>
                </rect>
              ))}
              {ts.leans.filter((l) => l % 10 === 0).map((l) => (
                <text key={l} x={4} y={6 + (ts.leans.length - 1 - ts.leans.indexOf(l)) * ch + 12} fontSize="10" fill="var(--color-mute)">
                  {l}°
                </text>
              ))}
              {ts.yaws.filter((v) => v % 20 === 0).map((v) => (
                <text key={v} x={44 + ts.yaws.indexOf(v) * cw} y={H - 18} fontSize="10" fill="var(--color-mute)">
                  {v}°
                </text>
              ))}
              <text x={44} y={H - 4} fontSize="10" fill="var(--color-mute)">
                rotazione del busto (+ verso destra) · in verticale l'inclinazione (+ all'indietro)
              </text>
            </svg>
          </div>
        </>
      )}
    </article>
  );
}

const side = (az: number) => (Math.abs(az) < 0.5 ? "dritto avanti" : `${n(Math.abs(az), 1)}° a ${az < 0 ? "sinistra" : "destra"}`);

function DirectionCard({ b }: { b: DirectionBudget }) {
  const rows: [string, number, string][] = [
    ["Proiettile all'impatto", b.bulletAzDeg, "dal colpo simulato"],
    ["Percorso ingresso → uscita nel cranio", b.pathAzDeg, "uscita sul lato destro (schema anatomico)"],
    ["Asse della rosa dei frammenti", b.axisAzDeg, "fra proiettile e percorso, secondo la piega"],
    ["Direzione che porta alla traccia", b.needAzDeg, `traccia ${n(Math.abs(b.markLatIn), 0)} in a ${b.markLatIn < 0 ? "sinistra" : "destra"} dell'asse, ${n(b.aheadFt, 1)} ft avanti`],
  ];
  return (
    <div className="border-rule mt-4 border-t pt-3 text-sm">
      <p className="font-medium">Direzione dei frammenti</p>
      <p className="text-mute mt-0.5">
        Azimut nel sistema dell'auto (0 = dritto avanti). La testa del Presidente è {n(Math.abs(b.headLatIn), 0)} in a {b.headLatIn < 0 ? "sinistra" : "destra"}{" "}
        dell'asse: un frammento che va dritto incrina il vetro davanti alla testa, non sulla traccia. Scarto dell'asse della rosa:{" "}
        <b>{n(Math.abs(b.gapDeg), 1)}°</b> {b.gapDeg > 0 ? "troppo a destra" : "troppo a sinistra"}; in elevazione {n(b.axisElDeg, 1)}° contro {n(b.needElDeg, 1)}°.
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[36rem] tabular-nums">
          <tbody>
            {rows.map(([k, az, note]) => (
              <tr key={k} className="border-rule border-t">
                <td className="py-1 pr-3">{k}</td>
                <td className="pr-3 whitespace-nowrap">{side(az)}</td>
                <td className="text-mute text-xs">{note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 font-medium">Che cosa servirebbe per chiudere lo scarto</p>
      <div className="mt-1 overflow-x-auto">
        <table className="w-full min-w-[40rem] tabular-nums">
          <thead className="text-mute text-left text-xs">
            <tr>
              <th className="py-1 font-normal">Leva</th>
              <th className="font-normal">Valore necessario</th>
              <th className="font-normal">Chiude</th>
              <th className="font-normal">Prezzo sugli altri reperti</th>
            </tr>
          </thead>
          <tbody>
            {b.levers.map((l) => (
              <tr key={l.label} className="border-rule border-t align-top">
                <td className="py-1 pr-3">{l.label}</td>
                <td className="pr-3">{l.needs}</td>
                <td className="pr-3 whitespace-nowrap">
                  {n(Math.abs(l.closesDeg), 1)}° su {n(Math.abs(b.gapDeg), 1)}°
                </td>
                <td className="text-mute text-xs">{l.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-mute mt-1 text-xs">
        Resta la dispersione: un frammento piccolo che devia per caso dalla rosa (probabilità sopra, «Deviazione richiesta»), un rimbalzo, o un frammento di un
        altro colpo.
      </p>
    </div>
  );
}

function BounceCard({ b, near, cabin }: { b: BounceSearch; near: { p: number; via: { via: string; share: number }[] } | null; cabin: boolean }) {
  return (
    <div className="border-rule mt-4 border-t pt-3 text-sm">
      <p className="font-medium">Rimbalzi nell'abitacolo</p>
      <p className="text-mute mt-0.5">
        Ricerca a ritroso: per ogni superficie metallica, il punto in cui un frammento partito dalla rottura nella testa rimbalza (legge del modello) e arriva
        più vicino alla traccia. «Peso» = probabilità relativa di partire in quella direzione (rosa) e di essere deviato dal rimbalzo quanto serve; il
        percorso diretto vale {n(b.direct.weight, 3)} (partenza a {n(b.direct.offAxisDeg, 1)}° dall'asse
        {b.direct.blockedBy ? `, attraversa ${b.direct.blockedBy}` : ""}).
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[48rem] tabular-nums">
          <thead className="text-mute text-left text-xs">
            <tr>
              <th className="py-1 font-normal">Superficie</th>
              <th className="font-normal">Partenza dall'asse</th>
              <th className="font-normal">Urto radente</th>
              <th className="font-normal">Sul vetro, dalla traccia</th>
              <th className="font-normal">Deviazione nel rimbalzo</th>
              <th className="font-normal">Velocità dopo</th>
              <th className="font-normal">Peso</th>
              <th className="font-normal">Note</th>
            </tr>
          </thead>
          <tbody>
            {b.best.map((p) => (
              <tr key={p.surfaceId} className="border-rule border-t align-top">
                <td className="py-1 pr-3">{p.surface}</td>
                <td className="pr-3">{n(p.offAxisDeg, 0)}°</td>
                <td className="pr-3">{n(p.grazingDeg, 0)}°</td>
                <td className="pr-3">{n(p.missIn, 0)} in</td>
                <td className="pr-3">{n(p.scatterDeg, 1)}°</td>
                <td className="pr-3">{n(p.vOut, 0)} ft/s</td>
                <td className="pr-3">{n(p.weight, 3)}</td>
                <td className="text-mute text-xs">
                  {p.blockedBy ? `attraversa ${p.blockedBy}` : "libero"}
                  {p.toDentIn != null ? ` · a ${n(p.toDentIn, 1)} in dall'ammaccatura` : ""}
                  {p.crackGrains[0] < p.crackGrains[1] ? ` · incrina senza forare sotto ${n(p.crackGrains[1], 0)} grani` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {b.none.length > 0 && <p className="text-mute mt-1 text-xs">Nessun rimbalzo arriva sul vetro da: {b.none.join(", ")}.</p>}
      {near && (
        <p className="mt-2">
          Nelle 400 rotture{cabin ? " con le superfici dell'abitacolo" : " (superfici dell'abitacolo spente)"}: crepe entro 6 in dalla traccia{" "}
          {near.via.length ? near.via.map((v) => `${v.via} ${n(100 * v.share, 2)}%`).join(", ") : "nessuna"}.
        </p>
      )}
      <p className="text-mute mt-1 text-xs">
        Superfici schematiche: bordi delle portiere sulla linea di cintura, montanti del parabrezza, cornice cromata, specchietto; i pannelli imbottiti
        delle portiere fermano i frammenti. Le posizioni sono quelle della scena, non misure documentate.
      </p>
    </div>
  );
}

function OtherShotCard({ rows }: { rows: OtherShotRow[] }) {
  return (
    <div className="border-rule mt-4 border-t pt-3 text-sm">
      <p className="font-medium">Frammento di un altro colpo</p>
      <p className="text-mute mt-0.5">
        Per ogni colpo delle due tesi che non è quello al capo: quanto passa vicino alla traccia, e le particelle che il proiettile può staccare in ogni
        corpo attraversato ({SHED.count} particelle da {n(SHED.grains[0], 1)}–{n(SHED.grains[1], 1)} grani, dispersione {SHED.spreadDeg}°, 400 prove per punto).
        Il bilancio è documentato: il proiettile della barella perse al più 1,4–2,4 grani, e frammenti di metallo restarono nel polso del Governatore.
        Il polso è dove il banco lo deduce.
      </p>
      {rows.length === 0 && <p className="text-mute mt-1">Calcolo…</p>}
      {rows.map((r) => (
        <div key={r.thesis + r.shotId} className="mt-2">
          <p>
            <b>
              {r.thesis} · Z{r.frame}
            </b>{" "}
            {r.label}: il percorso passa a {n(r.closestIn, 0)} in dalla traccia.
          </p>
          {r.sources.length > 0 ? (
            <div className="mt-1 overflow-x-auto">
              <table className="w-full min-w-[44rem] tabular-nums">
                <thead className="text-mute text-left text-xs">
                  <tr>
                    <th className="py-1 font-normal">Punto di distacco</th>
                    <th className="font-normal">Velocità</th>
                    <th className="font-normal">Deviazione verso la traccia</th>
                    <th className="font-normal">Entro 6 in</th>
                    <th className="font-normal">Incrina / fora</th>
                    <th className="font-normal">Crepe in media (dall'alto / da sinistra)</th>
                  </tr>
                </thead>
                <tbody>
                  {r.sources.map((s) => (
                    <tr key={s.label} className="border-rule border-t align-top">
                      <td className="py-1 pr-3">
                        {s.label}
                        {s.documented && <span className="text-mute block text-xs">{s.documented}</span>}
                      </td>
                      <td className="pr-3">{n(s.vOut, 0)} ft/s</td>
                      <td className="pr-3">
                        {n(s.deviationDeg, 0)}° a {n(s.distFt, 1)} ft
                      </td>
                      <td className="pr-3">{n(100 * s.stats.pNear, 1)}%</td>
                      <td className={`pr-3 ${s.stats.pPierce > 0.01 ? "text-oxide" : ""}`}>
                        {n(100 * s.stats.pCrack, 1)}% / {n(100 * s.stats.pPierce, 1)}%
                      </td>
                      <td>{s.stats.glassMean ? `${n(s.stats.glassMean.fromTop, 0)} / ${n(s.stats.glassMean.fromLeft, 0)} in` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-mute">Non attraversa nessun corpo: nessun punto di distacco nell'auto.</p>
          )}
        </div>
      ))}
      <p className="text-mute mt-1 text-xs">Traccia di Frazier: 13 ½ in dall'alto, 23 in da sinistra. Una particella che fora il vetro contraddice il reperto.</p>
    </div>
  );
}

function ThighBudgetCard({ b }: { b: ThighBudget }) {
  return (
    <div className="mt-3 text-sm">
      <p className="font-medium">Velocità d'ingresso nella coscia sinistra</p>
      <p className="text-mute mt-0.5">
        La ferita (puntura di 1 cm, poco danno, proiettile fermato dopo la pelle) richiede che il proiettile perfori la pelle ma si fermi entro 1,5 in.
        Soglia della pelle in energia per area (DiMaio e Copeland 1982), arresto dal modello di Poncelet.
      </p>
      <div className="mt-1 overflow-x-auto">
        <table className="w-full min-w-[30rem] tabular-nums">
          <thead className="text-mute text-left text-xs">
            <tr>
              <th className="py-1 font-normal">Orientamento</th>
              <th className="font-normal">Perfora la pelle sopra</th>
              <th className="font-normal">Si ferma entro 1,5 in sotto</th>
              <th className="font-normal">Finestra</th>
            </tr>
          </thead>
          <tbody>
            {b.windows.map((w) => (
              <tr key={w.orientation} className="border-rule border-t">
                <td className="py-1">{w.orientation}</td>
                <td>{n(w.vSkin, 0)} ft/s</td>
                <td>{n(w.vStop15, 0)} ft/s</td>
                <td className={w.open ? "" : "text-mute"}>{w.open ? `${n(w.vSkin, 0)}–${n(w.vStop15, 0)} ft/s` : "chiusa"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2">
        Nel percorso medio: torace {n(b.vChestIn, 0)} → {n(b.vChestOut, 0)} ft/s, polso {n(b.vWristIn, 0)} → {n(b.vWristOut, 0)} ft/s, coscia a{" "}
        <b>{Number.isFinite(b.vThigh) ? `${n(b.vThigh, 0)} ft/s` : "— (non la raggiunge)"}</b> contro al più {n(b.vTarget, 0)} ft/s.
      </p>
      {b.levers.length > 0 && (
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[44rem] tabular-nums">
            <thead className="text-mute text-left text-xs">
              <tr>
                <th className="py-1 font-normal">Che cosa servirebbe</th>
                <th className="font-normal">Valore necessario</th>
                <th className="font-normal">Nel modello</th>
                <th className="font-normal">Prezzo sugli altri reperti</th>
              </tr>
            </thead>
            <tbody>
              {b.levers.map((l) => (
                <tr key={l.label} className="border-rule border-t align-top">
                  <td className="py-1 pr-3">{l.label}</td>
                  <td className="pr-3">{l.needs}</td>
                  <td className="pr-3">{l.now}</td>
                  <td className="text-mute text-xs">{l.cost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ThroatCard({ a }: { a: ThroatAnalysis }) {
  return (
    <div className="mt-3 text-sm">
      <p className="font-medium">Ferita al collo come ingresso</p>
      <p className="text-mute mt-0.5 text-pretty">
        Conferenza stampa del 22 novembre 1963: Perry descrisse la piccola ferita sotto il pomo d'Adamo, quasi sulla linea mediana, come un ingresso («sembrava
        venirgli contro»); davanti alla Commissione disse che poteva essere l'una o l'altra cosa. Per ogni postazione frontale e fotogramma: la linea di tiro
        fino alla gola è libera, oppure incontra prima il parabrezza (non forato), la cornice o un altro occupante?
      </p>
      <div className="mt-1 overflow-x-auto">
        <table className="w-full min-w-[40rem] tabular-nums">
          <thead className="text-mute text-left text-xs">
            <tr>
              <th className="py-1 font-normal">Postazione</th>
              {a.rows[0]?.shots.map((s) => (
                <th key={s.frame} className="font-normal">
                  Z{s.frame}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {a.rows.map((r) => (
              <tr key={r.shooter} className="border-rule border-t align-top">
                <td className="py-1 pr-3">{r.shooter}</td>
                {r.shots.map((s) => (
                  <td key={s.frame} className={`pr-2 text-xs ${s.blockedBy ? "text-oxide" : ""}`} title={`da ${n(s.fromDeg, 0)}° ${s.fromDeg >= 0 ? "a destra" : "a sinistra"}, ${n(s.elevDeg, 0)}° dall'alto`}>
                    {s.blockedBy ?? "libera"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-mute mt-1 text-xs text-pretty">
        Passa il puntatore su una casella per la direzione. La geometria non basta: con un ingresso alla gola mancano un'uscita corrispondente e un proiettile
        nel corpo, e il referto descrive la ferita al dorso come ingresso. La retta dalla ferita al dorso alla gola, prolungata, scende di {n(Math.abs(a.reverse.elevDeg), 0)}° e
        incontra {a.reverse.hits ?? "nulla nell'auto"}.
      </p>
    </div>
  );
}
