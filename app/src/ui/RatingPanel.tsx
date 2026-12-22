import { useEffect, useMemo, useRef, useState } from "react";
import { ENGINE_2004 } from "@/forense/engine2004";
import { n, type Environment, type Plaza, type Thesis, type ThesisResult } from "@/forense/model";
import { EVIDENCE } from "@/forense/evidence";
import { GapAnalysis, TorsoAnalysis } from "@/ui/GapAnalysis";
import type { Vec } from "@/forense/model";
import type { McResult } from "@/forense/montecarlo";
import { TERMINAL_DEFAULTS, dispersion, fragmentStats, type BodyTrace, type Dispersion, type FragmentRun, type FragmentStats, type TerminalParams } from "@/forense/body";
import {
  boltsAllowedOnlyBy2004,
  compareWith2004,
  rateEngine2004,
  rateReconstruction,
  rateThesis,
  type Criterion,
  type Rating,
} from "@/forense/rating";

function tone(index: number) {
  return index >= 85 ? "text-ink" : index >= 60 ? "text-brass" : "text-oxide";
}

function DevBar({ c }: { c: Criterion }) {
  const x = Math.min(3, c.dev) / 3;
  return (
    <div className="relative h-2.5 w-16 shrink-0 sm:w-28" title={`scarto ${n(c.dev, 2)} tolleranze`}>
      <div className="absolute inset-y-0 left-0 w-1/3 bg-ink/15" />
      <div className="absolute inset-y-0 left-1/3 w-1/3 bg-brass/30" />
      <div className="absolute inset-y-0 left-2/3 w-1/3 bg-oxide/30" />
      <div
        className={`absolute -top-0.5 h-3.5 w-1 ${c.status === "dentro" ? "bg-ink" : c.status === "bordo" ? "bg-brass" : "bg-oxide"}`}
        style={{ left: `calc(${x * 100}% - 2px)` }}
      />
    </div>
  );
}

function CriterionRow({ c }: { c: Criterion }) {
  return (
    <li className="border-rule flex items-center gap-3 border-t py-1.5 text-sm">
      <DevBar c={c} />
      <div className="min-w-0 flex-1">
        <p>
          <span className={c.status === "fuori" ? "text-oxide" : c.status === "bordo" ? "text-brass" : ""}>{c.label}</span>
          {c.hard && <span className="text-mute"> · netto</span>}
        </p>
        <p className="text-mute text-xs text-pretty">
          {c.value} — {c.reference}
          {c.note ? ` · ${c.note}` : ""}
        </p>
      </div>
    </li>
  );
}

