import { useMemo, useState } from "react";
import {
  arrivalsAt,
  landmarks,
  perceive,
  soundSpeedFps,
  type AcousticMap,
  type Arrival,
  type Perception,
  type Witness,
} from "@/forense/acoustics";
import { ARRIVAL_NAME } from "@/forense/nomi";
import { n, type Environment, type Plaza, type ShotResult, type Vec } from "@/forense/model";
import { play, renderHearing } from "@/audio/synth";
import { sceneRef } from "@/scene/current";

export interface ShotRef {
  side: "a" | "b";
  id: string;
}

/** L'orecchio punta altrove? (fuori da className, che la build inglese non tocca) */
const elsewhere = (sector: string) => sector !== "deposito";

const KIND_COLOR: Record<Arrival["kind"], string> = {
  schiocco: "var(--color-oxide)",
  volata: "var(--color-ink)",
  "eco schiocco": "#c58a7c",
  "eco volata": "var(--color-mute)",
};

function Timeline({ p, tof }: { p: Perception; tof: number }) {
  const W = 640;
  const H = 150;
  const pad = 30;
  const tMax = Math.max(0.3, ...p.arrivals.map((a) => a.t)) * 1.08;
  const lMin = 90;
  const lMax = 160;
  const x = (t: number) => pad + (t / tMax) * (W - pad * 2);
  const y = (l: number) => H - pad - ((Math.max(lMin, l) - lMin) / (lMax - lMin)) * (H - pad * 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Cronologia degli arrivi sonori">
      <rect width={W} height={H} fill="var(--color-sheet)" />
      {[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1].filter((t) => t <= tMax).map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={pad / 2} y2={H - pad} stroke="var(--color-rule)" />
          <text x={x(t) + 3} y={H - 10} fontSize="11" fill="var(--color-mute)">
            {Math.round(t * 1000)} ms
          </text>
        </g>
      ))}
      <line x1={x(tof)} x2={x(tof)} y1={pad / 2} y2={H - pad} stroke="var(--color-brass)" strokeDasharray="4 3" />
      <text x={x(tof) + 3} y={pad / 2 + 10} fontSize="11" fill="var(--color-brass)">
        impatto
      </text>
      {p.arrivals.map((a, i) => (
        <g key={i}>
          <line x1={x(a.t)} x2={x(a.t)} y1={H - pad} y2={y(a.level)} stroke={KIND_COLOR[a.kind]} strokeWidth={a === p.lead ? 3 : 1.6} />
          <circle cx={x(a.t)} cy={y(a.level)} r={a === p.lead ? 4.5 : 3} fill={KIND_COLOR[a.kind]} />
        </g>
      ))}
      <text x={pad} y={14} fontSize="11" fill="var(--color-mute)">
        dB di picco (90–160) · tempo dallo sparo
      </text>
    </svg>
  );
}

function bearing(from: Vec, toward: Vec): string {
  // angolo orizzontale rispetto alla direzione «verso l'auto»: + a destra, − a sinistra
  const a = Math.atan2(from.y, from.s) - Math.atan2(toward.y, toward.s);
  let d = (a * 180) / Math.PI;
  d = ((d % 360) + 540) % 360 - 180;
  const side = Math.abs(d) < 8 ? "davanti" : d < 0 ? "a destra" : "a sinistra";
  return `${Math.abs(Math.round(d))}° ${side}${Math.abs(d) > 120 ? " (alle spalle)" : ""}`;
}

