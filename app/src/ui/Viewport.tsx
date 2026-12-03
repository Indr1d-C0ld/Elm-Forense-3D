import { useEffect, useRef, useState } from "react";
import { PlazaScene, type CameraMode, type LensState, type SceneState } from "@/scene/plaza3d";
import { EVENT_CAMERAS } from "@/forense/cameras";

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
}: {
  state: SceneState;
  initialMode?: CameraMode;
  activeShot?: string;
  onPlace?: (p: { s: number; y: number; z: number }) => void;
  onJump?: (frame: number) => void;
}) {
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

  useEffect(() => {
    if (!canvas.current || !overlay.current) return;
    let s: PlazaScene;
    try {
      s = new PlazaScene(canvas.current, overlay.current);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    scene.current = s;
    started.current = false;
    s.onModeChange = (m) => {
      setMode(m);
      setLens(s.getLens());
    };
    const ro = new ResizeObserver(() => s.resize());
    ro.observe(canvas.current);
    (window as unknown as { __plaza?: PlazaScene }).__plaza = s;
    return () => {
      ro.disconnect();
      s.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    scene.current?.setState(state);
    if (!started.current && scene.current) {
      started.current = true;
      scene.current.setMode(initialMode ?? "orbita");
    }
  }, [state, initialMode]);

  useEffect(() => {
    scene.current?.setLens(lens);
  }, [lens]);

  const patch = (p: Partial<LensState>) => setLens((l) => ({ ...l, ...p }));
  const hint = MODES.find((m) => m.id === mode)?.hint ?? "";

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
      </div>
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
      <div className="viewport relative w-full overflow-hidden border border-ink bg-black">
        <canvas ref={canvas} className="block h-full w-full outline-none" tabIndex={0} />
        <div ref={overlay} className="pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute top-2 left-2 bg-black/55 px-2 py-1 font-mono text-xs text-white/90">
          Z{state.frame.toFixed(2)} · {((state.frame - 313) / state.env.fps).toFixed(2)} s da Z313 · {lens.focalMm} mm
        </div>
        <div className="pointer-events-none absolute bottom-2 left-2 max-w-[80%] bg-black/55 px-2 py-1 text-xs text-white/85">{hint}</div>
        {error && (
          <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-sm text-white">
            WebGL non disponibile: {error}
          </div>
        )}
      </div>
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
