import { EVENT_FRAMES } from "./forense/route";
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SurveyMap, SurveySection } from "@/ui/survey";
import { Viewport, type ViewApi } from "@/ui/Viewport";
import { LinkNotice, ShareBar } from "@/ui/ShareBar";
import { decodeShare, encodeShare, packThesis, resultMarks, sameMarks, savedThesis, shareCode, shareUrl, type SavedPage } from "@/forense/share";
import { Timeline } from "@/ui/Timeline";
import { TourStrip } from "@/ui/Tour";
import { TOUR } from "@/forense/tour";
import { OTHER_LANG, REPORT_FILE, saveSwitch, takeSwitch } from "@/lang";
import { ENV_FIELDS } from "@/forense/fields";
import { Group, Slider, Toggle } from "@/ui/controls";
import { RatingPanel } from "@/ui/RatingPanel";
import { compareWith2004 } from "@/forense/rating";
import { TERMINAL_DEFAULTS, deduceWrist, fragmentStats, traceBodies, type FragmentRun, type TerminalParams } from "@/forense/body";
import { acousticMap, witnesses } from "@/forense/acoustics";
import { backProject } from "@/forense/analysis";
import { WitnessPanel, type ShotRef } from "@/ui/WitnessPanel";
import { ExplorePanel } from "@/ui/ExplorePanel";
import { BallisticsPanel, type ShotSpread } from "@/ui/BallisticsPanel";
import { measure, type Measure } from "@/forense/misura";
import { WEAPONS, weaponOf, type WeaponId } from "@/forense/armi";
import type { ExploreResult } from "@/forense/explore";
import { terrainZ } from "@/forense/terrain";
import type { SceneState } from "@/scene/plaza3d";
import {
  ANCHORS,
  DEFAULT_ENV,
  GOVERNOR_POSTURES,
  PRESET_COMMISSION,
  PRESET_COMMISSION_LATE,
  PRESET_DALTEX,
  PRESET_FENCE,
  PRESET_FOLIAGE,
  PUBLISHED,
  type AimKind,
  type Environment,
  type ShotInput,
  type ShooterKind,
  type Thesis,
  emptyShot,
  evaluateThesis,
  formatDeg,
  formatFt,
  n,
  plazaOf,
  segmentAt,
  station,
} from "@/forense/model";

const RatingTab = memo(RatingPanel);
const WitnessTab = memo(WitnessPanel);
const BallisticsTab = memo(BallisticsPanel);
const ExploreTab = memo(ExplorePanel);

/** Momenti dell'evento sulla barra del tempo (fotogrammi del filmato Zapruder; fuori dal filmato sono stime). */
const EVENT_MARKS = [
  { label: "Main", frame: -420, note: "Il corteo su Main, verso Houston (posizione stimata)" },
  { label: "Houston", frame: -254, note: "Svolta a destra da Main su Houston, ~31 s prima di Z313 (Dorman, Hughes, Muchmore secondo D. Myers)" },
  { label: "Svolta su Elm", frame: -11, note: "Inizio della svolta su Elm, ~17,7 s prima di Z313 (Towner secondo D. Myers)" },
  { label: "Z133", frame: 133, note: "Zapruder riprende a filmare" },
  { label: "Z486", frame: 486, note: "Fine del filmato Zapruder" },
  { label: "Sottopasso", frame: 620, note: "L'auto verso il sottopasso (posizione stimata)" },
];

const STORE = "elm-forense-3d-v2";
const URLP = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
/** Ricostruzione arrivata con un link: null se non c'è, "rovinato" se non si legge. */
const LINK_CODE = typeof window !== "undefined" ? shareCode(window.location.hash) : null;
const LINK = LINK_CODE === null ? null : (decodeShare(LINK_CODE) ?? ("rovinato" as const));
/** Chi cambia lingua ritrova il proprio lavoro dov'era: non è il link di un altro, quindi niente avviso. */
const SWITCHED = LINK_CODE === null ? takeSwitch() : null;
const SHARED = LINK === "rovinato" ? null : (LINK ?? (SWITCHED ? decodeShare(SWITCHED) : null));
const CAMS = ["orbita", "libera", "finestra", "mirino", "zapruder", "staccionata", "auto", "proiettile", "testimone"] as const;
const URL_CAM = CAMS.find((c) => c === URLP.get("cam"));
const URL_FRAME = URLP.has("frame") ? Number(URLP.get("frame")) : null;
const SPEEDS: { v: number; label: string }[] = [
  { v: 1, label: "1×" },
  { v: 0.25, label: "¼×" },
  { v: 0.05, label: "1/20×" },
  { v: 0.01, label: "1/100×" },
];

const AIMS: { id: AimKind; label: string }[] = [
  { id: "dorso", label: "Dorso" },
  { id: "capo", label: "Capo" },
  { id: "anteriore", label: "Anteriore" },
  { id: "cordolo", label: "Cordolo" },
];

const SHOOTERS: { id: ShooterKind; label: string }[] = [
  { id: "finestra", label: "Finestra SE" },
  { id: "staccionata", label: "Staccionata" },
  { id: "daltex", label: "Dal-Tex, schema" },
  { id: "libero", label: "Punto libero" },
];

function Field({
  label,
  unit,
  value,
  step,
  min,
  max,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  step: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-mute text-sm">{label}</span>
      <span className="flex items-center gap-2">
        <input
          className="border-rule bg-sheet text-ink min-h-11 w-full border px-2 tabular-nums"
          type="number"
          value={Number.isFinite(value) ? value : 0}
          step={step}
          min={min}
          max={max}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(next);
          }}
        />
        <span className="text-mute w-12 shrink-0 text-sm">{unit}</span>
      </span>
    </label>
  );
}

/** Il PDF accetta i JPEG così come sono. */
async function toJpeg(png: string): Promise<{ data: Uint8Array; w: number; h: number }> {
  const img = new Image();
  img.src = png;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.drawImage(img, 0, 0);
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.88));
  if (!blob) throw new Error("immagine non convertita");
  return { data: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
}

function statusClass(kind: "ok" | "bad" | "mid"): string {
  if (kind === "bad") return "text-oxide";
  if (kind === "mid") return "text-brass";
  return "text-ink";
}

