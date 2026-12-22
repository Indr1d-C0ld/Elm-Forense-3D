import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { CameraMode, LensState, PlazaScene, Quality, SceneState } from "@/scene/plaza3d";
import { EVENT_CAMERAS } from "@/forense/cameras";
import { Group, Joystick, Slider, Toggle } from "@/ui/controls";
import { FilmPanel, FilmScreen, useFilm } from "@/ui/Film";
import type { SplitView, TourStop } from "@/forense/tour";
import { n } from "@/forense/model";
import { QUALITY_NAME, STATUS_NAME } from "@/forense/nomi";
import type { SavedView } from "@/forense/share";
import { MEASURE_START, carPoint, measureDrawing, type Measure, type MeasureResult } from "@/forense/misura";
import { MeasurePanel, type MeasureSlot } from "@/ui/MeasurePanel";

const QUALITY_KEY = "elm-forense-qualita";
/** livello scelto dall'automatico in questa visita: si riparte da lì invece di rallentare di nuovo */
const AUTO_KEY = "elm-forense-qualita-auto";
const TOUCH = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

const VIEWS: { group: string; items: { id: CameraMode; label: string; hint: string; touch?: string }[] }[] = [
  {
    group: "Esplora",
    items: [
      { id: "orbita", label: "Orbita", hint: "Trascina per ruotare, rotella per lo zoom, destro per spostare", touch: "Un dito ruota, due dita zoom e spostamento" },
      { id: "libera", label: "Prima persona", hint: "Clicca per catturare il mouse · WASD muove · Q/E scende/sale · Esc libera", touch: "Un dito guarda intorno, la leva cammina" },
    ],
  },
  {
    group: "Postazioni",
    items: [
      { id: "finestra", label: "Finestra", hint: "Finestra del sesto piano, vista dalla volata · clicca e guarda col mouse", touch: "Vista dalla volata · un dito guarda intorno" },
      { id: "mirino", label: "Mirino 4×", hint: "Ottica 4× dalla finestra · clicca e guarda col mouse", touch: "Ottica 4× dalla finestra · un dito guarda intorno" },
      { id: "staccionata", label: "Staccionata", hint: "Dal punto della staccionata usato dalle tesi" },
    ],
  },
  {
    group: "Chi c'era",
    items: [
      { id: "zapruder", label: "Zapruder", hint: "Dal piedistallo della cinepresa, in telefoto" },
      { id: "fotografo", label: "Filmati e foto", hint: "Dalla posizione di chi filmava o fotografava" },
      { id: "testimone", label: "Testimone", hint: "Dalla posizione dell'ascoltatore scelto nella scheda Testimoni" },
    ],
  },
  {
    group: "In movimento",
    items: [
      { id: "auto", label: "Dietro l'auto", hint: "Camera solidale all'auto, dietro i sedili posteriori" },
      { id: "proiettile", label: "Proiettile", hint: "Si aggancia al primo proiettile in volo: avvia la riproduzione al rallentatore" },
    ],
  },
];
/** Inquadrature del secondo riquadro. */
const SPLIT_VIEWS: { group: string; items: { id: SplitView; label: string }[] }[] = [
  { group: "Confronto", items: [{ id: "uguale", label: "Stessa vista" }, { id: "insieme", label: "Dall'alto" }] },
  { group: "Postazioni", items: [{ id: "finestra", label: "Finestra" }, { id: "mirino", label: "Mirino 4×" }, { id: "staccionata", label: "Staccionata" }] },
  { group: "In movimento", items: [{ id: "auto", label: "Dietro l'auto" }] },
  { group: "Chi c'era", items: [{ id: "zapruder", label: "Zapruder" }, ...EVENT_CAMERAS.map((c) => ({ id: `ev:${c.id}` as const, label: c.label }))] },
];

const VIEW = new Map(VIEWS.flatMap((g) => g.items).map((v) => [v.id, v]));

const splitLabel = (v: SplitView) => SPLIT_VIEWS.flatMap((g) => g.items).find((x) => x.id === v)?.label ?? "";

