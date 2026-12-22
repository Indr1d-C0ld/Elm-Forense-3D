import { useEffect, useRef, useState } from "react";
import type { CameraMode, LensState, PlazaScene, Quality, SceneState } from "@/scene/plaza3d";
import { EVENT_CAMERAS } from "@/forense/cameras";
import { FilmPanel, FilmScreen, useFilm } from "@/ui/Film";

const QUALITY_KEY = "elm-forense-qualita";

const MODES: { id: CameraMode; label: string; hint: string }[] = [
  { id: "orbita", label: "Orbita", hint: "Trascina per ruotare, rotella per lo zoom, destro per spostare" },
  { id: "libera", label: "Prima persona", hint: "Clicca per catturare il mouse · WASD muove · Q/E scende/sale · Esc libera" },
  { id: "finestra", label: "Finestra 6° piano", hint: "Vista dalla volata · clicca e guarda col mouse" },
  { id: "mirino", label: "Mirino 4×", hint: "Ottica 4× dalla finestra · clicca e guarda col mouse" },
  { id: "zapruder", label: "Zapruder", hint: "Dal piedistallo della cinepresa, in telefoto" },
  { id: "staccionata", label: "Staccionata", hint: "Dal punto della staccionata usato dalle tesi" },
  { id: "auto", label: "Dietro l'auto", hint: "Camera solidale all'auto, dietro i sedili posteriori" },
  { id: "testimone", label: "Testimone", hint: "Dalla posizione dell'ascoltatore scelto nella scheda Testimoni" },
  { id: "proiettile", label: "Segui il proiettile", hint: "Si aggancia al primo proiettile in volo: avvia la riproduzione al rallentatore" },
  { id: "fotografo", label: "Filmato o foto", hint: "Dalla posizione di chi filmava o fotografava: scegli la camera qui sotto" },
];

