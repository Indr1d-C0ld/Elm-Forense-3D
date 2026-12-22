import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FILMS, anchorsOf, playRate, takeAt, videoTime, withAnchor, type Anchor, type FilmProfile } from "@/forense/films";

/**
 * Lettore del filmato originale. Il file resta sul computer di chi guarda: viene aperto con un indirizzo locale del
 * browser (blob:) e non parte nessuna richiesta di rete. Si salvano solo i riferimenti di sincronia, in localStorage.
 */
export type FilmLayout = "accanto" | "riquadro" | "sopra";
const STORE = "elm-forense-filmati";

interface Saved {
  anchors: Anchor[];
  copyFps: number;
}

const load = (key: string): Saved | null => {
  try {
    return (JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, Saved>)[key] ?? null;
  } catch {
    return null;
  }
};
const save = (key: string, v: Saved) => {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, Saved>;
    localStorage.setItem(STORE, JSON.stringify({ ...all, [key]: v }));
  } catch {
    // archivio locale pieno o vietato: la sincronia vale solo per questa visita
  }
};
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;

export interface FilmState {
  open: boolean;
  setOpen: (v: boolean) => void;
  film: FilmProfile;
  setFilm: (id: string) => void;
  url: string | null;
  name: string;
  pick: (f: File) => void;
  close: () => void;
  layout: FilmLayout;
  setLayout: (l: FilmLayout) => void;
  opacity: number;
  setOpacity: (v: number) => void;
  anchors: Anchor[];
  setAnchors: (a: Anchor[]) => void;
  copyFps: number;
  setCopyFps: (v: number) => void;
  /** si cercano i riferimenti: il video si muove da solo, staccato dalla scena */
  tuning: boolean;
  setTuning: (v: boolean) => void;
  video: React.RefObject<HTMLVideoElement | null>;
  time: number;
  setTime: (t: number) => void;
  duration: number;
  setDuration: (d: number) => void;
  error: string | null;
  setError: (e: string | null) => void;
}

export function useFilm(): FilmState {
  const [open, setOpen] = useState(false);
  const [filmId, setFilmId] = useState("zapruder");
  const [file, setFile] = useState<{ url: string; name: string; size: number } | null>(null);
  const [layout, setLayout] = useState<FilmLayout>("accanto");
  const [opacity, setOpacity] = useState(0.5);
  const [sync, setSync] = useState<Saved>({ anchors: [], copyFps: 18.3 });
  const [tuning, setTuning] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const film = FILMS.find((f) => f.id === filmId) ?? FILMS[0]!;
  const key = file ? `${filmId}|${file.name}|${file.size}` : null;

  useEffect(() => {
    const old = key ? load(key) : null;
    setSync(old ?? { anchors: [], copyFps: film.fps });
    setTuning(!old?.anchors.length);
  }, [key, film]);
  const url = file?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const update = (v: Saved) => {
    setSync(v);
    if (key) save(key, v);
  };
  return {
    open,
    setOpen,
    film,
    setFilm: setFilmId,
    url: file?.url ?? null,
    name: file?.name ?? "",
    pick: (f) => {
      setError(null);
      setTime(0);
      setDuration(0);
      setFile({ url: URL.createObjectURL(f), name: f.name, size: f.size });
    },
    close: () => setFile(null),
    layout,
    setLayout,
    opacity,
    setOpacity,
    anchors: sync.anchors,
    setAnchors: (anchors) => update({ ...sync, anchors }),
    copyFps: sync.copyFps,
    setCopyFps: (copyFps) => update({ ...sync, copyFps }),
    tuning,
    setTuning,
    video,
    time,
    setTime,
    duration,
    setDuration,
    error,
    setError,
  };
}

