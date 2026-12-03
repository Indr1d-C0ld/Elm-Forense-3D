/**
 * Dealey Plaza in 3D con Babylon.js: i punti del calcolo vengono dal banco (rilievo FBI 1964 e misure
 * pubblicate), edifici e strade da OpenStreetMap (city.ts). Nessun asset del gioco del 2004.
 *
 * Unità: piedi. Sistema del banco (s, y, z): s lungo Elm dalla stazione C,
 * y verso il knoll (nord-nord-ovest), z in alto. Quel sistema, visto dall'alto,
 * ha y a destra di s: per non specchiare la piazza nel mondo di Babylon
 * (sinistrorso, y in alto) si usa  x = s,  y = z,  z = −y.
 */
import {
  ArcRotateCamera,
  CascadedShadowGenerator,
  Color3,
  ColorCurves,
  Color4,
  DefaultRenderingPipeline,
  DepthOfFieldEffectBlurLevel,
  DirectionalLight,
  DynamicTexture,
  Engine,
  HemisphericLight,
  Matrix,
  PointerEventTypes,
  Quaternion,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  ReflectionProbe,
  RenderTargetTexture,
  SSAO2RenderingPipeline,
  Scene,
  StandardMaterial,
  Texture,
  Tools,
  TransformNode,
  UniversalCamera,
  Vector3,
  VertexBuffer,
  VertexData,
  type AbstractMesh,
  type LinesMesh,
} from "@babylonjs/core";
import { SkyMaterial } from "@babylonjs/materials/sky/skyMaterial";
import { ENGINE_2004 } from "@/forense/engine2004";
import {
  ANCHORS,
  anteriorePoint,
  anterioreCar,
  capoCar,
  capoPoint,
  carPose,
  carToWorld,
  curbPoint,
  dorsoPoint,
  station,
  type Environment,
  type Plaza,
  type ThesisResult,
  type Vec,
} from "@/forense/model";
import type { Compare2004 } from "@/forense/rating";
import { CAR_LAYOUT, JUMP_SEAT, OCCUPANTS, jumpSeatBand, wsGeometry, carCenterY, partsOf, type BodyTrace, type FragmentRun, type Shape, type TerminalParams } from "@/forense/body";
import type { AcousticMap, Witness } from "@/forense/acoustics";
import { ANATOMY_DEFAULT, ANATOMY_HIGH, anatomyFor, anatomicalDirs, headAxes } from "@/forense/head";
import { sunAt } from "./sun";
import { loadCarModel } from "./carmodel";
import { eventPose, eventStation, routeAt } from "@/forense/route";
import { EVENT_CAMERAS } from "@/forense/cameras";
import { People, loadPeople } from "./people";
import { headAxes as headAxesOf } from "@/forense/head";
import { buildCrowd, buildMotorcycle, buildOpenCar, buildRoadSign, buildTree, figureMesh, type PropCtx } from "./props";

export type CameraMode =
  | "libera"
  | "finestra"
  | "mirino"
  | "zapruder"
  | "staccionata"
  | "auto"
  | "orbita"
  | "proiettile"
  | "testimone"
  | "fotografo";

export interface SceneState {
  env: Environment;
  plaza: Plaza;
  a: ThesisResult;
  b: ThesisResult;
  a2004: Compare2004[];
  b2004: Compare2004[];
  frame: number;
  show: "a" | "b" | "entrambi";
  show2004: boolean;
  showCrown: boolean;
  showLabels: boolean;
  hourCST: number;
  bodiesA: BodyTrace[];
  bodiesB: BodyTrace[];
  xray: boolean;
  witnesses: Witness[];
  selectedWitness: string | null;
  /** mappa colorata sul terreno: acustica o compatibilità delle postazioni */
  acoustic: Pick<AcousticMap, "s0" | "s1" | "y0" | "y1" | "w" | "h" | "rgba"> | null;
  terminal: TerminalParams;
  fragments: { side: "a" | "b"; frame: number; run: FragmentRun }[];
  gapLine: { frame: number; pts: Vec[] } | null;
}

export interface LensState {
  focalMm: number;
  dof: boolean;
  fStop: number;
  exposure: number;
  film1963: boolean;
  walk: boolean;
  track: boolean;
}

const W = (v: Vec) => new Vector3(v.s, v.z, -v.y);

/** Colori di riconoscimento dei volumi (raggi X) e abiti indicativi degli occupanti (figure generiche). */
const idColor = (occ: { highlight?: boolean; anchor: string }) => (occ.highlight ? "#e0b45a" : occ.anchor === "anteriore" ? "#9fb6d6" : "#cdbfa8");
const OUTFIT: Record<string, { suit: string; legs?: string; skin: string; hair: string; woman?: boolean }> = {
  "post-dx": { suit: "#2f3747", skin: "#e2bb9b", hair: "#5a3b24" },
  "post-sx": { suit: "#d88aa5", skin: "#e8c4a6", hair: "#2a1c14", woman: true },
  "strap-dx": { suit: "#5f5546", skin: "#dcb193", hair: "#8a7d70" },
  "strap-sx": { suit: "#d4c07c", skin: "#e8c4a6", hair: "#6b4d32", woman: true },
  autista: { suit: "#2a2d33", skin: "#d9ad8c", hair: "#2e2118" },
  agente: { suit: "#2a2d33", skin: "#d9ad8c", hair: "#3a2a1c" },
};
import { STREET_HALF, terrainZ } from "@/forense/terrain";
import { CityMaterials, buildCity, buildUnderpass, houstonPolyline } from "./city";
import { elmAtChord, onElm } from "@/forense/elmcurve";
export { terrainZ };

