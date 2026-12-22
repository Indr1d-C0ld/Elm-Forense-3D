import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { WEAPONS, dragG1, type WeaponId } from "@/forense/armi";
import {
  BC_RANGE, FRAZIER_ZERO, NRL_SHOTS, SCOPE_BIAS_100YD, SHOOTERS_1964, SIGHT_IN, SIMMONS_TABLE, SPEED_TESTS, TARGETS,
  aboveSight, compareWeapons, crosswindMph, fireTable, hitProbability, meanSd, milToIn, shotUncertainty, speedCheck, terminalChecks, type FireRow, type Verdict,
} from "@/forense/balistica";
import type { TerminalParams } from "@/forense/body";
import { airDensity, ballisticsOf, n, windVector, type Environment, type Plaza, type Thesis, type Vec } from "@/forense/model";
import { AIM_NAME } from "@/forense/nomi";
import { Toggle } from "./controls";

/** Cerchi del 50% e del 90% dei colpi attorno al bersaglio, da disegnare nella scena. */
export interface ShotSpread {
  center: Vec;
  /** verso del tiro */
  dir: Vec;
  r50Ft: number;
  r90Ft: number;
}

const pct = (p: number) => (p > 0.995 ? "> 99%" : `${n(p * 100, 0)}%`);
const signed = (x: number, d = 0) => {
  const r = Number(x.toFixed(d));
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${n(Math.abs(r), d)}`;
};
const tone: Record<Verdict, string> = { dentro: "text-ink", bordo: "text-brass", fuori: "text-oxide" };
const verdictName: Record<Verdict, string> = { dentro: "torna", bordo: "al limite", fuori: "non torna" };

function Card({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <section className="border-rule bg-sheet flex min-w-0 flex-col gap-3 border p-4">
      <div>
        <h3 className="font-serif text-xl">{title}</h3>
        <p className="text-mute mt-1 max-w-3xl text-sm text-pretty">{lead}</p>
      </div>
      {children}
    </section>
  );
}

function Tile({ k, v, note }: { k: string; v: string; note?: string }) {
  return (
    <div className="border-rule border-t pt-2">
      <dt className="text-mute text-sm">{k}</dt>
      <dd className="font-serif text-2xl">{v}</dd>
      {note && <dd className="text-mute text-xs text-pretty">{note}</dd>}
    </div>
  );
}

const TH = "py-1 pr-3 text-left align-bottom font-normal";
const TD = "border-rule border-t py-1.5 pr-3 align-top";

interface Line {
  id: string;
  name: string;
  short: string;
  rows: FireRow[];
}

/** Una linea per arma: quella scelta in evidenza, le altre in grigio con il nome in fondo. */
function Curves({ title, lines, picked, y, max, ticks, unit, marks = [], atFt }: {
  title: string; lines: Line[]; picked: string; y: (r: FireRow) => number; max: [number, number]; ticks: number[]; unit: string;
  marks?: { ft: number; value: number; label: string }[]; atFt: number;
}) {
  const [at, setAt] = useState<number | null>(null);
  // il disegno è largo quanto il suo posto: così le scritte restano leggibili anche sul telefono
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(560);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e!.contentRect.width))));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const [H, L, R, T, B] = [290, 38, 90, 14, 32];
  const last = lines[0]!.rows.at(-1)!.ft;
  const X = (ft: number) => L + ((W - L - R) * ft) / last;
  const Y = (v: number) => T + ((H - T - B) * (max[1] - v)) / (max[1] - max[0]);
  const own = lines.find((l) => l.id === picked)!;
  // i nomi in fondo alle linee non si sovrappongono: si scostano quanto basta
  const ends = lines.map((l) => ({ l, y: Y(y(l.rows.at(-1)!)) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i]!.y = Math.max(ends[i]!.y, ends[i - 1]!.y + 13);
  const spare = Math.max(0, (ends.at(-1)?.y ?? 0) - (H - B));
  for (const e of ends) e.y -= spare;
  const idx = at === null ? -1 : Math.round((at / last) * (own.rows.length - 1));
  const row = own.rows[idx];
  const move = (clientX: number, box: DOMRect) => setAt(Math.min(last, Math.max(0, (((clientX - box.left) / box.width) * W - L) / ((W - L - R) / last))));
  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      <div ref={box} className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y" role="img" aria-label={title} tabIndex={0}
          onPointerMove={(e) => move(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerLeave={() => setAt(null)} onFocus={() => setAt(atFt)} onBlur={() => setAt(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke="var(--color-rule)" strokeWidth={1} />
              <text x={L - 6} y={Y(t) + 4} textAnchor="end" fontSize={11} fill="var(--color-mute)">{t}</text>
            </g>
          ))}
          {[0, 100, 200, 300].map((ft) => (
            <text key={ft} x={X(ft)} y={H - B + 16} textAnchor="middle" fontSize={11} fill="var(--color-mute)">{ft}</text>
          ))}
          <text x={(L + W - R) / 2} y={H - 3} textAnchor="middle" fontSize={11} fill="var(--color-mute)">distanza, ft</text>
          <line x1={X(atFt)} x2={X(atFt)} y1={T} y2={H - B} stroke="var(--color-brass)" strokeWidth={1} strokeDasharray="4 3" />
          <text x={X(atFt) - 4} y={T + 9} textAnchor="end" fontSize={11} fill="var(--color-mute)">bersaglio</text>
          {lines.map((l) => (
            <polyline key={l.id} points={l.rows.map((r) => `${X(r.ft).toFixed(1)},${Y(y(r)).toFixed(1)}`).join(" ")} fill="none"
              stroke={l.id === picked ? "var(--color-oxide)" : "#a89d8a"} strokeWidth={l.id === picked ? 2.5 : 1.25} strokeLinejoin="round" />
          ))}
          {ends.map(({ l, y: ly }) => (
            <text key={l.id} x={W - R + 6} y={ly + 4} fontSize={11} fontWeight={l.id === picked ? 600 : 400} fill={l.id === picked ? "var(--color-ink)" : "var(--color-mute)"}>{l.short}</text>
          ))}
          {marks.map((m) => (
            <circle key={m.label} cx={X(m.ft)} cy={Y(m.value)} r={4.5} fill="var(--color-ink)" stroke="var(--color-sheet)" strokeWidth={2}>
              <title>{m.label}</title>
            </circle>
          ))}
          {row && (
            <g pointerEvents="none">
              <line x1={X(row.ft)} x2={X(row.ft)} y1={T} y2={H - B} stroke="var(--color-ink)" strokeWidth={1} />
              <circle cx={X(row.ft)} cy={Y(y(row))} r={4} fill="var(--color-oxide)" stroke="var(--color-sheet)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {row && (
          <div className="border-rule bg-paper pointer-events-none absolute top-1 border px-2 py-1 text-xs tabular-nums" style={X(row.ft) > W / 2 ? { left: "9%" } : { right: "17%" }}>
            <p className="text-mute">{row.ft} ft</p>
            {lines.map((l) => (
              <p key={l.id} className={l.id === picked ? "font-medium" : "text-mute"}>
                {n(y(l.rows[idx]!), unit === "in" ? 1 : 0)} {unit} · {l.short}
              </p>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}

/** Bersaglio in scala: capo e torace di Simmons, cerchi del 50% e del 90% dei colpi. */
function Target({ sigmaIn, right, up }: { sigmaIn: number; right: number; up: number }) {
  const [r50, r90] = [sigmaIn * 1.1774, sigmaIn * 2.146];
  const S = Math.max(11, r90 + Math.hypot(right, up) + 1);
  return (
    <svg viewBox={`${-S} ${-S} ${2 * S} ${2 * S}`} className="w-full max-w-72" role="img" aria-label="Bersaglio in scala con i cerchi del 50% e del 90% dei colpi">
      <circle r={TARGETS.torace} fill="var(--color-paper)" stroke="var(--color-rule)" strokeWidth={S / 120} />
      <circle r={TARGETS.capo} fill="var(--color-rule)" />
      <path d={`M${-S / 20} 0H${S / 20}M0 ${-S / 20}V${S / 20}`} stroke="var(--color-ink)" strokeWidth={S / 120} />
      <circle cx={right} cy={-up} r={r90} fill="none" stroke="var(--color-oxide)" strokeWidth={S / 120} strokeDasharray={`${S / 30} ${S / 40}`} />
      <circle cx={right} cy={-up} r={r50} fill="var(--color-oxide)" fillOpacity={0.14} stroke="var(--color-oxide)" strokeWidth={S / 80} />
    </svg>
  );
}

export function BallisticsPanel({ env, envBodies, plaza, thesisA, thesisB, side, shotId, terminal, onPick, onWeapon, onFrame, setEnv, onSpread }: {
  env: Environment;
  /** ambiente con il polso del Governatore dedotto, come nella scena */
  envBodies: Environment;
  plaza: Plaza;
  thesisA: Thesis;
  thesisB: Thesis;
  side: "a" | "b";
  shotId: string;
  terminal: TerminalParams;
  onPick: (side: "a" | "b", shotId: string) => void;
  onWeapon: (shotId: string, weapon: WeaponId) => void;
  onFrame: (frame: number) => void;
  setEnv: (p: Partial<Environment>) => void;
  onSpread: (s: ShotSpread | null) => void;
}) {
  const thesis = side === "a" ? thesisA : thesisB;
  const input = thesis.shots.find((s) => s.id === shotId) ?? thesis.shots[0]!;
  // il confronto rifà il colpo sei volte: mentre si trascina un valore la pagina resta fluida
  const calc = useDeferredValue(useMemo(() => ({ input, env, envBodies, plaza, terminal }), [input, env, envBodies, plaza, terminal]));
  const rows = useMemo(() => compareWeapons(calc.input, calc.env, calc.envBodies, calc.plaza, calc.terminal), [calc]);
  const weaponId = calc.input.weapon ?? "carcano";
  const cur = rows.find((r) => r.weapon.id === weaponId)!;
  const w = cur.weapon;
  const s = cur.shot;
  const own = w.id === "carcano";
  const wind = crosswindMph(s, windVector(calc.env));

  const curves = useMemo(
    () => WEAPONS.map((x) => ({ id: x.id, name: x.name, short: SHORT[x.id], rows: fireTable(ballisticsOf(x.id, calc.env, calc.plaza), calc.env, 10, 300) })),
    [calc.env, calc.plaza],
  );
  const table = curves.find((c) => c.id === w.id)!.rows.filter((r) => r.ft % 50 === 0);

  const [shooter, setShooter] = useState("terzo");
  const [bias, setBias] = useState(false);
  const mil = SHOOTERS_1964.find((x) => x.id === shooter)!.mil;
  const sigmaIn = milToIn(mil, s.slantFt);
  const k = bias ? s.slantFt / 300 : 0;
  const [right, up] = [SCOPE_BIAS_100YD.right * k, SCOPE_BIAS_100YD.up * k];
  const offset = Math.hypot(right, up);

  useEffect(() => {
    const d = { s: s.target.s - s.muzzle.s, y: s.target.y - s.muzzle.y, z: s.target.z - s.muzzle.z };
    const l = Math.hypot(d.s, d.y, d.z) || 1;
    const dir = { s: d.s / l, y: d.y / l, z: d.z / l };
    // +s va a sud-ovest e +y a nord-ovest: la destra di chi spara lungo +s è +y
    const h = Math.hypot(dir.s, dir.y) || 1;
    const rt = { s: -dir.y / h, y: dir.s / h };
    const c = { s: s.target.s + (rt.s * right) / 12, y: s.target.y + (rt.y * right) / 12, z: s.target.z + up / 12 };
    onSpread({ center: c, dir, r50Ft: (sigmaIn * 1.1774) / 12, r90Ft: (sigmaIn * 2.146) / 12 });
  }, [s, sigmaIn, right, up, onSpread]);
  useEffect(() => () => onSpread(null), [onSpread]);

  const unc = useMemo(() => shotUncertainty(calc.input, calc.env, calc.plaza), [calc]);
  const drag = ballisticsOf("carcano", calc.env, calc.plaza).drag;
  const speeds = useMemo(() => speedCheck(drag), [drag]);
  const checks = useMemo(() => terminalChecks(calc.terminal), [calc.terminal]);
  const zero = useMemo(() => fireTable({ v0: 2165, drag: dragG1(0.26, airDensity(calc.env), calc.plaza.cSound), grains: 160 }, calc.env, 50, 600), [calc.env, calc.plaza]);
  const nrl = meanSd(NRL_SHOTS);
  const bc = calc.env.bcG1 ?? 0;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 className="font-serif text-2xl">Balistica</h2>
        <p className="text-mute mt-1 max-w-3xl text-sm text-pretty">
          Il volo di ogni colpo, la stessa traiettoria rifatta con armi diverse, la probabilità di colpire e l'incertezza dei
          risultati. In fondo il banco si misura con le prove di tiro del 1963–1964: dove non torna, è scritto.
        </p>
      </div>

      <Card title="Il colpo in esame" lead={w.why}>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-mute">Colpo</span>
            <select className="border-rule bg-paper min-h-11 max-w-full border px-2" value={`${side}:${input.id}`} onChange={(e) => onPick(e.target.value[0] as "a" | "b", e.target.value.slice(2))}>
              {([["a", thesisA], ["b", thesisB]] as const).map(([id, t]) => (
                <optgroup key={id} label={`Tesi ${id.toUpperCase()}: ${t.name}`}>
                  {t.shots.map((x) => (
                    <option key={x.id} value={`${id}:${x.id}`}>{`${id.toUpperCase()} · Z${x.frame} · ${AIM_NAME[x.aim]}`}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-mute">Arma di questo colpo</span>
            <select className="border-rule bg-paper min-h-11 max-w-full border px-2" value={input.weapon ?? "carcano"} onChange={(e) => onWeapon(input.id, e.target.value as WeaponId)}>
              {WEAPONS.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </label>
          {own && (
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-mute">Resistenza dell'aria</span>
              <select className="border-rule bg-paper min-h-11 max-w-full border px-2" value={bc === 0 || bc === 0.26 ? String(bc) : "altro"} onChange={(e) => setEnv({ bcG1: Number(e.target.value) })}>
                <option value="0">Edgewood: 1904 ft/s a 180 ft</option>
                <option value="0.26">Simmons: 2000 ft/s a 200 ft (BC 0,26)</option>
                {bc !== 0 && bc !== 0.26 && <option value="altro">BC {n(bc, 2)}</option>}
              </select>
            </label>
          )}
          <button type="button" className="border-rule bg-paper min-h-11 border px-3" onClick={() => onFrame(input.frame)}>
            Mostra nella scena
          </button>
        </div>
        <p className="text-mute text-sm">
          {w.ammo}. Postazione: {s.shooterLabel}. Bersaglio: {AIM_NAME[s.aim]}, a {n(s.slantFt, 1)} ft.
          {!s.solved && <span className="text-oxide"> La traiettoria non raggiunge il bersaglio: i valori non sono affidabili.</span>}
        </p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
          <Tile k="Alla volata" v={`${n(s.v0, 0)} ft/s`} note={`${n((s.v0 * s.v0 * s.grains) / 450437, 0)} ft·lb`} />
          <Tile k="All'arrivo" v={`${n(s.impactSpeed, 0)} ft/s`} note={`${n(s.energyFtLb, 0)} ft·lb, Mach ${n(s.impactSpeed / calc.plaza.cSound, 2)}`} />
          <Tile k="Tempo di volo" v={`${n(s.tof, 3)} s`} note={`${n(s.tof * calc.env.fps, 1)} fotogrammi di Zapruder`} />
          <Tile k="Anticipo sul bersaglio" v={`${n(s.leadFt, 1)} ft`} note="strada percorsa dall'auto durante il volo" />
          <Tile k="Caduta" v={`${n(cur.dropIn, 1)} in`} note="sotto la direzione della canna" />
          <Tile k="Deriva di vento" v={`${n(cur.windIn, 1)} in`} note={`vento di traverso ${n(Math.abs(wind), 0)} mph verso la ${wind < 0 ? "sinistra" : "destra"} di chi spara`} />
          <Tile k="Stabilità (Miller)" v={n(cur.sg, 1)} note={cur.sg < 1 ? "instabile" : cur.sg < 1.4 ? "stabile con poco margine" : "stabile: sopra 1,4 c'è margine"} />
          <Tile k="Occupanti attraversati" v={String(cur.bodies)} note={`il proiettile ${cur.trace.end}`} />
        </dl>
      </Card>

      <Card title="Traiettoria" lead={`Tiro orizzontale, aria della piazza (${n(calc.env.tempF, 0)} °F, ${n(calc.env.pressureInHg, 2)} inHg). In evidenza l'arma scelta; i punti neri sono velocità misurate nel 1964 sull'arma C2766.`}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Curves title="Velocità, ft/s" lines={curves} picked={w.id} y={(r) => r.v} max={[1600, 3300]} ticks={[1600, 2000, 2400, 2800, 3200]} unit="ft/s" atFt={Math.min(300, s.slantFt)}
            marks={SPEED_TESTS.filter((t) => t.id !== "sturdivan").map((t) => ({ ft: t.ft, value: t.v, label: `${t.label}: ${t.v} ft/s` }))} />
          <Curves title="Caduta sotto la direzione della canna, in" lines={curves} picked={w.id} y={(r) => r.dropIn} max={[5, 0]} ticks={[0, 1, 2, 3, 4, 5]} unit="in" atFt={Math.min(300, s.slantFt)} />
        </div>
        <p className="text-mute text-sm">Tavola di tiro: {w.name}. Deriva con 10 mph di vento di traverso.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm tabular-nums">
            <thead className="text-mute text-xs">
              <tr>{["Distanza, ft", "Velocità, ft/s", "Mach", "Energia, ft·lb", "Volo, s", "Caduta, in", "Deriva, in"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {table.map((r) => (
                <tr key={r.ft}>
                  {[String(r.ft), n(r.v, 0), n(r.mach, 2), n(r.energyFtLb, 0), n(r.tof, 3), n(r.dropIn, 1), n(r.driftIn, 1)].map((c, i) => <td key={i} className={TD}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Lo stesso colpo con altre armi" lead="Stessa postazione, stesso bersaglio, stesso fotogramma: cambia solo l'arma. «Usa» la mette nella tesi, e scena, corpi, suoni e valutazione si ricalcolano.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm tabular-nums">
            <thead className="text-mute text-xs">
              <tr>{["Arma e munizione", "Volata, ft/s", "Arrivo, ft/s", "Energia, ft·lb", "Volo, s", "Caduta, in", "Vento, in", "Anticipo, ft", "Stabilità", "Occupanti", ""].map((h, i) => <th key={i} className={TH}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.weapon.id} className={r.weapon.id === w.id ? "bg-paper" : ""}>
                  <td className={`${TD} pl-1`}>
                    <span className={r.weapon.id === w.id ? "font-medium" : ""}>{r.weapon.name}</span>
                    <span className="text-mute block text-xs">{r.weapon.ammo}</span>
                  </td>
                  {[n(r.shot.v0, 0), n(r.shot.impactSpeed, 0), n(r.shot.energyFtLb, 0), n(r.shot.tof, 3), n(r.dropIn, 1), n(r.windIn, 1), n(r.shot.leadFt, 1), n(r.sg, 1), String(r.bodies)].map((c, i) => <td key={i} className={TD}>{c}</td>)}
                  <td className={TD}>
                    {r.weapon.id === (input.weapon ?? "carcano") ? <span className="text-mute">in uso</span> : (
                      <button type="button" className="border-rule bg-paper min-h-9 border px-2.5 pointer-coarse:min-h-11" onClick={() => onWeapon(input.id, r.weapon.id)} aria-label={`Usa ${r.weapon.name}`}>Usa</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-3xl text-sm text-pretty">
          A queste distanze la caduta cambia di pochi pollici da un'arma all'altra: la geometria del tiro non basta a distinguerle.
          Le distinguono i reperti. I proiettili CE 399, 567 e 569 furono attribuiti all'arma C2766 a esclusione di ogni altra (Nicol),
          e nessun frammento è attribuito a una seconda arma.
        </p>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer content-center">Dati delle armi, fonti e ipotesi</summary>
          <ul className="flex flex-col gap-3">
            {WEAPONS.map((x) => (
              <li key={x.id} className="border-rule border-t pt-2">
                <p className="font-medium">{x.name} · {x.ammo}</p>
                <p className="tabular-nums">{x.id === "carcano" ? "" : `BC G1 ${n(x.bcG1, 3)} · `}diametro {n(x.diameterIn, 3)} in, lunghezza {n(x.lengthIn, 2)} in, passo {n(x.twistIn, 1)} in per giro</p>
                <p className="text-mute">{x.terminalNote}</p>
                <p className="text-mute">Fonte: <a className="underline" href={x.url} target="_blank" rel="noreferrer">{x.source}</a>{x.stime.length > 0 && ` Senza fonte primaria, quindi ipotesi: ${x.stime.map((q) => STIMA[q]).join(", ")}.`}</p>
              </li>
            ))}
          </ul>
        </details>
      </Card>

      <Card title="Probabilità di colpire" lead="Nel 1964 tre tiratori esperti spararono con l'arma C2766 a sagome alle stesse distanze, e Simmons ne ricavò l'errore medio. Qui la stessa legge si applica al colpo scelto. Vale per un tiratore come loro, che mira al centro: non dice chi sparò né se ne era capace.">
        <div className="grid items-start gap-4 sm:grid-cols-[18rem_minmax(0,1fr)]">
          <figure>
            <Target sigmaIn={sigmaIn} right={right} up={up} />
            <figcaption className="text-mute mt-1 text-xs text-pretty">Grigio scuro: capo. Chiaro: torace. In rosso il cerchio che raccoglie metà dei colpi; tratteggiato, quello con nove colpi su dieci.</figcaption>
          </figure>
          <div className="flex min-w-0 flex-col gap-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="text-mute">Errore del tiratore</span>
              <select className="border-rule bg-paper min-h-11 max-w-full self-start border px-2" value={shooter} onChange={(e) => setShooter(e.target.value)}>
                {SHOOTERS_1964.map((x) => <option key={x.id} value={x.id}>{x.label} ({n(x.mil, 2)} mil)</option>)}
              </select>
            </label>
            <Toggle label="Mirino com'era nelle prove dell'FBI, alto e a destra" on={bias} set={setBias} />
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
              <Tile k="Cerchio del capo" v={pct(hitProbability(TARGETS.capo, sigmaIn, offset))} note="raggio 4 in" />
              <Tile k="Cerchio del torace" v={pct(hitProbability(TARGETS.torace, sigmaIn, offset))} note="raggio 9 in" />
            </dl>
            <p className="text-mute text-pretty">
              Metà dei colpi cade entro {n(sigmaIn * 1.1774, 1)} in dal centro, nove su dieci entro {n(sigmaIn * 2.146, 1)} in. Gli stessi due
              cerchi sono disegnati nella scena, sul bersaglio, al momento del colpo. {bias && `Lo spostamento del mirino vale ${n(offset, 1)} in a questa distanza: chi conosceva l'arma poteva compensarlo.`}
            </p>
          </div>
        </div>
        <SimmonsCheck />
      </Card>

      <Card title="Quanto è incerto questo colpo" lead={`${unc.runs} varianti dello stesso colpo. La velocità varia come nei sette colpi misurati nel 1963 (±${n(nrl.sd, 0)} ft/s), ${own ? `la resistenza dell'aria fra i coefficienti ricavati dalle prove (BC ${n(BC_RANGE[0], 2)}–${n(BC_RANGE[1], 2)})` : "la resistenza dell'aria del 10%"}, il vento di ±4 mph e ±20°.`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm tabular-nums">
            <thead className="text-mute text-xs">
              <tr>{["Grandezza", "Minimo (5%)", "Mediana", "Massimo (95%)", "Valore nella scena"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {([
                ["Velocità all'arrivo, ft/s", unc.v, 0, s.impactSpeed],
                ["Energia, ft·lb", unc.energy, 0, s.energyFtLb],
                ["Tempo di volo, s", unc.tof, 3, s.tof],
                ["Caduta, in", unc.drop, 1, cur.dropIn],
                ["Deriva di vento, in", unc.drift, 1, cur.windIn],
              ] as const).map(([label, b, d, v]) => (
                <tr key={label}>
                  <td className={TD}>{label}</td>
                  <td className={TD}>{n(b.p5, d)}</td>
                  <td className={TD}>{n(b.p50, d)}</td>
                  <td className={TD}>{n(b.p95, d)}</td>
                  <td className={`${TD} ${v < b.p5 || v > b.p95 ? "text-brass" : ""}`}>{n(v, d)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {own && bc === 0 && (
          <p className="text-mute max-w-3xl text-sm text-pretty">
            Il valore della scena sta verso il minimo perché il banco usa la perdita di velocità più forte fra quelle misurate, i 1904 ft/s
            a 180 ft di Edgewood. Con la misura di Simmons lo stesso proiettile arriva più veloce: si può scegliere in alto, alla voce
            «Resistenza dell'aria».
          </p>
        )}
      </Card>

      <Card title="Il banco contro le prove del 1964" lead="Le stesse prove rifatte con il calcolo del banco. Prima il volo in aria, poi l'attraversamento.">
        <p className="text-sm font-medium">Velocità in volo dell'arma C2766</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm tabular-nums">
            <thead className="text-mute text-xs">
              <tr>{["Prova", "Distanza, ft", "Misurata, ft/s", "Banco, ft/s", "Scarto", "BC che la spiega", "Fonte"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {speeds.map((t) => (
                <tr key={t.id}>
                  <td className={TD}>{t.label}<span className="text-mute block text-xs">{t.shots}</span></td>
                  <td className={TD}>{t.ft}</td>
                  <td className={TD}>{t.v0} → {t.v}</td>
                  <td className={TD}>{n(t.model, 0)}</td>
                  <td className={`${TD} ${Math.abs(t.diff) <= 25 ? "" : Math.abs(t.diff) <= 50 ? "text-brass" : "text-oxide"}`}>{signed(t.diff)}</td>
                  <td className={TD}>{n(t.bc, 2)}</td>
                  <td className={TD}><a className="underline" href={t.url} target="_blank" rel="noreferrer">{t.source}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-3xl text-sm text-pretty">
          Le misure non vanno d'accordo fra loro: a 210 ft Edgewood trovò una volta 1929 e una volta 1858 ft/s, e a 180 ft 1904, meno che
          più lontano. Nessun coefficiente le spiega tutte. Conta che la velocità alla volata non fu registrata colpo per colpo: 2160 ft/s è
          il valore dichiarato del lotto.
        </p>
        <p className="text-sm font-medium">Attraversamento, con i parametri terminali in uso</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm tabular-nums">
            <thead className="text-mute text-xs">
              <tr>{["Prova", "Misurato", "Banco", "Esito", "Fonte"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {checks.map((c) => (
                <tr key={c.label}>
                  <td className={TD}>{c.label}<span className="text-mute block text-xs text-pretty">{c.note}</span></td>
                  <td className={TD}>{c.measured}</td>
                  <td className={TD}>{c.model}</td>
                  <td className={`${TD} ${tone[c.verdict]}`}>{verdictName[c.verdict]}</td>
                  <td className={TD}><a className="underline" href={c.url} target="_blank" rel="noreferrer">{c.source}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer content-center">Altezza sopra la linea di mira: il banco e le tavole di Frazier</summary>
          <p className="text-mute max-w-3xl text-pretty">
            Frazier ricavò queste altezze da tavole per proiettili simili, senza misurarle. Il calcolo usa 2165 ft/s, BC 0,26 e un mirino
            {" "}{SIGHT_IN} in sopra la canna, che è un'ipotesi. Valori in pollici.
          </p>
          <div className="overflow-x-auto">
            <table className="mt-2 w-full max-w-xl tabular-nums">
              <thead className="text-mute text-xs">
                <tr>{["Arma azzerata a, ft", "Distanza, ft", "Frazier", "Banco"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {FRAZIER_ZERO.flatMap((z) => z.at.map(([ft, v]) => (
                  <tr key={`${z.zeroFt}-${ft}`}>
                    <td className={TD}>{z.zeroFt}</td>
                    <td className={TD}>{ft}</td>
                    <td className={TD}>{signed(v, 2)}</td>
                    <td className={TD}>{signed(aboveSight(zero, ft, z.zeroFt, SIGHT_IN), 2)}</td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      <p className="text-mute max-w-3xl text-sm text-pretty">
        Limiti: il proiettile è un punto con una resistenza media, senza deriva giroscopica né imbardata in volo; la dispersione su cavalletto (0,29
        mil) è misurata solo sull'arma C2766 e qui vale per tutte; per le armi diverse dal Carcano il passaggio nei corpi è indicativo.
      </p>
    </div>
  );
}

const SHORT: Record<WeaponId, string> = { carcano: "Carcano", mauser765: "Mauser 7,65", garand: "M1 Garand", winchester: "Winchester 94", ar15: "AR-15", xp100: "XP-100" };
const STIMA: Record<"BC" | "lunghezza" | "passo", string> = { BC: "coefficiente balistico", lunghezza: "lunghezza del proiettile", passo: "passo di rigatura" };

function SimmonsCheck() {
  return (
    <details className="text-sm">
      <summary className="min-h-11 cursor-pointer content-center">Controllo sulla tabella di Simmons, con un probabile errore nel verbale</summary>
      <p className="text-mute max-w-3xl text-pretty">
        La legge usata qui rifà la tabella di Simmons con uno scarto massimo di 0,01, tranne in un punto: a 240 ft il verbale dà 0,74 per il
        capo, più che a 175 ft, cosa impossibile. Il calcolo dà 0,47: le due cifre sembrano scambiate nella trascrizione.
      </p>
      <div className="overflow-x-auto">
        <table className="mt-2 w-full max-w-2xl tabular-nums">
          <thead className="text-mute text-xs">
            <tr>{["Errore, mil", "Distanza, ft", "Capo: verbale", "Capo: calcolo", "Torace: verbale", "Torace: calcolo"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {SIMMONS_TABLE.map((t) => {
              const sig = milToIn(SHOOTERS_1964[t.mil]!.mil, t.ft);
              const head = hitProbability(TARGETS.capo, sig);
              return (
                <tr key={`${t.mil}-${t.ft}`}>
                  <td className={TD}>{n(SHOOTERS_1964[t.mil]!.mil, 2)}</td>
                  <td className={TD}>{t.ft}</td>
                  <td className={`${TD} ${Math.abs(t.head - head) > 0.05 ? "text-oxide" : ""}`}>{Number.isNaN(t.head) ? "—" : n(t.head, 2)}</td>
                  <td className={TD}>{n(head, 2)}</td>
                  <td className={TD}>{n(t.thorax, 2)}</td>
                  <td className={TD}>{n(hitProbability(TARGETS.torace, sig), 2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