export function Viewport({
  state,
  initialMode,
  activeShot,
  onPlace,
  onJump,
  playing,
  speed,
}: {
  state: SceneState;
  initialMode?: CameraMode;
  activeShot?: string;
  onPlace?: (p: { s: number; y: number; z: number }) => void;
  onJump?: (frame: number) => void;
  playing: boolean;
  speed: number;
}) {
  const film = useFilm();
  const showFilm = film.open && film.url !== null;
  const [camId, setCamId] = useState(EVENT_CAMERAS[0]!.id);
  const cam = EVENT_CAMERAS.find((c) => c.id === camId) ?? EVENT_CAMERAS[0]!;
  const lookFrom = (id: string) => {
    const c = EVENT_CAMERAS.find((x) => x.id === id);
    if (!c || !scene.current) return;
    setCamId(id);
    scene.current.lookFromCamera(c.at(state.plaza.overpassS), c.focalMm);
  };
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const scene = useRef<PlazaScene | null>(null);
  const [mode, setMode] = useState<CameraMode>("orbita");
  const [lens, setLens] = useState<LensState>({ focalMm: 35, dof: false, fStop: 2.8, exposure: 1, film1963: false, walk: true, track: true });
  const [error, setError] = useState<string | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const started = useRef(false);
  const [picking, setPicking] = useState(false);

  const [load, setLoad] = useState<{ done: number; what: string }>({ done: 0.02, what: "Scarico il motore 3D" });
  const [engineUp, setEngineUp] = useState(false);
  const [quality, setQuality] = useState<Quality | "auto">(() => {
    const q = localStorage.getItem(QUALITY_KEY);
    return q === "alta" || q === "media" || q === "bassa" ? q : "auto";
  });
  const [level, setLevel] = useState<Quality>("alta");

  // Il motore 3D sta in un file a parte: la pagina si apre subito e lo scarica in sottofondo.
  useEffect(() => {
    let dead = false;
    let s: PlazaScene | null = null;
    let ro: ResizeObserver | null = null;
    void import("@/scene/plaza3d")
      .then(({ PlazaScene: Scene }) => {
        if (dead || !canvas.current || !overlay.current) return;
        const sc = new Scene(canvas.current, overlay.current);
        s = sc;
        scene.current = sc;
        started.current = false;
        sc.onProgress = (done, what) => setLoad({ done, what });
        sc.onQualityChange = setLevel;
        sc.onModeChange = (m) => {
          setMode(m);
          setLens(sc.getLens());
        };
        ro = new ResizeObserver(() => sc.resize());
        ro.observe(canvas.current);
        (window as unknown as { __plaza?: PlazaScene }).__plaza = sc;
        setEngineUp(true);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    return () => {
      dead = true;
      ro?.disconnect();
      s?.dispose();
      scene.current = null;
      setEngineUp(false);
    };
  }, []);

  useEffect(() => {
    if (!engineUp) return;
    scene.current?.setQuality(quality);
    if (quality === "auto") localStorage.removeItem(QUALITY_KEY);
    else localStorage.setItem(QUALITY_KEY, quality);
  }, [quality, engineUp]);

  useEffect(() => {
    if (!engineUp) return;
    scene.current?.setState(state);
    if (!started.current && scene.current) {
      started.current = true;
      scene.current.setMode(initialMode ?? "orbita");
    }
  }, [state, initialMode, engineUp]);

  useEffect(() => {
    scene.current?.setLens(lens);
  }, [lens]);

  const patch = (p: Partial<LensState>) => setLens((l) => ({ ...l, ...p }));
  const hint = MODES.find((m) => m.id === mode)?.hint ?? "";

  // senza file il pannello spiega da dove si comincia; col file aperto sta sotto le immagini, che restano in vista
  const filmPanel = (
    <FilmPanel
      f={film}
      frame={state.frame}
      onJump={onJump}
      onCamera={() => ("mode" in film.film.camera ? scene.current?.setMode(film.film.camera.mode) : lookFrom(film.film.camera.event))}
    />
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`min-h-9 border px-2.5 text-sm ${mode === m.id ? "border-ink bg-ink text-paper" : "border-rule bg-sheet"}`}
            onClick={() => (m.id === "fotografo" ? lookFrom(camId) : scene.current?.setMode(m.id))}
          >
            {m.label}
          </button>
        ))}
        <button type="button" aria-expanded={film.open} className={`min-h-9 border px-2.5 text-sm ${film.open ? "border-brass text-brass" : "border-rule bg-sheet"}`} onClick={() => film.setOpen(!film.open)}>
          Filmato originale
        </button>
      </div>
      {film.open && !film.url && filmPanel}
      {mode === "fotografo" && (
        <div className="border-rule bg-sheet flex flex-col gap-2 border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="text-mute">Camera</span>
              <select className="border-rule bg-paper min-h-9 border px-2" value={camId} onChange={(e) => lookFrom(e.target.value)}>
                {EVENT_CAMERAS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-mute">Vai a</span>
            {cam.syncs.map((sy) => (
              <button key={sy.label} type="button" className="border-rule min-h-9 border px-2.5" title={`sincronia: ${sy.status}`} onClick={() => onJump?.(sy.frame)}>
                {sy.label}
              </button>
            ))}
          </div>
          <p className="text-pretty">
            <span className="text-mute">Posizione ({cam.whereStatus}):</span> {cam.where}
          </p>
          <p className="text-mute text-pretty">
            {cam.lens}; vista a {cam.focalMm} mm equivalenti. Fonte:{" "}
            <a className="underline" href={cam.url} target="_blank" rel="noreferrer">
              {cam.source}
            </a>
            . Le immagini originali non sono incluse: è la vista ricostruita da quel punto.
          </p>
        </div>
      )}
      <div className={showFilm && film.layout === "accanto" ? "grid gap-2 lg:grid-cols-2" : "relative"}>
      <div className="viewport relative w-full overflow-hidden border border-ink bg-black">
        <canvas ref={canvas} className="block h-full w-full outline-none" tabIndex={0} />
        <div ref={overlay} className="pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute top-2 left-2 bg-black/55 px-2 py-1 font-mono text-xs text-white/90">
          Z{state.frame.toFixed(2)} · {((state.frame - 313) / state.env.fps).toFixed(2)} s da Z313 · {lens.focalMm} mm
        </div>
        <div className="pointer-events-none absolute bottom-2 left-2 max-w-[80%] bg-black/55 px-2 py-1 text-xs text-white/85">{hint}</div>
        {!error && load.done < 1 && (
          <div className="absolute inset-0 grid place-items-center bg-[#1b1914] p-6 text-center text-sm text-white" role="status">
            <div className="w-full max-w-72">
              <p className="font-serif text-lg">Dealey Plaza</p>
              <div className="mt-3 h-1 w-full bg-white/20">
                <div className="h-full bg-[#e0b04f] transition-[width] duration-300" style={{ width: `${Math.round(load.done * 100)}%` }} />
              </div>
              <p className="mt-2 text-white/75">{load.what}…</p>
            </div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-sm text-white">
            WebGL non disponibile: {error}
          </div>
        )}
      </div>
      {showFilm && <FilmScreen f={film} frame={state.frame} playing={playing} speed={speed} envFps={state.env.fps} />}
      </div>
      {showFilm && filmPanel}
      <div className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="text-mute">Focale, equivalente 35 mm: {lens.focalMm} mm</span>
          <input type="range" className="accent-ink" min={14} max={400} step={1} value={lens.focalMm} onChange={(e) => patch({ focalMm: Number(e.target.value) })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-mute">Esposizione: {lens.exposure.toFixed(2)}</span>
          <input type="range" className="accent-ink" min={0.3} max={2.5} step={0.05} value={lens.exposure} onChange={(e) => patch({ exposure: Number(e.target.value) })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-mute">Diaframma f/{lens.fStop.toFixed(1)} {lens.dof ? "" : "(profondità di campo spenta)"}</span>
          <input type="range" className="accent-ink" min={1.4} max={22} step={0.1} value={lens.fStop} onChange={(e) => patch({ fStop: Number(e.target.value) })} />
        </label>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Toggle label="Profondità di campo" on={lens.dof} set={(dof) => patch({ dof })} />
          <Toggle label="Pellicola 1963" on={lens.film1963} set={(film1963) => patch({ film1963 })} />
          <Toggle label="Cammina (gravità)" on={lens.walk} set={(walk) => patch({ walk })} />
          <Toggle label="Segui l'auto" on={lens.track} set={(track) => patch({ track })} />
          {onPlace && (
            <>
              <button
                type="button"
                className={`min-h-9 border px-2.5 ${picking ? "border-brass text-brass" : "border-rule"}`}
                onClick={() => {
                  if (picking) return;
                  setPicking(true);
                  scene.current?.pickOnce((p) => {
                    setPicking(false);
                    onPlace(p);
                  });
                }}
              >
                {picking ? "Clicca un punto nella scena…" : `Posa la postazione con un clic${activeShot ? ` (${activeShot})` : ""}`}
              </button>
              <button type="button" className="border-rule min-h-9 border px-2.5" onClick={() => scene.current && onPlace(scene.current.cameraModelPos())}>
                Postazione = camera
              </button>
            </>
          )}
          <button
            type="button"
            className="border-rule min-h-9 border px-2.5"
            onClick={async () => {
              const data = await scene.current?.screenshot(1920);
              if (!data) return;
              const a = document.createElement("a");
              a.href = data;
              a.download = `elm-forense-Z${state.frame.toFixed(1)}-${mode}.png`;
              a.click();
              setShot("Fotogramma salvato");
              window.setTimeout(() => setShot(null), 1500);
            }}
          >
            {shot ?? "Salva fotogramma"}
          </button>
          <label className="flex min-h-9 items-center gap-2">
            <span className="text-mute">Grafica</span>
            <select className="border-rule bg-sheet min-h-9 border px-2" value={quality} onChange={(e) => setQuality(e.target.value as Quality | "auto")}>
              <option value="auto">Automatica ({level})</option>
              <option value="alta">Alta</option>
              <option value="media">Media</option>
              <option value="bassa">Bassa</option>
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex min-h-9 items-center gap-1.5">
      <input type="checkbox" className="accent-ink" checked={on} onChange={(e) => set(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
