import { useEffect, useRef, useState } from "react";
import { explore, ramp, type ExploreRequest, type ExploreResult } from "@/forense/explore";
import { n, type Environment, type Thesis, type Vec } from "@/forense/model";
import { AIM_NAME } from "@/forense/nomi";
import type { TerminalParams } from "@/forense/body";
import { sceneRef } from "@/scene/current";

const HEIGHTS: { label: string; h: number }[] = [
  { label: "In piedi · 4,5 ft", h: 4.5 },
  { label: "Su un'auto · 7 ft", h: 7 },
  { label: "2° piano · 20 ft", h: 20 },
  { label: "4° piano · 40 ft", h: 40 },
  { label: "6° piano · 60 ft", h: 60 },
  { label: "Tetti · 82 ft", h: 82 },
];

export function ExplorePanel({
  env,
  tp,
  theses,
  onResult,
  onApply,
}: {
  env: Environment;
  tp: TerminalParams;
  theses: { side: "a" | "b"; thesis: Thesis }[];
  onResult: (r: ExploreResult | null) => void;
  onApply: (side: "a" | "b", shotId: string, pos: Vec) => void;
}) {
  const [side, setSide] = useState<"a" | "b">("a");
  const thesis = theses.find((t) => t.side === side)!.thesis;
  const [shotId, setShotId] = useState(thesis.shots[thesis.shots.length - 1]?.id ?? "");
  const [height, setHeight] = useState(4.5);
  const [step, setStep] = useState(10);
  const [frag, setFrag] = useState(false);
  const [result, setResult] = useState<ExploreResult | null>(null);
  const [running, setRunning] = useState(false);
  const worker = useRef<Worker | null>(null);
  const job = useRef(0);

  useEffect(() => {
    const w = new Worker(new URL("../forense/explore.worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = (e: MessageEvent<{ job: number; result: ExploreResult; done: boolean }>) => {
      if (e.data.job !== job.current) return;
      setResult(e.data.result);
      onResult(e.data.result);
      if (e.data.done) setRunning(false);
    };
    return () => w.terminate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!thesis.shots.some((s) => s.id === shotId)) setShotId(thesis.shots[thesis.shots.length - 1]?.id ?? "");
  }, [thesis, shotId]);

  const shot = thesis.shots.find((s) => s.id === shotId) ?? thesis.shots[0];
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || !new URLSearchParams(location.search).has("esplora")) return;
    auto.current = true;
    if (new URLSearchParams(location.search).get("esplora") === "sync") {
      // variante di verifica: calcolo nel thread principale, griglia larga
      const it = explore({ thesis, shotId: shot?.id ?? "", env, tp, step: 25, height: 4.5, heightMode: "suolo", s0: -110, s1: 530, y0: -190, y1: 210 });
      let r: ExploreResult;
      for (;;) {
        const nx = it.next();
        r = nx.value;
        if (nx.done) break;
      }
      setResult(r);
      onResult(r);
      return;
    }
    window.setTimeout(() => {
      job.current += 1;
      setRunning(true);
      worker.current?.postMessage({ job: job.current, thesis, shotId: shot?.id ?? "", env, tp, step: 20, height: 4.5, heightMode: "suolo", s0: -110, s1: 530, y0: -190, y1: 210 });
    }, 300);
  });
  const run = () => {
    if (!shot) return;
    job.current += 1;
    setRunning(true);
    const req: ExploreRequest = { thesis, shotId: shot.id, env, tp, step, height, heightMode: "suolo", s0: -110, s1: 530, y0: -190, y1: 210, withFragments: frag };
    worker.current?.postMessage({ job: job.current, ...req });
  };

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-2xl">Esplora le postazioni</h2>
        <p className="text-mute mt-1 max-w-3xl text-sm text-pretty">
          Sceglie un colpo e prova ogni punto della piazza come postazione, alla quota indicata (dal terreno; sopra un edificio
          più basso parte dal tetto, dentro un edificio più alto vale come finestra solo vicino alla facciata). Per ogni punto
          risolve la traiettoria e ne calcola l'indice di aderenza: chioma, edifici sulla linea di tiro, allineamento sul
          passeggero, primo corpo colpito, ed eventualmente frammenti e reperti dell'auto. Rosso scuro = un vincolo netto
          cade; dall'ossido al verde l'indice cresce. La postazione si può anche posare con un clic nella scena o dalla
          camera in prima persona (pulsanti sopra la vista 3D).
        </p>
      </div>
      <div className="border-rule bg-sheet grid gap-3 border p-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="text-mute">Tesi</span>
          <select className="border-rule bg-paper min-h-9 border px-2" value={side} onChange={(e) => setSide(e.target.value as "a" | "b")}>
            {theses.map((t) => (
              <option key={t.side} value={t.side}>
                {t.side.toUpperCase()} · {t.thesis.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-mute">Colpo da riposizionare</span>
          <select className="border-rule bg-paper min-h-9 border px-2" value={shot?.id} onChange={(e) => setShotId(e.target.value)}>
            {thesis.shots.map((s) => (
              <option key={s.id} value={s.id}>
                Z{s.frame} · {AIM_NAME[s.aim]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-mute">Quota del tiratore: {n(height, 1)} ft</span>
          <input type="range" className="accent-ink" min={2} max={90} step={0.5} value={height} onChange={(e) => setHeight(Number(e.target.value))} />
          <span className="flex flex-wrap gap-1">
            {HEIGHTS.map((h) => (
              <button key={h.h} type="button" className={`border px-1.5 text-xs ${height === h.h ? "border-ink" : "border-rule text-mute"}`} onClick={() => setHeight(h.h)}>
                {h.label}
              </button>
            ))}
          </span>
        </label>
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2">
            <span className="text-mute">Passo</span>
            {[10, 20].map((v) => (
              <button key={v} type="button" className={`border px-2 ${step === v ? "border-ink" : "border-rule text-mute"}`} onClick={() => setStep(v)}>
                {v} ft
              </button>
            ))}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-ink" checked={frag} onChange={(e) => setFrag(e.target.checked)} /> Frammenti e reperti (lento)
          </label>
          <button type="button" className="border-ink bg-ink text-paper min-h-9 border px-3" onClick={run} disabled={running}>
            {running && result ? `Calcolo… ${Math.round((100 * result.done) / result.total)}%` : running ? "Calcolo…" : "Esplora"}
          </button>
        </div>
      </div>
      {result && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-mute">Indice</span>
            {[0, 25, 50, 75, 100].map((v) => (
              <span key={v} className="flex items-center gap-1">
                <span className="inline-block h-3 w-5" style={{ background: `rgb(${ramp(v).join(",")})` }} />
                {v}
              </span>
            ))}
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-5" style={{ background: "rgb(70,28,24)" }} /> vincolo netto fuori
            </span>
            <span className="text-mute">
              {result.done}/{result.total} punti
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm tabular-nums">
              <thead className="text-mute text-left text-xs">
                <tr>
                  <th className="py-1 font-normal">Indice</th>
                  <th className="font-normal">s · y · quota (ft)</th>
                  <th className="font-normal">Criteri non pieni</th>
                  <th className="font-normal" />
                </tr>
              </thead>
              <tbody>
                {result.reference.map((c) => (
                  <tr key={c.label} className="border-rule bg-paper border-t">
                    <td className={`py-1.5 font-serif text-lg ${c.hardOutside ? "text-oxide" : ""}`}>{c.index}</td>
                    <td>
                      {c.label} · {n(c.pos.s, 0)} · {n(c.pos.y, 0)} · {n(c.pos.z, 1)}
                    </td>
                    <td className="text-mute text-xs">{c.failing.join(" · ") || "—"}</td>
                    <td className="py-1">
                      <button type="button" className="border-rule border px-2" onClick={() => sceneRef.current?.lookFrom(c.pos, c.pos)}>
                        Guarda
                      </button>
                    </td>
                  </tr>
                ))}
                {result.best.map((c, i) => (
                  <tr key={i} className="border-rule border-t">
                    <td className="py-1.5 font-serif text-lg">{c.index}</td>
                    <td>
                      {n(c.pos.s, 0)} · {n(c.pos.y, 0)} · {n(c.pos.z, 1)}
                    </td>
                    <td className="text-mute text-xs">{c.failing.join(" · ") || "—"}</td>
                    <td className="flex gap-2 py-1">
                      <button type="button" className="border-rule border px-2" onClick={() => sceneRef.current?.lookFrom(c.pos, c.pos)}>
                        Guarda
                      </button>
                      <button type="button" className="border-ink border px-2" onClick={() => shot && onApply(side, shot.id, c.pos)}>
                        Applica alla tesi
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-mute text-xs text-pretty">
            In alto le postazioni del banco per confronto; sotto le migliori postazioni senza vincoli netti fuori fascia,
            distanti fra loro almeno 50 ft. Molti punti hanno indici vicini: la sola geometria di un colpo raramente
            individua una postazione, servono i reperti (attiva «Frammenti e reperti» per il colpo alla testa). L'indice valuta un colpo alla
            volta: l'otturatore fra colpi della stessa postazione si controlla dopo averla applicata alla tesi, nella scheda
            Valutazione. Edifici e terreno sono quelli della scena, schematici dove dichiarato.
          </p>
        </>
      )}
    </section>
  );
}