/** Quello che la pagina può chiedere alla scena per il link e per il rapporto. */
export interface ViewApi {
  /** null finché il motore 3D non è pronto */
  view: () => SavedView | null;
  /** null = inquadratura d'insieme di partenza */
  apply: (v: SavedView | null) => void;
  picture: () => Promise<{ png: string; caption: string } | null>;
}

const LENS: LensState = { focalMm: 35, dof: false, fStop: 2.8, exposure: 1, film1963: false, walk: true, track: true };

/** Nome della tesi mostrata in un riquadro. */
function PaneTag({ text }: { text: string }) {
  return <div className="pointer-events-none absolute top-2 right-2 bg-black/70 px-2 py-1 text-sm text-white">{text}</div>;
}

export function Viewport({
  state,
  initialMode,
  initialView,
  api,
  activeShot,
  onPlace,
  onJump,
  playing,
  speed,
  timeline,
  thesisOptions,
  sceneOptions,
  tour,
  tourStrip,
  onTour,
  onReady,
  measure,
  measured,
  onMeasure,
}: {
  state: Omit<SceneState, "measure">;
  initialMode?: CameraMode;
  /** inquadratura arrivata con un link */
  initialView?: SavedView | null;
  api?: RefObject<ViewApi | null>;
  activeShot?: string;
  onPlace?: (p: { s: number; y: number; z: number }) => void;
  onJump?: (frame: number) => void;
  playing: boolean;
  speed: number;
  /** barra del tempo: sta sotto la scena anche a schermo intero */
  timeline: ReactNode;
  /** primi gruppi del pannello delle opzioni, dallo stato della pagina */
  thesisOptions: ReactNode;
  sceneOptions: ReactNode;
  /** tappa della visita guidata in corso: decide inquadrature e secondo riquadro */
  tour: TourStop | null;
  /** riceve il comando che toglie lo schermo intero */
  tourStrip: (leaveFull: () => void) => ReactNode;
  onTour: () => void;
  onReady: () => void;
  /** strumento di misura: null = chiuso */
  measure: Measure | null;
  measured: MeasureResult | null;
  onMeasure: (m: Measure | null) => void;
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
  const [split, setSplit] = useState<{ view: SplitView; theses: boolean } | null>(null);
  // con una tesi per parte servono i segni di entrambe
  const both = split?.theses ?? false;
  const drawing = useMemo(() => (measure && measured && !tour ? measureDrawing(measure, measured) : null), [measure, measured, tour]);
  const sceneState = useMemo((): SceneState => ({ ...state, measure: drawing, ...(both ? { show: "entrambi" as const } : {}) }), [state, both, drawing]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const scene = useRef<PlazaScene | null>(null);
  const [mode, setMode] = useState<CameraMode>("orbita");
  const [lens, setLens] = useState<LensState>(LENS);
  const [error, setError] = useState<string | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const started = useRef(false);
  const [picking, setPicking] = useState(false);
  const [slot, setSlot] = useState<MeasureSlot | null>(null);
  const pickPoint = (s: MeasureSlot) => {
    if (slot === s) {
      scene.current?.cancelPick();
      return setSlot(null);
    }
    setPicking(false);
    setSlot(s);
    scene.current?.pickExact((p, onCar) => {
      setSlot(null);
      const { env, plaza, frame, measure: m } = live.current;
      if (m) onMeasure({ ...m, [s]: onCar ? carPoint(p, { env, plaza, frame }) : { at: p } });
    });
  };
  /** valori del momento del clic, che arriva molto dopo la richiesta */
  const live = useRef({ ...state, measure });
  live.current = { ...state, measure };
  const toggleMeasure = () => {
    if (slot) scene.current?.cancelPick();
    setSlot(null);
    onMeasure(measure ? null : MEASURE_START);
  };

  const [load, setLoad] = useState<{ done: number; what: string }>({ done: 0.02, what: "Scarico il motore 3D" });
  const [engineUp, setEngineUp] = useState(false);
  const [quality, setQuality] = useState<Quality | "auto">(() => {
    const q = localStorage.getItem(QUALITY_KEY);
    return q === "alta" || q === "media" || q === "bassa" ? q : "auto";
  });
  const [level, setLevel] = useState<Quality>("alta");
  const [options, setOptions] = useState(false);
  const canvas2 = useRef<HTMLCanvasElement>(null);
  const overlay2 = useRef<HTMLDivElement>(null);
  const openSplit = (on: boolean) => {
    // un confronto alla volta: secondo riquadro o filmato
    if (on) film.setOpen(false);
    setSplit(on ? { view: "uguale", theses: true } : null);
  };
  const stage = useRef<HTMLElement>(null);
  const [full, setFull] = useState(false);

  // Schermo intero: la classe fa il lavoro anche dove il browser non lo concede (iPhone); il resto è una richiesta in più.
  const toggleFull = useCallback((on: boolean) => {
    setFull(on);
    if (on) void stage.current?.requestFullscreen?.().catch(() => undefined);
    else if (document.fullscreenElement) void document.exitFullscreen();
  }, []);
  useEffect(() => {
    const change = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "f" || e.key === "F") toggleFull(!full);
      else if (e.key === "Escape" && full && !document.pointerLockElement) toggleFull(false);
    };
    document.addEventListener("fullscreenchange", change);
    window.addEventListener("keydown", key);
    document.documentElement.classList.toggle("palco-intero", full);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      window.removeEventListener("keydown", key);
      document.documentElement.classList.remove("palco-intero");
    };
  }, [full, toggleFull]);

  const applyView = (v: SavedView | null) => {
    const sc = scene.current;
    if (!sc) return;
    if (!v) sc.overview();
    else if (v.mode === "fotografo") lookFrom(v.cam);
    else sc.setMode(v.mode);
    sc.setLens(v?.lens ?? LENS);
    if (v) sc.setPose(v.pose);
    setLens(sc.getLens());
    if (v?.split) film.setOpen(false);
    setSplit(v?.split ?? null);
  };
  useImperativeHandle(api, () => ({
    view: () => (scene.current && done ? { mode, cam: camId, pose: scene.current.getPose(), lens: scene.current.getLens(), split } : null),
    apply: applyView,
    picture: async () => {
      if (!scene.current || !done) return null;
      const png = await scene.current.screenshot(1600);
      const main = `${mode === "fotografo" ? cam.label : view?.label}, ${Math.round(scene.current.getLens().focalMm)} mm`;
      if (!split) return { png, caption: main };
      const [a, b] = split.theses ? ["Tesi A: ", "Tesi B: "] : ["A sinistra: ", "A destra: "];
      return { png, caption: `${a}${main}. ${b}${split.view === "uguale" ? "stessa vista" : splitLabel(split.view)}` };
    },
  }));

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
    const last = sessionStorage.getItem(AUTO_KEY);
    scene.current?.setQuality(quality, last === "media" || last === "bassa" ? last : "alta");
    if (quality === "auto") localStorage.removeItem(QUALITY_KEY);
    else localStorage.setItem(QUALITY_KEY, quality);
  }, [quality, engineUp]);
  useEffect(() => {
    if (engineUp && quality === "auto") sessionStorage.setItem(AUTO_KEY, level);
  }, [level, quality, engineUp]);

  useEffect(() => {
    if (!engineUp) return;
    scene.current?.setState(sceneState);
    if (!started.current && scene.current) {
      started.current = true;
      if (initialView) applyView(initialView);
      else scene.current.setMode(initialMode ?? "orbita");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneState, initialMode, engineUp]);

  useEffect(() => {
    if (!engineUp) return;
    scene.current?.setSplit(split && canvas2.current && overlay2.current ? { canvas: canvas2.current, overlay: overlay2.current, ...split } : null);
  }, [split, engineUp]);

  const done = load.done >= 1;
  useEffect(() => {
    if (done) onReady();
  }, [done, onReady]);

  // La tappa della visita sceglie inquadratura e secondo riquadro; all'uscita il riquadro si chiude.
  const touring = useRef(false);
  useEffect(() => {
    if (!tour) {
      if (touring.current) setSplit(null);
      touring.current = false;
      return;
    }
    touring.current = true;
    film.setOpen(false);
    setOptions(false);
    setSplit(tour.split ?? null);
    const v = tour.view;
    if (v === "insieme") scene.current?.overview();
    else if (v.startsWith("ev:")) lookFrom(v.slice(3));
    else scene.current?.setMode(v as CameraMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour]);

  useEffect(() => {
    scene.current?.setLens(lens);
  }, [lens]);

  const patch = (p: Partial<LensState>) => setLens((l) => ({ ...l, ...p }));
  const view = VIEW.get(mode);
  const hint = (TOUCH && view?.touch) || view?.hint || "";
  const pickView = (id: CameraMode) => (id === "fotografo" ? lookFrom(camId) : scene.current?.setMode(id));
  // senza file il pannello spiega da dove si comincia; col file aperto sta sotto le immagini, che restano in vista
  const filmPanel = (
    <FilmPanel
      f={film}
      frame={state.frame}
      onJump={onJump}
      onCamera={() => ("mode" in film.film.camera ? scene.current?.setMode(film.film.camera.mode) : lookFrom(film.film.camera.event))}
    />
  );
  const tool = (on: boolean) => `min-h-10 border px-2 text-sm whitespace-nowrap min-[100rem]:px-2.5 ${on ? "border-ink bg-ink text-paper" : "border-rule bg-sheet"}`;

  return (
    <section ref={stage} aria-label="Scena" className={`palco ${tour ? "palco-visita" : ""} text-ink flex flex-col ${full ? "bg-paper fixed inset-0 z-50" : ""}`}>
      <div className={`flex flex-wrap items-center gap-1.5 pb-2 ${full ? "px-2 pt-2" : ""}`}>
        <div className="hidden flex-wrap items-center gap-x-2.5 gap-y-1.5 min-[90rem]:flex">
          {VIEWS.map((g) => (
            <div key={g.group} className="flex" role="group" aria-label={g.group}>
              {g.items.map((m) => (
                <button key={m.id} type="button" aria-pressed={mode === m.id} title={m.hint} className={`-ml-px first:ml-0 ${tool(mode === m.id)}`} onClick={() => pickView(m.id)}>
                  {m.label}
                </button>
              ))}
            </div>
          ))}
        </div>
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm min-[90rem]:hidden">
          <span className="text-mute max-sm:sr-only">Vista</span>
          <select className="border-rule bg-sheet min-h-10 min-w-0 flex-1 border px-2 sm:max-w-64" value={mode} onChange={(e) => pickView(e.target.value as CameraMode)}>
            {VIEWS.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.items.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="ml-auto flex gap-1.5 max-sm:w-full max-sm:gap-1 max-sm:*:flex-1 max-sm:*:px-0.5 max-sm:*:text-[13px]">
          <button type="button" aria-pressed={!!tour} disabled={!done} title="Visita guidata dell'evento" className={`${tool(!!tour)} disabled:opacity-50`} onClick={onTour}>
            Visita
          </button>
          <button type="button" aria-pressed={!!split} title="Due inquadrature o due tesi una accanto all'altra" className={tool(!!split)} onClick={() => openSplit(!split)}>
            Affianca
          </button>
          <button type="button" aria-expanded={film.open} className={tool(film.open)} title="Il filmato originale accanto alla scena" onClick={() => {
              setSplit(null);
              film.setOpen(!film.open);
            }}>
            Filmato
          </button>
          <button type="button" aria-expanded={!!measure} disabled={!!tour} className={`${tool(!!measure && !tour)} disabled:opacity-50`} title="Distanze, angoli e linee di vista fra due punti" onClick={toggleMeasure}>
            Misura
          </button>
          <button type="button" aria-expanded={options} className={tool(options)} onClick={() => setOptions(!options)}>
            Opzioni
          </button>
          <button type="button" className={tool(full)} title="Schermo intero (tasto F)" aria-label={full ? "Riduci" : "Schermo intero"} onClick={() => toggleFull(!full)}>
            {full ? "Riduci" : <><span className="max-[100rem]:hidden">Schermo intero</span><span className="min-[100rem]:hidden">Intero</span></>}
          </button>
        </div>
      </div>

      {film.open && !film.url && <div className="pb-2">{filmPanel}</div>}

      <div className={`relative flex min-h-0 flex-col ${full ? "flex-1" : ""}`}>
        <div className={`min-h-0 ${full ? "flex-1" : ""} ${(showFilm && film.layout === "accanto") || split ? "palco-doppio grid gap-2" : "relative"}`}>
          <div className="viewport relative w-full overflow-hidden border border-ink bg-black">
            <canvas ref={canvas} className="block h-full w-full outline-none" tabIndex={0} />
            <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
            <div className="pointer-events-none absolute top-2 left-2 bg-black/55 px-2 py-1 font-mono text-xs text-white/90">
              Z{state.frame.toFixed(2)} · {((state.frame - 313) / state.env.fps).toFixed(2)} s da Z313 · {lens.focalMm} mm
            </div>
            {split?.theses && <PaneTag text="Tesi A" />}
            <div hidden={!!tour} className={`pointer-events-none absolute bottom-2 left-2 bg-black/55 px-2 py-1 text-xs text-white/85 ${TOUCH && mode === "libera" ? "max-w-[55%]" : "max-w-[80%]"}`}>{slot ? `Tocca nella scena il punto ${slot.toUpperCase()}` : hint}</div>
            {TOUCH && mode === "libera" && <Joystick onMove={(f, r) => scene.current?.setMove(f, r)} />}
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
            {error && <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-sm text-white">WebGL non disponibile: {error}</div>}
          </div>
          {split && (
            <div className="viewport relative w-full overflow-hidden border border-ink bg-black">
              <canvas ref={canvas2} className="block h-full w-full" role="img" aria-label="Seconda inquadratura" />
              <div ref={overlay2} className="pointer-events-none absolute inset-0 overflow-hidden" />
              {tour && <div className="pointer-events-none absolute top-2 left-2 bg-black/70 px-2 py-1 text-sm text-white">{splitLabel(split.view)}</div>}
              <div hidden={!!tour} className={`absolute top-2 left-2 max-w-[70%] flex-wrap items-center gap-x-3 bg-black/70 px-2 text-sm text-white ${tour ? "" : "flex"}`}>
                <label className="flex min-w-0 items-center gap-2">
                  <span className="sr-only">Vista del secondo riquadro</span>
                  <select
                    className="min-h-9 w-40 bg-transparent *:text-black"
                    value={split.view}
                    onChange={(e) => {
                      const view = e.target.value as SplitView;
                      setSplit({ view, theses: view === "uguale" });
                    }}
                  >
                    {SPLIT_VIEWS.map((g) => (
                      <optgroup key={g.group} label={g.group}>
                        {g.items.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label className="flex min-h-9 items-center gap-1.5">
                  <input type="checkbox" className="size-4 accent-[#e0b04f]" checked={split.theses} onChange={(e) => setSplit({ ...split, theses: e.target.checked })} />
                  Una tesi per parte
                </label>
              </div>
              {split.theses && <PaneTag text="Tesi B" />}
            </div>
          )}
          {showFilm && <FilmScreen f={film} frame={state.frame} playing={playing} speed={speed} envFps={state.env.fps} />}
        </div>

        <aside
          hidden={!options}
          aria-label="Opzioni"
          className={`border-ink bg-sheet flex-col gap-4 overflow-y-auto border p-4 text-sm sm:absolute sm:inset-y-0 sm:right-0 sm:w-88 ${options ? "flex" : ""} ${full ? "max-sm:max-h-[45svh]" : ""}`}
        >
          {thesisOptions}
          {onPlace && (
            <Group title="Postazione">
              <p className="text-mute">Sposta la postazione del colpo attivo{activeShot ? ` (${activeShot})` : ""}.</p>
              <button
                type="button"
                className={`min-h-10 border px-2.5 ${picking ? "border-brass text-brass" : "border-rule"}`}
                onClick={() => {
                  if (picking) return;
                  setSlot(null);
                  setPicking(true);
                  scene.current?.pickOnce((p) => {
                    setPicking(false);
                    onPlace(p);
                  });
                }}
              >
                {picking ? "Clicca un punto nella scena…" : "Posala con un clic nella scena"}
              </button>
              <button type="button" className="border-rule min-h-10 border px-2.5" onClick={() => scene.current && onPlace(scene.current.cameraModelPos())}>
                Mettila dov'è la camera
              </button>
            </Group>
          )}
          {sceneOptions}
          <Group title="Obiettivo">
            <Slider label={`Focale, equivalente 35 mm: ${lens.focalMm} mm`} value={lens.focalMm} min={14} max={400} step={1} set={(focalMm) => patch({ focalMm })} />
            <Slider label={`Esposizione: ${n(lens.exposure, 2)}`} value={lens.exposure} min={0.3} max={2.5} step={0.05} set={(exposure) => patch({ exposure })} />
            <Toggle label="Profondità di campo" on={lens.dof} set={(dof) => patch({ dof })} />
            {lens.dof && <Slider label={`Diaframma: f/${n(lens.fStop, 1)}`} value={lens.fStop} min={1.4} max={22} step={0.1} set={(fStop) => patch({ fStop })} />}
            <Toggle label="Pellicola 1963" on={lens.film1963} set={(film1963) => patch({ film1963 })} />
          </Group>
          <Group title="Movimento">
            <Toggle label="Cammina sul terreno (gravità)" on={lens.walk} set={(walk) => patch({ walk })} />
            <Toggle label="Le viste fisse seguono l'auto" on={lens.track} set={(track) => patch({ track })} />
          </Group>
          <Group title="Immagine">
            <label className="flex min-h-10 items-center gap-2">
              <span className="text-mute">Grafica</span>
              <select className="border-rule bg-paper min-h-10 flex-1 border px-2" value={quality} onChange={(e) => setQuality(e.target.value as Quality | "auto")}>
                <option value="auto">Automatica ({QUALITY_NAME[level]})</option>
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="bassa">Bassa</option>
              </select>
            </label>
            <button
              type="button"
              className="border-rule min-h-10 border px-2.5"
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
          </Group>
        </aside>
      </div>

      {tourStrip(() => toggleFull(false))}
      {timeline}

      {measure && measured && !tour && (
        <div className={full ? "max-h-[40svh] shrink-0 overflow-y-auto" : "pt-2"}>
          <MeasurePanel
            measure={measure}
            result={measured}
            picking={slot}
            onChange={onMeasure}
            onPick={pickPoint}
            onLook={(from, to) => {
              const at = { a: measured.ab.a, b: measured.ab.b, c: measured.ac?.b ?? measured.ab.b };
              scene.current?.lookAlong(at[from], at[to]);
              if (scene.current) setLens(scene.current.getLens());
            }}
          />
        </div>
      )}
      {showFilm && <div className={full ? "max-h-[35svh] shrink-0 overflow-y-auto" : "pt-2"}>{filmPanel}</div>}
      {mode === "fotografo" && !tour && (
        <div className="border-rule bg-sheet mt-2 flex shrink-0 flex-col gap-2 border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-w-0 items-center gap-2">
              <span className="text-mute">Camera</span>
              <select className="border-rule bg-paper min-h-10 min-w-0 border px-2" value={camId} onChange={(e) => lookFrom(e.target.value)}>
                {EVENT_CAMERAS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-mute">Vai a</span>
            {cam.syncs.map((sy) => (
              <button key={sy.label} type="button" className="border-rule min-h-10 border px-2.5 text-left" title={`sincronia: ${STATUS_NAME[sy.status]}`} onClick={() => onJump?.(sy.frame)}>
                {sy.label}
              </button>
            ))}
          </div>
          <p className={full ? "hidden" : "text-pretty"}>
            <span className="text-mute">Posizione ({STATUS_NAME[cam.whereStatus]}):</span> {cam.where}
          </p>
          <p className={full ? "hidden" : "text-mute text-pretty"}>
            {cam.lens}; vista a {cam.focalMm} mm equivalenti. Fonte:{" "}
            <a className="underline" href={cam.url} target="_blank" rel="noreferrer">
              {cam.source}
            </a>
            . Le immagini originali non sono incluse: è la vista ricostruita da quel punto.
          </p>
        </div>
      )}
    </section>
  );
}
