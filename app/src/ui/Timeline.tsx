import { EVENT_FRAMES } from "@/forense/route";
import { n } from "@/forense/model";

export interface TimeMark {
  label: string;
  frame: number;
  note: string;
}
export interface ShotMark {
  frame: number;
  side: "a" | "b" | "ab";
}

const SPAN = EVENT_FRAMES.end - EVENT_FRAMES.start;
/** Posizione sulla barra: il cursore del browser (16 px) si muove da mezzo cursore a mezzo cursore dal bordo. */
const at = (f: number) => `calc(8px + ${((f - EVENT_FRAMES.start) / SPAN).toFixed(5)} * (100% - 16px))`;
const SIDE = { a: "bg-brass", b: "bg-oxide", ab: "bg-ink" } as const;

export function Timeline({
  frame,
  fps,
  playing,
  onPlay,
  speed,
  speeds,
  onSpeed,
  onSeek,
  marks,
  shots,
}: {
  frame: number;
  fps: number;
  playing: boolean;
  onPlay: () => void;
  speed: number;
  speeds: { v: number; label: string }[];
  onSpeed: (v: number) => void;
  /** ferma la riproduzione e va al fotogramma */
  onSeek: (f: number) => void;
  marks: TimeMark[];
  shots: ShotMark[];
}) {
  const step = (d: number) => onSeek(Math.max(EVENT_FRAMES.start, Math.min(EVENT_FRAMES.end, d > 0 ? Math.floor(frame) + 1 : Math.ceil(frame) - 1)));
  const where = frame < EVENT_FRAMES.filmStart ? "prima del filmato Zapruder" : frame > EVENT_FRAMES.filmEnd ? "dopo il filmato Zapruder" : "nel filmato Zapruder";
  const btn = "border-rule min-h-10 min-w-10 border px-2.5 text-sm";
  return (
    <div className="border-rule bg-sheet shrink-0 border border-t-0 px-3 pt-2 pb-1" aria-label="Linea del tempo" role="group">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className="border-ink bg-ink text-paper min-h-10 min-w-24 border px-3 text-sm" onClick={onPlay} title="Spazio">
          {playing ? "Pausa" : "Riproduci"}
        </button>
        <button type="button" className={btn} aria-label="Un fotogramma indietro" title="Freccia sinistra" onClick={() => step(-1)}>
          ‹
        </button>
        <button type="button" className={btn} aria-label="Un fotogramma avanti" title="Freccia destra" onClick={() => step(1)}>
          ›
        </button>
        <label className="flex items-center max-sm:flex-1">
          <span className="sr-only">Velocità</span>
          <select className="border-rule bg-paper min-h-10 border px-2 text-sm max-sm:w-full" value={speed} onChange={(e) => onSpeed(Number(e.target.value))}>
            {speeds.map((s) => (
              <option key={s.v} value={s.v}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 items-center max-sm:w-full">
          <span className="sr-only">Vai a un momento</span>
          <select
            className="border-rule bg-paper min-h-10 min-w-0 border px-2 text-sm max-sm:w-full"
            value=""
            onChange={(e) => {
              if (e.target.value) onSeek(Number(e.target.value));
            }}
          >
            <option value="">Vai a…</option>
            <optgroup label="Evento">
              {marks.map((m) => (
                <option key={m.label} value={m.frame} title={m.note}>
                  {m.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Spari (poco prima)">
              {shots.map((s) => (
                <option key={s.frame} value={s.frame - 2.5}>
                  Z{s.frame} · {s.side === "ab" ? "tesi A e B" : `tesi ${s.side.toUpperCase()}`}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <span className="text-mute text-sm tabular-nums max-sm:hidden sm:ml-auto">
          Z{n(frame, 2)} · {n((frame - 313) / fps, 2)} s da Z313
          <span className="max-lg:hidden">
            {" "}
            · {where}
            {frame < 161 || frame > 313 ? " · posizione stimata" : ""}
          </span>
        </span>
      </div>
      <div className="relative mt-1 h-10 sm:h-12">
        {shots.map((s) => (
          <button
            key={s.frame}
            type="button"
            tabIndex={-1}
            className="absolute top-0 flex h-3 w-3 -translate-x-1/2 justify-center"
            style={{ left: at(s.frame) }}
            title={`Sparo a Z${s.frame}, ${s.side === "ab" ? "tesi A e B" : `tesi ${s.side.toUpperCase()}`}`}
            aria-label={`Sparo a Z${s.frame}`}
            onClick={() => onSeek(s.frame - 2.5)}
          >
            <span className={`h-full w-0.5 ${SIDE[s.side]}`} />
          </button>
        ))}
        <input
          className="accent-ink absolute inset-x-0 top-2 h-6 w-full"
          type="range"
          min={EVENT_FRAMES.start}
          max={EVENT_FRAMES.end}
          step={0.01}
          value={frame}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Orologio dell'evento (fotogrammi del filmato Zapruder, esteso prima e dopo)"
        />
        {marks.map((m, i) => (
          <button
            key={m.label}
            type="button"
            tabIndex={-1}
            title={m.note}
            className={`text-mute hover:text-ink absolute top-7 text-xs whitespace-nowrap max-sm:hidden ${i === 0 ? "" : i === marks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`}
            style={{ left: at(m.frame) }}
            onClick={() => onSeek(m.frame)}
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}