export function App() {
  const [env, setEnv] = useState<Environment>(SHARED?.env ?? DEFAULT_ENV);
  const [thesisA, setThesisA] = useState<Thesis>(SHARED?.thesisA ?? PRESET_COMMISSION);
  const [thesisB, setThesisB] = useState<Thesis>(SHARED?.thesisB ?? PRESET_FENCE);
  const [frame, setFrame] = useState(SHARED?.frame ?? 313);
  const [show, setShow] = useState<"a" | "b" | "entrambi">(SHARED?.page.show ?? "entrambi");
  const [side, setSide] = useState<"a" | "b">(SHARED?.page.side ?? "a");
  const [shotId, setShotId] = useState(SHARED?.page.shotId ?? PRESET_COMMISSION.shots[0]?.id ?? "c1");
  const [placing, setPlacing] = useState(false);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(SHARED?.page.speed ?? 0.25);
  const [tab, setTab] = useState<SavedPage["tab"]>(
    (["testimoni", "postazioni", "banco", "balistica"] as const).find((t) => t === URLP.get("tab")) ?? SHARED?.page.tab ?? "valutazione",
  );
  const [exploreMap, setExploreMap] = useState<ExploreResult | null>(null);
  const [acSel, setAcSel] = useState<ShotRef | null>(SHARED?.page.sound ?? null);
  const [selectedWitness, setSelectedWitness] = useState<string | null>(SHARED?.page.witness ?? null);
  const [showMap, setShowMap] = useState(SHARED?.page.soundMap ?? URLP.get("mappa") === "1");
  const [show2004, setShow2004] = useState(SHARED?.page.motor2004 ?? true);
  const [showCrown, setShowCrown] = useState(SHARED?.page.crown ?? URLP.get("chioma") === "1");
  const [showLabels, setShowLabels] = useState(SHARED?.page.labels ?? true);
  const [hourCST, setHourCST] = useState(SHARED?.page.hourCST ?? 12.5);
  const [terminal, setTerminal] = useState<TerminalParams>(() => {
    if (SHARED) return SHARED.terminal;
    const t = URLP.get("testa")?.split(",").map(Number);
    return t && t.length >= 2 && t.every(Number.isFinite) ? { ...TERMINAL_DEFAULTS, headYawDeg: t[0]!, headPitchDeg: t[1]! } : TERMINAL_DEFAULTS;
  });
  const [measuring, setMeasuring] = useState<Measure | null>(SHARED?.measure ?? null);
  const [spread, setSpread] = useState<ShotSpread | null>(null);
  const [gapLine, setGapLine] = useState<{ frame: number; pts: { s: number; y: number; z: number }[] } | null>(null);
  const [fragViz, setFragViz] = useState<{ side: "a" | "b"; frame: number; run: FragmentRun }[]>([]);
  const [xray, setXray] = useState(SHARED?.page.xray ?? URLP.get("xray") === "1");
  const raf = useRef(0);
  /** fotogramma a cui fermare da sola la riproduzione (tratti della visita) */
  const stopAt = useRef<number | null>(null);
  const [tour, setTour] = useState<number | null>(null);
  /** ricostruzione aperta da un link: finché non si sceglie se tenerla, quella salvata qui non si tocca */
  const [opened, setOpened] = useState<"link" | "cambiato" | "rovinato" | null>(LINK === "rovinato" ? "rovinato" : LINK ? "link" : null);
  const guest = opened === "link" || opened === "cambiato";
  const scene3d = useRef<ViewApi | null>(null);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setFrame((f) => {
        const next = f + dt * speed * env.fps;
        if (stopAt.current !== null && next >= stopAt.current) {
          setPlaying(false);
          return stopAt.current;
        }
        if (next >= EVENT_FRAMES.end) {
          setPlaying(false);
          return EVENT_FRAMES.end;
        }
        return next;
      });
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, speed, env.fps]);

  const loadSaved = () => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const saved = JSON.parse(raw) as {
          env?: Environment;
          a?: unknown;
          b?: unknown;
          frame?: number;
        };
        // Fino al 2 dicembre 2026 l'azimut di Elm predefinito era 240°: la corda vera (OpenStreetMap) è ~212,5°.
        // Valori predefiniti cambiati nel dicembre 2026 (curva di Elm): chi li aveva salvati invariati passa ai nuovi.
        const old = saved.env;
        const migrate = {
          ...(old?.elmAzimuthDeg === 240 ? { elmAzimuthDeg: DEFAULT_ENV.elmAzimuthDeg } : {}),
          // 3 dicembre 2026: cordolo e Dal-Tex posati sulla piazza OSM (prima: 420/−20 in carreggiata, −90/8 fuori dall'edificio)
          ...(old?.curbS === 420 && old.curbY === -20 ? { curbS: DEFAULT_ENV.curbS, curbY: DEFAULT_ENV.curbY } : {}),
          ...(old?.daltexS === -90 && old.daltexY === 8 ? { daltexS: DEFAULT_ENV.daltexS, daltexY: DEFAULT_ENV.daltexY } : {}),
          ...(old?.connallyLat === 0.1 && (old.connallyYawDeg ?? 15) === 15 ? { connallyLat: DEFAULT_ENV.connallyLat, connallyYawDeg: DEFAULT_ENV.connallyYawDeg } : {}),
        };
        if (saved.env) setEnv({ ...DEFAULT_ENV, ...saved.env, ...migrate });
        const [a, b] = [savedThesis(saved.a), savedThesis(saved.b)];
        if (a) setThesisA(a);
        if (b) setThesisB(b);
        if (typeof saved.frame === "number") setFrame(saved.frame);
      }
    } catch {
      /* il banco riparte dai preset */
    }
  };
  useEffect(() => {
    if (!SHARED) loadSaved();
    if (URL_FRAME !== null && Number.isFinite(URL_FRAME)) setFrame(URL_FRAME);
    setReady(true);
  }, []);

  useEffect(() => {
    // si salva quando ci si ferma: in riproduzione il fotogramma cambia 60 volte al secondo
    // la visita usa le tesi predefinite: quelle dell'utente restano salvate com'erano
    if (!ready || playing || tour !== null || guest) return;
    const t = window.setTimeout(() => localStorage.setItem(STORE, JSON.stringify({ env, a: packThesis(thesisA), b: packThesis(thesisB), frame })), 400);
    return () => window.clearTimeout(t);
  }, [ready, playing, env, thesisA, thesisB, frame, guest]);

  // un altro link incollato nella stessa scheda cambia solo la parte dopo #: si ricarica per aprirlo
  useEffect(() => {
    const change = () => shareCode(window.location.hash) !== null && window.location.reload();
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (event.key === "ArrowRight") setFrame((value) => Math.min(EVENT_FRAMES.end, Math.floor(value) + 1));
      if (event.key === "ArrowLeft") setFrame((value) => Math.max(EVENT_FRAMES.start, Math.ceil(value) - 1));
      if (event.key === " " && document.pointerLockElement === null) {
        event.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const plaza = useMemo(() => plazaOf(env), [env]);
  const resultA = useMemo(() => evaluateThesis(thesisA, env, plaza), [thesisA, env, plaza]);
  const resultB = useMemo(() => evaluateThesis(thesisB, env, plaza), [thesisB, env, plaza]);
  const a2004 = useMemo(() => compareWith2004(resultA, env), [resultA, env]);
  const b2004 = useMemo(() => compareWith2004(resultB, env), [resultB, env]);
  // Polso del Governatore dedotto dal colpo al dorso della tesi A (la sua posizione non è documentata).
  const envBodies = useMemo(() => {
    const back = resultA.shots.find((s) => s.aim === "dorso");
    return back ? deduceWrist(back, env, terminal).env : env;
  }, [resultA, env, terminal]);
  const bodiesA = useMemo(() => resultA.shots.map((s) => traceBodies(s, envBodies, terminal)), [resultA, envBodies, terminal]);
  const bodiesB = useMemo(() => resultB.shots.map((s) => traceBodies(s, envBodies, terminal)), [resultB, envBodies, terminal]);
  const acShots = useMemo(
    () => [
      ...resultA.shots.map((shot) => ({ side: "a" as const, thesis: thesisA.name, shot })),
      ...resultB.shots.map((shot) => ({ side: "b" as const, thesis: thesisB.name, shot })),
    ],
    [resultA, resultB, thesisA.name, thesisB.name],
  );
  const acShot = acShots.find((x) => x.side === acSel?.side && x.shot.id === acSel.id) ?? acShots[acShots.findIndex((x) => x.side === "a" && x.shot.aim === "capo")] ?? acShots[0];
  const witnessList = useMemo(() => (acShot ? witnesses(plaza, env, acShot.shot.frame) : []), [plaza, env, acShot]);
  const acMap = useMemo(
    () => (showMap && acShot ? acousticMap(acShot.shot, plaza, env, (s, y) => terrainZ(s, y, plaza.overpassS)) : null),
    [showMap, acShot, plaza, env],
  );
  // ------------------------------------------------------------- visita guidata
  /** quello che la visita cambia, da rimettere a posto all'uscita */
  const before = useRef<(() => void) | null>(null);
  const playStop = useCallback((i: number) => {
    const s = TOUR[i]!;
    const still = s.from === s.to || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    stopAt.current = still ? null : s.to;
    setSpeed(s.speed);
    setFrame(still ? s.to : s.from);
    setPlaying(!still);
  }, []);
  const goTour = useCallback(
    (i: number) => {
      const s = TOUR[i]!;
      setTour(i);
      setShow(s.show);
      setXray(s.xray ?? false);
      playStop(i);
    },
    [playStop],
  );
  const startTour = () => {
    const old = { env, thesisA, thesisB, terminal, frame, speed, show, show2004, showCrown, showLabels, hourCST, xray, fragViz, gapLine, tab };
    before.current = () => {
      setEnv(old.env);
      setThesisA(old.thesisA);
      setThesisB(old.thesisB);
      setTerminal(old.terminal);
      setFrame(old.frame);
      setSpeed(old.speed);
      setShow(old.show);
      setShow2004(old.show2004);
      setShowCrown(old.showCrown);
      setShowLabels(old.showLabels);
      setHourCST(old.hourCST);
      setXray(old.xray);
      setFragViz(old.fragViz);
      setGapLine(old.gapLine);
      setTab(old.tab);
    };
    setEnv(DEFAULT_ENV);
    setThesisA(PRESET_COMMISSION);
    setThesisB(PRESET_FENCE);
    setTerminal(TERMINAL_DEFAULTS);
    setShow2004(false);
    setShowCrown(false);
    setShowLabels(true);
    setHourCST(12.5);
    setFragViz([]);
    setGapLine(null);
    setTab("valutazione");
    goTour(0);
  };
  const endTour = () => {
    stopAt.current = null;
    setPlaying(false);
    setTour(null);
    before.current?.();
    before.current = null;
  };
  const tabs = useRef<HTMLElement>(null);
  const urlTour = useRef(URLP.get("visita") === "1");
  const start = useRef(startTour);
  start.current = startTour;
  const onSceneReady = useCallback(() => {
    if (!urlTour.current) return;
    urlTour.current = false;
    start.current();
  }, []);

  // La valutazione rifà centinaia di voli: si calcola dopo il primo disegno, così la pagina compare subito.
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setPainted(true), 60);
    return () => window.clearTimeout(t);
  }, []);
  const showWitnesses = tab === "testimoni";
  const measured = useMemo(() => (measuring && tour === null ? measure(measuring, { env: envBodies, plaza, frame }) : null), [measuring, tour, envBodies, plaza, frame]);
  const sceneState: Omit<SceneState, "measure"> = useMemo(
    () => ({ env: envBodies, plaza, a: resultA, b: resultB, a2004, b2004, frame, show, show2004, showCrown, showLabels, hourCST, bodiesA, bodiesB, xray, witnesses: showWitnesses ? witnessList : [], selectedWitness, acoustic: tab === "postazioni" ? exploreMap : acMap, terminal, fragments: fragViz, gapLine, spread: tab === "balistica" ? spread : null }),
    [envBodies, plaza, resultA, resultB, a2004, b2004, frame, show, show2004, showCrown, showLabels, hourCST, bodiesA, bodiesB, xray, showWitnesses, witnessList, selectedWitness, acMap, terminal, fragViz, tab, exploreMap, gapLine, spread],
  );
  const iframe = Math.round(frame);
  const shotMarks = useMemo(() => {
    const [a, b] = [new Set(thesisA.shots.map((x) => x.frame)), new Set(thesisB.shots.map((x) => x.frame))];
    return [...new Set([...a, ...b])].sort((x, y) => x - y).map((f) => ({ frame: f, side: a.has(f) && b.has(f) ? ("ab" as const) : a.has(f) ? ("a" as const) : ("b" as const) }));
  }, [thesisA.shots, thesisB.shots]);
  useEffect(() => {
    if (URLP.get("retta") !== "1") return;
    const shot = resultA.shots.find((x) => x.aim === "capo");
    if (shot) setGapLine({ frame: shot.frame, pts: backProject(shot, env, terminal).line });
  }, [resultA, env, terminal]);
  useEffect(() => {
    if (URLP.get("frammenti") !== "1") return;
    const out: { side: "a" | "b"; frame: number; run: FragmentRun }[] = [];
    for (const [side, r] of [["a", resultA], ["b", resultB]] as const)
      for (const shot of r.shots) {
        const f = fragmentStats(shot, env, terminal, 1);
        if (f.representative) out.push({ side, frame: shot.frame, run: f.representative });
      }
    setFragViz(out);
  }, [resultA, resultB, env, terminal]);

  // ------------------------------------------------------- link e rapporto
  // segni che si ottengono da un calcolo: si rifanno una volta sola, con le tesi del link
  const drawn = useRef(false);
  useEffect(() => {
    if (!SHARED || drawn.current) return;
    drawn.current = true;
    if (SHARED.marks.length && !sameMarks(SHARED.marks, resultMarks([resultA, resultB], [bodiesA, bodiesB]))) setOpened("cambiato");
    const { fragments, gapFrame } = SHARED.page;
    const runs = ([["a", resultA], ["b", resultB]] as const)
      .filter(([sd]) => fragments.includes(sd))
      .flatMap(([sd, r]) =>
        r.shots.flatMap((shot) => {
          const run = fragmentStats(shot, env, terminal, 80).representative;
          return run ? [{ side: sd, frame: shot.frame, run }] : [];
        }),
      );
    if (runs.length) setFragViz(runs);
    const head = gapFrame === null ? undefined : [...resultA.shots, ...resultB.shots].find((x) => x.aim === "capo" && x.frame === gapFrame);
    if (head) setGapLine({ frame: head.frame, pts: backProject(head, env, terminal).line });
  }, [resultA, resultB, bodiesA, bodiesB, env, terminal]);

  const getLink = () => {
    const page: SavedPage = {
      show, side, shotId, tab, speed, hourCST, xray,
      labels: showLabels,
      motor2004: show2004,
      crown: showCrown,
      soundMap: showMap,
      sound: acSel,
      witness: selectedWitness,
      fragments: (["a", "b"] as const).filter((sd) => fragViz.some((x) => x.side === sd)),
      gapFrame: gapLine?.frame ?? null,
    };
    const code = encodeShare({ thesisA, thesisB, env, terminal, frame, page, view: scene3d.current?.view() ?? null, measure: measuring, marks: resultMarks([resultA, resultB], [bodiesA, bodiesB]) });
    return shareUrl(window.location.href, code);
  };
  const makeReport = async () => {
    const [{ buildReport }, shot] = await Promise.all([import("@/forense/report"), scene3d.current?.picture() ?? null]);
    const date = new Date();
    const data = buildReport({
      a: { thesis: thesisA, result: resultA, bodies: bodiesA },
      b: { thesis: thesisB, result: resultB, bodies: bodiesB },
      env, terminal, plaza, frame, date,
      measure: measuring && measured ? { points: measuring, result: measured } : null,
      link: getLink(),
      site: window.location.origin + window.location.pathname,
      version: __VERSION__,
      picture: shot && { ...(await toJpeg(shot.png)), caption: shot.caption },
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
    a.download = `${REPORT_FILE}-${date.toLocaleDateString("sv-SE")}.pdf`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  /** La stessa pagina nell'altra lingua: con un link aperto si porta dietro il link, durante la visita si riparte dalla visita. */
  const changeLanguage = () => {
    if (tour !== null) return window.location.assign(`${OTHER_LANG.url}?visita=1`);
    const link = getLink();
    if (guest) return window.location.assign(shareUrl(OTHER_LANG.url, shareCode(new URL(link).hash)!));
    saveSwitch(shareCode(new URL(link).hash)!);
    window.location.assign(OTHER_LANG.url);
  };
  const dropLink = () => {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setOpened(null);
  };
  /** Chiude la ricostruzione del link e rimette quella salvata in questo browser. */
  const backToMine = () => {
    setPlaying(false);
    setEnv(DEFAULT_ENV);
    setThesisA(PRESET_COMMISSION);
    setThesisB(PRESET_FENCE);
    setFrame(313);
    loadSaved();
    setTerminal(TERMINAL_DEFAULTS);
    setShow("entrambi");
    setSide("a");
    setShow2004(true);
    setShowCrown(false);
    setShowLabels(true);
    setShowMap(false);
    setHourCST(12.5);
    setXray(false);
    setFragViz([]);
    setGapLine(null);
    setMeasuring(null);
    setAcSel(null);
    setSelectedWitness(null);
    scene3d.current?.apply(null);
    dropLink();
  };

  const active = side === "a" ? thesisA : thesisB;
  const setActive = side === "a" ? setThesisA : setThesisB;
  const mph = plaza.carSpeedFps / 1.466666;
  const seg = segmentAt(frame);
  const segMph = (seg.feetPerFrame * env.fps) / 1.466666;
  const tRel = (frame - 313) / env.fps;
  const bodyAvg = (plaza.predictedDeg210 + PUBLISHED.deg225) / 2 - ANCHORS.gradeDeg;

  // Funzioni stabili: i pannelli sono memorizzati e in riproduzione non si ridisegnano.
  const patchEnv = useCallback((partial: Partial<Environment>) => setEnv((prev) => ({ ...prev, ...partial })), []);
  const showFragments = useCallback(
    (sideX: "a" | "b", runs: { frame: number; run: FragmentRun }[]) => setFragViz((prev) => [...prev.filter((x) => x.side !== sideX), ...runs.map((r) => ({ side: sideX, ...r }))]),
    [],
  );
  const applyPosition = useCallback((sideX: "a" | "b", id: string, pos: { s: number; y: number; z: number }) => {
    const set = sideX === "a" ? setThesisA : setThesisB;
    set((prev) => ({ ...prev, shots: prev.shots.map((x) => (x.id === id ? { ...x, shooter: "libero", libero: { s: Math.round(pos.s * 10) / 10, y: Math.round(pos.y * 10) / 10, z: Math.round(pos.z * 10) / 10 } } : x)) }));
  }, []);
  const theses = useMemo(
    () => [
      { side: "a" as const, thesis: thesisA },
      { side: "b" as const, thesis: thesisB },
    ],
    [thesisA, thesisB],
  );
  const acRef = useMemo(() => (acShot ? { side: acShot.side, id: acShot.shot.id } : null), [acShot]);

  /** l'arma C2766 è quella predefinita e non si scrive: così una tesi rimessa com'era torna uguale alla predefinita */
  const setWeapon = useCallback(
    (id: string, weapon: WeaponId) => {
      const set = side === "a" ? setThesisA : setThesisB;
      set((prev) => ({ ...prev, shots: prev.shots.map(({ weapon: old, ...x }) => (x.id !== id ? { ...x, ...(old ? { weapon: old } : {}) } : weapon === "carcano" ? x : { ...x, weapon })) }));
    },
    [side],
  );
  const pickShot = useCallback((sideX: "a" | "b", id: string) => {
    setSide(sideX);
    setShotId(id);
  }, []);

  const showFrame = useCallback((f: number) => {
    setPlaying(false);
    setFrame(f);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const patchShot = (id: string, partial: Partial<ShotInput>) => {
    setActive((prev) => ({
      ...prev,
      shots: prev.shots.map((shot) => (shot.id === id ? { ...shot, ...partial } : shot)),
    }));
  };

  const loadPreset = (preset: Thesis) => {
    setActive(structuredClone(preset));
    setShotId(preset.shots[0]?.id ?? shotId);
    setPlacing(false);
  };

  const report = () => {
    const block = (name: string, thesis: Thesis, outside: number) =>
      `${name}: ${thesis.name}. Vincoli netti fuori fascia: ${outside}.`;
    const text = [
      "Elm Forense — rapporto di chiusura",
      block("Tesi A", thesisA, resultA.outside),
      block("Tesi B", thesisB, resultB.outside),
      `Pendenza del modello ${n(ANCHORS.gradeDeg, 2)}° (Commissione ${formatDeg(PUBLISHED.gradeDeg)}).`,
      `Z161: modello ${n(plaza.predictedSlant161, 1)} ft e ${formatDeg(plaza.predictedDeg161)}, rilievo ${n(PUBLISHED.slant161, 1)} ft e ${formatDeg(PUBLISHED.deg161)}.`,
      `Z207: modello ${n(plaza.predictedSlant207, 1)} ft, rilievo ${n(PUBLISHED.slant207, 1)} ft.`,
      `Sottopasso: da Z161 ${n(PUBLISHED.station161 + PUBLISHED.over161, 1)} ft da C, da Z313 ${n(PUBLISHED.s313 + PUBLISHED.over313, 1)} ft.`,
      `Z210: modello ${formatDeg(plaza.predictedDeg210)}, rilievo ${formatDeg(PUBLISHED.deg210)}.`,
      `Angolo sul busto, media 210–225 meno la pendenza: ${formatDeg(bodyAvg)} (Commissione ${formatDeg(PUBLISHED.bodyDeg)}).`,
      "I corpi sono volumi semplici: entrate, uscite, velocità ed energia, non ferite.",
    ].join("\n");
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <main className="text-ink mx-auto flex w-full flex-col gap-4 px-3 py-3 sm:px-6">
      <header className="flex items-end justify-between gap-x-8">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4">
          <h1 className="font-serif text-3xl font-medium tracking-tight">Elm Forense 3D</h1>
          <p className="text-mute text-sm text-pretty">Dealey Plaza, 22 novembre 1963. Due tesi, gli stessi vincoli: il banco misura, non dichiara un colpevole.</p>
        </div>
        <div className="flex shrink-0 items-baseline gap-x-6">
          <p className="text-mute text-sm whitespace-nowrap tabular-nums max-lg:hidden">
            <span className="text-ink font-serif text-2xl">Z{iframe}</span> · {tRel >= 0 ? "+" : "−"}
            {n(Math.abs(tRel), 2)} s · {formatFt(station(frame))} · {n(segMph, 1)} mph{seg.extrapolated ? " (estrapolata)" : ""}
          </p>
          <a
            className="text-sm underline max-sm:self-start max-sm:py-2"
            href={OTHER_LANG.url}
            hrefLang={OTHER_LANG.code}
            lang={OTHER_LANG.code}
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey || e.shiftKey) return;
              e.preventDefault();
              changeLanguage();
            }}
          >
            {OTHER_LANG.name}
          </a>
        </div>
      </header>

      {opened && tour === null && <LinkNotice opened={opened} onKeep={dropLink} onBack={backToMine} />}

      <div className={opened && tour === null ? "con-avviso" : undefined}>
        <Viewport
          onJump={(f) => {
            setPlaying(false);
            setFrame(f);
          }}
          state={sceneState}
          playing={playing}
          speed={speed}
          initialMode={URL_CAM}
          initialView={SHARED?.view}
          api={scene3d}
          tour={tour === null ? null : TOUR[tour]!}
          onTour={() => (tour === null ? startTour() : endTour())}
          onReady={onSceneReady}
          measure={measuring}
          measured={measured}
          onMeasure={setMeasuring}
          tourStrip={(leaveFull) =>
            tour !== null && (
              <TourStrip
                index={tour}
                onGo={goTour}
                onReplay={() => playStop(tour)}
                onClose={endTour}
                onRating={() => {
                  endTour();
                  leaveFull();
                  window.setTimeout(() => tabs.current?.scrollIntoView({ behavior: "smooth" }), 60);
                }}
              />
            )
          }
          timeline={
            <Timeline
              frame={frame}
              fps={env.fps}
              playing={playing}
              onPlay={() => {
                stopAt.current = null;
                if (!playing && frame >= EVENT_FRAMES.end) setFrame(EVENT_FRAMES.start);
                setPlaying((p) => !p);
              }}
              speed={speed}
              speeds={SPEEDS}
              onSpeed={setSpeed}
              onSeek={(f) => {
                setPlaying(false);
                setFrame(f);
              }}
              marks={EVENT_MARKS}
              shots={shotMarks}
            />
          }
          thesisOptions={
            <Group title="Tesi e colpo">
              <div className="flex" role="group" aria-label="Tesi mostrate">
                {(
                  [
                    ["entrambi", "A e B"],
                    ["a", "Solo A"],
                    ["b", "Solo B"],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={show === id} className={`-ml-px min-h-10 flex-1 border first:ml-0 ${show === id ? "border-ink bg-ink text-paper" : "border-rule"}`} onClick={() => setShow(id)}>
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-mute">Nella scena: A in ottone, B a tratteggio chiaro.</p>
              <label className="flex flex-col gap-1">
                <span className="text-mute">Colpo attivo</span>
                <select
                  className="border-rule bg-paper min-h-10 w-full border px-2"
                  value={`${side}:${shotId}`}
                  onChange={(e) => {
                    const [sd, id] = e.target.value.split(":") as ["a" | "b", string];
                    setSide(sd);
                    setShotId(id);
                  }}
                >
                  {(
                    [
                      ["a", thesisA],
                      ["b", thesisB],
                    ] as const
                  ).flatMap(([sd, t]) =>
                    t.shots.map((x) => (
                      <option key={`${sd}:${x.id}`} value={`${sd}:${x.id}`}>
                        {sd.toUpperCase()} · {t.name} · Z{x.frame} · {x.shooter === "libero" ? `libera (${n(x.libero.s, 0)}, ${n(x.libero.y, 0)}, ${n(x.libero.z, 0)})` : SHOOTERS.find((q) => q.id === x.shooter)!.label}
                      </option>
                    )),
                  )}
                </select>
              </label>
            </Group>
          }
          sceneOptions={
            <Group title="Cosa mostrare">
              <Toggle label="Etichette" on={showLabels} set={setShowLabels} />
              <Toggle label="Corpi trasparenti (percorsi interni)" on={xray} set={setXray} />
              <Toggle label="Traiettorie col motore 2004 (ossido)" on={show2004} set={setShow2004} />
              <Toggle label="Sfera di calcolo della chioma" on={showCrown} set={setShowCrown} />
              <Slider label={`Ora del sole: ${Math.floor(hourCST)}:${String(Math.floor((hourCST % 1) * 60 + 0.01)).padStart(2, "0")} CST`} value={hourCST} min={7} max={17.5} step={0.05} set={setHourCST} />
              {hourCST !== 12.5 && (
                <button type="button" className="text-mute min-h-8 self-start underline" onClick={() => setHourCST(12.5)}>
                  Torna alle 12:30
                </button>
              )}
            </Group>
          }
          activeShot={(() => {
            const t = side === "a" ? thesisA : thesisB;
            const sh = t.shots.find((x) => x.id === shotId) ?? t.shots[0];
            return sh ? `tesi ${side.toUpperCase()} · Z${sh.frame}` : undefined;
          })()}
          onPlace={(pos) => {
            const t = side === "a" ? thesisA : thesisB;
            const sh = t.shots.find((x) => x.id === shotId) ?? t.shots[0];
            if (!sh) return;
            patchShot(sh.id, { shooter: "libero", libero: { s: Math.round(pos.s * 10) / 10, y: Math.round(pos.y * 10) / 10, z: Math.round(pos.z * 10) / 10 } });
          }}
        />
      </div>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <ShareBar disabled={tour !== null} getLink={getLink} makeReport={makeReport} />

      <nav ref={tabs} className="border-rule flex gap-1 overflow-x-auto overflow-y-hidden border-b">
        {(
          [
            ["valutazione", "Valutazione e confronto"],
            ["balistica", "Balistica"],
            ["testimoni", "Testimoni e acustica"],
            ["postazioni", "Esplora le postazioni"],
            ["banco", "Banco: tesi, ambiente, rilievo"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`-mb-px min-h-11 shrink-0 border px-4 text-sm ${tab === id ? "border-rule border-b-paper bg-paper font-medium" : "text-mute border-transparent"}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "valutazione" && !painted && <p className="text-mute text-sm">Calcolo la valutazione…</p>}
      {tab === "valutazione" && painted && (
        <RatingTab env={env} plaza={plaza} thesisA={thesisA} thesisB={thesisB} resultA={resultA} resultB={resultB} bodiesA={bodiesA} bodiesB={bodiesB} terminal={terminal}
          setTerminal={setTerminal}
          onLine={setGapLine}
          setEnv={patchEnv}
          onFragments={showFragments}
        />
      )}

      {tab === "balistica" && (
        <BallisticsTab
          env={env}
          envBodies={envBodies}
          plaza={plaza}
          thesisA={thesisA}
          thesisB={thesisB}
          side={side}
          shotId={shotId}
          terminal={terminal}
          onPick={pickShot}
          onWeapon={setWeapon}
          onFrame={showFrame}
          setEnv={patchEnv}
          onSpread={setSpread}
        />
      )}

      {tab === "testimoni" && (
        <WitnessTab
          env={env}
          plaza={plaza}
          shots={acShots}
          sel={acRef}
          setSel={setAcSel}
          witnessList={witnessList}
          selectedWitness={selectedWitness}
          setSelectedWitness={setSelectedWitness}
          showMap={showMap}
          setShowMap={setShowMap}
          map={acMap}
        />
      )}

      {tab === "postazioni" && (
        <ExploreTab
          env={env}
          tp={terminal}
          theses={theses}
          onResult={setExploreMap}
          onApply={applyPosition}
        />
      )}

      {tab === "banco" && (
        <>
      <section className="stage">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`min-h-11 border px-3 text-sm ${placing ? "border-brass text-brass" : "border-rule bg-sheet"}`}
            onClick={() => setPlacing((value) => !value)}
          >
            {placing ? "Clicca la pianta per la postazione" : "Posa un punto libero"}
          </button>
        </div>
        <div className="stage-plots">
          <figure className="border-rule bg-sheet min-w-0 border">
            <SurveyMap
              env={env}
              plaza={plaza}
              frame={iframe}
              a={resultA}
              b={resultB}
              show={show}
              placing={placing}
              onPlace={(s, y) => {
                const thesis = side === "a" ? thesisA : thesisB;
                const current = thesis.shots.find((shot) => shot.id === shotId) ?? thesis.shots[0];
                if (!current) return;
                patchShot(current.id, {
                  shooter: "libero",
                  libero: { s: Math.round(s * 10) / 10, y: Math.round(y * 10) / 10, z: current.libero.z },
                });
                setShotId(current.id);
              }}
            />
            <figcaption className="text-mute px-3 py-2 text-sm">
              Pianta. Nord verso il knoll. Ottone = tesi A, tratteggio = tesi B. Il pallino ossido è il capo. Il
              contorno ottone a est è il Dal-Tex (OpenStreetMap), con la postazione schematica. «Main» è un orecchio schematico, non Tague.
            </figcaption>
          </figure>
          <figure className="border-rule bg-sheet min-w-0 border">
            <SurveySection env={env} plaza={plaza} frame={iframe} a={resultA} b={resultB} show={show} />
            <figcaption className="text-mute px-3 py-2 text-sm">
              Sezione sulla carreggiata. La quota è vera; la scala verticale è dichiarata sopra il disegno.
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="border-rule bg-sheet border p-4">
        <h2 className="font-serif text-2xl">Chiusura sul rilievo</h2>
        <p className="text-mute mt-1 text-sm text-pretty">
          Z225 e Z313 fissano la pendenza e la volata. Z161, Z207 e Z210 non entrano nella taratura. Le stazioni
          94,7 / 138,9 / 153,8 / 230,8 ft sono i quattro punti letti da Shaneyfelt: fra un punto e l'altro la
          velocità è costante, fuori da Z161–Z313 è estrapolata.
        </p>
        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <Row
            k="Pendenza"
            v={`${n(ANCHORS.gradeDeg, 2)}°`}
            note={`Commissione ${formatDeg(PUBLISHED.gradeDeg)}`}
            kind={Math.abs(ANCHORS.gradeDeg - PUBLISHED.gradeDeg) < 0.15 ? "ok" : "mid"}
          />
          <Row
            k="Gittata Z207"
            v={formatFt(plaza.predictedSlant207)}
            note={`rilievo ${formatFt(PUBLISHED.slant207)}, scarto ${n(plaza.predictedSlant207 - PUBLISHED.slant207, 1)} ft`}
            kind={Math.abs(plaza.predictedSlant207 - PUBLISHED.slant207) < 3 ? "ok" : "bad"}
          />
          <Row
            k="Declinazione Z210"
            v={formatDeg(plaza.predictedDeg210)}
            note={`rilievo ${formatDeg(PUBLISHED.deg210)}`}
            kind={Math.abs(plaza.predictedDeg210 - PUBLISHED.deg210) < 0.4 ? "ok" : "mid"}
          />
          <Row
            k="Angolo sul busto, media"
            v={formatDeg(bodyAvg)}
            note={`Commissione ${formatDeg(PUBLISHED.bodyDeg)}, è θ − γ non l'obliquità 3D`}
            kind={Math.abs(bodyAvg - PUBLISHED.bodyDeg) < 0.4 ? "ok" : "mid"}
          />
          <Row
            k="Aria ferma a 180 ft"
            v={`${n(plaza.v180Still, 0)} ft/s`}
            note={`ancora FBI ${PUBLISHED.v180} ft/s da ${PUBLISHED.v0}`}
            kind={Math.abs(plaza.v180Still - PUBLISHED.v180) < 15 ? "ok" : "mid"}
          />
          <Row
            k="Gittata Z161"
            v={formatFt(plaza.predictedSlant161)}
            note={`rilievo ${formatFt(PUBLISHED.slant161)}, scarto ${n(plaza.predictedSlant161 - PUBLISHED.slant161, 1)} ft. Non entra nella taratura.`}
            kind={Math.abs(plaza.predictedSlant161 - PUBLISHED.slant161) < 4 ? "ok" : "bad"}
          />
          <Row
            k="Declinazione Z161"
            v={formatDeg(plaza.predictedDeg161)}
            note={`rilievo ${formatDeg(PUBLISHED.deg161)}`}
            kind={Math.abs(plaza.predictedDeg161 - PUBLISHED.deg161) < 0.6 ? "ok" : "mid"}
          />
          <Row
            k="Sottopasso, due misure"
            v={`${n(PUBLISHED.station161 + PUBLISHED.over161, 1)} / ${n(PUBLISHED.s313 + PUBLISHED.over313, 1)} ft`}
            note="Distanza da C ottenuta sommando stazione e distanza al sottopasso. Non coincidono: il sottopasso non è un punto solo."
            kind={Math.abs(PUBLISHED.station161 + PUBLISHED.over161 - (PUBLISHED.s313 + PUBLISHED.over313)) < 2 ? "ok" : "mid"}
          />
          <Row
            k="Media Z161–Z313"
            v={`${n(mph, 1)} mph`}
            note={`${n(plaza.carSpeedFps, 2)} ft/s a ${n(env.fps, 1)} fps sui 136,1 ft. Non è una velocità costante.`}
            kind="ok"
          />
          <Row
            k="Cinepresa, capo a Z313"
            v={formatFt(plaza.camera.distToHead)}
            note={`vincolo laser ${PUBLISHED.cameraFt} ft`}
            kind={Math.abs(plaza.camera.distToHead - PUBLISHED.cameraFt) < 1 ? "ok" : "mid"}
          />
          <Row
            k="Staccionata (HSCA), capo a Z313"
            v={formatFt(plaza.fence.distToHead)}
            note={`punto acustico dell'HSCA, 8 ft a ovest dell'angolo della staccionata OSM; HSCA ~30,5 m (${n(30.5 / 0.3048, 0)} ft)`}
            kind={Math.abs(plaza.fence.distToHead - 30.5 / 0.3048) < 8 ? "ok" : "mid"}
          />
          <Row
            k="Raggio staccionata–cinepresa"
            v={formatFt(plaza.fence.rayOffset)}
            note={`vincolo di Elm Forense ${PUBLISHED.fenceOffsetFt} ft (non ritrovato in una fonte); ora solo confronto`}
            kind={Math.abs(plaza.fence.rayOffset - PUBLISHED.fenceOffsetFt) < 2 ? "ok" : "mid"}
          />
        </dl>
        <p className="text-mute mt-3 text-sm text-pretty">
          Chioma sferica adattata sui frame 166–208 chiusi e dal 211 aperti. Il varco documentato a Z186 non
          sta in una sfera: il margine lì è {n(plaza.crown.margin186, 1)} ft
          {plaza.crown.margin186 > 0 ? " dentro la chioma" : " di aria"}. Volata calibrata a{" "}
          {formatFt(plaza.muzzle.s)} lungo Elm, {formatFt(plaza.muzzle.y)} a nord, quota {formatFt(plaza.muzzle.z)}.
        </p>
      </section>

      <section className="bench">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex gap-2">
            {(["a", "b"] as const).map((id) => (
              <button
                key={id}
                type="button"
                className={`min-h-11 flex-1 border px-3 text-sm ${side === id ? "border-ink bg-ink text-paper" : "border-rule bg-sheet"}`}
                onClick={() => setSide(id)}
              >
                Tesi {id.toUpperCase()}
                <span className={`ml-2 tabular-nums ${side === id ? "text-paper" : "text-mute"}`}>
                  {id === "a" ? resultA.outside : resultB.outside} fuori
                </span>
              </button>
            ))}
          </div>
          <div className="border-rule bg-sheet border p-4">
            <h2 className="font-serif text-2xl">{active.name}</h2>
            <p className="text-mute mt-1 text-sm text-pretty">{active.note}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="border-rule min-h-11 border px-3 text-sm" onClick={() => loadPreset(PRESET_COMMISSION)}>
                Commissione
              </button>
              <button type="button" className="border-rule min-h-11 border px-3 text-sm" onClick={() => loadPreset(PRESET_COMMISSION_LATE)}>
                Commissione, mancato a Z257
              </button>
              <button type="button" className="border-rule min-h-11 border px-3 text-sm" onClick={() => loadPreset(PRESET_FOLIAGE)}>
                Chioma
              </button>
              <button type="button" className="border-rule min-h-11 border px-3 text-sm" onClick={() => loadPreset(PRESET_FENCE)}>
                Staccionata
              </button>
              <button type="button" className="border-rule min-h-11 border px-3 text-sm" onClick={() => loadPreset(PRESET_DALTEX)}>
                Dal-Tex
              </button>
            </div>
            <ul className="mt-4 flex flex-col gap-3">
              {active.shots.map((shot) => {
                const found = (side === "a" ? resultA : resultB).shots.find((item) => item.id === shot.id);
                return (
                  <li key={shot.id} className={`border p-3 ${shot.id === shotId ? "border-brass" : "border-rule"}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="text-sm underline" onClick={() => setShotId(shot.id)}>
                        Seleziona
                      </button>
                      <button
                        type="button"
                        className="text-sm underline"
                        onClick={() => { setPlaying(false); setFrame(shot.frame - 2.5); }}
                      >
                        Vai al frame
                      </button>
                      <button
                        type="button"
                        className="text-mute ml-auto text-sm"
                        disabled={active.shots.length < 2}
                        onClick={() =>
                          setActive((prev) => ({ ...prev, shots: prev.shots.filter((item) => item.id !== shot.id) }))
                        }
                      >
                        Togli
                      </button>
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <Field
                        label="Frame di arrivo"
                        unit="Z"
                        value={shot.frame}
                        step={1}
                        min={133}
                        max={430}
                        onChange={(value) => patchShot(shot.id, { frame: Math.round(value) })}
                      />
                      <label className="flex flex-col gap-1 text-sm">
                        <span className="text-mute">Postazione</span>
                        <select
                          className="border-rule bg-sheet min-h-11 border px-2"
                          value={shot.shooter}
                          onChange={(event) => patchShot(shot.id, { shooter: event.target.value as ShooterKind })}
                        >
                          {SHOOTERS.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-sm">
                        <span className="text-mute">Bersaglio geometrico</span>
                        <select
                          className="border-rule bg-sheet min-h-11 border px-2"
                          value={shot.aim}
                          onChange={(event) => patchShot(shot.id, { aim: event.target.value as AimKind })}
                        >
                          {AIMS.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-sm">
                        <span className="text-mute">Arma</span>
                        <select
                          className="border-rule bg-sheet min-h-11 border px-2"
                          value={shot.weapon ?? "carcano"}
                          onChange={(event) => setWeapon(shot.id, event.target.value as WeaponId)}
                        >
                          {WEAPONS.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {shot.shooter === "libero" && (
                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                        <Field label="s" unit="ft" value={shot.libero.s} step={1} onChange={(s) => patchShot(shot.id, { libero: { ...shot.libero, s } })} />
                        <Field label="y nord" unit="ft" value={shot.libero.y} step={1} onChange={(y) => patchShot(shot.id, { libero: { ...shot.libero, y } })} />
                        <Field label="quota" unit="ft" value={shot.libero.z} step={0.5} onChange={(z) => patchShot(shot.id, { libero: { ...shot.libero, z } })} />
                      </div>
                    )}
                    {found && (
                      <p className="text-mute mt-2 text-sm tabular-nums">
                        {found.occlusion === "ostruita"
                          ? "Linea di mira ostruita"
                          : found.occlusion === "bordo"
                            ? "Linea di mira sul bordo della chioma"
                            : "Linea di mira libera"}
                        {found.throughBuilding ? " · attraversa il deposito" : ""}
                        {found.shooter !== "finestra" ? " · chioma tarata sulla finestra" : ""}
                        {" · "}
                        volo {n(found.tof, 3)} s · {n(found.impactSpeed, 0)} ft/s · {n(found.energyFtLb, 0)} ft·lb
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="border-rule mt-3 min-h-11 border px-3 text-sm"
              disabled={active.shots.length >= 4}
              onClick={() => {
                const shot = emptyShot(frame);
                setActive((prev) => ({ ...prev, shots: [...prev.shots, shot] }));
                setShotId(shot.id);
              }}
            >
              Aggiungi un colpo
            </button>
          </div>

          <details className="border-rule bg-sheet border p-4">
            <summary className="min-h-11 cursor-pointer font-medium">Ambiente, arma, seduta</summary>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {ENV_FIELDS.map((f) => (
                <Fragment key={f.key}>
                  <Field label={f.label} unit={f.unit} value={env[f.key] ?? f.def ?? 0} step={f.step} min={f.min} max={f.max} onChange={(v) => patchEnv({ [f.key]: v })} />
                  {f.key === "connallyDn" && (
                    <div className="col-span-full flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-mute">Posizione del Governatore:</span>
                      {GOVERNOR_POSTURES.map((p) => (
                        <button key={p.id} type="button" className="border-rule min-h-9 border px-2.5" onClick={() => patchEnv(p.env)}>
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}
                </Fragment>
              ))}
            </div>
            <button type="button" className="border-rule mt-3 min-h-11 border px-3 text-sm" onClick={() => setEnv(DEFAULT_ENV)}>
              Ripristina l'ambiente
            </button>
            <p className="text-mute mt-3 text-sm text-pretty">
              Alle 12 a Love Field: 63 °F, vento da ovest-sud-ovest a 15 mph. All'una: 67 °F, da ovest-nord-ovest
              a 20 mph. 65 °F e 16 mph da 250° sono un'interpolazione, non una misura in piazza. La soglia di 2,3 s
              è il minimo dichiarato dalla Commissione per due colpi mirati, non un tempo meccanico dell'otturatore.
              La posizione nei sedili segue le misure di Kelley e dell'HSCA dove ci sono, il resto è uno schema. Il
              Dal-Tex è l'edificio vero (OpenStreetMap); la finestra di sparo è uno schema. L'orecchio «Main» sta a sud
              di Elm, verso il sottopasso: Tague era fra Main e Commerce, e questa coordinata non è la sua.
            </p>
          </details>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <ResultCard title="Tesi A" thesis={thesisA} outside={resultA.outside} result={resultA} tolerance={env.toleranceIn} />
          <ResultCard title="Tesi B" thesis={thesisB} outside={resultB.outside} result={resultB} tolerance={env.toleranceIn} />
          <button type="button" className="border-ink bg-ink text-paper min-h-11 border px-3 text-sm" onClick={report}>
            {copied ? "Rapporto copiato" : "Copia il rapporto"}
          </button>
        </div>
      </section>

        </>
      )}

      <footer className="text-mute border-t border-rule pt-4 text-sm text-pretty">
        <p>
          Fonti usate come vincoli, non come verdetto: deposizione Shaneyfelt e rilievi FBI del 23–24 maggio 1964
          (gittate 265,3 ft e 15°21′ a Z313, 190,8 ft e 20°11′ a Z225, 174,9 ft a Z207, 21°34′ a Z210, 136,1 ft fra
          Z161 e Z313, 18,3 fps); velocità 2160 → 1904 ft/s a 180 ft sulla stessa arma; pendenza 3°09′ e angolo sul
          busto 17°43′30″ come aritmetica della Commissione; stazioni 94,7 / 138,9 / 153,8 / 230,8 ft e gittata 137,4 ft
          con 26°58′ a Z161 dalla stessa deposizione; 71 ft e 98 ft dalle scansioni laser Grissim/Haag 2013. Il cordolo
          su Elm non è il marciapiede di Main dove fu scheggiato il cordolo presso James Tague. Dal-Tex e l'orecchio
          su Main sono schemi, spostabili, non rilievi. Non è una mappa catastale e non usa il filmato Zapruder.
        </p>
      </footer>
      </div>
    </main>
  );
}

function Row({
  k,
  v,
  note,
  kind,
}: {
  k: string;
  v: string;
  note: string;
  kind: "ok" | "bad" | "mid";
}) {
  return (
    <div className="border-rule border-t pt-2">
      <dt className="text-mute text-sm">{k}</dt>
      <dd className={`font-serif text-2xl tabular-nums ${statusClass(kind)}`}>{v}</dd>
      <dd className="text-mute text-sm">{note}</dd>
    </div>
  );
}

function ResultCard({
  title,
  thesis,
  outside,
  result,
  tolerance,
}: {
  title: string;
  thesis: Thesis;
  outside: number;
  result: ReturnType<typeof evaluateThesis>;
  tolerance: number;
}) {
  return (
    <article className="border-rule bg-sheet border p-4">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl">{title}</h2>
        <p className={`tabular-nums ${outside > 0 ? "text-oxide" : "text-ink"}`}>
          {outside === 0 ? "Nessun vincolo netto fuori fascia" : `${outside} fuori fascia`}
        </p>
      </header>
      <p className="text-mute mt-1 text-sm">{thesis.name}</p>
      <ul className="mt-3 flex flex-col gap-3">
        {result.shots.map((shot) => (
          <li key={shot.id} className="border-rule border-t pt-3">
            <p className="font-medium">
              Z{shot.frame} · {shot.shooterLabel} · {shot.aimLabel}
              {shot.extrapolated ? " · fuori da Z161–Z313" : ""}
              {shot.weapon !== "carcano" ? ` · ${weaponOf(shot.weapon).name}` : ""}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm tabular-nums">
              <Pair k="Gittata" v={formatFt(shot.slantFt)} />
              <Pair k="Declinazione" v={formatDeg(shot.declinationDeg)} />
              <Pair k="θ − γ" v={formatDeg(shot.commissionAngleDeg)} />
              <Pair k="Angolo sull'asse" v={formatDeg(shot.angleToStreetDeg)} />
              <Pair k="Tempo di volo" v={`${n(shot.tof, 3)} s`} />
              <Pair k="Velocità all'arrivo" v={`${n(shot.impactSpeed, 0)} ft/s`} />
              <Pair k="Energia" v={`${n(shot.energyFtLb, 0)} ft·lb`} />
              <Pair k="Anticipo del bersaglio" v={formatFt(shot.leadFt)} />
              <Pair k="Sopra la linea, aria ferma" v={`${n(shot.holdoverMoa, 1)} MOA`} />
              <Pair k="Correzione di vento" v={`${n(shot.windMoa, 1)} MOA`} />
              <Pair
                k="Chioma"
                v={shot.occlusion === "libera" ? "mira libera" : shot.occlusion === "bordo" ? "sul bordo" : "mira ostruita"}
                bad={shot.shooter === "finestra" && shot.occlusion === "ostruita" && shot.aim !== "cordolo"}
              />
              <Pair
                k="Deposito in pianta"
                v={shot.throughBuilding ? "il raggio lo attraversa" : "non lo attraversa"}
                bad={shot.throughBuilding}
              />
              <Pair
                k="Scarto sull'anteriore"
                v={
                  shot.connallyMissIn === null
                    ? "non applicato"
                    : `${n(shot.connallyMissIn, 1)} in`
                }
                bad={shot.connallyMissIn !== null && Math.abs(shot.connallyMissIn) > tolerance}
              />
            </dl>
            <ul className="text-mute mt-2 text-sm">
              {shot.hearings.map((item) => (
                <li key={item.name}>
                  {item.name}: primo suono {item.fromLabel}, {n(item.afterImpactS, 2)} s dopo l'impatto
                  {item.separationDeg !== null ? `, a ${n(item.separationDeg, 0)}° dalla volata` : ""}.
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {result.bolts.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-sm tabular-nums">
          {result.bolts.map((bolt) => (
            <li key={`${bolt.a}-${bolt.b}`} className={bolt.status === "sotto" ? "text-oxide" : bolt.status === "cavallo" ? "text-brass" : "text-ink"}>
              Otturatore {bolt.a} → {bolt.b}: {n(bolt.dt, 2)} s. Fra 18,0 e 18,5 fps la fascia è {n(Math.min(bolt.dtFast, bolt.dtSlow), 2)}–{n(Math.max(bolt.dtFast, bolt.dtSlow), 2)} s
              {bolt.status === "sopra" ? " — sopra la soglia." : bolt.status === "sotto" ? " — sotto la soglia." : " — a cavallo della soglia."}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function Pair({ k, v, bad = false }: { k: string; v: string; bad?: boolean }) {
  return (
    <>
      <dt className="text-mute">{k}</dt>
      <dd className={bad ? "text-oxide" : "text-ink"}>{v}</dd>
    </>
  );
}