export class PlazaScene {
  readonly engine: Engine;
  readonly scene: Scene;
  private free: UniversalCamera;
  private orbit: ArcRotateCamera;
  private pipeline: DefaultRenderingPipeline;
  private sun: DirectionalLight;
  private hemi: HemisphericLight;
  private shadows: CascadedShadowGenerator;
  private skyMat: SkyMaterial;
  private dynamic: TransformNode;
  private car: TransformNode;
  /** sistema dell'auto: i figli stanno nelle coordinate dell'auto (body.ts), il nodo li posa sulla curva di Elm */
  private carFrame: TransformNode;
  private followCar: TransformNode;
  private bikes: TransformNode[] = [];
  private bodyMeshes: { occ: (typeof OCCUPANTS)[number]; meshes: Mesh[] }[] = [];
  /** strapuntini (seduta e schienale), nel sistema dell'auto: misure di Kelley e del disegno Hess & Eisenhardt */
  private jumpSeats: { side: 1 | -1; cushion: Mesh; back: Mesh }[] = [];
  private bodyMats: PBRMaterial[] = [];
  private woundNodes: { node: TransformNode; frame: number }[] = [];
  private bullets: Mesh[] = [];
  private trajMeshes: AbstractMesh[] = [];
  private crownCalc: Mesh | null = null;
  private crownLeaves: Mesh[] = [];
  private static_: TransformNode;
  private probe: ReflectionProbe | null = null;
  private xrayApplied: boolean | null = null;
  private witnessNode: TransformNode | null = null;
  private witnessLabels: { el: HTMLDivElement; pos: () => Vector3 | null }[] = [];
  private witnessKey = "";
  private mapMesh: Mesh | null = null;
  private mapRef: SceneState["acoustic"] = null;
  private pickCb: ((p: Vec) => void) | null = null;
  private marksKey = "";
  private marksNode: TransformNode | null = null;
  private markLabels: { el: HTMLDivElement; pos: () => Vector3 | null }[] = [];
  private fragRef: SceneState["fragments"] | null = null;
  private fragNodes: { node: TransformNode; frame: number }[] = [];
  private gapRef: SceneState["gapLine"] = null;
  private headMarks: { entry: Mesh; exit: Mesh; nose: Mesh } | null = null;
  private ssao: SSAO2RenderingPipeline | null = null;
  private sky!: Mesh;
  /** Intervallo di occultamento del cartello verso la cinepresa, calcolato. */
  stemmons: { from: number; to: number } | null = null;
  private state: SceneState | null = null;
  private lens: LensState = { focalMm: 35, dof: false, fStop: 2.8, exposure: 1, film1963: false, walk: true, track: true };
  private mode: CameraMode = "orbita";
  private labels: { el: HTMLDivElement; pos: () => Vector3 | null }[] = [];
  private overlay: HTMLElement;
  private lastStaticKey = "";
  private lastTrajKey = "";
  onModeChange?: (mode: CameraMode) => void;
  static current: PlazaScene | null = null;
  private witnessView: Vec | null = null;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement) {
    this.overlay = overlay;
    PlazaScene.current = this;
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }, true);
    const scene = new Scene(this.engine);
    this.scene = scene;
    scene.clearColor = new Color4(0.72, 0.8, 0.9, 1);
    scene.collisionsEnabled = true;
    scene.gravity = new Vector3(0, -32.17 / 60, 0);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.00045;
    scene.fogColor = new Color3(0.78, 0.82, 0.86);

    this.free = new UniversalCamera("libera", new Vector3(120, 30, 160), scene);
    this.free.minZ = 0.2;
    this.free.maxZ = 12000;
    this.free.speed = 1.6;
    this.free.angularSensibility = 2500;
    this.free.inertia = 0.6;
    this.free.ellipsoid = new Vector3(1, 2.85, 1);
    this.free.keysUp = [87];
    this.free.keysDown = [83];
    this.free.keysLeft = [65];
    this.free.keysRight = [68];
    this.free.keysUpward = [69];
    this.free.keysDownward = [81];

    this.orbit = new ArcRotateCamera("orbita", -Math.PI / 2.6, 1.05, 260, new Vector3(150, -6, -10), scene);
    this.orbit.minZ = 0.5;
    this.orbit.maxZ = 12000;
    this.orbit.lowerRadiusLimit = 8;
    this.orbit.upperRadiusLimit = 1600;
    this.orbit.upperBetaLimit = Math.PI / 2 - 0.02;
    this.orbit.wheelDeltaPercentage = 0.01;
    this.orbit.panningSensibility = 40;

    scene.activeCamera = this.orbit;
    this.orbit.attachControl(true);

    this.hemi = new HemisphericLight("cielo", new Vector3(0, 1, 0), scene);
    this.hemi.intensity = 0.55;
    this.hemi.groundColor = new Color3(0.32, 0.3, 0.26);
    this.sun = new DirectionalLight("sole", new Vector3(-0.3, -1, 0.3), scene);
    this.sun.intensity = 3.2;
    this.shadows = new CascadedShadowGenerator(2048, this.sun);
    this.shadows.numCascades = 4;
    this.shadows.lambda = 0.85;
    this.shadows.shadowMaxZ = 900;
    this.shadows.stabilizeCascades = true;
    this.shadows.usePercentageCloserFiltering = true;
    this.shadows.bias = 0.002;

    this.skyMat = new SkyMaterial("cielo", scene);
    this.skyMat.backFaceCulling = false;
    this.skyMat.useSunPosition = true;
    this.skyMat.turbidity = 4;
    this.skyMat.rayleigh = 1.6;
    this.skyMat.luminance = 1;
    this.skyMat.mieCoefficient = 0.004;
    const sky = MeshBuilder.CreateBox("volta", { size: 9000 }, scene);
    sky.material = this.skyMat;
    sky.infiniteDistance = true;
    sky.isPickable = false;
    this.sky = sky;

    this.pipeline = new DefaultRenderingPipeline("lente", true, scene, [this.free, this.orbit]);
    this.pipeline.samples = 4;
    this.pipeline.fxaaEnabled = true;
    this.pipeline.bloomEnabled = true;
    this.pipeline.bloomThreshold = 0.9;
    this.pipeline.bloomWeight = 0.15;
    this.pipeline.imageProcessingEnabled = true;
    this.pipeline.imageProcessing.toneMappingEnabled = true;
    this.pipeline.imageProcessing.toneMappingType = 1;
    this.pipeline.imageProcessing.contrast = 1.15;
    this.pipeline.depthOfFieldBlurLevel = DepthOfFieldEffectBlurLevel.Medium;

    // Luce ambientale dal cielo: una sonda cubica rende la volta e illumina i materiali PBR.
    this.probe = new ReflectionProbe("sonda cielo", 128, scene);
    this.probe.renderList!.push(sky);
    this.probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    scene.environmentTexture = this.probe.cubeTexture;
    scene.environmentIntensity = 0.9;
    // Occlusione ambientale in spazio schermo.
    if (SSAO2RenderingPipeline.IsSupported) {
      this.ssao = new SSAO2RenderingPipeline("ao", scene, { ssaoRatio: 0.5, blurRatio: 1 }, [this.free, this.orbit]);
      this.ssao.radius = 2.5;
      this.ssao.totalStrength = 1.1;
      this.ssao.samples = 16;
      this.ssao.maxZ = 400;
      this.ssao.expensiveBlur = true;
    }

    this.static_ = new TransformNode("statico", scene);
    this.dynamic = new TransformNode("dinamico", scene);
    this.carFrame = new TransformNode("sistema dell'auto", scene);
    this.car = new TransformNode("auto", scene);
    this.car.parent = this.carFrame;
    this.followCar = new TransformNode("auto di scorta", scene);

    this.buildVehicles();
    void loadPeople(`${import.meta.env.BASE_URL}models/persone`)
      .then((assets) => {
        this.people = new People(this.scene, this.shadows, assets);
        this.dressPeople();
        this.xrayApplied = null;
        this.lastStaticKey = "";
        if (this.state) this.setState(this.state);
      })
      .catch((e: unknown) => console.warn("Persone da Blender non caricate, restano le figure semplici:", e));
    void loadPeople(`${import.meta.env.BASE_URL}models/veicoli`)
      .then((assets) => {
        this.vehicles = new People(this.scene, this.shadows, assets);
        this.dressVehicles();
        this.lastStaticKey = "";
        if (this.state) this.setState(this.state);
      })
      .catch((e: unknown) => console.warn("Veicoli e alberi da Blender non caricati, restano quelli semplici:", e));
    void loadPeople(`${import.meta.env.BASE_URL}models/arredi`)
      .then((assets) => {
        this.kit = new People(this.scene, this.shadows, assets);
        this.lastStaticKey = "";
        if (this.state) this.setState(this.state);
      })
      .catch((e: unknown) => console.warn("Dettagli da Blender non caricati:", e));

    canvas.addEventListener("click", () => {
      if (this.mode === "libera" || this.mode === "finestra" || this.mode === "mirino") {
        if (document.pointerLockElement !== canvas) void canvas.requestPointerLock?.();
      }
    });

    scene.onPointerObservable.add((info) => {
      if (info.type !== PointerEventTypes.POINTERPICK || !this.pickCb) return;
      const hit = info.pickInfo;
      if (!hit?.hit || !hit.pickedPoint) return;
      const p = hit.pickedPoint;
      let model: Vec = { s: p.x, y: -p.z, z: p.y };
      const name = hit.pickedMesh?.name ?? "";
      if (name === "terreno" || name === "Elm" || name === "strada" || name === "marciapiede" || name === "mappa acustica") {
        model = { ...model, z: model.z + 4.5 };
      } else {
        // facciata o tetto: mezzo piede dentro la superficie (finestra) o sopra il tetto
        const nrm = hit.getNormal(true);
        if (nrm && nrm.y > 0.7) model = { ...model, z: model.z + 4.5 };
        else if (nrm) model = { s: model.s - nrm.x * 0.5, y: model.y + nrm.z * 0.5, z: model.z };
      }
      const cb = this.pickCb;
      this.pickCb = null;
      cb(model);
    });
    scene.onBeforeRenderObservable.add(() => this.tick());
    scene.onAfterRenderObservable.add(() => this.placeLabels());
    this.engine.runRenderLoop(() => scene.render());
  }

  dispose() {
    if (PlazaScene.current === this) PlazaScene.current = null;
    this.engine.stopRenderLoop();
    for (const l of this.labels) l.el.remove();
    this.scene.dispose();
    this.engine.dispose();
  }

  resize() {
    this.engine.resize();
  }

  // ---------------------------------------------------------------- stato

  setState(state: SceneState) {
    const prev = this.state;
    this.state = state;
    const e = state.env;
    const staticKey = [e.hRef, e.headUp, e.yTrack, e.foliageScale, e.tempF, e.pressureInHg, e.fps, e.v0, e.daltexS, e.daltexY, e.daltexZ, e.curbS, e.curbY, e.tagueS, e.tagueY, e.tagueZ, e.elmAzimuthDeg, e.elmCurve ?? 1, state.showCrown].join("|");
    if (staticKey !== this.lastStaticKey) {
      this.lastStaticKey = staticKey;
      this.buildStatic(state);
    }
    const trajKey = [staticKey, state.show, state.show2004, JSON.stringify(state.bodiesA.map((b) => b.passages.map((p) => p.vOut))), JSON.stringify(state.bodiesB.map((b) => b.passages.map((p) => p.vOut))), e.connallyFwd, e.connallyLat, e.connallyDn, e.toleranceIn, JSON.stringify(state.a.shots.map((s) => [s.muzzle, s.target, s.tof])), JSON.stringify(state.b.shots.map((s) => [s.muzzle, s.target, s.tof]))].join("|");
    if (trajKey !== this.lastTrajKey) {
      this.lastTrajKey = trajKey;
      this.buildTrajectories(state);
    }
    if (!prev || prev.hourCST !== state.hourCST || prev.env.elmAzimuthDeg !== state.env.elmAzimuthDeg) this.placeSun(state);
    for (const l of this.labels) l.el.style.display = state.showLabels ? "" : "none";
    const wKey = JSON.stringify([state.witnesses.map((w) => [w.id, w.pos]), state.selectedWitness]);
    if (wKey !== this.witnessKey) {
      this.witnessKey = wKey;
      this.buildWitnesses(state);
    }
    const wk = [state.terminal.wsWidthIn, state.terminal.wsHeightIn].join("|");
    if (wk !== this.wsKey) {
      this.wsKey = wk;
      this.buildWindshield(state.terminal);
    }
    const mk = [wk, state.terminal.crackFromLeftIn, state.terminal.crackFromTopIn, state.terminal.dentRightIn].join("|");
    if (mk !== this.marksKey) {
      this.marksKey = mk;
      this.buildMarks(state.terminal);
    }
    if (state.gapLine !== this.gapRef) {
      this.gapRef = state.gapLine;
      this.fragNodes = this.fragNodes.filter((f) => {
        if (f.node.name !== "retroproiezione") return true;
        f.node.dispose(false, true);
        return false;
      });
      if (state.gapLine) {
        const node = new TransformNode("retroproiezione", this.scene);
        const l = MeshBuilder.CreateTube("retta dalla traccia", { path: state.gapLine.pts.map(W), radius: 0.12, tessellation: 8 }, this.scene);
        const lm = new StandardMaterial("rettaMat", this.scene);
        lm.emissiveColor = new Color3(1, 0.2, 0.85);
        lm.disableLighting = true;
        lm.alpha = 0.8;
        l.material = lm;
        l.parent = node;
        const dot = MeshBuilder.CreateSphere("traccia", { diameter: 0.12, segments: 8 }, this.scene);
        dot.position = W(state.gapLine.pts[0]!);
        const dm = new StandardMaterial("tracciaMat", this.scene);
        dm.emissiveColor = new Color3(1, 0.2, 0.85);
        dm.disableLighting = true;
        dot.material = dm;
        dot.parent = node;
        this.fragNodes.push({ node, frame: state.gapLine.frame });
      }
    }
    if (state.fragments !== this.fragRef) {
      this.fragRef = state.fragments;
      this.buildFragments(state);
    }
    if (state.acoustic !== this.mapRef) {
      this.mapRef = state.acoustic;
      this.buildAcousticMap(state);
    }
  }

  setLens(lens: Partial<LensState>) {
    this.lens = { ...this.lens, ...lens };
    const L = this.lens;
    const fov = 2 * Math.atan(12 / L.focalMm);
    this.free.fov = fov;
    this.orbit.fov = fov;
    this.pipeline.depthOfFieldEnabled = L.dof;
    this.pipeline.depthOfField.fStop = L.fStop;
    this.pipeline.depthOfField.focalLength = L.focalMm;
    this.pipeline.imageProcessing.exposure = L.exposure;
    this.pipeline.grainEnabled = L.film1963;
    this.pipeline.grain.intensity = 14;
    this.pipeline.grain.animated = true;
    this.pipeline.imageProcessing.vignetteEnabled = L.film1963;
    this.pipeline.imageProcessing.vignetteWeight = 2.2;
    this.pipeline.chromaticAberrationEnabled = L.film1963;
    this.pipeline.chromaticAberration.aberrationAmount = 12;
    this.pipeline.imageProcessing.colorCurvesEnabled = L.film1963;
    if (L.film1963) {
      if (!this.pipeline.imageProcessing.colorCurves) this.pipeline.imageProcessing.colorCurves = new ColorCurves();
      const cc = this.pipeline.imageProcessing.colorCurves!;
      cc.globalSaturation = -35;
      cc.highlightsHue = 40;
      cc.highlightsDensity = 30;
      cc.highlightsSaturation = 40;
    }
    this.free.applyGravity = L.walk && this.mode === "libera";
    this.free.checkCollisions = L.walk && this.mode === "libera";
  }

  getLens(): LensState {
    return { ...this.lens };
  }

  setMode(mode: CameraMode) {
    this.mode = mode;
    const st = this.state;
    const canvas = this.engine.getRenderingCanvas();
    if (mode !== "libera" && mode !== "finestra" && mode !== "mirino" && document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
    if (mode === "orbita") {
      this.free.detachControl();
      this.scene.activeCamera = this.orbit;
      this.orbit.attachControl(true);
      if (st) this.orbit.setTarget(W(eventPose(st.frame, st.env, st.plaza.overpassS).world));
    } else {
      this.orbit.detachControl();
      this.scene.activeCamera = this.free;
      this.free.attachControl(true);
      if (st) this.placeFree(mode, st);
    }
    if (mode === "mirino") this.setLens({ focalMm: 200 });
    else if (mode === "zapruder") this.setLens({ focalMm: 100 });
    else if (mode === "fotografo" && this.photo) this.setLens({ focalMm: this.photo.focalMm });
    else if (this.lens.focalMm >= 100) this.setLens({ focalMm: 35 });
    else this.setLens({});
    this.onModeChange?.(mode);
  }

  getMode() {
    return this.mode;
  }

  screenshot(width = 1920): Promise<string> {
    const cam = this.scene.activeCamera!;
    return new Promise((resolve) => {
      Tools.CreateScreenshotUsingRenderTarget(this.engine, cam, { width, height: Math.round((width * 9) / 16) }, (data) => resolve(data), "image/png", 4, true);
    });
  }

  // -------------------------------------------------------------- camere

  private placeFree(mode: CameraMode, st: SceneState) {
    const p = st.plaza;
    const target = W(eventPose(st.frame, st.env, st.plaza.overpassS).world);
    if (mode === "libera") {
      const g = terrainZ(150, 40, p.overpassS);
      this.free.position = new Vector3(150, g + 5.8, -40);
      this.free.setTarget(target);
    } else if (mode === "finestra" || mode === "mirino") {
      // Sul davanzale, mezzo piede fuori dal filo della facciata, all'altezza della volata.
      this.free.position = W({ s: p.muzzle.s + 1.5, y: p.muzzle.y - 0.5, z: p.muzzle.z + 0.2 });
      this.free.setTarget(target);
    } else if (mode === "zapruder") {
      this.free.position = W(p.camera.pos);
      this.free.setTarget(target);
    } else if (mode === "testimone" && this.witnessView) {
      this.free.position = W(this.witnessView);
      this.free.setTarget(target);
    } else if (mode === "fotografo" && this.photo) {
      this.free.position = W(this.photo.pos);
      this.free.setTarget(target);
    } else if (mode === "staccionata") {
      // il punto del banco può stare sotto la superficie del poggio: l'occhio resta almeno a 5 ft dal suolo
      const f = p.fence.pos;
      this.free.position = W({ ...f, z: Math.max(f.z + 0.2, terrainZ(f.s, f.y, p.overpassS) + 5) });
      this.free.setTarget(target);
    }
  }

  private tick() {
    const st = this.state;
    if (!st) return;
    const frame = st.frame;
    this.placeMotorcade(st, frame);
    this.placeBullets(st, frame);
    const ep = eventPose(frame, st.env, st.plaza.overpassS);
    const target = W(ep.world).add(new Vector3(0, 0.5, 0));
    const m = this.mode;
    if (m === "auto") {
      const hp = capoCar(frame, st.env);
      const cy = carCenterY(st.env);
      this.free.position = W(carToWorld(frame, st.env, { s: hp.s - 6.5, y: cy, z: hp.z + 1.6 }, ep));
      this.free.setTarget(W(carToWorld(frame, st.env, { s: hp.s + 30, y: cy, z: hp.z - 1 }, ep)));
    } else if (m === "proiettile") {
      const b = this.bullets.find((x) => x.isEnabled());
      if (b) {
        const v = (b.metadata?.vel as Vector3 | undefined) ?? new Vector3(1, 0, 0);
        this.free.position = b.position.subtract(v.normalizeToNew().scale(3)).add(new Vector3(0, 0.6, 0));
        this.free.setTarget(b.position.add(v.normalizeToNew().scale(20)));
      } else {
        this.free.setTarget(target);
      }
    } else if (
      this.lens.track &&
      (m === "zapruder" || m === "staccionata" || m === "testimone" || m === "fotografo" || ((m === "finestra" || m === "mirino") && document.pointerLockElement !== this.engine.getRenderingCanvas()))
    ) {
      this.free.setTarget(target);
    } else if (m === "orbita" && this.lens.track) {
      this.orbit.target = Vector3.Lerp(this.orbit.target, target, 0.15);
    }
    if (this.lens.dof) {
      const cam = this.scene.activeCamera!;
      const d = Vector3.Distance(cam.position, target);
      this.pipeline.depthOfField.focusDistance = d * 1000;
    }
  }

  // -------------------------------------------------------------- sole

  private placeSun(st: SceneState) {
    const s = sunAt(st.hourCST, st.env.elmAzimuthDeg);
    const toSun = new Vector3(s.s, s.z, -s.y).normalize();
    this.sun.direction = toSun.scale(-1);
    this.sun.position = toSun.scale(800).add(new Vector3(150, 0, -20));
    this.skyMat.sunPosition = toSun.scale(100);
    const day = Math.max(0, Math.sin((s.elevationDeg * Math.PI) / 180));
    this.sun.intensity = 3.4 * Math.min(1, day * 2.2);
    this.hemi.intensity = 0.15 + 0.3 * Math.min(1, day * 2);
    this.probe?.cubeTexture.resetRefreshCounter();
  }

  // -------------------------------------------------------------- materiali

  private get ctx(): PropCtx {
    return { scene: this.scene, shadows: this.shadows, mat: (n, c, r, m) => this.mat(n, c, r, m) };
  }

  private matCache = new Map<string, PBRMaterial>();
  private cityMats: CityMaterials | null = null;
  /** persone da Blender (public/models/persone): null finché non sono caricate */
  private people: People | null = null;
  /** auto di scorta, moto e alberi da Blender (public/models/veicoli) */
  private vehicles: People | null = null;
  /** dettagli di facciata, scala antincendio e lampioni da Blender (public/models/arredi) */
  private kit: People | null = null;
  private followBody: TransformNode | null = null;
  private agentNodes: AbstractMesh[] = [];
  private dress = new Map<string, { head: TransformNode; legs: TransformNode[]; hands: TransformNode[] }>();

  private mat(name: string, color: string, rough = 0.9, metal = 0): PBRMaterial {
    const key = `${name}|${color}|${rough}|${metal}`;
    const hit = this.matCache.get(key);
    if (hit && !hit.albedoTexture) return hit;
    const m = new PBRMaterial(name, this.scene);
    m.albedoColor = Color3.FromHexString(color).toLinearSpace();
    m.roughness = rough;
    m.metallic = metal;
    this.matCache.set(key, m);
    return m;
  }

  private noiseTexture(name: string, base: string, spread: number, size = 256, tile = 40): Texture {
    const t = new DynamicTexture(name, { width: size, height: size }, this.scene, true);
    const ctx = t.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    const c = Color3.FromHexString(base);
    for (let i = 0; i < size * size * 0.5; i++) {
      const k = (Math.random() - 0.5) * spread;
      ctx.fillStyle = `rgb(${(c.r * 255 + k) | 0},${(c.g * 255 + k * 1.1) | 0},${(c.b * 255 + k * 0.7) | 0})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
    t.update();
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.uScale = tile;
    t.vScale = tile;
    return t;
  }

  private facadeTexture(name: string, brick: string, floors: number, bays: number): Texture {
    const w = 512;
    const h = 512;
    const t = new DynamicTexture(name, { width: w, height: h }, this.scene, true);
    const ctx = t.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = brick;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 6, 2);
    }
    const fh = h / floors;
    const bw = w / bays;
    for (let f = 0; f < floors; f++) {
      ctx.fillStyle = "rgba(240,230,210,0.35)";
      ctx.fillRect(0, f * fh + fh - 4, w, 3);
      for (let b = 0; b < bays; b++) {
        const x = b * bw + bw * 0.18;
        const y = f * fh + fh * 0.22;
        ctx.fillStyle = "#4b5660";
        ctx.fillRect(x + bw * 0.06, y, bw * 0.52, fh * 0.5);
        ctx.fillStyle = "rgba(190,205,215,0.45)";
        ctx.fillRect(x + bw * 0.06 + 2, y + 2, bw * 0.24, fh * 0.2);
      }
    }
    t.update();
    return t;
  }

  // -------------------------------------------------------------- statico

  private clearStatic() {
    const cached = new Set<unknown>([...this.matCache.values(), ...(this.cityMats?.all() ?? []), ...(this.people?.materials() ?? []), ...(this.vehicles?.materials() ?? []), ...(this.kit?.materials() ?? [])]);
    const mats = new Set<NonNullable<AbstractMesh["material"]>>();
    for (const child of this.static_.getChildMeshes()) {
      this.shadows.removeShadowCaster(child);
      if (child.material) mats.add(child.material);
      child.dispose(false, false);
    }
    for (const m of mats) if (!cached.has(m as PBRMaterial)) m.dispose(false, true);
    for (const l of this.labels) l.el.remove();
    this.labels = [];
    this.crownLeaves = [];
    this.crownCalc = null;
  }

  private addLabel(text: string, pos: () => Vector3 | null, cls = "") {
    const el = document.createElement("div");
    el.className = `scene-label ${cls}`;
    el.textContent = text;
    this.overlay.appendChild(el);
    this.labels.push({ el, pos });
  }

  private placeLabels() {
    const cam = this.scene.activeCamera;
    if (!cam) return;
    const w = this.engine.getRenderWidth();
    const h = this.engine.getRenderHeight();
    const vp = cam.viewport.toGlobal(w, h);
    const tm = this.scene.getTransformMatrix();
    const scale = this.overlay.clientWidth / w;
    for (const l of [...this.labels, ...this.witnessLabels, ...this.markLabels]) {
      const p = l.pos();
      if (!p) {
        l.el.style.opacity = "0";
        continue;
      }
      const sp = Vector3.Project(p, Matrix.IdentityReadOnly, tm, vp);
      const behind = sp.z < 0 || sp.z > 1;
      l.el.style.opacity = behind ? "0" : "1";
      l.el.style.transform = `translate(${sp.x * scale}px, ${sp.y * scale}px)`;
    }
  }

  private add(mesh: Mesh, opts: { shadow?: boolean; receive?: boolean; collide?: boolean } = {}) {
    mesh.parent = this.static_;
    if (opts.shadow !== false) this.shadows.addShadowCaster(mesh);
    mesh.receiveShadows = opts.receive !== false;
    mesh.checkCollisions = !!opts.collide;
    return mesh;
  }

  private buildStatic(st: SceneState) {
    this.clearStatic();
    const scene = this.scene;
    const { plaza, env } = st;
    const over = plaza.overpassS;

    // Quota del suolo nella scena: a est di Houston il centro è in piano (terrainZ continuerebbe la pendenza di Elm).
    const groundZ = (s: number, y: number) => terrainZ(Math.max(s, -46), y, over);
    // Piazza da OpenStreetMap: terreno, strade intorno, edifici del 1963, pergole, vasche, staccionata.
    this.cityMats ??= new CityMaterials(scene);
    const city = buildCity({ scene, W, z: groundZ, add: (m, o) => this.add(m, o) }, this.cityMats, { tsbdId: 727595366, muzzle: plaza.muzzle });

    // Strade: nastri che seguono il terreno.
    const asphalt = this.mat("asfalto", "#4b4a47", 0.95);
    asphalt.albedoTexture = this.noiseTexture("asfaltoTx", "#55534f", 30, 256, 60);
    asphalt.albedoColor = Color3.White();
    const ribbon = (name: string, pts: [number, number][], half: number, lift = 0.06) => {
      const left: Vector3[] = [];
      const right: Vector3[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [s, y] = pts[i]!;
        const [s2, y2] = pts[Math.min(pts.length - 1, i + 1)]!;
        const [s1, y1] = pts[Math.max(0, i - 1)]!;
        let ds = s2 - s1;
        let dy = y2 - y1;
        const L = Math.hypot(ds, dy) || 1;
        ds /= L;
        dy /= L;
        const ns = -dy;
        const ny = ds;
        const a = { s: s + ns * half, y: y + ny * half };
        const b = { s: s - ns * half, y: y - ny * half };
        // quota della strada: dentro la fascia di Elm (curva) resta sul piano stradale
        const clampY = (q: { s: number; y: number }) => {
          const yc = elmAtChord(q.s).y;
          const d = q.y - yc;
          return yc + Math.sign(d) * Math.min(Math.abs(d), STREET_HALF + 6);
        };
        left.push(W({ s: a.s, y: a.y, z: terrainZ(a.s, clampY(a), over) + lift }));
        right.push(W({ s: b.s, y: b.y, z: terrainZ(b.s, clampY(b), over) + lift }));
      }
      const m = MeshBuilder.CreateRibbon(name, { pathArray: [left, right], sideOrientation: Mesh.DOUBLESIDE }, scene);
      m.material = asphalt;
      return this.add(m, { shadow: false });
    };
    const line = (a: number, b: number, n = 60) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
    const curveOn = (env.elmCurve ?? 1) >= 0.5;
    // Elm segue la curva vera (OpenStreetMap posata sul rilievo); l'asse della strada è la retta y = 0 spostata come la corsia.
    const elm = (s: number, y: number) => onElm(s, y, curveOn);
    ribbon("Elm", line(-70, over + 150, 120).map((s) => { const q = elm(s, 0); return [q.s, q.y] as [number, number]; }), STREET_HALF);
    const elmAtOver = curveOn ? elmAtChord(over).y : 0;

    // Cordoli e marciapiedi lungo Elm.
    const curbMat = this.mat("cemento", "#b9b2a4", 0.85);
    for (const side of [1, -1]) {
      for (let s = -60; s < over; s += 20) {
        const q = elm(s + 10, side * (STREET_HALF + 3));
        const z = terrainZ(q.s, q.y, over);
        const k = MeshBuilder.CreateBox("marciapiede", { width: 20.2, height: 0.55, depth: 6 }, scene);
        k.position = W({ s: q.s, y: q.y, z: z + 0.22 });
        k.rotation.z = -Math.atan(ANCHORS.tanGrade);
        k.rotation.y = q.psi;
        k.material = curbMat;
        this.add(k, { shadow: false, collide: true });
      }
    }

    // Deposito: la sagoma viene da OSM (angolo SE sulla volata). Pile di scatoloni dietro la finestra
    // (lo "sniper's nest" è un fatto documentato, qui è uno schema).
    const boxMat = this.mat("cartone", "#a88a5c", 0.95);
    const tb = city.tsbd;
    if (tb) {
      for (let i = 0; i < 6; i++) {
        const b = MeshBuilder.CreateBox("scatola", { size: 1.4 }, scene);
        const a = 2 + (i % 3) * 1.5;
        const n = 2.5 + Math.floor(i / 3) * 1.5;
        b.position = W({ s: plaza.muzzle.s + tb.along[0] * a + tb.inward[0] * n, y: plaza.muzzle.y + tb.along[1] * a + tb.inward[1] * n, z: plaza.muzzle.z - 2.6 });
        b.rotation.y = Math.atan2(tb.along[1], tb.along[0]);
        b.material = boxMat;
        this.add(b);
      }
    }

    // Piedistallo di Zapruder.
    const conc = this.mat("pergola", "#d8d1c2", 0.8);
    const cam = plaza.camera.pos;
    const gCam = terrainZ(cam.s, cam.y, over);
    const pedH = Math.max(0.5, cam.z - 5.6 - gCam);
    const ped = MeshBuilder.CreateBox("piedistallo", { width: 3, depth: 3, height: pedH }, scene);
    ped.position = W({ s: cam.s, y: cam.y, z: gCam + pedH / 2 });
    ped.material = conc;
    this.add(ped, { collide: true });
    const f = plaza.fence.pos;

    // Sottopasso ferroviario: Triple Underpass con le facce di OpenStreetMap (city.ts).
    const deckZ = terrainZ(over, 0, over) + 18;
    const under = buildUnderpass({ scene, W, z: groundZ, add: (m, o) => this.add(m, o) }, this.cityMats, deckZ);

    // La quercia: tronco, chioma visibile, e la sfera di calcolo del banco.
    const crown = plaza.crown;
    const trunkMat = this.mat("corteccia", "#4a3b2c", 1);
    const tS = crown.center.s + 3;
    const tY = STREET_HALF + 9;
    const tZ = terrainZ(tS, tY, over);
    const trunk = MeshBuilder.CreateCylinder("tronco", { diameterTop: 1.2, diameterBottom: 2.4, height: crown.center.z - tZ }, scene);
    trunk.position = W({ s: tS, y: tY, z: (crown.center.z + tZ) / 2 });
    trunk.rotation.x = Math.atan2(tY - crown.center.y, crown.center.z - tZ) * -1;
    trunk.material = trunkMat;
    this.add(trunk, { collide: true });
    const leafMat = this.mat("fogliame", "#3f5a2a", 1);
    leafMat.albedoTexture = this.noiseTexture("foglie", "#45602e", 70, 128, 3);
    leafMat.albedoColor = Color3.White();
    let seed = 11;
    const r01 = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      const u = r01() * 2 - 1;
      const th = r01() * Math.PI * 2;
      const rr = crown.r * (0.45 + 0.4 * r01());
      const q = Math.sqrt(1 - u * u);
      const c = { s: crown.center.s + rr * q * Math.cos(th), y: crown.center.y + rr * q * Math.sin(th), z: crown.center.z + rr * u * 0.7 };
      const blob = MeshBuilder.CreateIcoSphere("ciuffo", { radius: crown.r * (0.32 + 0.18 * r01()), subdivisions: 2, flat: true }, scene);
      blob.position = W(c);
      blob.material = leafMat;
      this.add(blob);
      this.crownLeaves.push(blob);
    }
    const calc = MeshBuilder.CreateSphere("sfera di calcolo", { diameter: crown.r * 2, segments: 24 }, scene);
    calc.position = W(crown.center);
    const calcMat = new StandardMaterial("calcolo", scene);
    calcMat.diffuseColor = new Color3(0.55, 0.85, 0.45);
    calcMat.alpha = 0.18;
    calcMat.wireframe = true;
    calc.material = calcMat;
    calc.isPickable = false;
    calc.isVisible = st.showCrown;
    this.add(calc, { shadow: false, receive: false });
    this.crownCalc = calc;

    // Segnaletica orizzontale su Elm: tre corsie, linee tratteggiate.
    const paintMat = this.mat("vernice stradale", "#e9e6dc", 0.7);
    for (const y of [-6.7, 6.7]) {
      for (let s0 = -40; s0 < over - 10; s0 += 25) {
        const d = MeshBuilder.CreateBox("linea", { width: 10, depth: 0.4, height: 0.02 }, scene);
        const q = elm(s0 + 5, y);
        d.position = W({ s: q.s, y: q.y, z: terrainZ(q.s, q.y, over) + 0.08 });
        d.rotation.z = -Math.atan(ANCHORS.tanGrade);
        d.rotation.y = q.psi;
        d.material = paintMat;
        this.add(d, { shadow: false });
      }
    }

    // Struttura dell'insegna sul tetto del deposito (senza marchio), parallela alla facciata sud.
    if (tb) {
      const steel = this.mat("acciaio", "#3a3d40", 0.5, 0.8);
      const signBase = tb.base + tb.h + 0.6;
      const psi = Math.atan2(tb.along[1], tb.along[0]);
      const at = (a: number, n: number) => ({ s: tb.corner[0] + tb.along[0] * a + tb.inward[0] * n, y: tb.corner[1] + tb.along[1] * a + tb.inward[1] * n });
      for (let i = 0; i < 5; i++) {
        const col = MeshBuilder.CreateBox("traliccio", { width: 0.6, depth: 0.6, height: 14 }, scene);
        col.position = W({ ...at(22 + i * 12, 45), z: signBase + 7 });
        col.material = steel;
        this.add(col);
      }
      const board = MeshBuilder.CreateBox("insegna", { width: 54, depth: 0.8, height: 9 }, scene);
      board.position = W({ ...at(46, 45), z: signBase + 12 });
      board.rotation.y = psi;
      board.material = this.mat("insegna", "#d8cf9e", 0.6);
      this.add(board);
    }

    // Alberi di contorno: solo dove non tagliano linee di vista usate dal banco
    // (prato sud fra Elm e Main, e angolo nord-ovest del deposito).
    let ts = 97;
    const tr = () => ((ts = (ts * 16807) % 2147483647) / 2147483647);
    const treeSpots: [number, number][] = [];
    for (let s0 = 10; s0 <= 330; s0 += 40) treeSpots.push([s0 + tr() * 14, -62 - tr() * 40]);
    for (let s0 = 30; s0 <= 300; s0 += 70) treeSpots.push([s0 + tr() * 20, -40 - tr() * 6]);
    treeSpots.push([70, 95], [88, 120], [-10, 135]);
    const forest: Record<string, Matrix[]> = { "albero A": [], "albero B": [] };
    treeSpots.filter(([ss, yy]) => !city.inside(ss, yy)).forEach(([ss, yy], i) => {
      const at = W({ s: ss, y: yy, z: terrainZ(ss, yy, over) });
      const h = 26 + tr() * 12;
      if (this.vehicles) {
        const k = h / 30;
        forest[i % 2 ? "albero B" : "albero A"]!.push(Matrix.Compose(new Vector3(k, k, k), Quaternion.RotationAxis(Vector3.Up(), tr() * Math.PI * 2), at));
      } else buildTree(this.ctx, this.static_, at, h, 31 + i * 7);
    });
    if (this.vehicles) for (const [kind, ms] of Object.entries(forest)) this.vehicles.thin(kind, this.static_, ms);

    // Pubblico lungo i marciapiedi (posizioni schematiche, nessuna figura nominata).
    const crowd: { p: Vector3; face: Vector3 }[] = [];
    let cs = 5;
    const cr = () => ((cs = (cs * 16807) % 2147483647) / 2147483647);
    const place = (ss: number, yy: number, face: { s: number; y: number }) =>
      crowd.push({ p: W({ s: ss, y: yy, z: terrainZ(ss, yy, over) }), face: W({ ...face, z: terrainZ(face.s, face.y, over) }) });
    const placeElm = (ss: number, yy: number) => {
      const curve = (env.elmCurve ?? 1) >= 0.5;
      const q = onElm(ss, yy, curve);
      place(q.s, q.y, onElm(ss, 0, curve));
    };
    for (let ss = 20; ss < 300; ss += 2.2) if (cr() > 0.35) placeElm(ss + cr(), -(STREET_HALF + 5 + cr() * 4));
    for (let ss = 60; ss < 135; ss += 2.4) if (cr() > 0.4) placeElm(ss + cr(), STREET_HALF + 7 + cr() * 3);
    // Houston fra Main ed Elm, ai due lati della carreggiata OSM (50 ft).
    const hou = houstonPolyline();
    for (let i = 0; i + 1 < hou.length; i++) {
      const [sa, ya] = hou[i]!;
      const [sb, yb] = hou[i + 1]!;
      const L = Math.hypot(sb - sa, yb - ya);
      if (L < 0.5) continue;
      const ns = -(yb - ya) / L;
      const ny = (sb - sa) / L;
      for (let t = 0; t < L; t += 2.2) {
        const s0 = sa + ((sb - sa) * t) / L;
        const y0 = ya + ((yb - ya) * t) / L;
        if (y0 > -75 || y0 < -235) continue;
        for (const side of [1, -1]) {
          if (cr() < 0.35) continue;
          const off = side * (31 + cr() * 3);
          place(s0 + ns * off, y0 + ny * off, { s: s0, y: y0 });
        }
      }
    }
    if (this.people) this.people.crowd(this.static_, crowd);
    else buildCrowd(this.ctx, this.static_, crowd.map((c) => c.p));

    // Chi filmava o fotografava: figura nel punto della camera (forense/cameras.ts), rivolta verso l'auto al primo
    // istante sincronizzato, ed etichetta col nome.
    for (const c of EVENT_CAMERAS) {
      const at = c.at(over);
      this.addLabel(c.label.replace(/ \(.*\)$/, ""), () => W(at).add(new Vector3(0, 2.2, 0)), "mute");
      if (!this.people || c.id === "dorman") continue;
      const woman = c.id === "moorman" || c.id === "muchmore" || c.id === "towner";
      const posed = `${woman ? "fotografa" : "fotografo"} ${c.kind === "filmato" ? "cinepresa" : "macchina"}`;
      const asset = this.people.assets.parts.has(posed) ? posed : woman ? "in piedi donna" : "in piedi uomo";
      const node = this.people.instance(asset, this.static_, { abiti: woman ? "#7b4f63" : "#4a4f58", pelle: "#e0b799", capelli: "#4a3423" }, `fotografo ${c.id}`);
      const eyeH = 5.3;
      const g = at.z - (c.id === "bronson" ? 8.5 : eyeH);
      const target = eventPose(c.syncs[0]!.frame, env, over).world;
      const yaw = Math.atan2(target.y - at.y, target.s - at.s);
      // l'obiettivo dell'apparecchio cade sul punto della camera: la figura arretra di ~1 ft
      const back = asset.startsWith("fotograf") ? 1.0 : 0.8;
      node.position = W({ s: at.s - Math.cos(yaw) * back, y: at.y - Math.sin(yaw) * back, z: g });
      node.rotation.y = yaw;
      node.scaling.setAll(c.id === "towner" ? 0.85 : 1);
      if (c.id === "bronson") {
        const ped = MeshBuilder.CreateBox("piedistallo di Bronson", { width: 3, depth: 3, height: 3.2 }, scene);
        ped.position = W({ s: at.s, y: at.y, z: g - 1.6 });
        ped.material = this.mat("pergola", "#d8d1c2", 0.8);
        this.add(ped, { collide: true });
      }
    }

    // Cartello «Stemmons Freeway»: calibrato perché copra la vista dalla cinepresa sull'auto
    // fra Z210 e Z225, l'intervallo di occultamento riportato nell'analisi del filmato.
    {
      const C = cam;
      const ySign = STREET_HALF + 7;
      const cut = (f: number, up: number) => {
        const P = dorsoPoint(f, env);
        const t = (C.y - ySign) / (C.y - P.y);
        return { s: C.s + (P.s - C.s) * t, z: C.z + (P.z + up - C.z) * t, t };
      };
      const a = cut(210, 0);
      const b = cut(225, 0);
      const midS = (a.s + b.s) / 2;
      const width = Math.abs(a.s - b.s) + 1;
      const g = terrainZ(midS, ySign, over);
      const low = Math.min(cut(210, -1.6).z, cut(225, -1.6).z);
      const high = Math.max(cut(210, env.headUp + 0.5).z, cut(225, env.headUp + 0.5).z);
      const bottom = Math.max(1.5, low - g);
      const height = Math.max(4.5, high - g - bottom);
      const pMid = dorsoPoint(217.5, env);
      const dir = W(pMid).subtract(W(C));
      const yaw = Math.atan2(dir.x, dir.z);
      buildRoadSign(this.ctx, this.static_, W({ s: midS, y: ySign, z: g }), width, height, bottom, yaw, ["STEMMONS FWY", "KEEP RIGHT"]);
      this.stemmons = { from: 210, to: 225 };
      this.addLabel("Cartello Stemmons · calibrato Z210–Z225", () => W({ s: midS, y: ySign, z: g + bottom + height + 1 }), "mute");
    }

    // Lampioni lungo Elm (contesto): da Blender, col braccio verso la strada; altrimenti un palo semplice.
    const pole = this.mat("palo", "#5d5f60", 0.5, 0.6);
    const lamps: Matrix[] = [];
    for (let s = 20; s < over - 20; s += 70) {
      for (const side of [1, -1]) {
        const q = onElm(s, side * (STREET_HALF + 5), (env.elmCurve ?? 1) >= 0.5);
        const z = terrainZ(q.s, q.y, over);
        if (this.kit) {
          const c = onElm(s, 0, (env.elmCurve ?? 1) >= 0.5);
          lamps.push(Matrix.Compose(Vector3.One(), Quaternion.RotationAxis(Vector3.Up(), Math.atan2(c.y - q.y, c.s - q.s)), W({ s: q.s, y: q.y, z })));
          continue;
        }
        const p = MeshBuilder.CreateCylinder("lampione", { diameter: 0.45, height: 16 }, scene);
        p.position = W({ s: q.s, y: q.y, z: z + 8 });
        p.material = pole;
        this.add(p, { collide: true });
      }
    }
    if (this.kit) this.kit.thin("lampione", this.static_, lamps);
    if (this.kit) this.buildFacadeDetails(city.facades);

    // Punti del banco.
    const marker = (name: string, v: Vec, color: string, size = 1.2) => {
      const m = MeshBuilder.CreateSphere(name, { diameter: size, segments: 12 }, scene);
      m.position = W(v);
      const mm = new StandardMaterial(name, scene);
      mm.emissiveColor = Color3.FromHexString(color);
      mm.disableLighting = true;
      m.material = mm;
      this.add(m, { shadow: false, receive: false });
      return m;
    };
    marker("volata", plaza.muzzle, "#d9a441", 0.8);
    marker("cinepresa", plaza.camera.pos, "#f2efe6", 0.9);
    marker("staccionata", plaza.fence.pos, "#f2efe6", 0.9);
    marker("cordolo", curbPoint(env), "#c9c2b4");
    marker("Main", { s: env.tagueS, y: env.tagueY, z: env.tagueZ }, "#c9c2b4");

    this.addLabel("Finestra SE, 6° piano", () => W(plaza.muzzle).add(new Vector3(0, 2, 0)), "brass");
    for (const l of city.labels) this.addLabel(l.text, () => W(l.at), l.text === "Deposito (TSBD)" ? "" : "mute");
    this.addLabel("Dal-Tex · postazione (schema)", () => W({ s: env.daltexS, y: env.daltexY, z: env.daltexZ + 3 }), "mute");
    this.addLabel("Zapruder", () => W(cam).add(new Vector3(0, 2, 0)));
    this.addLabel("Staccionata", () => W(f).add(new Vector3(0, 3, 0)));
    this.addLabel("Quercia", () => W(crown.center).add(new Vector3(0, crown.r + 2, 0)));
    this.addLabel("Sottopasso", () => W(under.label));
    this.addLabel("Cordolo sud", () => W(curbPoint(env)).add(new Vector3(0, 2, 0)), "mute");
    this.addLabel("Main · orecchio", () => W({ s: env.tagueS, y: env.tagueY, z: env.tagueZ + 3 }), "mute");
    this.addLabel("Houston", () => W({ s: -46, y: 150, z: terrainZ(-46, 150, over) + 2 }), "mute");
    this.addLabel("Elm", () => W({ s: 380, y: 0, z: terrainZ(380, 0, over) + 1 }), "mute");
    this.addLabel("Auto presidenziale", () => (this.state ? W(eventPose(this.state.frame, this.state.env, this.state.plaza.overpassS).world).add(new Vector3(0, 6, 0)) : null), "ink");
  }

  // -------------------------------------------------------------- corteo

  private mannequin(name: string, mat: PBRMaterial, headMat: PBRMaterial, parent: TransformNode) {
    const body = MeshBuilder.CreateCapsule(name, { radius: 0.75, height: 2.6, tessellation: 12 }, this.scene);
    body.material = mat;
    body.parent = parent;
    const head = MeshBuilder.CreateSphere(`${name} capo`, { diameter: 0.75, segments: 16 }, this.scene);
    head.material = headMat;
    head.parent = parent;
    this.shadows.addShadowCaster(body);
    this.shadows.addShadowCaster(head);
    body.receiveShadows = true;
    head.receiveShadows = true;
    return { body, head };
  }

  private buildVehicles() {
    // SS-100-X: prima la carrozzeria procedurale (proporzioni), poi quella costruita in Blender (public/models), che la
    // sostituisce appena caricata. Bandierine, parabrezza, cornice, specchietto e strapuntini restano della scena.
    const body = new TransformNode("carrozzeria procedurale", this.scene);
    body.parent = this.car;
    buildOpenCar(this.ctx, body, { color: "#18213a", length: 21, wheelbase: 13, flags: false, seat: "#2a3550" });
    buildOpenCar(this.ctx, this.car, { color: "#18213a", length: 21, wheelbase: 13, flags: true, flagsOnly: true, seat: "#2a3550" });
    void loadCarModel(this.scene, this.car, `${import.meta.env.BASE_URL}models/ss100x`)
      .then((meshes) => {
        for (const m of meshes) {
          this.shadows.addShadowCaster(m);
          m.receiveShadows = true;
        }
        body.dispose(false, false);
      })
      .catch((e: unknown) => console.warn("SS-100-X da Blender non caricata, resta quella procedurale:", e));
    // Auto di scorta, con agenti in piedi sulle pedane (schema); la carrozzeria da Blender la sostituisce appena caricata.
    this.followBody = new TransformNode("auto di scorta procedurale", this.scene);
    this.followBody.parent = this.followCar;
    buildOpenCar(this.ctx, this.followBody, { color: "#202326", length: 20, runningBoards: true, seat: "#3a3a3a" });
    const agentMat = this.mat("abito agenti", "#2f3238", 0.85);
    [[1.8, 3.55], [-3.2, 3.55], [1.8, -3.55], [-3.2, -3.55]].forEach(([x, z], i) => {
      const f = figureMesh(this.ctx, `agente in piedi ${i}`);
      f.material = agentMat;
      f.position = new Vector3(x!, 1.35, z!);
      f.parent = this.followCar;
      this.shadows.addShadowCaster(f);
      this.agentNodes.push(f);
    });
    const skin = this.mat("manichino", "#d6c3a8", 0.7);
    // Occupanti: i volumi visibili sono gli stessi del calcolo balistico (src/forense/body.ts).
    for (const occ of OCCUPANTS) {
      const m = this.mat(`corpo ${occ.id}`, idColor(occ), 0.7);
      this.bodyMats.push(m);
      const meshes = partsOf(occ, 200, { ...this.defaultEnvForBuild() }).map((part) => {
        const mesh = this.shapeMesh(`${occ.label} · ${part.part}`, part.shape, m);
        mesh.parent = this.carFrame;
        this.shadows.addShadowCaster(mesh);
        mesh.receiveShadows = true;
        return mesh;
      });
      this.bodyMeshes.push({ occ, meshes });
    }
    {
      const seatMat = this.mat("strapuntino", "#2a3550", 0.85);
      const w = JUMP_SEAT.widthIn / 12;
      const dpt = JUMP_SEAT.depthIn / 12;
      for (const side of [1, -1] as const) {
        const cushion = MeshBuilder.CreateBox(`strapuntino ${side > 0 ? "destro" : "sinistro"}`, { width: dpt, depth: w, height: 0.33 }, this.scene);
        const back = MeshBuilder.CreateBox(`schienale strapuntino ${side > 0 ? "destro" : "sinistro"}`, { width: 0.12, depth: w, height: 1.1 }, this.scene);
        for (const m of [cushion, back]) {
          m.material = seatMat;
          m.parent = this.carFrame;
          this.shadows.addShadowCaster(m);
          m.receiveShadows = true;
        }
        this.jumpSeats.push({ side, cushion, back });
      }
    }
    const uniform = this.mat("divisa", "#3c4a5c", 0.8);
    for (let i = 0; i < 4; i++) {
      const n = new TransformNode(`moto${i}`, this.scene);
      buildMotorcycle(this.ctx, n, uniform, skin);
      this.bikes.push(n);
    }
  }

  private placeMotorcade(st: SceneState, frame: number) {
    const env = st.env;
    const pitch = Math.atan(ANCHORS.tanGrade);
    // Sistema dell'auto posato sulla curva di Elm: rotta psi e spostamento laterale (model.ts, elmcurve.ts).
    const over = st.plaza.overpassS;
    const pose = eventPose(frame, env, over);
    this.carFrame.rotation.y = pose.psi;
    this.carFrame.computeWorldMatrix(true);
    const rotCar = Vector3.TransformCoordinates(W(pose.car), Matrix.RotationY(pose.psi));
    this.carFrame.position = W(pose.world).subtract(rotCar);
    const rear = pose.car;
    const curve = (env.elmCurve ?? 1) >= 0.5;
    // L'auto: retro 7 ft dietro il punto dorso, muso 14 ft avanti (come nella pianta del banco).
    const cs = rear.s + 3.5;
    const cy = carCenterY(env);
    this.car.position = W({ s: cs, y: cy, z: -cs * ANCHORS.tanGrade });
    this.car.rotation.z = -pitch;
    // Auto di scorta e moto sullo stesso percorso (Main, Houston, Elm): quota della strada sotto di loro.
    const zOn = (st0: number, q: { s: number; y: number }) => (st0 >= 0 || !curve ? -st0 * ANCHORS.tanGrade : terrainZ(Math.max(q.s, -46), q.y, over));
    // sul percorso tarato la stazione del corteo è quella «estesa» (route.ts); lo scarto fra i veicoli resta in piedi
    const est = eventStation(frame, env);
    const fcS = est + 3.5 - 28;
    const fc = routeAt(fcS, cy - env.yTrack, env);
    this.followCar.position = W({ s: fc.s, y: fc.y, z: zOn(fcS, fc) });
    this.followCar.rotation.z = -pitch;
    this.followCar.rotation.y = fc.psi;
    const offsets: [number, number][] = [
      [-9, 9],
      [-9, -9],
      [-16, 10],
      [-16, -10],
    ];
    this.bikes.forEach((b, i) => {
      const [ds, dy] = offsets[i]!;
      const s = est + ds;
      const q = routeAt(s, cy + dy - env.yTrack, env);
      b.position = W({ s: q.s, y: q.y, z: zOn(s, q) });
      b.rotation.z = -pitch;
      b.rotation.y = q.psi;
    });
    this.placeHeadMarks(st, frame);
    {
      // Strapuntini: schienale subito dietro il dorso del Governatore, seduta sotto le cosce, fascia laterale dalle misure.
      const a = anterioreCar(frame, env);
      const band = jumpSeatBand();
      const cy = carCenterY(env);
      const dpt = JUMP_SEAT.depthIn / 12;
      const top = a.z - 1.55 - 0.27;
      for (const js of this.jumpSeats) {
        const y = cy + (js.side * band.centerIn) / 12;
        const s0 = a.s - 0.12;
        js.cushion.position = W({ s: s0 + dpt / 2, y, z: top - 0.165 });
        js.back.position = W({ s: s0 - 0.06, y, z: top + 0.55 });
      }
    }
    for (const b of this.bodyMeshes) {
      const parts = partsOf(b.occ, frame, env);
      parts.forEach((part, i) => this.placeShape(b.meshes[i]!, part.shape));
      this.placeDress(b.occ, parts, st);
    }
    const shift = station(frame);
    for (const w of [...this.woundNodes, ...this.fragNodes]) {
      if (w.node.name === "retroproiezione") continue; // retta nella piazza, non segue l'auto
      const d = shift - station(w.frame);
      w.node.position.x = d;
      w.node.position.y = -d * ANCHORS.tanGrade;
    }
    if (this.xrayApplied !== st.xray) {
      this.xrayApplied = st.xray;
      // Con le persone caricate i volumi del calcolo vestono gli abiti; ai raggi X tornano trasparenti con i colori
      // di riconoscimento, la testa modellata sparisce e resta la sfera del calcolo.
      const dressed = !!this.people && !st.xray;
      this.bodyMats.forEach((m, i) => {
        m.alpha = st.xray ? 0.28 : 1;
        m.transparencyMode = st.xray ? PBRMaterial.MATERIAL_ALPHABLEND : PBRMaterial.MATERIAL_OPAQUE;
        const occ = OCCUPANTS[i]!;
        m.albedoColor = Color3.FromHexString(dressed ? OUTFIT[occ.id]!.suit : idColor(occ)).toLinearSpace();
      });
      for (const b of this.bodyMeshes) {
        const head = b.meshes[0];
        if (head) {
          head.isVisible = !dressed;
          for (const c of head.getChildMeshes()) c.isVisible = !dressed;
        }
      }
      for (const d of this.dress.values()) for (const n of [d.head, ...d.legs, ...d.hands]) n.setEnabled(dressed || n !== d.head);
      if (this.headMarks) this.headMarks.nose.isVisible = !dressed;
    }
  }

  /** Volto e fori anatomici sulla testa del Presidente, secondo la postura dei parametri terminali. */
  private placeHeadMarks(st: SceneState, frame: number) {
    if (!this.headMarks) {
      const mk = (name: string, color: Color3, d: number) => {
        const m = MeshBuilder.CreateSphere(name, { diameter: d, segments: 8 }, this.scene);
        const mm = new StandardMaterial(`${name}Mat`, this.scene);
        mm.emissiveColor = color;
        mm.disableLighting = true;
        m.material = mm;
        return m;
      };
      const nose = MeshBuilder.CreateCylinder("volto", { diameterTop: 0, diameterBottom: 0.12, height: 0.18, tessellation: 8 }, this.scene);
      nose.material = this.mat("volto", "#d6c3a8", 0.7);
      this.headMarks = { entry: mk("foro d'ingresso", new Color3(1, 0.3, 0.2), 0.07), exit: mk("foro d'uscita", new Color3(0.3, 1, 0.4), 0.12), nose };
      for (const m of [this.headMarks.entry, this.headMarks.exit, nose]) m.parent = this.carFrame;
    }
    const tp = st.terminal;
    const pose = { yawDeg: tp.headYawDeg, pitchDeg: tp.headPitchDeg, rollDeg: tp.headRollDeg };
    const c = capoCar(frame, st.env);
    const center = { s: c.s + 0.05, y: c.y, z: c.z };
    const r = 0.31;
    const { entry, exit } = anatomicalDirs(pose, anatomyFor(tp.entryHigh));
    const { F } = headAxes(pose);
    const at = (d: { s: number; y: number; z: number }, k = r) => W({ s: center.s + d.s * k, y: center.y + d.y * k, z: center.z + d.z * k });
    this.headMarks.entry.position = at(entry, r + 0.01);
    this.headMarks.exit.position = at(exit, r + 0.01);
    const nosePos = at(F, r + 0.07);
    this.headMarks.nose.position = nosePos;
    const dir = W(F).subtract(W({ s: 0, y: 0, z: 0 })).normalize();
    const up = new Vector3(0, 1, 0);
    const axis = Vector3.Cross(up, dir);
    const ang = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(up, dir))));
    this.headMarks.nose.rotationQuaternion = axis.length() < 1e-6 ? Quaternion.Identity() : Quaternion.RotationAxis(axis.normalize(), ang);
  }

  /**
   * Dettagli da Blender sul deposito e sul Dal-Tex: lesene ogni due campate, marcapiani sopra il piano terra e sotto
   * l'ultimo piano, archi sulle finestre dell'ultimo piano del deposito, scala antincendio sulla facciata ovest del
   * Dal-Tex. Pezzi generici, posati sulle facciate OSM: non rilievi dei serramenti veri.
   */
  private buildFacadeDetails(facades: { id: number; name: string | null; pts: [number, number][]; zRef: number; top: number; floors: number; fh: number }[]) {
    const K = this.kit;
    if (!K) return;
    const piers: Matrix[] = [];
    const bands: Matrix[] = [];
    const arches: Matrix[] = [];
    const stairs: Matrix[] = [];
    const up = new Vector3(0, 1, 0);
    for (const f of facades) {
      const isTsbd = f.name === "Texas School Book Depository";
      const isDaltex = f.name === "Dal-Tex";
      if (!isTsbd && !isDaltex) continue;
      let area = 0;
      f.pts.forEach(([s0, y0], i) => {
        const [s1, y1] = f.pts[(i + 1) % f.pts.length]!;
        area += s0 * y1 - s1 * y0;
      });
      const base = f.zRef;
      for (let i = 0; i < f.pts.length; i++) {
        let [s0, y0] = f.pts[i]!;
        let [s1, y1] = f.pts[(i + 1) % f.pts.length]!;
        const L = Math.hypot(s1 - s0, y1 - y0);
        if (L < 30) continue;
        // normale uscente in pianta; il lato va percorso in modo che (lungo, su, fuori) sia una terna destrorsa
        let a = { s: (s1 - s0) / L, y: (y1 - y0) / L };
        let n = area > 0 ? { s: a.y, y: -a.s } : { s: -a.y, y: a.s };
        if (Math.abs(n.s - a.y) > 1e-6 || Math.abs(n.y + a.s) > 1e-6) {
          [s0, y0, s1, y1] = [s1, y1, s0, y0];
          a = { s: -a.s, y: -a.y };
          n = { s: a.y, y: -a.s };
        }
        const q = Quaternion.RotationQuaternionFromAxis(new Vector3(a.s, 0, -a.y), up, new Vector3(n.s, 0, -n.y));
        const at = (t: number, z: number) => W({ s: s0 + a.s * t, y: y0 + a.y * t, z });
        // lesene ogni 20 ft (due campate della texture), dagli spigoli
        for (let t = 0; t <= L + 0.01; t += 20) piers.push(Matrix.Compose(new Vector3(1, f.top - base + 2, 1), q, at(Math.min(t, L), base - 2)));
        // marcapiani: sopra il piano terra e sotto l'ultimo piano
        for (const z of [base + f.fh, base + (f.floors - 1) * f.fh]) bands.push(Matrix.Compose(new Vector3(L, 1, 1), q, at(L / 2, z - 0.6)));
        // archi sulle finestre dell'ultimo piano del deposito (una finestra per campata di 10 ft)
        if (isTsbd) {
          const k = f.fh / 12.5;
          const impost = base + (f.floors - 1) * f.fh + 9.4 * k;
          for (let t = 5; t < L - 2; t += 10) {
            if (t % 20 === 0) continue;
            arches.push(Matrix.Compose(new Vector3(k, k, 1), q, at(t, impost)));
          }
        }
        // scala antincendio del Dal-Tex sul lato verso la piazza (ovest), al centro: schema
        if (isDaltex && n.s > 0.6 && n.y > 0) {
          const k = f.fh / 11;
          for (let fl = 1; fl < f.floors; fl++) stairs.push(Matrix.Compose(new Vector3(1, k, 1), q, at(L / 2, base + fl * f.fh)));
        }
      }
    }
    K.thin("lesena", this.static_, piers);
    K.thin("fascia", this.static_, bands);
    K.thin("arco", this.static_, arches);
    K.thin("scala antincendio", this.static_, stairs);
  }

  /** Auto di scorta e moto da Blender al posto di quelle procedurali. */
  private dressVehicles() {
    const V = this.vehicles;
    if (!V) return;
    this.followBody?.dispose(false, false);
    this.followBody = null;
    V.instance("scorta", this.followCar, {}, "auto di scorta");
    for (const b of this.bikes) {
      for (const c of b.getChildren()) c.dispose(false, false);
      V.instance("moto", b, {}, "moto della scorta");
    }
  }

  /** Teste, polpacci con scarpe e mani sugli occupanti; agenti in piedi sull'auto di scorta. */
  private dressPeople() {
    const P = this.people;
    if (!P) return;
    for (const occ of OCCUPANTS) {
      const o = OUTFIT[occ.id]!;
      const head = P.instance(o.woman ? "capo donna" : "capo uomo", this.carFrame, { pelle: o.skin, capelli: o.hair }, `${occ.label} · testa`);
      const legs = [0, 1].map((i) => P.instance("gamba seduta", this.carFrame, { abiti: o.legs ?? o.suit, pelle: o.skin }, `${occ.label} · gamba ${i}`));
      const hands = [0, 1].map((i) => P.instance("mano", this.carFrame, { pelle: o.skin }, `${occ.label} · mano ${i}`));
      this.dress.set(occ.id, { head, legs, hands });
    }
    for (const a of this.agentNodes) {
      const at = a.position.clone();
      this.shadows.removeShadowCaster(a);
      a.dispose();
      const n = P.instance("in piedi uomo", this.followCar, { abiti: "#2f3238", pelle: "#d9ad8c", capelli: "#2e2118" }, "agente in piedi");
      n.position = at;
    }
    this.agentNodes = [];
  }

  private placeDress(occ: (typeof OCCUPANTS)[number], parts: ReturnType<typeof partsOf>, st: SceneState) {
    const d = this.dress.get(occ.id);
    if (!d) return;
    const env = st.env;
    const wd = (v: Vec) => new Vector3(v.s, v.z, -v.y);
    const capo = parts.find((p) => p.part === "capo")?.shape;
    if (capo?.kind === "sfera") {
      let F: Vec = { s: 1, y: 0, z: 0 };
      let U: Vec = { s: 0, y: 0, z: 1 };
      let Rt: Vec = { s: 0, y: 1, z: 0 };
      if (occ.anchor === "dorso") {
        const tp = st.terminal;
        ({ F, U, Rt } = headAxesOf({ yawDeg: tp.headYawDeg, pitchDeg: tp.headPitchDeg, rollDeg: tp.headRollDeg }));
      } else if (occ.anchor === "anteriore") {
        const yaw = ((env.connallyYawDeg ?? 0) * Math.PI) / 180;
        F = { s: Math.cos(yaw), y: Math.sin(yaw), z: 0 };
        Rt = { s: -Math.sin(yaw), y: Math.cos(yaw), z: 0 };
      }
      d.head.position = W(capo.c);
      d.head.rotationQuaternion = Quaternion.RotationQuaternionFromAxis(wd(F), wd(U), wd({ s: -Rt.s, y: -Rt.y, z: -Rt.z }));
      d.head.scaling.setAll(capo.r / 0.31);
    }
    const thighs = parts.filter((p) => p.part.startsWith("coscia"));
    thighs.forEach((t, i) => {
      const leg = d.legs[i];
      if (!leg || t.shape.kind !== "capsula") return;
      const k = t.shape.b;
      const dir = { s: t.shape.b.s - t.shape.a.s, y: t.shape.b.y - t.shape.a.y };
      const floor = -k.s * ANCHORS.tanGrade + 1.62;
      leg.position = W(k);
      leg.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), Math.atan2(dir.y, dir.s));
      leg.scaling = new Vector3(1, Math.max(0.45, Math.min(1.3, (k.z - floor) / 1.46)), 1);
    });
    const arms = parts.filter((p) => p.part.startsWith("braccio"));
    arms.forEach((a, i) => {
      const hand = d.hands[i];
      if (!hand || a.shape.kind !== "capsula") return;
      const dir = { s: a.shape.b.s - a.shape.a.s, y: a.shape.b.y - a.shape.a.y };
      hand.position = W(a.shape.b);
      hand.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), Math.atan2(dir.y, dir.s));
    });
  }

  private defaultEnvForBuild() {
    return this.state?.env ?? { fps: 18.3, v0: 2160, tempF: 65, pressureInHg: 29.35, windMph: 16, windFromDeg: 250, elmAzimuthDeg: 212.5, boltMinS: 2.3, hRef: 4, headUp: 0.85, yTrack: 1.6, connallyFwd: 2, connallyLat: -0.5, connallyDn: 0.35, foliageScale: 1, curbS: 420, curbY: -20, toleranceIn: 8, daltexS: -90, daltexY: 8, daltexZ: 24, tagueS: 460, tagueY: -70, tagueZ: 2, slumpFrame: 290, slumpLeft: 0.9, slumpDown: 1.0 };
  }

  /** Mesh unitaria per una forma: le dimensioni reali si applicano in placeShape. */
  private shapeMesh(name: string, shape: Shape, mat: PBRMaterial): Mesh {
    const m =
      shape.kind === "sfera"
        ? MeshBuilder.CreateSphere(name, { diameter: 2, segments: 16 }, this.scene)
        : MeshBuilder.CreateCylinder(name, { diameter: 2, height: 1, tessellation: 16 }, this.scene);
    m.material = mat;
    m.rotationQuaternion = Quaternion.Identity();
    if (shape.kind === "capsula") {
      // Calotte della capsula come figli, scalate con il raggio.
      for (const end of [-0.5, 0.5]) {
        const cap = MeshBuilder.CreateSphere(`${name} calotta`, { diameter: 2, segments: 12 }, this.scene);
        cap.material = mat;
        cap.parent = m;
        cap.metadata = { end };
        this.shadows.addShadowCaster(cap);
      }
    }
    return m;
  }

  private placeShape(m: Mesh, shape: Shape) {
    if (shape.kind === "sfera") {
      m.position = W(shape.c);
      m.scaling.setAll(shape.r);
      return;
    }
    const a = W(shape.a);
    const b = W(shape.b);
    const axis = b.subtract(a);
    const L = Math.max(1e-4, axis.length());
    m.position = a.add(b).scale(0.5);
    m.scaling = new Vector3(shape.r, L, shape.r);
    const up = new Vector3(0, 1, 0);
    const dir = axis.scale(1 / L);
    const dot = Vector3.Dot(up, dir);
    if (dot > 0.9999) m.rotationQuaternion = Quaternion.Identity();
    else if (dot < -0.9999) m.rotationQuaternion = Quaternion.RotationAxis(new Vector3(1, 0, 0), Math.PI);
    else m.rotationQuaternion = Quaternion.RotationAxis(Vector3.Cross(up, dir).normalize(), Math.acos(dot));
    for (const c of m.getChildMeshes()) {
      const end = (c.metadata as { end: number }).end;
      c.position = new Vector3(0, end, 0);
      // il genitore è scalato (r, L, r): la calotta deve restare una sfera di raggio r
      c.scaling = new Vector3(1, shape.r / L, 1);
    }
  }

  // -------------------------------------------------------------- traiettorie

  private buildTrajectories(st: SceneState) {
    for (const m of this.trajMeshes) m.dispose(false, true);
    this.trajMeshes = [];
    for (const b of this.bullets) b.dispose(false, true);
    this.bullets = [];
    const scene = this.scene;
    const mk = (name: string, pts: Vector3[], color: Color3, dashed: boolean): LinesMesh => {
      const l = dashed
        ? MeshBuilder.CreateDashedLines(name, { points: pts, dashSize: 3, gapSize: 2, dashNb: Math.max(20, pts.length * 2) }, scene)
        : MeshBuilder.CreateLines(name, { points: pts }, scene);
      l.color = color;
      l.isPickable = false;
      this.trajMeshes.push(l);
      return l;
    };
    const brass = Color3.FromHexString("#e0b04f");
    const pale = Color3.FromHexString("#eef3ff");
    const oxide = Color3.FromHexString("#d0573f");
    const bulletMat = new StandardMaterial("proiettile", scene);
    bulletMat.emissiveColor = new Color3(1, 0.85, 0.5);
    bulletMat.disableLighting = true;
    const addSet = (r: ThesisResult, color: Color3, dashed: boolean, tag: string) => {
      for (const shot of r.shots) {
        const pts = shot.samples.map((x) => W(x.pos));
        pts.push(W(shot.target));
        mk(`traiettoria ${tag} Z${shot.frame}`, pts, color, dashed);
        const hit = MeshBuilder.CreateTorus("impatto", { diameter: 1.2, thickness: 0.12, tessellation: 24 }, scene);
        hit.position = W(shot.target);
        const hm = new StandardMaterial("impattoMat", scene);
        hm.emissiveColor = color;
        hm.disableLighting = true;
        hit.material = hm;
        this.trajMeshes.push(hit);
        const b = MeshBuilder.CreateSphere("proiettile", { diameter: 0.5, segments: 8 }, scene);
        b.material = bulletMat;
        b.setEnabled(false);
        b.metadata = { shot, tag };
        this.bullets.push(b);
      }
    };
    if (st.show !== "b") addSet(st.a, brass, false, "A");
    if (st.show !== "a") addSet(st.b, pale, true, "B");
    for (const w of this.woundNodes) w.node.dispose(false, true);
    this.woundNodes = [];
    const entryMat = new StandardMaterial("entrata", scene);
    entryMat.emissiveColor = Color3.FromHexString("#ff5a3c");
    entryMat.disableLighting = true;
    const exitMat = new StandardMaterial("uscita", scene);
    exitMat.emissiveColor = Color3.FromHexString("#58e07a");
    exitMat.disableLighting = true;
    const addWounds = (traces: BodyTrace[], color: Color3) => {
      for (const tr of traces) {
        const node = new TransformNode(`ferite Z${tr.frame}`, scene);
        node.parent = this.carFrame;
        for (const p of tr.passages) {
          const e = MeshBuilder.CreateSphere("entrata", { diameter: 0.16, segments: 8 }, scene);
          e.position = W(p.entry);
          e.material = entryMat;
          e.parent = node;
          const x = MeshBuilder.CreateSphere("uscita", { diameter: 0.16, segments: 8 }, scene);
          x.position = W(p.exit);
          x.material = exitMat;
          x.parent = node;
          const seg = MeshBuilder.CreateTube("tratto interno", { path: [W(p.entry), W(p.exit)], radius: 0.035 }, scene);
          const sm = new StandardMaterial("trattoMat", scene);
          sm.emissiveColor = color;
          sm.disableLighting = true;
          seg.material = sm;
          seg.parent = node;
        }
        for (const h of tr.carHits) {
          const k = MeshBuilder.CreateSphere("impatto auto", { diameter: 0.14, segments: 8 }, scene);
          k.position = W(h.point);
          const km = new StandardMaterial("impattoAutoMat", scene);
          km.emissiveColor = h.wouldPierce ? new Color3(1, 0.2, 0.9) : new Color3(1, 0.9, 0.2);
          km.disableLighting = true;
          k.material = km;
          k.parent = node;
        }
        // Percorso terminale nel riferimento dell'auto, colorato per velocità:
        // bianco-giallo veloce, arancio, rosso lento.
        const pts = tr.path.filter((q) => q.v > 0);
        if (pts.length > 1) {
          const vmax = Math.max(...pts.map((q) => q.v));
          const col = (v: number) => {
            const k = Math.max(0, Math.min(1, v / Math.max(1, vmax)));
            return new Color4(1, 0.25 + 0.7 * k, 0.15 + 0.6 * k * k, 1);
          };
          const l = MeshBuilder.CreateLines("percorso terminale", { points: pts.map((q) => W(q.p)), colors: pts.map((q) => col(q.v)) }, scene);
          l.parent = node;
        }
        // Cono di incertezza (2σ) all'uscita dal primo corpo.
        if (tr.cone && tr.cone.sigmaDeg > 0.05) {
          const c = tr.cone;
          const L = Math.min(12, c.lengthFt);
          const half = Math.tan((2 * c.sigmaDeg * Math.PI) / 180) * L;
          const cone = MeshBuilder.CreateCylinder("cono 2σ", { diameterTop: 2 * half, diameterBottom: 0.02, height: L, tessellation: 24 }, scene);
          const from = W(c.from);
          const dir = W({ s: c.dir.s, y: c.dir.y, z: c.dir.z });
          cone.position = from.add(dir.scale(L / 2));
          const up = new Vector3(0, 1, 0);
          const axis = Vector3.Cross(up, dir);
          const ang = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(up, dir))));
          cone.rotationQuaternion = axis.length() < 1e-6 ? Quaternion.Identity() : Quaternion.RotationAxis(axis.normalize(), ang);
          const cm = new StandardMaterial("conoMat", scene);
          cm.emissiveColor = new Color3(1, 0.6, 0.3);
          cm.alpha = 0.16;
          cm.disableLighting = true;
          cm.backFaceCulling = false;
          cone.material = cm;
          cone.parent = node;
        }
        this.woundNodes.push({ node, frame: tr.frame });
      }
    };
    if (st.show !== "b") addWounds(st.bodiesA, brass);
    if (st.show !== "a") addWounds(st.bodiesB, pale);
    if (st.show2004) {
      const sets = st.show === "b" ? [st.b2004] : st.show === "a" ? [st.a2004] : [st.a2004, st.b2004];
      for (const set of sets) for (const c of set) mk(`2004 Z${c.frame}`, c.path2004.map(W), oxide, true);
    }
  }

  private placeBullets(st: SceneState, frame: number) {
    const t = frame / st.env.fps;
    for (const b of this.bullets) {
      const shot = b.metadata.shot as ThesisResult["shots"][number];
      const tt = t - shot.muzzleTime;
      if (tt < 0 || tt > shot.tof) {
        b.setEnabled(false);
        continue;
      }
      const sm = shot.samples;
      let i = 1;
      while (i < sm.length - 1 && sm[i]!.t < tt) i++;
      const a = sm[i - 1]!;
      const c = sm[i]!;
      const k = c.t > a.t ? (tt - a.t) / (c.t - a.t) : 0;
      const p = { s: a.pos.s + (c.pos.s - a.pos.s) * k, y: a.pos.y + (c.pos.y - a.pos.y) * k, z: a.pos.z + (c.pos.z - a.pos.z) * k };
      b.position = W(p);
      b.metadata.vel = W(c.vel);
      b.setEnabled(true);
    }
    if (this.crownCalc && this.state) this.crownCalc.isVisible = this.state.showCrown;
  }

  // -------------------------------------------------------------- frammenti

  private buildFragments(st: SceneState) {
    this.fragNodes = this.fragNodes.filter((f) => {
      if (f.node.name === "retroproiezione") return true;
      f.node.dispose(false, true);
      return false;
    });
    const colors: Record<string, Color3> = {
      "incrina il parabrezza": new Color3(1, 0.92, 0.2),
      "fora il parabrezza": new Color3(1, 0.2, 0.9),
      "segno lieve sul vetro": new Color3(0.9, 0.9, 0.6),
      "ammacca la cornice": new Color3(1, 0.55, 0.1),
      "tocca la cornice": new Color3(0.9, 0.7, 0.5),
      specchietto: new Color3(0.8, 0.8, 1),
      "nel corpo": new Color3(0.9, 0.15, 0.15),
      "esce dall'auto": new Color3(0.95, 0.95, 0.95),
      "sul pianale": new Color3(0.55, 0.55, 0.55),
      "nella fiancata": new Color3(0.35, 0.45, 0.75),
    };
    for (const f of st.fragments) {
      if ((f.side === "a" && st.show === "b") || (f.side === "b" && st.show === "a")) continue;
      const node = new TransformNode(`frammenti Z${f.frame}`, this.scene);
      node.parent = this.carFrame;
      for (const fr of f.run.fragments) {
        const col = colors[fr.outcome] ?? new Color3(1, 1, 1);
        if (fr.path.length > 1) {
          const l = MeshBuilder.CreateLines("frammento", { points: fr.path.map(W) }, this.scene);
          l.color = col;
          l.parent = node;
        }
        for (const e of fr.events) {
          const em = MeshBuilder.CreateSphere("urto", { diameter: 0.07, segments: 6 }, this.scene);
          em.position = W(e.point);
          const mm = new StandardMaterial("urtoMat", this.scene);
          mm.emissiveColor = colors[e.kind] ?? new Color3(1, 1, 1);
          mm.disableLighting = true;
          em.material = mm;
          em.parent = node;
        }
        const end = MeshBuilder.CreateSphere("frammento fine", { diameter: 0.05 + 0.012 * Math.cbrt(fr.grains) * 3, segments: 6 }, this.scene);
        end.position = W(fr.point);
        const m = new StandardMaterial("frammentoMat", this.scene);
        m.emissiveColor = col;
        m.disableLighting = true;
        end.material = m;
        end.parent = node;
      }
      this.fragNodes.push({ node, frame: f.frame });
    }
  }

  // -------------------------------------------------------------- parabrezza e reperti

  /** Coordinate locali dell'auto: x avanti dal centro, y su dal piano stradale, z = −y del banco. */
  private wsLocal(tp: TerminalParams) {
    const G = wsGeometry(tp);
    const st = Math.sin(G.tilt);
    const ct = Math.cos(G.tilt);
    const bottom = new Vector3(G.bottomX, G.bottomZ, 0);
    const top = new Vector3(G.topX, G.topZ, 0);
    return { bottom, top, st, ct, halfW: G.halfW };
  }

  private wsNode?: TransformNode;
  private wsKey = "";

  private buildWindshield(tp: TerminalParams) {
    const L = CAR_LAYOUT;
    this.wsNode?.dispose(false, true);
    const node = new TransformNode("parabrezza e cornice", this.scene);
    node.parent = this.car;
    this.wsNode = node;
    const { bottom, top, st, ct, halfW } = this.wsLocal(tp);
    const glass = new PBRMaterial("vetro parabrezza", this.scene);
    glass.albedoColor = new Color3(0.6, 0.68, 0.72);
    glass.alpha = 0.22;
    glass.roughness = 0.03;
    glass.metallic = 0.1;
    glass.backFaceCulling = false;
    const pane = MeshBuilder.CreateRibbon(
      "parabrezza",
      { pathArray: [[bottom.add(new Vector3(0, 0, -halfW)), bottom.add(new Vector3(0, 0, halfW))], [top.add(new Vector3(0, 0, -halfW)), top.add(new Vector3(0, 0, halfW))]], sideOrientation: Mesh.DOUBLESIDE },
      this.scene,
    );
    pane.material = glass;
    pane.parent = node;
    const chrome = this.mat("cromo", "#d8dade", 0.12, 1);
    const topBar = MeshBuilder.CreateTube("cornice cromata", { path: [top.add(new Vector3(0, L.chromeR, -halfW)), top.add(new Vector3(0, L.chromeR, halfW))], radius: L.chromeR, tessellation: 10 }, this.scene);
    topBar.material = chrome;
    topBar.parent = node;
    for (const z of [-halfW, halfW]) {
      const post = MeshBuilder.CreateTube("montante", { path: [bottom.add(new Vector3(0, 0, z)), top.add(new Vector3(0, 0, z))], radius: 0.05, tessellation: 8 }, this.scene);
      post.material = chrome;
      post.parent = node;
    }
    const mirror = MeshBuilder.CreateBox("specchietto", { width: 0.08, height: 0.22, depth: 0.7 }, this.scene);
    mirror.position = top.add(new Vector3(st * 0.35 - ct * 0.15, -ct * 0.35 - st * 0.15, 0));
    mirror.material = chrome;
    mirror.parent = node;
  }

  private buildMarks(tp: TerminalParams) {
    this.marksNode?.dispose(false, true);
    for (const l of this.markLabels) l.el.remove();
    this.markLabels = [];
    const node = new TransformNode("reperti", this.scene);
    node.parent = this.car;
    this.marksNode = node;
    const L = CAR_LAYOUT;
    const { top, st, ct, halfW } = this.wsLocal(tp);
    const down = tp.crackFromTopIn / 12;
    const crack = top.add(new Vector3(st * down, -ct * down, -(-halfW + tp.crackFromLeftIn / 12)));
    const dent = top.add(new Vector3(0, 2 * L.chromeR, -tp.dentRightIn / 12));
    const crackMat = new StandardMaterial("incrinatura", this.scene);
    crackMat.emissiveColor = new Color3(1, 1, 1);
    crackMat.disableLighting = true;
    // Incrinatura a stella: quattro trattini incrociati sul piano del vetro.
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      const dir = new Vector3(-st * Math.cos(a), ct * Math.cos(a), Math.sin(a)).scale(0.12);
      const l = MeshBuilder.CreateTube("incrinatura", { path: [crack.subtract(dir), crack.add(dir)], radius: 0.008 }, this.scene);
      l.material = crackMat;
      l.parent = node;
    }
    const dentMat = new StandardMaterial("ammaccatura", this.scene);
    dentMat.emissiveColor = new Color3(1, 0.25, 0.2);
    dentMat.disableLighting = true;
    const d = MeshBuilder.CreateSphere("ammaccatura", { diameter: 0.09, segments: 8 }, this.scene);
    d.position = dent;
    d.material = dentMat;
    d.parent = node;
    const el1 = document.createElement("div");
    el1.className = "scene-label mute";
    el1.textContent = "Piombo e crepe nel parabrezza · Frazier: 13½ in dall'alto, 23 in da sinistra";
    this.overlay.appendChild(el1);
    const el2 = document.createElement("div");
    el2.className = "scene-label mute";
    el2.textContent = "Ammaccatura della cornice · lato documentato, distanza schema";
    this.overlay.appendChild(el2);
    this.markLabels.push({ el: el1, pos: () => Vector3.TransformCoordinates(crack, this.car.getWorldMatrix()).add(new Vector3(0, 0.3, 0)) });
    this.markLabels.push({ el: el2, pos: () => Vector3.TransformCoordinates(dent, this.car.getWorldMatrix()).add(new Vector3(0, 0.6, 0)) });
  }

  // -------------------------------------------------------------- testimoni e acustica

  private buildWitnesses(st: SceneState) {
    this.witnessNode?.dispose(false, true);
    for (const l of this.witnessLabels) l.el.remove();
    this.witnessLabels = [];
    const node = new TransformNode("testimoni", this.scene);
    this.witnessNode = node;
    const base = this.mat("testimone", "#e0803a", 0.6);
    const sel = new StandardMaterial("testimone scelto", this.scene);
    sel.emissiveColor = new Color3(1, 0.55, 0.2);
    for (const w of st.witnesses) {
      // Gli occupanti sono già in scena: per loro solo un anello all'altezza dell'orecchio.
      const isOcc = w.id === "jfk" || w.id === "connally" || w.id === "autista" || w.id === "scorta";
      const chosen = st.selectedWitness === w.id;
      if (!isOcc) {
        const f = figureMesh(this.ctx, `testimone ${w.id}`);
        f.material = chosen ? sel : base;
        f.position = W({ s: w.pos.s, y: w.pos.y, z: w.pos.z - 5.4 });
        f.parent = node;
        this.shadows.addShadowCaster(f);
      }
      const ring = MeshBuilder.CreateTorus("orecchio", { diameter: chosen ? 2.2 : 1.4, thickness: 0.12, tessellation: 24 }, this.scene);
      ring.position = W(w.pos);
      ring.material = sel;
      ring.parent = node;
      const el = document.createElement("div");
      el.className = `scene-label ${chosen ? "brass" : "mute"}`;
      el.textContent = `${w.label}${w.source === "schema" ? " · schema" : ""}`;
      this.overlay.appendChild(el);
      this.witnessLabels.push({ el, pos: () => W(w.pos).add(new Vector3(0, 1.5, 0)) });
    }
  }

  private buildAcousticMap(st: SceneState) {
    this.mapMesh?.dispose(false, true);
    this.mapMesh = null;
    const m = st.acoustic;
    if (!m) return;
    const over = st.plaza.overpassS;
    const width = m.s1 - m.s0;
    const height = m.y1 - m.y0;
    const g = MeshBuilder.CreateGround("mappa acustica", { width, height, subdivisions: 120, updatable: true }, this.scene);
    g.position = new Vector3((m.s0 + m.s1) / 2, 0, -(m.y0 + m.y1) / 2);
    const pos = g.getVerticesData(VertexBuffer.PositionKind)!;
    for (let i = 0; i < pos.length; i += 3) {
      const s = pos[i]! + g.position.x;
      const y = -(pos[i + 2]! + g.position.z);
      pos[i + 1] = terrainZ(s, y, over) + 0.35;
    }
    g.updateVerticesData(VertexBuffer.PositionKind, pos);
    g.refreshBoundingInfo();
    const tex = new DynamicTexture("mappaTx", { width: m.w, height: m.h }, this.scene, false, Texture.NEAREST_SAMPLINGMODE);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    const img = ctx.createImageData(m.w, m.h);
    img.data.set(m.rgba);
    ctx.putImageData(img, 0, 0);
    // riga 0 della mappa = nord: senza inversione finisce dal lato giusto del terreno
    tex.update(false);
    tex.hasAlpha = true;
    const mat = new StandardMaterial("mappaMat", this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mat.zOffset = -2;
    g.material = mat;
    g.isPickable = false;
    this.mapMesh = g;
  }

  /** Camera di un filmato o di una fotografia: posizione dell'obiettivo e focale equivalente 35 mm. */
  private photo: { pos: Vec; focalMm: number } | null = null;

  lookFromCamera(pos: Vec, focalMm: number) {
    this.photo = { pos, focalMm };
    this.setMode("fotografo");
  }

  /** Porta la camera nella posizione di un ascoltatore, rivolta verso il bersaglio. */
  lookFrom(pos: Vec, _target: Vec) {
    this.witnessView = pos;
    this.setMode("testimone");
  }

  /** Al prossimo clic nella scena restituisce il punto toccato come postazione. */
  pickOnce(cb: (p: Vec) => void) {
    if (document.pointerLockElement) document.exitPointerLock();
    this.pickCb = cb;
  }

  /** Posizione della camera attiva nel sistema del banco (per «ascolta da qui»). */
  cameraModelPos(): Vec {
    const p = this.scene.activeCamera!.globalPosition;
    return { s: p.x, y: -p.z, z: p.y };
  }

  /** Il passo di integrazione del 2004, per la didascalia. */
  static engineNote() {
    return `${ENGINE_2004.dt * 1000} ms`;
  }
}