export function WitnessPanel({
  env,
  plaza,
  shots,
  sel,
  setSel,
  witnessList,
  selectedWitness,
  setSelectedWitness,
  showMap,
  setShowMap,
  map,
}: {
  env: Environment;
  plaza: Plaza;
  shots: { side: "a" | "b"; thesis: string; shot: ShotResult }[];
  sel: ShotRef | null;
  setSel: (s: ShotRef) => void;
  witnessList: Witness[];
  selectedWitness: string | null;
  setSelectedWitness: (id: string | null) => void;
  showMap: boolean;
  setShowMap: (v: boolean) => void;
  map: AcousticMap | null;
}) {
  const current = shots.find((x) => x.side === sel?.side && x.shot.id === sel.id) ?? shots[0];
  const [camWitness, setCamWitness] = useState<Witness | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const all = useMemo(() => (camWitness ? [...witnessList, camWitness] : witnessList), [witnessList, camWitness]);
  const rows = useMemo(() => {
    if (!current) return [];
    const lm = landmarks(plaza, env, current.shot);
    return all.map((w) => ({ w, p: perceive(w.pos, arrivalsAt(w.pos, current.shot, plaza, env), current.shot, lm) }));
  }, [all, current, plaza, env]);
  if (!current) return null;
  const shot = current.shot;
  const chosen = rows.find((r) => r.w.id === selectedWitness) ?? rows[0];
  const listen = async (w: Witness, p: Perception, rate: number) => {
    setBusy(`${w.id}-${rate}`);
    const facing = { s: shot.target.s - w.pos.s, y: shot.target.y - w.pos.y, z: 0 };
    const buf = await renderHearing(p.arrivals, facing);
    play(buf, rate);
    setBusy(null);
  };
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-2xl">Testimoni e acustica</h2>
        <p className="text-mute mt-1 max-w-3xl text-sm text-pretty">
          Per ogni ascoltatore: colpo di volata, schiocco supersonico del proiettile (solo dentro il cono di Mach) ed eco sulle
          facciate e sul sottopasso, con tempi, direzioni e livelli stimati. La direzione percepita segue l'effetto di
          precedenza: conta il primo fronte, salvo un arrivo almeno 10 dB più forte entro 40 ms. Le posizioni «schema» sono
          indicative e nessuna dichiarazione di testimoni è riportata: è ciò che la fisica fa arrivare in quel punto. Velocità
          del suono {n(soundSpeedFps(env.tempF), 0)} ft/s a {n(env.tempF, 0)} °F.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {shots.map((x) => (
          <button
            key={`${x.side}-${x.shot.id}`}
            type="button"
            className={`min-h-9 border px-2.5 text-sm ${x === current ? "border-ink bg-ink text-paper" : "border-rule bg-sheet"}`}
            onClick={() => setSel({ side: x.side, id: x.shot.id })}
          >
            {x.side.toUpperCase()} · Z{x.shot.frame} · {x.shot.shooterLabel}
          </button>
        ))}
      </div>
      <div className="border-rule bg-sheet flex flex-col gap-2 border p-3 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="accent-ink" checked={showMap} onChange={(e) => setShowMap(e.target.checked)} />
          Mappa acustica sul terreno per questo colpo: dove la direzione percepita punta a ciascun luogo
        </label>
        {showMap && map && (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {map.legend
              .filter((l) => l.share > 0.001)
              .map((l) => (
                <span key={l.name} className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3" style={{ background: `rgb(${l.color.join(",")})` }} />
                  {l.name} {n(100 * l.share, 0)}%
                </span>
              ))}
            <span className="text-mute">
              Postazione vera: {map.trueSector}. Tinta piena dove arriva prima lo schiocco, più scura dove arriva prima la volata.
            </span>
          </div>
        )}
        {showMap && !map && <span className="text-mute">Calcolo della mappa…</span>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm tabular-nums">
          <thead className="text-mute text-left text-xs">
            <tr>
              <th className="py-1 font-normal">Ascoltatore</th>
              <th className="font-normal">Primo suono</th>
              <th className="font-normal">Dopo l'impatto</th>
              <th className="font-normal">Direzione percepita</th>
              <th className="font-normal">Scarto dalla volata</th>
              <th className="font-normal">Arrivi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ w, p }) => (
              <tr
                key={w.id}
                className={`border-rule cursor-pointer border-t ${w.id === chosen?.w.id ? "bg-paper" : ""}`}
                onClick={() => setSelectedWitness(w.id)}
              >
                <td className="py-1.5">
                  {w.label}
                  {w.source === "schema" ? <span className="text-mute"> · schema</span> : null}
                </td>
                <td>{p.arrivals[0] ? ARRIVAL_NAME[p.arrivals[0].kind] : "—"}</td>
                <td>{n(p.firstAfterImpact * 1000, 0)} ms</td>
                <td className={elsewhere(p.sector) && shot.shooter === "finestra" ? "text-oxide" : ""}>{p.sector}</td>
                <td>{n(p.errorDeg, 0)}°</td>
                <td>
                  {p.arrivals.length}
                  {p.twoEvents ? " · due eventi" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {chosen && (
        <article className="border-rule bg-sheet border p-4">
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-xl">{chosen.w.label}</h3>
            <div className="flex flex-wrap gap-2 text-sm">
              <button type="button" className="border-ink min-h-9 border px-2.5" disabled={!!busy} onClick={() => listen(chosen.w, chosen.p, 1)}>
                {busy === `${chosen.w.id}-1` ? "…" : "Ascolta"}
              </button>
              <button type="button" className="border-ink min-h-9 border px-2.5" disabled={!!busy} onClick={() => listen(chosen.w, chosen.p, 0.1)}>
                {busy === `${chosen.w.id}-0.1` ? "…" : "Ascolta rallentato 10×"}
              </button>
              <button
                type="button"
                className="border-rule min-h-9 border px-2.5"
                onClick={() => {
                  const s = sceneRef.current;
                  if (!s) return;
                  s.lookFrom(chosen.w.pos, shot.target);
                }}
              >
                Guarda da qui
              </button>
            </div>
          </header>
          {chosen.w.note && <p className="text-mute text-xs">{chosen.w.note}</p>}
          <Timeline p={chosen.p} tof={shot.tof} />
          <ul className="mt-2 flex flex-col text-sm tabular-nums">
            {chosen.p.arrivals.map((a, i) => (
              <li key={i} className="border-rule flex flex-wrap gap-x-3 border-t py-1">
                <span className="w-28" style={{ color: KIND_COLOR[a.kind] }}>
                  {ARRIVAL_NAME[a.kind]}
                  {a === chosen.p.lead ? " ◂" : ""}
                </span>
                <span className="w-20">{n(a.t * 1000, 1)} ms</span>
                <span className="w-16">{n(a.level, 0)} dB</span>
                <span>da {bearing(a.from, { s: shot.target.s - chosen.w.pos.s, y: shot.target.y - chosen.w.pos.y, z: 0 })} rispetto all'auto</span>
                {a.via && <span className="text-mute">· su {a.via}</span>}
              </li>
            ))}
          </ul>
          <p className="text-mute mt-2 text-xs text-pretty">
            ◂ = arrivo che fissa la direzione percepita. «Due eventi»: schiocco e volata distano più di 50 ms e possono essere
            uditi come due colpi. L'ascolto è una sintesi: onda N per lo schiocco, impulso e rumore per la volata, posizionati
            in cuffia con HRTF guardando verso l'auto; la dinamica è compressa per far sentire le eco.
          </p>
        </article>
      )}
      <button
        type="button"
        className="border-rule self-start min-h-9 border px-2.5 text-sm"
        onClick={() => {
          const s = sceneRef.current;
          if (!s) return;
          const pos = s.cameraModelPos();
          setCamWitness({ id: "camera", label: "Posizione della camera attuale", pos, source: "schema", note: `s ${n(pos.s, 1)} · y ${n(pos.y, 1)} · quota ${n(pos.z, 1)} ft` });
          setSelectedWitness("camera");
        }}
      >
        Aggiungi un ascoltatore nella posizione della camera 3D
      </button>
    </section>
  );
}