/** Il riquadro col video: segue la scena, oppure si muove da solo mentre si cercano i riferimenti. */
export function FilmScreen({ f, frame, playing, speed, envFps }: { f: FilmState; frame: number; playing: boolean; speed: number; envFps: number }) {
  // da fermi si mostra il fotogramma intero, come sul contatore
  const point = useMemo(() => videoTime(f.film, f.anchors, f.copyFps, playing ? frame : Math.round(frame)), [f.film, f.anchors, f.copyFps, frame, playing]);
  const inside = point !== null && point.t >= 0 && (f.duration === 0 || point.t <= f.duration + 0.05);
  const follow = !f.tuning && inside;
  const target = useRef<number | null>(null);

  const seek = useCallback(() => {
    const v = f.video.current;
    if (!v || target.current === null || v.seeking || v.readyState < 1) return;
    if (Math.abs(v.currentTime - target.current) > 0.004) v.currentTime = target.current;
  }, [f.video]);

  useEffect(() => {
    const v = f.video.current;
    if (!v) return;
    if (!follow || !point) {
      target.current = null;
      if (!v.paused) v.pause();
      return;
    }
    const rate = playing ? playRate(point.slope, speed, envFps) : null;
    if (rate === null) {
      if (!v.paused) v.pause();
      target.current = point.t;
      seek();
      return;
    }
    target.current = null;
    const late = point.t - v.currentTime;
    if (Math.abs(late) > 0.2 && !v.seeking) v.currentTime = point.t;
    // piccoli ritardi: si recuperano accelerando appena, senza scatti
    const want = Math.max(0.0625, rate * (1 + Math.max(-0.15, Math.min(0.15, late))));
    if (Math.abs(v.playbackRate - want) > want * 0.01) v.playbackRate = want;
    if (v.paused) void v.play().catch(() => undefined);
  }, [follow, point, playing, speed, envFps, seek, f.video, f.url]);

  const why = f.tuning
    ? null
    : !takeAt(f.film, frame)
      ? `In questo istante non c'è ripresa: ${f.film.takes.map((t) => t.label).join("; ")}`
      : !point
        ? "Manca un riferimento per questa ripresa"
        : !inside
          ? "La copia aperta non arriva a questo istante"
          : null;
  const place = f.layout === "accanto" ? "viewport relative w-full" : f.layout === "riquadro" ? "absolute top-2 right-2 w-2/5 max-w-md" : "pointer-events-none absolute inset-0";
  return (
    <div className={`${place} overflow-hidden border border-ink bg-black`} style={f.layout === "sopra" ? { opacity: f.opacity, border: 0 } : undefined}>
      <video
        ref={f.video}
        src={f.url ?? undefined}
        muted
        playsInline
        preload="auto"
        className={`block w-full bg-black object-contain ${f.layout === "riquadro" ? "aspect-4/3" : "h-full"}`}
        style={{ visibility: why ? "hidden" : undefined }}
        onLoadedMetadata={(e) => f.setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onLoadedData={seek}
        onSeeked={(e) => {
          f.setTime(e.currentTarget.currentTime);
          seek();
        }}
        onError={() => f.setError("Il browser non riesce a leggere questo file. Convertilo in MP4 (H.264), per esempio con: ffmpeg -i originale -c:v libx264 -crf 16 -pix_fmt yuv420p filmato.mp4")}
      />
      {why && <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-white/80">{why}</p>}
      <span className="absolute bottom-2 left-2 bg-black/55 px-2 py-1 font-mono text-xs text-white/90">
        {f.film.label} · {f.tuning ? `video ${clock(f.time)}, non sincronizzato` : `Z${Math.round(frame)}`}
      </span>
    </div>
  );
}

const BTN = "border-rule min-h-9 border px-2.5";

export function FilmPanel({ f, frame, onCamera, onJump }: { f: FilmState; frame: number; onCamera: () => void; onJump?: (z: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const go = (t: number) => {
    const v = f.video.current;
    if (!v) return;
    const to = Math.max(0, Math.min(f.duration || t, t));
    v.currentTime = to;
    f.setTime(to);
  };
  const mark = (z: number) => {
    const v = f.video.current;
    if (v) f.setAnchors(withAnchor(f.anchors, { t: v.currentTime, z }));
  };
  const z = Math.round(frame);
  const wrong = f.film.takes.some((t) => anchorsOf(t, f.anchors) === null);
  const single = f.film.takes.some((t) => anchorsOf(t, f.anchors)?.length === 1);
  const FPS = [...new Set([f.film.fps, 16, 18, 24, 29.97])].sort((a, b) => a - b);
  return (
    <section className="border-rule bg-sheet flex flex-col gap-3 border p-3 text-sm" aria-label="Filmato originale">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <span className="text-mute">Filmato</span>
          <select className="border-rule bg-paper min-h-9 border px-2" value={f.film.id} onChange={(e) => f.setFilm(e.target.value)}>
            {FILMS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <input
          ref={input}
          type="file"
          accept="video/*,.mov,.m4v,.mkv"
          className="hidden"
          aria-label="File del filmato"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) f.pick(file);
            e.target.value = "";
          }}
        />
        <button type="button" className="border-ink bg-ink text-paper min-h-9 border px-3" onClick={() => input.current?.click()}>
          {f.url ? "Apri un altro file" : "Apri la tua copia"}
        </button>
        {f.url && (
          <>
            <span className="text-mute max-w-60 truncate" title={f.name}>
              {f.name}
            </span>
            <button type="button" className={BTN} onClick={f.close}>
              Chiudi il file
            </button>
            <button type="button" className={BTN} onClick={onCamera}>
              Stessa vista nella scena
            </button>
            <label className="flex items-center gap-2">
              <span className="text-mute">Posizione</span>
              <select className="border-rule bg-paper min-h-9 border px-2" value={f.layout} onChange={(e) => f.setLayout(e.target.value as FilmLayout)}>
                <option value="accanto">Accanto alla scena</option>
                <option value="riquadro">Riquadro nell'angolo</option>
                <option value="sopra">Sovrapposto</option>
              </select>
            </label>
            {f.layout === "sopra" && (
              <label className="flex items-center gap-2">
                <span className="text-mute">Opacità {Math.round(f.opacity * 100)}%</span>
                <input type="range" className="accent-ink" min={0} max={1} step={0.05} value={f.opacity} onChange={(e) => f.setOpacity(Number(e.target.value))} />
              </label>
            )}
          </>
        )}
      </div>
      {f.error && <p className="text-oxide">{f.error}</p>}
      {!f.url && (
        <div className="text-pretty flex flex-col gap-1">
          <p>
            Il filmato non è incluso nel sito, perché è protetto da diritti. Scarica una copia da una fonte autorizzata e aprila qui: resta sul tuo computer, il sito non la riceve. {f.film.rights}
          </p>
          <p className="flex flex-wrap gap-x-4">
            {f.film.links.map((l) => (
              <a key={l.url} className="underline" href={l.url} target="_blank" rel="noreferrer">
                {l.label}
              </a>
            ))}
          </p>
          <p className="text-mute">Attenzione: sono immagini reali di un omicidio.</p>
        </div>
      )}
      {f.url && !f.error && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {f.tuning ? (
              <button type="button" className="border-ink bg-ink text-paper min-h-9 border px-3 disabled:opacity-40" disabled={f.anchors.length === 0 || wrong} onClick={() => f.setTuning(false)}>
                Segui la scena
              </button>
            ) : (
              <button type="button" className={BTN} onClick={() => f.setTuning(true)}>
                Regola la sincronia
              </button>
            )}
            <span className="text-mute">
              {f.tuning ? "Cerca nel video uno degli istanti qui sotto e segnalo. Ne basta uno; con due la cadenza è esatta." : "Il video segue riproduzione, velocità e barra del tempo."}
            </span>
          </div>
          {f.tuning && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={BTN} onClick={() => go(f.time - 1)}>
                  −1 s
                </button>
                <button type="button" className={BTN} aria-label="Un'immagine indietro" onClick={() => go(f.time - 1 / 30)}>
                  −1 imm.
                </button>
                <input type="range" aria-label="Posizione nel video" className="accent-ink min-w-40 flex-1" min={0} max={f.duration || 1} step={0.01} value={f.time} onChange={(e) => go(Number(e.target.value))} />
                <button type="button" className={BTN} aria-label="Un'immagine avanti" onClick={() => go(f.time + 1 / 30)}>
                  +1 imm.
                </button>
                <button type="button" className={BTN} onClick={() => go(f.time + 1)}>
                  +1 s
                </button>
                <span className="tabular-nums">
                  {clock(f.time)} / {clock(f.duration)}
                </span>
              </div>
              {f.film.takes.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center gap-2">
                  <span className="text-mute">{t.label}. L'immagine sullo schermo è:</span>
                  {t.keys.map((k) => (
                    <button key={k.z} type="button" className={BTN} onClick={() => mark(k.z)}>
                      {k.label}
                    </button>
                  ))}
                </div>
              ))}
              {takeAt(f.film, z) && (
                <div>
                  <button type="button" className={BTN} onClick={() => mark(z)}>
                    L'istante mostrato ora nella scena, Z{z}
                  </button>
                </div>
              )}
            </>
          )}
          {f.anchors.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {f.anchors.map((a) => (
                <li key={a.z} className="border-rule flex items-center gap-2 border px-2 tabular-nums">
                  <button type="button" className="min-h-9 underline" onClick={() => (f.tuning ? go(a.t) : onJump?.(a.z))}>
                    Z{a.z} = {clock(a.t)}
                  </button>
                  <button type="button" className="min-h-9 px-1" aria-label={`Togli il riferimento Z${a.z}`} onClick={() => f.setAnchors(f.anchors.filter((x) => x !== a))}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          {wrong && <p className="text-oxide">I riferimenti sono in disordine: un istante successivo sta prima nel video. Togline uno e segnalo di nuovo.</p>}
          {single && (
            <label className="flex flex-wrap items-center gap-2">
              <span className="text-mute">Fotogrammi di pellicola al secondo nella copia</span>
              <select className="border-rule bg-paper min-h-9 border px-2" value={f.copyFps} onChange={(e) => f.setCopyFps(Number(e.target.value))}>
                {FPS.map((v) => (
                  <option key={v} value={v}>
                    {String(v).replace(".", ",")}
                    {v === f.film.fps ? " (velocità reale)" : ""}
                  </option>
                ))}
              </select>
              <span className="text-mute">Se scena e video si allontanano, segna un secondo istante.</span>
            </label>
          )}
        </>
      )}
    </section>
  );
}