/** Subito in vista solo ciò che esce dalla fascia o sta sul bordo; il resto si apre gruppo per gruppo. */
function CriteriaList({ rating }: { rating: Rating }) {
  const groups = useMemo(() => {
    const m = new Map<string, Criterion[]>();
    for (const c of rating.criteria) m.set(c.group, [...(m.get(c.group) ?? []), c]);
    return [...m.entries()];
  }, [rating]);
  return (
    <div className="mt-3 flex flex-col gap-3">
      {groups.map(([g, list]) => {
        const off = list.filter((c) => c.status !== "dentro");
        const ok = list.filter((c) => c.status === "dentro");
        return (
          <div key={g}>
            <p className="font-medium">{g}</p>
            {off.length > 0 && (
              <ul className="mt-1 flex flex-col">
                {off.map((c, i) => (
                  <CriterionRow key={`${c.label}-${i}`} c={c} />
                ))}
              </ul>
            )}
            {ok.length > 0 && (
              <details className="border-rule border-t">
                <summary className="text-mute cursor-pointer py-1.5 text-sm pointer-coarse:py-3">
                  {ok.length === 1 ? "1 criterio nella fascia" : `${ok.length} criteri nella fascia`}
                </summary>
                <ul className="flex flex-col">
                  {ok.map((c, i) => (
                    <CriterionRow key={`${c.label}-${i}`} c={c} />
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}

function useMonteCarlo() {
  const worker = useRef<Worker | null>(null);
  const job = useRef(0);
  const [state, setState] = useState<{ key: string; progress: number; runs: number; result: McResult | null } | null>(null);
  useEffect(() => {
    const w = new Worker(new URL("../forense/mc.worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = (e: MessageEvent<{ job: number; progress?: number; result?: McResult }>) => {
      if (e.data.job !== job.current) return;
      setState((s) => (s ? { ...s, progress: e.data.progress ?? s.runs, result: e.data.result ?? s.result } : s));
    };
    return () => w.terminate();
  }, []);
  const run = (key: string, thesis: Thesis, env: Environment, runs: number) => {
    job.current += 1;
    setState({ key, progress: 0, runs, result: null });
    worker.current?.postMessage({ job: job.current, thesis, env, runs, seed: 1963 });
  };
  return { state, run };
}

function ThesisCard({
  title,
  thesis,
  result,
  env,
  tp,
}: {
  title: string;
  thesis: Thesis;
  result: ThesisResult;
  env: Environment;
  tp: TerminalParams;
}) {
  const rating = useMemo(() => rateThesis(thesis, result, env, tp), [thesis, result, env, tp]);
  const mc = useMonteCarlo();
  const key = JSON.stringify([thesis, env]);
  const st = mc.state;
  const fresh = st && st.key === key;
  return (
    <article className="border-rule bg-sheet border p-4">
      <header className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-mute text-xs tracking-widest uppercase">{title}</p>
          <h3 className="font-serif text-xl">{thesis.name}</h3>
        </div>
        <div className="text-right">
          <p className={`font-serif text-4xl tabular-nums ${tone(rating.index)}`}>{rating.index}</p>
          <p className="text-mute text-xs">aderenza / 100</p>
        </div>
      </header>
      <p className={`mt-2 text-sm ${rating.hardOutside ? "text-oxide" : ""}`}>
        {rating.hardOutside === 0 ? "Nessun vincolo netto fuori fascia." : `${rating.hardOutside === 1 ? "1 vincolo netto" : `${rating.hardOutside} vincoli netti`} fuori fascia: la tesi così non chiude.`}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          className="border-ink min-h-9 border px-2.5"
          onClick={() => mc.run(key, thesis, env, 300)}
          disabled={!!st && !st.result && st.key === key}
        >
          Robustezza: 300 varianti
        </button>
        {st && !st.result && <span className="text-mute tabular-nums">{st.progress}/{st.runs}…</span>}
        {st?.result && (
          <span className={`tabular-nums ${fresh ? "" : "text-mute line-through"}`}>
            chiude in {n((100 * st.result.closed) / st.result.runs, 0)}% delle varianti
          </span>
        )}
      </div>
      {st?.result && fresh && Object.keys(st.result.failures).length > 0 && (
        <ul className="text-mute mt-1 text-xs">
          {Object.entries(st.result.failures)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => (
              <li key={k}>
                {k}: cade in {n((100 * v) / st.result!.runs, 0)}%
              </li>
            ))}
        </ul>
      )}
      <CriteriaList rating={rating} />
    </article>
  );
}

export function RatingPanel({
  env,
  plaza,
  thesisA,
  thesisB,
  resultA,
  resultB,
  bodiesA,
  bodiesB,
  terminal,
  setTerminal,
  onFragments,
  onLine,
  setEnv,
}: {
  env: Environment;
  plaza: Plaza;
  thesisA: Thesis;
  thesisB: Thesis;
  resultA: ThesisResult;
  resultB: ThesisResult;
  bodiesA: BodyTrace[];
  bodiesB: BodyTrace[];
  terminal: TerminalParams;
  setTerminal: (t: TerminalParams) => void;
  onFragments?: (side: "a" | "b", runs: { frame: number; run: FragmentRun }[]) => void;
  onLine?: (l: { frame: number; pts: Vec[] } | null) => void;
  setEnv?: (p: Partial<Environment>) => void;
}) {
  const recon = useMemo(() => rateReconstruction(env, plaza), [env, plaza]);
  const game = useMemo(() => rateEngine2004(), []);
  const cmpA = useMemo(() => compareWith2004(resultA, env), [resultA, env]);
  const onlyGame = useMemo(() => [...boltsAllowedOnlyBy2004(resultA), ...boltsAllowedOnlyBy2004(resultB)], [resultA, resultB]);
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-2xl">Valutazione delle ricostruzioni</h2>
        <p className="text-mute mt-1 max-w-3xl text-sm text-pretty">
          Ogni barra misura lo scarto dal riferimento in unità di tolleranza: grigio dentro, ottone sul bordo, ossido fuori.
          L'indice è la media pesata di exp(−scarto²/2): dice quanto la simulazione è coerente con i dati scelti, non quanto
          è probabile che sia vera. La robustezza rifà la tesi su varianti dell'ambiente dentro le incertezze dichiarate.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <article className="border-rule bg-sheet border p-4">
          <header className="flex items-baseline justify-between gap-3">
            <div>
              <p className="text-mute text-xs tracking-widest uppercase">Realismo</p>
              <h3 className="font-serif text-xl">Questa ricostruzione</h3>
            </div>
            <div className="text-right">
              <p className={`font-serif text-4xl tabular-nums ${tone(recon.index)}`}>{recon.index}</p>
              <p className="text-mute text-xs">/ 100</p>
            </div>
          </header>
          <CriteriaList rating={recon} />
        </article>
        <article className="border-rule bg-sheet border p-4">
          <header className="flex items-baseline justify-between gap-3">
            <div>
              <p className="text-mute text-xs tracking-widest uppercase">Realismo</p>
              <h3 className="font-serif text-xl">Motore di JFK Reloaded (2005)</h3>
            </div>
            <div className="text-right">
              <p className={`font-serif text-4xl tabular-nums ${tone(game.index)}`}>{game.index}</p>
              <p className="text-mute text-xs">/ 100</p>
            </div>
          </header>
          <CriteriaList rating={game} />
          <p className="text-mute mt-3 text-xs text-pretty">
            Costanti lette nell'eseguibile con Ghidra: {n(ENGINE_2004.v0Fps, 0)} ft/s, g = 9,80665 m/s², passo{" "}
            {ENGINE_2004.dt * 1000} ms, riarmo {n(ENGINE_2004.boltS, 1)} s, sessione chiusa dopo {ENGINE_2004.sessionS} s.
            L'integratore riorienta il proiettile sullo spostamento già inclinato e poi sottrae di nuovo la caduta accumulata:
            la caduta viene contata due volte e cresce più in fretta del reale.
          </p>
        </article>
      </div>
      <EvidenceCard />
      <div className="grid gap-4 lg:grid-cols-2">
        <ThesisCard title="Tesi A" thesis={thesisA} result={resultA} env={env} tp={terminal} />
        <ThesisCard title="Tesi B" thesis={thesisB} result={resultB} env={env} tp={terminal} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <BodyCard title={`Balistica sui corpi — Tesi A: ${thesisA.name}`} traces={bodiesA} result={resultA} env={env} tp={terminal} onFragments={(r) => onFragments?.("a", r)} />
        <BodyCard title={`Balistica sui corpi — Tesi B: ${thesisB.name}`} traces={bodiesB} result={resultB} env={env} tp={terminal} onFragments={(r) => onFragments?.("b", r)} />
      </div>
      <GapAnalysis
        env={env}
        tp={terminal}
        theses={[
          { side: "a", thesis: thesisA },
          { side: "b", thesis: thesisB },
        ]}
        onLine={(l) => onLine?.(l)}
        setTp={setTerminal}
      />
      {setEnv && (
        <TorsoAnalysis
          env={env}
          tp={terminal}
          theses={[
            { side: "a", thesis: thesisA },
            { side: "b", thesis: thesisB },
          ]}
          setEnv={setEnv}
        />
      )}
      <TerminalEditor tp={terminal} set={setTerminal} />
      <article className="border-rule bg-sheet border p-4">
        <h3 className="font-serif text-xl">Stessi colpi, fisica del 2004 — Tesi A</h3>
        <p className="text-mute mt-1 text-sm">
          A sinistra il banco, a destra il motore del gioco. «Caduta» è quanto sotto il punto mirato arriva il colpo tenendo
          il mirino sul bersaglio, senza alzo.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm tabular-nums">
            <thead className="text-mute text-left text-xs">
              <tr>
                <th className="py-1 font-normal">Colpo</th>
                <th className="py-1 font-normal">Volo, s</th>
                <th className="py-1 font-normal">Velocità all'arrivo, ft/s</th>
                <th className="py-1 font-normal">Energia, ft·lb</th>
                <th className="py-1 font-normal">Caduta, in</th>
                <th className="py-1 font-normal">Anticipo, ft</th>
              </tr>
            </thead>
            <tbody>
              {cmpA.map((c) => (
                <tr key={c.id} className="border-rule border-t">
                  <td className="py-1.5">Z{c.frame}</td>
                  <td>{n(c.tofElm, 3)} · {n(c.tof2004, 3)}</td>
                  <td>{n(c.speedElm, 0)} · {n(c.speed2004, 0)}</td>
                  <td>{n(c.energyElm, 0)} · {n(c.energy2004, 0)}</td>
                  <td>{n(c.dropElmIn, 1)} · <span className={Math.abs(c.drop2004In) > Math.abs(c.dropElmIn) * 1.5 ? "text-oxide" : ""}>{n(c.drop2004In, 1)}</span></td>
                  <td>{n(c.leadElmFt, 2)} · {n(c.lead2004Ft, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm">
          {onlyGame.length
            ? `Intervalli che il gioco consentiva ma la soglia di 2,3 s no: ${onlyGame.join(", ")}.`
            : "Nessun intervallo delle due tesi cade fra la soglia del gioco (1,5 s) e quella documentata (2,3 s)."}
        </p>
      </article>
    </section>
  );
}

function BodyCard({ title, traces, result, env, tp, onFragments }: { title: string; traces: BodyTrace[]; result: ThesisResult; env: Environment; tp: TerminalParams; onFragments?: (runs: { frame: number; run: FragmentRun }[]) => void }) {
  const [disp, setDisp] = useState<{ key: string; data: Record<string, Dispersion>; frag: Record<string, FragmentStats> } | null>(null);
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify([result.shots.map((s) => [s.frame, s.target]), env, tp]);
  const fresh = disp?.key === key;
  return (
    <article className="border-rule bg-sheet border p-4">
      <h3 className="font-serif text-xl">{title}</h3>
      <p className="text-mute mt-1 text-xs text-pretty">
        Percorso nel riferimento dell'auto in movimento, attraverso i volumi di tutti gli occupanti, con perdita di velocità nei
        tessuti e nell'osso e imbardata crescente. La riga è il percorso medio; σ è l'incertezza angolare accumulata
        all'ingresso. «schema» = volume senza misura documentata.
      </p>
      <ul className="mt-3 flex flex-col gap-3 text-sm">
        {traces.map((tr) => {
          const d = fresh ? disp!.data[tr.id] : undefined;
          const fr = fresh ? disp!.frag[tr.id] : undefined;
          return (
            <li key={tr.id} className="border-rule border-t pt-2">
              <p className={tr.firstIsIntended ? "font-medium" : "text-oxide font-medium"}>
                Z{tr.frame}: {tr.firstHit ? `primo corpo ${tr.firstHit}` : "nessun occupante sul percorso"}
                {tr.firstIsIntended ? "" : ` — il bersaglio mirato era ${tr.intended}`}
              </p>
              {tr.passages.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="mt-1 w-full min-w-[30rem] text-xs tabular-nums">
                    <thead className="text-mute text-left">
                      <tr>
                        <th className="font-normal">t</th>
                        <th className="font-normal">Corpo · parte</th>
                        <th className="font-normal">Tratto</th>
                        <th className="font-normal">ft/s</th>
                        <th className="font-normal">Ceduta</th>
                        <th className="font-normal">Imbard.</th>
                        <th className="font-normal">σ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tr.passages.map((p, i) => (
                        <tr key={i} className="border-rule border-t">
                          <td className="py-1">{n(p.tMs, 2)} ms</td>
                          <td>
                            {p.occupant} · {p.part}
                            {p.bone ? " · osso" : ""}
                            {p.schema ? " · schema" : ""}
                            {p.fragmentRisk ? <span className="text-oxide"> · frammentazione probabile</span> : null}
                          </td>
                          <td>{n(p.lengthIn, 1)} in</td>
                          <td>
                            {n(p.vIn, 0)} → {p.lodged ? "fermo" : n(p.vOut, 0)}
                          </td>
                          <td>{n(p.depositFtLb, 0)} ft·lb</td>
                          <td>{n(p.yawOutDeg, 0)}°</td>
                          <td>{n(p.sigmaInDeg, 1)}°</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-mute mt-1 text-xs">Il proiettile {tr.end}.</p>
              {tr.carHits.map((h, i) => (
                <p key={i} className="mt-1 text-xs">
                  Percorso medio sul{h.part === "parabrezza" ? " parabrezza" : h.part === "specchietto" ? "lo specchietto" : "la cornice cromata"} a {n(h.v, 0)} ft/s
                  ({n(h.energyFtLb, 0)} ft·lb), {n(h.toMarkIn, 1)} in dal segno documentato
                  {h.part === "parabrezza" ? (h.wouldPierce ? " — un proiettile intero lo forerebbe: il reperto senza foro richiede un frammento." : " — non lo fora.") : "."}
                </p>
              ))}
              {tr.marks && (
                <p className="mt-1 text-xs">
                  Reperti nel cono 3σ: incrinatura {tr.marks.crack.inCone ? "sì" : "no"} ({n(tr.marks.crack.offAxisIn, 0)} in dall'asse, raggio {n(tr.marks.crack.coneRadiusIn, 0)} in) ·
                  ammaccatura {tr.marks.dent.inCone ? "sì" : "no"} ({n(tr.marks.dent.offAxisIn, 0)} in, raggio {n(tr.marks.dent.coneRadiusIn, 0)} in).
                </p>
              )}
              {d && (
                <p className="mt-1 text-xs">
                  Su {d.runs} deviazioni casuali raggiunge:{" "}
                  {d.reach.length
                    ? d.reach
                        .slice(0, 6)
                        .map((r) => `${r.key} ${n(100 * r.share, 0)}% (a ${n(r.meanVIn, 0)} ft/s)`)
                        .join(" · ")
                    : "nessun altro corpo"}
                  {d.lodgedShare > 0 ? ` · si ferma in un corpo nel ${n(100 * d.lodgedShare, 0)}%` : ""}.
                  {d.car.map((c) => ` ${c.part}: ${n(100 * c.share, 0)}% a ${n(c.meanV, 0)} ft/s, entro 3 in dal segno ${n(100 * c.nearMarkShare, 0)}%.`).join("")}
                </p>
              )}
              {fr && (
                <div className="border-oxide/40 mt-2 border-l-2 pl-2 text-xs">
                  <p className="font-medium">
                    Frammentazione in {fr.where} a {n(fr.vAtBreak, 0)} ft/s · {fr.runs} rotture casuali
                  </p>
                  <p>
                    Almeno un frammento incrina il parabrezza nel {n(100 * fr.pCrack, 0)}% (entro 3 in dal segno {n(100 * fr.pCrackNear, 0)}%), lo fora
                    nel {n(100 * fr.pPierce, 0)}%, ammacca la cornice nel {n(100 * fr.pDent, 0)}% (entro 3 in {n(100 * fr.pDentNear, 0)}%). Entrambi i
                    reperti senza foro nella stessa rottura: {n(100 * fr.pEvidence, 0)}%.
                  </p>
                  <p>
                    Rimbalzi: un frammento ammacca la cornice e poi incrina il vetro nel {n(100 * fr.pDentThenCrack, 1)}% (vicino alla traccia{" "}
                    {n(100 * fr.pDentThenCrackNear, 1)}%); un frammento rimbalza e finisce sul sedile anteriore nel {n(100 * fr.pBounceToSeat, 0)}%.
                  </p>
                  {fr.glassHits && (
                    <p>
                      Dove incrinano il vetro: in media {n(fr.glassHits.fromTop, 0)} in dall'alto e {n(fr.glassHits.fromLeft, 0)} in dal bordo sinistro
                      (±{n(fr.glassHits.sdTop, 0)} / ±{n(fr.glassHits.sdLeft, 0)} in, {fr.glassHits.n} impatti). Misura di Frazier: 13 ½ in dall'alto, 23 in dal lato guida.
                    </p>
                  )}
                  <p>
                    Frammenti grandi simulati {fr.bigGrains.map((g) => n(g, 1)).join(" + ")} gr (reperti 44,6 + 21,0): entrambi sul sedile anteriore nel{" "}
                    {n(100 * fr.pBigOnSeat, 0)}%, con il più pesante dal lato dell'autista e l'altro a destra nel {n(100 * fr.pSidesMatch, 0)}%.
                  </p>
                  <p className="text-mute">Frammenti nei corpi: {fr.bodies.slice(0, 5).map((b) => `${b.key} ${n(100 * b.share, 0)}%`).join(" · ") || "nessuno"}.</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="border-ink mt-3 min-h-9 border px-2.5 text-sm"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          window.setTimeout(() => {
            const data: Record<string, Dispersion> = {};
            const frag: Record<string, FragmentStats> = {};
            const reps: { frame: number; run: FragmentRun }[] = [];
            for (const shot of result.shots) {
              if (!traces.find((t) => t.id === shot.id)?.passages.length) continue;
              data[shot.id] = dispersion(shot, env, tp);
              const fs = fragmentStats(shot, env, tp, 80);
              if (fs.breaks) {
                frag[shot.id] = fs;
                if (fs.representative) reps.push({ frame: shot.frame, run: fs.representative });
              }
            }
            setDisp({ key, data, frag });
            onFragments?.(reps);
            setBusy(false);
          }, 20);
        }}
      >
        {busy ? "Calcolo…" : fresh ? "Dispersione e frammenti calcolati" : "Calcola dispersione e frammenti"}
      </button>
    </article>
  );
}

const TERMINAL_FIELDS: { key: keyof TerminalParams; label: string; unit: string; step: number }[] = [
  { key: "grains", label: "Massa del proiettile", unit: "gr", step: 1 },
  { key: "caliberMm", label: "Calibro", unit: "mm", step: 0.01 },
  { key: "tissueRho", label: "Densità tessuti", unit: "g/cm³", step: 0.01 },
  { key: "boneRho", label: "Densità osso", unit: "g/cm³", step: 0.05 },
  { key: "cdStable", label: "Cd stabile", unit: "", step: 0.01 },
  { key: "cdTumble", label: "Cd di traverso", unit: "", step: 0.05 },
  { key: "neckIn", label: "Tessuto prima dell'imbardata", unit: "in", step: 0.5 },
  { key: "yawRateDegIn", label: "Crescita dell'imbardata", unit: "°/in", step: 1 },
  { key: "skullIn", label: "Spessore cranico", unit: "in", step: 0.01 },
  { key: "sigmaTissueDeg", label: "Deviazione nel tessuto", unit: "°/√in", step: 0.1 },
  { key: "sigmaBoneDeg", label: "Deviazione per strato d'osso", unit: "°", step: 0.5 },
  { key: "skinEAJcm2", label: "Pelle: energia per area per perforarla (DiMaio e Copeland 1982: 19,1)", unit: "J/cm²", step: 1 },
  { key: "vStop", label: "Arresto nel tessuto", unit: "ft/s", step: 10 },
  { key: "vGlass", label: "Foratura del parabrezza, proiettile intero", unit: "ft/s", step: 25 },
  { key: "crackFromLeftIn", label: "Piombo nel vetro: dal bordo sinistro", unit: "in", step: 0.5 },
  { key: "crackFromTopIn", label: "Piombo nel vetro: dal bordo superiore", unit: "in", step: 0.5 },
  { key: "dentRightIn", label: "Ammaccatura: a destra dello specchietto", unit: "in", step: 0.5 },
  { key: "vFrag", label: "Rottura nell'osso sopra", unit: "ft/s", step: 50 },
  { key: "fragCount", label: "Numero di frammenti", unit: "", step: 1 },
  { key: "fragRetained", label: "Massa che esce dalla rottura", unit: "quota", step: 0.05 },
  { key: "fragBigShare", label: "Quota nei due frammenti grandi", unit: "quota", step: 0.05 },
  { key: "fragSpreadDeg", label: "Apertura della rosa (1σ)", unit: "°", step: 1 },
  { key: "fragSpeedFactor", label: "Velocità dei frammenti", unit: "× proiettile", step: 0.05 },
  { key: "fragCd", label: "Cd dei frammenti", unit: "", step: 0.05 },
  { key: "fragShape", label: "Fattore di forma", unit: "", step: 0.05 },
  { key: "glassCrackEA", label: "Incrinatura del vetro sopra", unit: "ft·lb/in²", step: 5 },
  { key: "glassPierceEA", label: "Foratura del vetro sopra", unit: "ft·lb/in²", step: 25 },
  { key: "chromeDentEA", label: "Ammaccatura della cornice sopra", unit: "ft·lb/in²", step: 5 },
  { key: "headYawDeg", label: "Testa: rotazione (+ verso la sua sinistra)", unit: "°", step: 5 },
  { key: "headPitchDeg", label: "Testa: flessione (+ mento in basso)", unit: "°", step: 5 },
  { key: "headRollDeg", label: "Testa: inclinazione (+ verso la spalla sinistra)", unit: "°", step: 5 },
  { key: "sprayWeight", label: "Rosa piegata dal percorso nel cranio", unit: "0–1", step: 0.1 },
  { key: "entryHigh", label: "Ingresso nel capo: 0 = referto di Bethesda, 1 = HSCA (Humes 1978), 2 = Humes all'HSCA 1977, 3 = lettura di Parkland", unit: "", step: 1 },
  { key: "fragAtExit", label: "Rottura all'uscita dal cranio (1 = sì)", unit: "", step: 1 },
  { key: "wsWidthIn", label: "Larghezza del parabrezza (non documentata; grezzo 66 in)", unit: "in", step: 1 },
  { key: "wsHeightIn", label: "Altezza del parabrezza lungo l'inclinazione (non documentata; grezzo 30 in)", unit: "in", step: 0.5 },
  { key: "airYawDegFt", label: "Imbardata in aria dopo un corpo", unit: "°/ft", step: 1 },
  { key: "boneDeformLoss", label: "Energia assorbita a ogni urto con l'osso (di traverso)", unit: "quota", step: 0.05 },
  { key: "tissueStrengthMPa", label: "Resistenza propria del tessuto (Poncelet)", unit: "MPa", step: 0.25 },
  { key: "boneStrengthFactor", label: "Resistenza dell'osso / tessuto", unit: "×", step: 1 },
  { key: "cdBase", label: "Cd di base (base piatta avanti)", unit: "", step: 0.05 },
  { key: "yawMaxDeg", label: "Imbardata massima (180 = può andare di base)", unit: "°", step: 15 },
  { key: "boneYawDeflectGain", label: "Deviazione sull'osso: aumento con l'imbardata", unit: "×", step: 1 },
  { key: "ricochet", label: "Rimbalzi su cornice, specchietto e vetro (1 = sì)", unit: "", step: 1 },
  { key: "ricochetCritDeg", label: "Rimbalzo sul metallo: angolo radente critico", unit: "°", step: 5 },
  { key: "ricochetRatio", label: "Rimbalzo: uscita / arrivo (angolo)", unit: "", step: 0.05 },
  { key: "ricochetScatterDeg", label: "Rimbalzo: dispersione", unit: "°", step: 1 },
  { key: "cabinSurfaces", label: "Abitacolo: bordi e montanti cromati, pannelli delle portiere (1 = sì)", unit: "", step: 1 },
];

function TerminalEditor({ tp, set }: { tp: TerminalParams; set: (t: TerminalParams) => void }) {
  return (
    <details className="border-rule bg-sheet border p-4">
      <summary className="min-h-9 cursor-pointer font-medium">Parametri della balistica terminale</summary>
      <p className="text-mute mt-2 text-xs text-pretty">
        Perdita di velocità: dv/dx = −ρ·Cd·A/(2m)·v. Il Cd passa dal valore stabile a quello di traverso con sin²
        dell'imbardata, che cresce dopo il primo tratto di tessuto e resta anche fuori dal corpo. Sono ipotesi tipiche per un
        proiettile blindato a punta tonda, non misure: cambiale e guarda come cambiano velocità, energia e dispersione. La posizione del piombo nel vetro è quella misurata da Frazier (13 ½ in dall'alto, 23 in dal bordo sinistro); il vetro del modello però ha dimensioni schematiche. L'ammaccatura è sul lato documentato, a distanza schematica (valori positivi = verso destra).
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {TERMINAL_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1 text-sm">
            <span className="text-mute">
              {f.label} {f.unit && `(${f.unit})`}
            </span>
            <input
              type="number"
              className="border-rule bg-paper min-h-9 border px-2 tabular-nums"
              step={f.step}
              value={tp[f.key]}
              onChange={(e) => {
                const v = Number(e.target.value);
                const signed = f.key === "dentRightIn" || f.key === "headYawDeg" || f.key === "headPitchDeg" || f.key === "headRollDeg" || f.key === "entryHigh" || f.key === "fragAtExit" || f.key === "sprayWeight" || f.key === "ricochet" || f.key === "cabinSurfaces" || f.key === "airYawDegFt";
                if (Number.isFinite(v) && (signed || v > 0)) set({ ...tp, [f.key]: v });
              }}
            />
          </label>
        ))}
      </div>
      <button type="button" className="border-rule mt-3 min-h-9 border px-2.5 text-sm" onClick={() => set(TERMINAL_DEFAULTS)}>
        Ripristina
      </button>
    </details>
  );
}

function EvidenceCard() {
  return (
    <details className="border-rule bg-sheet border p-4">
      <summary className="min-h-9 cursor-pointer font-serif text-xl">Reperti e misure usate, con la fonte</summary>
      <ul className="mt-2 flex flex-col">
        {EVIDENCE.map((e) => (
          <li key={e.id} className="border-rule border-t py-2 text-sm">
            <p className="flex flex-wrap items-baseline gap-2">
              <span className="font-medium">{e.title}</span>
              <span
                className={`border px-1.5 text-xs ${e.status === "documentato" ? "border-ink" : e.status === "misto" ? "border-brass text-brass" : "border-oxide text-oxide"}`}
              >
                {e.status}
              </span>
            </p>
            <p className="mt-0.5">{e.what}</p>
            <p className="text-mute mt-0.5 text-xs">
              Uso nel banco: {e.use} · Fonte:{" "}
              {e.url ? (
                <a className="underline" href={e.url} target="_blank" rel="noreferrer">
                  {e.source}
                </a>
              ) : (
                e.source
              )}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
