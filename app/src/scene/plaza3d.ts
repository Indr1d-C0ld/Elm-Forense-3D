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
  RawTexture,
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
  type InstancedMesh,
  type LinesMesh,
} from "./babylon";
import { ENGINE_2004 } from "@/forense/engine2004";
import type { FixedView, SplitView } from "@/forense/tour";
import { ASSETS } from "@/lang";
import {
  ANCHORS,
  anteriorePoint,
  anterioreCar,
  capoCar,
  capoPoint,
  carPose,
  carToWorld,
  curbPoint,
  n,
  station,
  type Environment,
  type Plaza,
  type ThesisResult,
  type Vec,
} from "@/forense/model";
import type { Compare2004 } from "@/forense/rating";
import { CAR_LAYOUT, HEAD_PART, JUMP_SEAT, OCCUPANTS, jumpSeatBand, wsGeometry, carCenterY, partsOf, type BodyTrace, type FragmentRun, type Shape, type TerminalParams } from "@/forense/body";
import type { AcousticMap, Witness } from "@/forense/acoustics";
import { ANATOMY_DEFAULT, ANATOMY_HIGH, anatomyFor, anatomicalDirs, headAxes } from "@/forense/head";
import { sunAt } from "./sun";
import { sceneRef } from "./current";
import { loadCarModel } from "./carmodel";
import { eventPose, eventStation, routeAt } from "@/forense/route";
import { EVENT_CAMERAS } from "@/forense/cameras";
import { People, loadPeople } from "./people";
import { Humans, loadHumans } from "./humans";
import type { Axes, Fit, V3 } from "./fit";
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
  /** cerchi del 50% e del 90% dei colpi attorno al bersaglio (scheda Balistica) */
  spread: { center: Vec; dir: Vec; r50Ft: number; r90Ft: number } | null;
  /** strumento di misura: punti, linee e ostacoli all'istante mostrato */
  measure: { points: { name: string; at: Vec }[]; lines: MeasureLine[] } | null;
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

export type Quality = "alta" | "media" | "bassa";
const QUALITY: Record<Quality, { dpr: number; cascades: number; shadowMap: number; msaa: number; ssao: number; bloom: boolean }> = {
  alta: { dpr: 2, cascades: 3, shadowMap: 2048, msaa: 4, ssao: 16, bloom: true },
  media: { dpr: 1.5, cascades: 2, shadowMap: 1536, msaa: 2, ssao: 8, bloom: true },
  bassa: { dpr: 1, cascades: 2, shadowMap: 1024, msaa: 1, ssao: 0, bloom: false },
};

/** Secondo riquadro: tela 2D e strato delle etichette, inquadratura, una tesi per parte (A nel primo, B nel secondo). */
export interface Split {
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  view: SplitView;
  theses: boolean;
}

// Maschere di strato: ogni camera vede tutto, salvo i segni della tesi che quel riquadro non mostra.
const SEE_ALL = 0x0fffffff;
const ONLY = { a: 1, b: 2 } as const;

/** Etichetta HTML ancorata a un punto; w = larghezza misurata una volta, key = ultima posizione ("" = nascosta). */
interface SceneLabel {
  el: HTMLDivElement;
  pos: () => Vector3 | null;
  /** la stessa etichetta nel secondo riquadro */
  twin?: { el: HTMLDivElement; w?: number; key?: string };
  w?: number;
  key?: string;
}

/** Colori di riconoscimento dei volumi del calcolo. */
const idColor = (occ: { highlight?: boolean; anchor: string }) => (occ.highlight ? "#e0b45a" : occ.anchor === "anteriore" ? "#9fb6d6" : "#cdbfa8");
import { STREET_HALF, terrainZ } from "@/forense/terrain";
import { CityMaterials, buildCity, buildUnderpass, houstonPolyline } from "./city";
import { elmAtChord, onElm } from "@/forense/elmcurve";
import { firstStop, type MeasureLine } from "@/forense/misura";
import { STEMMONS, deckZ, groundZ, oakTrunk, stemmonsSign } from "@/forense/piazza";

/** Vista d'insieme di partenza. */
const OVERVIEW = { alpha: -Math.PI / 2.6, beta: 1.05, radius: 260 };

/** Guadagno della pellicola: con esposizione 1 il sole di mezzogiorno illumina l'asfalto come nelle foto a colori. */
const GAIN = 1.2;

/** Sfumatura verticale del cielo; un filo di rumore evita le bande. */
function skyGradient(scene: Scene): RawTexture {
  const stops: [number, number[]][] = [[0, [180, 207, 233]], [0.5, [180, 207, 233]], [0.525, [142, 186, 228]], [0.58, [98, 155, 215]], [0.72, [55, 113, 189]], [1, [28, 73, 148]]];
  const [w, h] = [16, 512];
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const k = Math.max(1, stops.findIndex((q) => q[0] >= v));
    const [a, b] = [stops[k - 1]!, stops[k]!];
    const t = (v - a[0]) / (b[0] - a[0] || 1);
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 4; c++) d[(y * w + x) * 4 + c] = c === 3 ? 255 : a[1][c]! + (b[1][c]! - a[1][c]!) * t + (((x * 7 + y * 13 + c * 5) % 16) / 16 - 0.5);
  }
  const tex = RawTexture.CreateRGBATexture(d, w, h, scene, false, false, 2);
  tex.wrapV = 0;
  return tex;
}

export class PlazaScene {
  readonly engine: Engine;
  readonly scene: Scene;
  private free: UniversalCamera;
  private orbit: ArcRotateCamera;
  /** camera del secondo riquadro */
  private second: UniversalCamera;
  private split: Split | null = null;
  private pane: 1 | 2 = 1;
  private posed = false;
  private posedByLink = false;
  private soloQuality: Quality = "alta";
  private pipeline: DefaultRenderingPipeline;
  private sun: DirectionalLight;
  private hemi: HemisphericLight;
  private shadows: CascadedShadowGenerator;
  private skyMat: PBRMaterial;
  private dynamic: TransformNode;
  private car: TransformNode;
  /** sistema dell'auto: i figli stanno nelle coordinate dell'auto (body.ts), il nodo li posa sulla curva di Elm */
  private carFrame: TransformNode;
  private followCar: TransformNode;
  private bikes: TransformNode[] = [];
  private bodyMeshes: { occ: (typeof OCCUPANTS)[number]; meshes: AbstractMesh[] }[] = [];
  /** strapuntini (seduta e schienale), nel sistema dell'auto: misure di Kelley e del disegno Hess & Eisenhardt */
  private jumpSeats: { side: 1 | -1; cushion: Mesh; back: Mesh }[] = [];
  private bodyMats: PBRMaterial[] = [];
  private woundNodes: { node: TransformNode; frame: number }[] = [];
  private bullets: Mesh[] = [];
  private trajMeshes: AbstractMesh[] = [];
  private impacts: Mesh[] = [];
  private crownCalc: Mesh | null = null;
  private static_: TransformNode;
  private probe: ReflectionProbe | null = null;
  private xrayApplied: boolean | null = null;
  private witnessNode: TransformNode | null = null;
  private witnessLabels: SceneLabel[] = [];
  private witnessKey = "";
  private mapMesh: Mesh | null = null;
  private mapRef: SceneState["acoustic"] = null;
  private pickCb: ((p: Vec) => void) | null = null;
  private marksKey = "";
  private marksNode: TransformNode | null = null;
  private markLabels: SceneLabel[] = [];
  private fragRef: SceneState["fragments"] | null = null;
  private fragNodes: { node: TransformNode; frame: number }[] = [];
  private gapRef: SceneState["gapLine"] = null;
  private spreadRef: SceneState["spread"] = null;
  private spreadMeshes: AbstractMesh[] = [];
  private measureTools: { free: Mesh; shut: Mesh; stop: Mesh }[] = [];
  private measureDots: Mesh[] = [];
  private measureLabels: SceneLabel[] = [];
  private headMarks: { entry: Mesh; exit: Mesh; nose: Mesh } | null = null;
  private ssao: SSAO2RenderingPipeline | null = null;
  private sky!: Mesh;
  /** Intervallo di occultamento del cartello verso la cinepresa, calcolato. */
  stemmons: { from: number; to: number } | null = null;
  private state: SceneState | null = null;
  private lens: LensState = { focalMm: 35, dof: false, fStop: 2.8, exposure: 1, film1963: false, walk: true, track: true };
  private mode: CameraMode = "orbita";
  private labels: SceneLabel[] = [];
  private overlay: HTMLElement;
  private lastStaticKey = "";
  private lastTrajKey = "";
  onModeChange?: (mode: CameraMode) => void;
  private witnessView: Vec | null = null;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement) {
    this.overlay = overlay;
    sceneRef.current = this;
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }, true);
    const scene = new Scene(this.engine);
    this.scene = scene;
    scene.clearColor = new Color4(0.72, 0.8, 0.9, 1);
    scene.collisionsEnabled = true;
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.00045;
    scene.fogColor = new Color3(0.78, 0.82, 0.86);

    this.free = new UniversalCamera("libera", new Vector3(120, 30, 160), scene);
    this.free.minZ = 0.2;
    this.free.maxZ = 12000;
    this.free.speed = 1.6;
    this.free.angularSensibility = 2500;
    this.free.inertia = 0.6;
    // corpo di chi cammina: dal ginocchio in su, così urta muri e oggetti ma non il terreno e i marciapiedi
    this.free.ellipsoid = new Vector3(1, 2, 1);
    this.free.keysUp = [87];
    this.free.keysDown = [83];
    this.free.keysLeft = [65];
    this.free.keysRight = [68];
    this.free.keysUpward = [69];
    this.free.keysDownward = [81];

    this.orbit = new ArcRotateCamera("orbita", OVERVIEW.alpha, OVERVIEW.beta, OVERVIEW.radius, new Vector3(150, -6, -10), scene);
    this.orbit.minZ = 0.5;
    this.orbit.maxZ = 12000;
    this.orbit.lowerRadiusLimit = 8;
    this.orbit.upperRadiusLimit = 1600;
    this.orbit.upperBetaLimit = Math.PI / 2 - 0.02;
    this.orbit.wheelDeltaPercentage = 0.01;
    this.orbit.panningSensibility = 40;

    this.second = new UniversalCamera("seconda", new Vector3(120, 30, 160), scene);
    this.second.minZ = 0.2;
    this.second.maxZ = 12000;

    scene.activeCamera = this.orbit;
    this.orbit.attachControl(true);

    this.hemi = new HemisphericLight("cielo", new Vector3(0, 1, 0), scene);
    this.hemi.intensity = 0.55;
    this.hemi.groundColor = new Color3(0.32, 0.3, 0.26);
    this.sun = new DirectionalLight("sole", new Vector3(-0.3, -1, 0.3), scene);
    this.sun.intensity = 3.2;
    this.shadows = new CascadedShadowGenerator(2048, this.sun);
    this.shadows.numCascades = 3;
    this.shadows.lambda = 0.85;
    this.shadows.shadowMaxZ = 900;
    this.shadows.stabilizeCascades = true;
    this.shadows.usePercentageCloserFiltering = true;
    this.shadows.bias = 0.002;

    // Volta celeste: sereno di fine novembre, dal blu dello zenit alla foschia chiara dell'orizzonte.
    this.skyMat = new PBRMaterial("cielo", scene);
    this.skyMat.unlit = true;
    this.skyMat.backFaceCulling = false;
    this.skyMat.albedoTexture = skyGradient(scene);
    const sky = MeshBuilder.CreateSphere("volta", { diameter: 9000, segments: 24 }, scene);
    sky.material = this.skyMat;
    sky.infiniteDistance = true;
    sky.isPickable = false;
    // la nebbia di profondità non deve coprire il cielo
    sky.applyFog = false;
    this.sky = sky;

    this.pipeline = new DefaultRenderingPipeline("lente", true, scene, [this.free, this.orbit, this.second]);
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
    this.probe = new ReflectionProbe("sonda cielo", 128, scene, true, true, true);
    this.probe.renderList!.push(sky);
    this.probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    // Nei riflessi serve anche il suolo, con una fascia scura all'orizzonte: senza, il cromo sembra vernice grigia.
    const below = [this.probeBand("suolo riflesso", 0, -40, 900, "#6f6a58"), this.probeBand("orizzonte riflesso", 46, -2, 900, "#3b4336")];
    for (const m of below) this.probe.renderList!.push(m);
    this.probe.cubeTexture.onBeforeBindObservable.add(() => below.forEach((m) => m.setEnabled(true)));
    this.probe.cubeTexture.onAfterUnbindObservable.add(() => below.forEach((m) => m.setEnabled(false)));
    scene.environmentTexture = this.probe.cubeTexture;
    scene.environmentIntensity = 0.9;
    // Occlusione ambientale in spazio schermo.
    if (SSAO2RenderingPipeline.IsSupported) {
      this.ssao = new SSAO2RenderingPipeline("ao", scene, { ssaoRatio: 0.5, blurRatio: 1 }, [this.free, this.orbit, this.second]);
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
    void this.loadAssets();

    canvas.addEventListener("click", () => {
      if (this.mode === "libera" || this.mode === "finestra" || this.mode === "mirino") {
        // il clic che ha appena scelto un punto non cattura il mouse
        if (!this.touch && performance.now() - this.pickedAt > 400 && document.pointerLockElement !== canvas) void canvas.requestPointerLock?.();
      }
    });
    // Col dito si guarda intorno trascinando: il doppio ingresso di Babylon (tocco e mouse insieme) farebbe anche avanzare.
    this.free.inputs.removeByType("FreeCameraTouchInput");
    (this.free.inputs.attached["mouse"] as unknown as { touchEnabled: boolean }).touchEnabled = true;
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        this.touch = e.pointerType === "touch";
        this.free.angularSensibility = this.touch ? 700 : 2500;
      },
      { capture: true, passive: true },
    );

    scene.onPointerObservable.add((info) => {
      if (info.type !== PointerEventTypes.POINTERPICK || !this.pickCb) return;
      if (this.pickRaw) {
        this.pickPoint();
        return;
      }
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
      this.endPick(model);
    });
    scene.onBeforeRenderObservable.add(() => {
      const { f, r } = this.move;
      if (this.drives && (f || r) && scene.activeCamera === this.free) this.free.cameraDirection.addInPlace(this.free.getDirection(new Vector3(r, 0, f)).scale(this.free._computeLocalCameraSpeed() * 0.6));
      this.tick();
    });
    scene.onAfterRenderObservable.add(() => {
      this.placeLabels();
      if (this.pane === 1) this.watchFps();
    });
    // Si disegna solo quando serve: un comando, un movimento della camera o un nuovo stato tengono sveglia la scena
    // per un attimo; da ferma non consuma nulla.
    const wake = () => this.wake();
    for (const ev of ["pointerdown", "pointermove", "wheel", "touchmove", "keydown"] as const) canvas.addEventListener(ev, wake, { passive: true });
    this.engine.runRenderLoop(() => {
      // dietro la schermata di caricamento non si disegna: si compilerebbero materiali che poi non servono
      if (!this.ready) return;
      const busy = this.lens.film1963 || performance.now() < this.awakeUntil || this.held.size > 0;
      if (!busy) {
        this.fpsWindow = { t: performance.now() + 500, n: 0 };
        return;
      }
      // al primo fotogramma la matrice di vista non esiste ancora
      const view = scene.getViewMatrix() as Matrix | undefined;
      const before = view ? view.clone() : Matrix.Zero();
      if (this.split) this.renderSecond(this.split);
      scene.render(!this.sameView);
      // la camera si muove ancora (inerzia, inseguimento dell'auto)
      if (!scene.getViewMatrix().equalsWithEpsilon(before, 1e-5)) this.wake();
    });
    canvas.addEventListener("keydown", (e) => this.held.add(e.code));
    canvas.addEventListener("keyup", (e) => this.held.delete(e.code));
    canvas.addEventListener("blur", () => this.held.clear());
  }

  /** ultimo comando arrivato da un dito: niente cattura del mouse */
  private touch = false;
  private move = { f: 0, r: 0 };

  /** Cammina con la leva sullo schermo: avanti e a destra fra −1 e 1. */
  setMove(f: number, r: number) {
    this.move = { f, r };
    if (f || r) this.held.add("leva");
    else this.held.delete("leva");
    this.wake();
  }

  private ready = false;
  private awakeUntil = 0;
  /** tasti di movimento premuti: finché ce n'è uno la scena si disegna */
  private held = new Set<string>();

  private wake(ms = 700) {
    this.awakeUntil = Math.max(this.awakeUntil, performance.now() + ms);
  }

  /** Avanzamento del caricamento per l'interfaccia: frazione 0–1 e che cosa si sta facendo; 1 = scena pronta. */
  onProgress?: (done: number, what: string) => void;
  private loaded = false;
  private carBody: TransformNode | null = null;

  /**
   * Scarica insieme i quattro modelli Blender e monta la scena una volta sola. Un file che manca non blocca gli altri:
   * al suo posto restano le forme procedurali.
   */
  private async loadAssets() {
    const base = `${ASSETS}models/`;
    let n = 0;
    const step = <T,>(what: string, job: Promise<T>): Promise<T | null> =>
      job
        .catch((e: unknown) => {
          console.warn(`${what}: modello non caricato, restano le forme semplici`, e);
          return null;
        })
        .then((r) => {
          n++;
          if (!this.disposed) this.onProgress?.(0.1 + 0.13 * n, `Caricato: ${what}`);
          return r;
        });
    this.onProgress?.(0.1, "Scarico i modelli");
    const [car, people, vehicles, kit, trees] = await Promise.all([
      step("auto presidenziale", loadCarModel(this.scene, this.car, `${base}ss100x`)),
      step("persone", loadHumans(`${base}umani`)),
      step("veicoli", loadPeople(`${base}veicoli`)),
      step("dettagli degli edifici", loadPeople(`${base}arredi`)),
      step("alberi", loadHumans(`${base}alberi`)),
    ]);
    if (this.disposed) return;
    if (car) {
      for (const m of car) {
        this.shadows.addShadowCaster(m);
        m.receiveShadows = true;
      }
      this.dropProcedural(this.carBody);
    }
    if (people) {
      this.people = new Humans(this.scene, this.shadows, people);
      this.dressPeople();
      this.xrayApplied = null;
    }
    if (vehicles) {
      this.vehicles = new People(this.scene, this.shadows, vehicles);
      this.dressVehicles();
    }
    if (kit) this.kit = new People(this.scene, this.shadows, kit);
    if (trees) this.trees = new Humans(this.scene, this.shadows, trees);
    this.loaded = true;
    this.onProgress?.(0.8, "Monto la piazza");
    // un giro di pagina, così l'avanzamento si vede prima del lavoro pesante
    await new Promise((r) => setTimeout(r, 30));
    if (this.disposed) return;
    const st = this.state;
    if (st) {
      this.state = null;
      this.setState(st);
      // un'inquadratura arrivata con un link vince su quella predefinita della vista
      const [pose, lens] = [this.getPose(), this.getLens()];
      this.setMode(this.mode);
      if (this.posedByLink) {
        this.setLens(lens);
        this.setPose(pose);
        this.onModeChange?.(this.mode);
      }
    }
    this.onProgress?.(0.9, "Preparo luci e materiali");
    await this.scene.whenReadyAsync();
    if (this.disposed) return;
    this.ready = true;
    this.fpsWindow = { t: performance.now() + 2500, n: 0 };
    // le texture delle facciate e del suolo finiscono di arrivare: si continua a disegnare ancora per poco
    this.wake(6000);
    this.onProgress?.(1, "Pronta");
  }

  /** Toglie un gruppo procedurale (e le sue ombre) quando arriva il modello che lo sostituisce. */
  private dropProcedural(node: TransformNode | null) {
    if (!node) return;
    for (const m of node.getChildMeshes()) this.shadows.removeShadowCaster(m);
    node.dispose(false, false);
  }

  private disposed = false;

  dispose() {
    this.disposed = true;
    if (sceneRef.current === this) sceneRef.current = null;
    this.engine.stopRenderLoop();
    for (const l of this.labels) this.dropLabel(l);
    this.scene.dispose();
    this.engine.dispose();
  }

  resize() {
    this.engine.resize();
    this.wake();
  }

  // ---------------------------------------------------------------- qualità

  private quality: Quality = "alta";
  private autoQuality = false;
  onQualityChange?: (q: Quality) => void;

  /**
   * Livello grafico. In automatico si parte da «alta» e si scende di un gradino se la media resta sotto 30 fps:
   * il calcolo non cambia mai, cambiano solo ombre, occlusione ambientale e risoluzione.
   */
  setQuality(q: Quality | "auto", start: Quality = "alta") {
    this.autoQuality = q === "auto";
    this.applyQuality(q === "auto" ? start : q);
  }

  private applyQuality(q: Quality) {
    this.quality = q;
    const Q = QUALITY[q];
    this.engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, Q.dpr));
    this.shadows.numCascades = Q.cascades;
    this.shadows.getShadowMap()!.resize(Q.shadowMap);
    this.pipeline.samples = Q.msaa;
    this.pipeline.bloomEnabled = Q.bloom;
    const mgr = this.scene.postProcessRenderPipelineManager;
    if (this.ssao) {
      mgr.detachCamerasFromRenderPipeline("ao", [this.free, this.orbit, this.second]);
      if (Q.ssao) {
        this.ssao.expensiveBlur = q === "alta";
        this.ssao.samples = Q.ssao;
        mgr.attachCamerasToRenderPipeline("ao", [this.free, this.orbit, this.second]);
      }
    }
    this.fpsWindow = { t: performance.now() + 2500, n: 0 };
    this.wake(1500);
    this.onQualityChange?.(q);
  }

  private fpsWindow = { t: 0, n: 0 };
  private slow = 0;

  /** Finestre di 3 s: due di fila sotto 30 fps e si scende di un livello. A pagina nascosta non si misura. */
  private watchFps() {
    if (!this.autoQuality || this.quality === "bassa" || !this.loaded) return;
    const now = performance.now();
    const w = this.fpsWindow;
    if (document.hidden) {
      this.fpsWindow = { t: now + 2500, n: 0 };
      return;
    }
    if (now < w.t) return;
    w.n++;
    const dt = now - w.t;
    if (dt < 3000) return;
    const fps = (w.n * 1000) / dt;
    this.fpsWindow = { t: now, n: 0 };
    this.slow = fps < 30 ? this.slow + 1 : 0;
    // due finestre di fila: un rallentamento passeggero del computer non basta
    if (this.slow >= 2) {
      this.slow = 0;
      this.applyQuality(this.quality === "alta" ? "media" : "bassa");
    }
  }

  // ---------------------------------------------------------------- stato

  setState(state: SceneState) {
    const prev = this.state;
    this.state = state;
    this.wake();
    // la scena si monta quando i modelli sono arrivati (loadAssets), una volta sola
    if (!this.loaded) return;
    // in riproduzione cambia solo il fotogramma: lo segue tick(), qui non c'è altro da fare
    if (state.measure !== prev?.measure) this.placeMeasure(state.measure);
    if (prev && (Object.keys(state) as (keyof SceneState)[]).every((k) => k === "frame" || k === "measure" || state[k] === prev[k])) return;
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
    if (state.spread !== this.spreadRef) {
      this.spreadRef = state.spread;
      for (const m of this.spreadMeshes) m.dispose(false, true);
      this.spreadMeshes = [];
      if (state.spread) {
        const { center, dir, r50Ft, r90Ft } = state.spread;
        const look = Quaternion.FromUnitVectorsToRef(new Vector3(0, 1, 0), W(dir).normalize(), new Quaternion());
        const mat = new StandardMaterial("rosa", this.scene);
        mat.emissiveColor = Color3.FromHexString("#ff8a5c");
        mat.disableLighting = true;
        for (const [r, t] of [[r50Ft, 0.035], [r90Ft, 0.02]] as const) {
          const ring = MeshBuilder.CreateTorus("rosa dei colpi", { diameter: 2 * r, thickness: t, tessellation: 48 }, this.scene);
          ring.position = W(center);
          ring.rotationQuaternion = look.clone();
          ring.material = mat;
          ring.isPickable = false;
          ring.renderingGroupId = 1; // sopra i corpi, che altrimenti lo coprono
          this.spreadMeshes.push(ring);
        }
      }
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

  // -------------------------------------------------------------- misura

  /**
   * Linee dello strumento di misura: verde fin dove la vista è libera, rossa e più sottile dopo il primo ostacolo.
   * Le mesh si creano una volta e poi si spostano, perché in riproduzione i punti sull'auto cambiano di continuo.
   */
  private placeMeasure(m: SceneState["measure"]) {
    const glow = (name: string, color: string) => {
      const mat = new StandardMaterial(name, this.scene);
      mat.emissiveColor = Color3.FromHexString(color);
      mat.disableLighting = true;
      return mat;
    };
    const own = (mesh: Mesh, mat: StandardMaterial) => {
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.renderingGroupId = 1; // si vede anche dietro muri e corpi
      return mesh;
    };
    if (m && !this.measureDots.length) {
      const [free, shut, dot] = [glow("vista libera", "#7dff9b"), glow("vista fermata", "#ff5a48"), glow("punto di misura", "#ffffff")];
      const rod = (mat: StandardMaterial) => own(MeshBuilder.CreateCylinder("linea di misura", { height: 1, diameter: 1, tessellation: 8 }, this.scene), mat);
      const ball = (mat: StandardMaterial) => own(MeshBuilder.CreateSphere("punto di misura", { diameter: 1, segments: 10 }, this.scene), mat);
      this.measureTools = [0, 1].map(() => ({ free: rod(free), shut: rod(shut), stop: ball(shut) }));
      this.measureDots = [0, 1, 2].map(() => ball(dot));
      const label = (cls: string): SceneLabel => {
        const el = document.createElement("div");
        el.className = `scene-label ${cls}`;
        this.overlay.appendChild(el);
        return { el, pos: () => null };
      };
      this.measureLabels = [label("measure"), label("measure"), label("measure"), label("measure"), label("measure")];
    }
    const text = (l: SceneLabel, s: string, at: Vector3 | null) => {
      l.pos = () => at;
      if (l.el.textContent === s) return;
      l.el.textContent = s;
      l.w = undefined;
      if (l.twin) {
        l.twin.el.textContent = s;
        l.twin.w = undefined;
      }
    };
    this.measureDots.forEach((dot, i) => {
      const p = m?.points[i];
      dot.setEnabled(!!p);
      if (p) dot.position = W(p.at);
      text(this.measureLabels[i]!, p ? `${"ABC"[i]} · ${p.name}` : "", p ? W(p.at) : null);
    });
    this.measureTools.forEach((tool, i) => {
      const l = m?.lines[i];
      const stop = l && firstStop(l);
      const [a, b] = l ? [W(l.a), W(l.b)] : [Vector3.Zero(), Vector3.Zero()];
      const k = l && stop ? Math.min(1, stop.from / l.ft) : 1;
      const cut = Vector3.Lerp(a, b, k);
      const lay = (mesh: Mesh, p: Vector3, q: Vector3) => {
        const d = q.subtract(p);
        const L = d.length();
        mesh.setEnabled(!!l && L > 0.01);
        if (!l || L <= 0.01) return;
        mesh.metadata = { p, q };
        mesh.position = Vector3.Center(p, q);
        mesh.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(), d.scale(1 / L), new Quaternion());
        mesh.scaling.y = L;
      };
      lay(tool.free, a, cut);
      lay(tool.shut, cut, b);
      tool.stop.setEnabled(!!stop);
      tool.stop.position = cut;
      text(this.measureLabels[3 + i]!, l ? `${n(l.ft, 1)} ft` : "", l ? Vector3.Center(a, b) : null);
    });
    this.sizeMeasure();
  }

  /** Spessore costante sullo schermo, qualunque sia la distanza della camera. */
  private sizeMeasure() {
    const cam = this.scene.activeCamera;
    if (!cam || !this.state?.measure) return;
    const eye = cam.globalPosition;
    const k = Math.tan(cam.fov / 2) * 0.0055;
    for (const { free, shut, stop } of this.measureTools) {
      for (const [mesh, thin] of [[free, 1], [shut, 0.6]] as const) {
        if (!mesh.isEnabled()) continue;
        const { p, q } = mesh.metadata as { p: Vector3; q: Vector3 };
        const d = q.subtract(p);
        const t = Math.max(0, Math.min(1, Vector3.Dot(eye.subtract(p), d) / d.lengthSquared()));
        mesh.scaling.x = mesh.scaling.z = Math.max(0.004, Vector3.Distance(eye, p.add(d.scale(t))) * k * thin);
      }
      stop.scaling.setAll(Vector3.Distance(eye, stop.position) * k * 3);
    }
    for (const dot of this.measureDots) dot.scaling.setAll(Vector3.Distance(eye, dot.position) * k * 3);
  }

  setLens(lens: Partial<LensState>) {
    this.wake();
    this.lens = { ...this.lens, ...lens };
    const L = this.lens;
    const fov = 2 * Math.atan(12 / L.focalMm);
    this.free.fov = fov;
    this.orbit.fov = fov;
    this.pipeline.depthOfFieldEnabled = L.dof;
    this.pipeline.depthOfField.fStop = L.fStop;
    this.pipeline.depthOfField.focalLength = L.focalMm;
    this.pipeline.imageProcessing.exposure = L.exposure * GAIN;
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

  /** Inquadratura in numeri. Orbita: alpha, beta, raggio e bersaglio; altre viste: posizione e rotazione. */
  getPose(): number[] {
    const { free: f, orbit: o } = this;
    if (this.mode === "orbita") return [o.alpha, o.beta, o.radius, o.target.x, o.target.y, o.target.z];
    return [f.position.x, f.position.y, f.position.z, f.rotation.x, f.rotation.y];
  }

  /** Rimette un'inquadratura presa con `getPose`, dopo aver scelto la stessa vista. */
  setPose(p: number[]) {
    this.posedByLink = true;
    if (this.mode === "orbita" && p.length === 6) {
      this.orbit.setTarget(new Vector3(p[3], p[4], p[5]));
      this.aimOrbit(p[0]!, p[1]!, p[2]!);
    } else if (this.mode !== "orbita" && p.length === 5) {
      this.free.position.set(p[0]!, p[1]!, p[2]!);
      this.free.rotation.set(p[3]!, p[4]!, 0);
    }
    this.wake(1500);
  }

  // ----------------------------------------------------- secondo riquadro

  setSplit(split: Split | null) {
    if (this.split && this.split.overlay !== split?.overlay)
      for (const l of [...this.labels, ...this.markLabels, ...this.witnessLabels, ...this.measureLabels]) {
        l.twin?.el.remove();
        l.twin = undefined;
      }
    // due disegni costano il doppio: se nel frattempo l'automatico è sceso di livello, alla chiusura si torna a quello di prima
    if (split && !this.split) this.soloQuality = this.quality;
    else if (!split && this.split && this.autoQuality && this.quality !== this.soloQuality) this.applyQuality(this.soloQuality);
    this.split = split;
    this.mask(1);
    this.wake(1500);
  }

  /** Che cosa si vede in un riquadro: con una tesi per parte, A nel primo e B nel secondo. */
  private mask(pane: 1 | 2) {
    const m = this.split?.theses ? SEE_ALL & ~(pane === 1 ? ONLY.b : ONLY.a) : SEE_ALL;
    for (const c of [this.free, this.orbit, this.second]) c.layerMask = m;
  }

  private get sameView() {
    return this.split?.view === "uguale";
  }

  /** Il disegno che muove la camera principale: con la stessa vista è il primo dei due, così i riquadri combaciano. */
  private get drives() {
    return this.pane === (this.sameView ? 2 : 1);
  }

  /**
   * Disegna la seconda inquadratura con lo stesso motore e la copia nella sua tela; il primo riquadro si disegna subito
   * dopo sulla tela 3D. I due riquadri hanno la stessa misura, quindi non si ricrea nulla fra un disegno e l'altro.
   */
  private renderSecond(split: Split) {
    const main = this.scene.activeCamera;
    const st = this.state;
    if (!main || !st) return;
    if (split.view !== "uguale") {
      const v = this.fixedView(split.view, st);
      this.second.position.copyFrom(v.pos);
      this.second.setTarget(v.target);
      this.second.fov = 2 * Math.atan(12 / v.mm);
    }
    this.pane = 2;
    this.mask(2);
    if (!this.sameView) this.scene.activeCamera = this.second;
    this.scene.render(this.sameView);
    const src = this.engine.getRenderingCanvas()!;
    const c = split.canvas;
    if (c.width !== src.width || c.height !== src.height) {
      c.width = src.width;
      c.height = src.height;
    }
    c.getContext("2d")?.drawImage(src, 0, 0);
    this.scene.activeCamera = main;
    this.mask(1);
    this.pane = 1;
  }

  /** Posizione, bersaglio e focale di un'inquadratura fissa che segue l'auto. */
  private fixedView(view: FixedView, st: SceneState): { pos: Vector3; target: Vector3; mm: number } {
    const p = st.plaza;
    const ep = eventPose(st.frame, st.env, p.overpassS);
    const target = W(ep.world).add(new Vector3(0, 0.5, 0));
    if (view === "auto") {
      const v = this.rearSeat(st, ep);
      return { ...v, mm: 35 };
    }
    if (view === "zapruder") return { pos: W(p.camera.pos), target, mm: 100 };
    if (view === "finestra" || view === "mirino") return { pos: this.windowEye(p), target, mm: view === "mirino" ? 200 : 35 };
    if (view === "staccionata") return { pos: this.fenceEye(p), target, mm: 35 };
    const ev = view.startsWith("ev:") ? EVENT_CAMERAS.find((c) => `ev:${c.id}` === view) : undefined;
    if (ev) return { pos: W(ev.at(p.overpassS)), target, mm: ev.focalMm };
    const { alpha, beta, radius } = OVERVIEW;
    return { pos: target.add(new Vector3(radius * Math.cos(alpha) * Math.sin(beta), radius * Math.cos(beta), radius * Math.sin(alpha) * Math.sin(beta))), target, mm: 35 };
  }

  private rearSeat(st: SceneState, ep: ReturnType<typeof eventPose>) {
    const hp = capoCar(st.frame, st.env);
    const cy = carCenterY(st.env);
    return {
      pos: W(carToWorld(st.frame, st.env, { s: hp.s - 6.5, y: cy, z: hp.z + 1.6 }, ep)),
      target: W(carToWorld(st.frame, st.env, { s: hp.s + 30, y: cy, z: hp.z - 1 }, ep)),
    };
  }

  /** Sul davanzale, mezzo piede fuori dal filo della facciata, all'altezza della volata. */
  private windowEye(p: Plaza) {
    return W({ s: p.muzzle.s + 1.5, y: p.muzzle.y - 0.5, z: p.muzzle.z + 0.2 });
  }

  /** Il punto del banco può stare sotto la superficie del poggio: l'occhio resta almeno a 5 ft dal suolo. */
  private fenceEye(p: Plaza) {
    const f = p.fence.pos;
    return W({ ...f, z: Math.max(f.z + 0.2, terrainZ(f.s, f.y, p.overpassS) + 5) });
  }

  /** La posizione si ricalcola subito: chi sposta il bersaglio prima del disegno rifà gli angoli da quella vecchia. */
  private aimOrbit(alpha: number, beta: number, radius: number) {
    this.orbit.alpha = alpha;
    this.orbit.beta = beta;
    this.orbit.radius = radius;
    this.orbit.getViewMatrix(true);
  }

  /** Orbita con l'inquadratura d'insieme di partenza. */
  overview() {
    this.setMode("orbita");
    this.aimOrbit(OVERVIEW.alpha, OVERVIEW.beta, OVERVIEW.radius);
    this.setLens({ focalMm: 35 });
    this.onModeChange?.("orbita");
  }

  /** Fotogramma 16:9; col secondo riquadro aperto i due fotogrammi stanno uno accanto all'altro. */
  async screenshot(width = 1920): Promise<string> {
    const height = Math.round((width * 9) / 16);
    const take = (cam: UniversalCamera | ArcRotateCamera) =>
      new Promise<string>((resolve) => {
        Tools.CreateScreenshotUsingRenderTarget(this.engine, cam, { width, height }, (data) => resolve(data), "image/png", 4, true);
      });
    const first = await take(this.mode === "orbita" ? this.orbit : this.free);
    if (!this.split) return first;
    this.mask(2);
    const other = await take(this.sameView ? (this.mode === "orbita" ? this.orbit : this.free) : this.second);
    this.mask(1);
    const pair = [first, other];
    const c = document.createElement("canvas");
    c.width = width * 2;
    c.height = height;
    const g = c.getContext("2d")!;
    for (const [i, data] of pair.entries()) {
      const img = new Image();
      img.src = data;
      await img.decode();
      g.drawImage(img, i * width, 0);
    }
    return c.toDataURL("image/png");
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
      this.free.position = this.windowEye(p);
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
      this.free.position = this.fenceEye(p);
      this.free.setTarget(target);
    }
  }

  /** Chi cammina tiene l'occhio a 5,6 ft dal suolo sotto di lui, con un piccolo ritardo che ammorbidisce i dislivelli. */
  private followGround(st: SceneState) {
    const p = this.free.position;
    const y = terrainZ(Math.max(p.x, -46), -p.z, st.plaza.overpassS) + 5.6;
    p.y += (y - p.y) * Math.min(1, this.engine.getDeltaTime() / 90);
  }

  private tick() {
    const st = this.state;
    if (!st || !this.loaded) return;
    const frame = st.frame;
    // col secondo riquadro il corteo è già al suo posto quando si disegna il primo
    if (!this.posed) this.placeMotorcade(st, frame);
    this.posed = this.pane === 2;
    this.placeBullets(st, frame);
    this.sizeMeasure();
    if (!this.drives) return;
    const ep = eventPose(frame, st.env, st.plaza.overpassS);
    const target = W(ep.world).add(new Vector3(0, 0.5, 0));
    const m = this.mode;
    if (m === "libera" && this.lens.walk) this.followGround(st);
    if (m === "auto") {
      const v = this.rearSeat(st, ep);
      this.free.position = v.pos;
      this.free.setTarget(v.target);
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

  /** Fascia vista solo dalla sonda dei riflessi: un cilindro aperto (orizzonte) o un disco (suolo). */
  private probeBand(name: string, height: number, y: number, radius: number, color: string): Mesh {
    const m = MeshBuilder.CreateCylinder(name, { height: height || 1, diameter: radius * 2, tessellation: 24, cap: height ? Mesh.NO_CAP : Mesh.CAP_ALL, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
    m.position.y = y;
    const mat = new PBRMaterial(name, this.scene);
    mat.unlit = true;
    mat.albedoColor = Color3.FromHexString(color).toLinearSpace();
    m.material = mat;
    m.isPickable = false;
    m.setEnabled(false);
    return m;
  }

  // -------------------------------------------------------------- sole

  private placeSun(st: SceneState) {
    const s = sunAt(st.hourCST, st.env.elmAzimuthDeg);
    const toSun = new Vector3(s.s, s.z, -s.y).normalize();
    this.sun.direction = toSun.scale(-1);
    this.sun.position = toSun.scale(800).add(new Vector3(150, 0, -20));
    const day = Math.max(0, Math.sin((s.elevationDeg * Math.PI) / 180));
    this.sun.intensity = 3.4 * Math.min(1, day * 2.2);
    this.hemi.intensity = 0.15 + 0.3 * Math.min(1, day * 2);
    this.skyMat.albedoColor = new Color3(1, 1, 1).scale(0.06 + 0.94 * Math.min(1, day * 2.2));
    this.probe?.cubeTexture.resetRefreshCounter();
  }

  // -------------------------------------------------------------- materiali

  private get ctx(): PropCtx {
    return { scene: this.scene, shadows: this.shadows, mat: (n, c, r, m) => this.mat(n, c, r, m) };
  }

  private matCache = new Map<string, PBRMaterial>();
  private cityMats: CityMaterials | null = null;
  /** persone (public/models/umani): null finché non sono caricate */
  private people: Humans | null = null;
  /** auto di scorta, moto e alberi da Blender (public/models/veicoli) */
  private vehicles: People | null = null;
  /** alberi con fogliame (public/models/alberi) */
  private trees: Humans | null = null;
  /** dettagli di facciata, scala antincendio e lampioni da Blender (public/models/arredi) */
  private kit: People | null = null;
  private followBody: TransformNode | null = null;
  private agentNodes: AbstractMesh[] = [];
  private dress = new Map<string, { mesh: Mesh; key: string }>();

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
    const cached = new Set<unknown>([...this.matCache.values(), ...(this.cityMats?.all() ?? []), ...(this.people?.materials() ?? []), ...(this.vehicles?.materials() ?? []), ...(this.kit?.materials() ?? []), ...(this.trees?.materials() ?? [])]);
    const mats = new Set<NonNullable<AbstractMesh["material"]>>();
    for (const child of this.static_.getChildMeshes()) {
      this.shadows.removeShadowCaster(child);
      if (child.material) mats.add(child.material);
      child.dispose(false, false);
    }
    for (const n of this.static_.getChildTransformNodes(true)) n.dispose(false, false);
    for (const m of mats) if (!cached.has(m as PBRMaterial)) m.dispose(false, true);
    for (const l of this.labels) this.dropLabel(l);
    this.labels = [];
    this.crownCalc = null;
  }

  private addLabel(text: string, pos: () => Vector3 | null, cls = "") {
    const el = document.createElement("div");
    el.className = `scene-label ${cls}`;
    el.textContent = text;
    this.overlay.appendChild(el);
    this.labels.push({ el, pos });
  }

  /**
   * Etichette sullo schermo. L'interruttore «Etichette» vale per tutte. Quelle che si sovrappongono a una più importante
   * si nascondono: prima la scena (auto, finestra, testimoni), poi i nomi di contorno, poi i reperti dell'auto.
   */
  private placeLabels() {
    const cam = this.scene.activeCamera;
    if (!cam) return;
    const on = this.state?.showLabels ?? true;
    const layer = this.pane === 2 ? this.split!.overlay : this.overlay;
    layer.style.display = on ? "" : "none";
    if (!on) return;
    const w = this.engine.getRenderWidth();
    const h = this.engine.getRenderHeight();
    const vp = cam.viewport.toGlobal(w, h);
    const tm = this.scene.getTransformMatrix();
    const W1 = layer.clientWidth;
    const H1 = layer.clientHeight;
    const scale = W1 / w;
    const rank = (l: SceneLabel) => (l.el.classList.contains("mute") ? 1 : 0);
    const near = Vector3.Distance(cam.globalPosition, this.car.absolutePosition) < 60;
    const order = [...this.measureLabels, ...this.witnessLabels, ...this.labels.filter((l) => !rank(l)), ...this.labels.filter(rank), ...(near ? this.markLabels : [])];
    if (!near) for (const l of this.markLabels) this.hideLabel(this.shown(l));
    const taken: [number, number, number, number][] = [];
    for (const o of order) {
      const l = this.shown(o);
      const p = o.pos();
      const sp = p && Vector3.Project(p, Matrix.IdentityReadOnly, tm, vp);
      if (!sp || sp.z < 0 || sp.z > 1) {
        this.hideLabel(l);
        continue;
      }
      l.w ??= l.el.offsetWidth;
      const x = Math.round(sp.x * scale);
      const y = Math.round(sp.y * scale);
      const box: [number, number, number, number] = [x + 4, y - 20, x + 10 + l.w, y + 2];
      if (box[2] < 0 || box[0] > W1 || box[3] < 0 || box[1] > H1 || taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) {
        this.hideLabel(l);
        continue;
      }
      taken.push(box);
      const key = `${x},${y}`;
      if (l.key !== key) {
        l.key = key;
        l.el.style.opacity = "1";
        l.el.style.transform = `translate(${x}px, ${y}px)`;
      }
    }
  }

  /** L'elemento da muovere nel riquadro in corso: l'etichetta stessa o la sua copia nel secondo. */
  private shown(l: SceneLabel): { el: HTMLDivElement; w?: number; key?: string } {
    if (this.pane === 1) return l;
    if (!l.twin) {
      l.twin = { el: l.el.cloneNode(true) as HTMLDivElement };
      this.split!.overlay.appendChild(l.twin.el);
    }
    return l.twin;
  }

  private dropLabel(l: SceneLabel) {
    l.el.remove();
    l.twin?.el.remove();
  }

  private hideLabel(l: { el: HTMLDivElement; key?: string }) {
    if (l.key === "") return;
    l.key = "";
    l.el.style.opacity = "0";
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
    const ground = (s: number, y: number) => groundZ(s, y, over);
    // Piazza da OpenStreetMap: terreno, strade intorno, edifici del 1963, pergole, vasche, staccionata.
    this.cityMats ??= new CityMaterials(scene);
    const city = buildCity({ scene, W, z: ground, add: (m, o) => this.add(m, o) }, this.cityMats, { tsbdId: 727595366, muzzle: plaza.muzzle });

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
        this.add(k, { shadow: false });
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
    const under = buildUnderpass({ scene, W, z: ground, add: (m, o) => this.add(m, o) }, this.cityMats, deckZ(over));

    // La quercia: tronco, chioma visibile, e la sfera di calcolo del banco.
    const crown = plaza.crown;
    const trunkMat = this.mat("corteccia", "#4a3b2c", 1);
    const oak = oakTrunk(plaza);
    const trunk = MeshBuilder.CreateTube("tronco", { path: oak.path.map(W), radiusFunction: (i) => oak.radius[i]!, tessellation: 12 }, scene);
    trunk.material = trunkMat;
    this.add(trunk, { collide: true });
    const leafMat = this.mat("fogliame", "#3f5a2a", 1);
    leafMat.albedoTexture = this.noiseTexture("foglie", "#45602e", 70, 128, 3);
    leafMat.albedoColor = Color3.White();
    let seed = 11;
    const r01 = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // chioma con fogliame: sta nella sfera di calcolo (alberi.py, «chioma»)
    this.trees?.scatter("chioma", this.static_, [Matrix.Compose(new Vector3(crown.r, crown.r, crown.r), Quaternion.Identity(), W(crown.center))]);
    for (let i = 0; i < (this.trees ? 0 : 26); i++) {
      const u = r01() * 2 - 1;
      const th = r01() * Math.PI * 2;
      const rr = crown.r * (0.45 + 0.4 * r01());
      const q = Math.sqrt(1 - u * u);
      const c = { s: crown.center.s + rr * q * Math.cos(th), y: crown.center.y + rr * q * Math.sin(th), z: crown.center.z + rr * u * 0.7 };
      const blob = MeshBuilder.CreateIcoSphere("ciuffo", { radius: crown.r * (0.32 + 0.18 * r01()), subdivisions: 2, flat: true }, scene);
      blob.position = W(c);
      blob.material = leafMat;
      this.add(blob);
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
    const forest: Record<string, Matrix[]> = { "quercia A": [], "quercia B": [], "quercia C": [] };
    treeSpots.filter(([ss, yy]) => !city.inside(ss, yy)).forEach(([ss, yy], i) => {
      const at = W({ s: ss, y: yy, z: terrainZ(ss, yy, over) });
      const h = 26 + tr() * 12;
      if (this.trees) {
        const k = h / 30;
        forest[["quercia A", "quercia B", "quercia C"][i % 3]!]!.push(Matrix.Compose(new Vector3(k, k, k), Quaternion.RotationAxis(Vector3.Up(), tr() * Math.PI * 2), at));
      } else buildTree(this.ctx, this.static_, at, h, 31 + i * 7);
    });
    if (this.trees) for (const [kind, ms] of Object.entries(forest)) this.trees.scatter(kind, this.static_, ms);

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
      const asset = `${woman ? "fotografa" : "fotografo"}-${c.kind === "filmato" ? "cinepresa" : "macchina"}`;
      const node = this.people.instance(asset, this.static_, `fotografo ${c.id}`);
      const eyes = this.people.assets.figures.get(asset)?.punti.occhi ?? [0.4, 5.3, 0];
      const small = c.id === "towner" ? 0.9 : 1;
      const g = at.z - (c.id === "bronson" ? 8.5 : eyes[1] * small);
      const target = eventPose(c.syncs[0]!.frame, env, over).world;
      const yaw = Math.atan2(target.y - at.y, target.s - at.s);
      // gli occhi stanno ~0,7 ft dietro il punto della camera: la vista parte dall'obiettivo, non dalla testa
      const back = eyes[0] * small + 0.72;
      node.position = W({ s: at.s - Math.cos(yaw) * back, y: at.y - Math.sin(yaw) * back, z: g });
      node.rotation.y = yaw;
      node.scaling.setAll(small);
      if (c.id === "bronson") {
        const ped = MeshBuilder.CreateBox("piedistallo di Bronson", { width: 3, depth: 3, height: 3.2 }, scene);
        ped.position = W({ s: at.s, y: at.y, z: g - 1.6 });
        ped.material = this.mat("pergola", "#d8d1c2", 0.8);
        this.add(ped, { collide: true });
      }
    }

    // Cartello «Stemmons Freeway», calibrato sul filmato (piazza.ts): la scritta guarda chi arriva, Zapruder ne vede il retro.
    {
      const g = stemmonsSign(env, plaza);
      const at = (z: number) => W({ s: g.s, y: g.y, z });
      buildRoadSign(this.ctx, this.static_, at(g.ground), g.width, g.height, g.bottom, Math.atan2(-g.normal.s, g.normal.y), ["STEMMONS FWY", "KEEP RIGHT"]);
      this.stemmons = { ...STEMMONS };
      this.addLabel("Cartello Stemmons · calibrato Z210–Z225", () => at(g.ground + g.bottom + g.height + 1), "mute");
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
    this.mergeStatic();
  }

  /**
   * Unisce le mesh statiche che condividono materiale e opzioni: marciapiedi, linee, cornici, fotografi. Il costo della
   * scena è il numero di chiamate di disegno, ripetute per ogni cascata delle ombre. Il terreno e le strade tengono il
   * loro nome, che serve a posare le postazioni con un clic. Le istanze sottili restano come sono.
   */
  private mergeStatic() {
    const casters = new Set<AbstractMesh>(this.shadows.getShadowMap()!.renderList ?? []);
    const named = new Set(["terreno", "Elm", "strada", "marciapiede"]);
    const groups = new Map<string, Mesh[]>();
    for (const m of this.static_.getChildMeshes() as Mesh[]) {
      m.computeWorldMatrix(true);
      if (m === this.crownCalc || m.getClassName() === "InstancedMesh" || m.thinInstanceCount || !m.material || !m.getTotalVertices()) continue;
      const kinds = (m.getVerticesDataKinds() ?? []).slice().sort().join(",");
      const key = [m.material.uniqueId, casters.has(m), m.receiveShadows, m.checkCollisions, m.isPickable, kinds, named.has(m.name) ? m.name : ""].join("|");
      const g = groups.get(key);
      if (g) g.push(m);
      else groups.set(key, [m]);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const first = list[0]!;
      const o = { name: named.has(first.name) ? first.name : `unione · ${first.material!.name}`, shadow: casters.has(first), receive: first.receiveShadows, collide: first.checkCollisions, pick: first.isPickable };
      for (const m of list) this.shadows.removeShadowCaster(m, false);
      const merged = Mesh.MergeMeshes(list, true, true);
      if (!merged) continue;
      merged.name = o.name;
      merged.isPickable = o.pick;
      this.add(merged, o);
    }
    for (const m of this.static_.getChildMeshes()) m.freezeWorldMatrix();
  }

  // -------------------------------------------------------------- corteo

  private buildVehicles() {
    // SS-100-X: prima la carrozzeria procedurale (proporzioni), poi quella costruita in Blender (public/models), che la
    // sostituisce appena caricata. Bandierine, parabrezza, cornice, specchietto e strapuntini restano della scena.
    const body = new TransformNode("carrozzeria procedurale", this.scene);
    body.parent = this.car;
    buildOpenCar(this.ctx, body, { color: "#18213a", length: 21, wheelbase: 13, flags: false, seat: "#2a3550" });
    buildOpenCar(this.ctx, this.car, { color: "#18213a", length: 21, wheelbase: 13, flags: true, flagsOnly: true, seat: "#2a3550" });
    this.carBody = body;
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
    // Ferite, percorsi e coni di ogni colpo si vedono attorno al loro istante (o sempre ai raggi X): altrove coprirebbero l'auto.
    for (const w of this.woundNodes) w.node.setEnabled(st.xray || (frame >= w.frame - 1 && frame <= w.frame + 12));
    for (const w of [...this.woundNodes, ...this.fragNodes]) {
      if (w.node.name === "retroproiezione") continue; // retta nella piazza, non segue l'auto
      const d = shift - station(w.frame);
      w.node.position.x = d;
      w.node.position.y = -d * ANCHORS.tanGrade;
    }
    if (this.xrayApplied !== st.xray) {
      this.xrayApplied = st.xray;
      // Con le persone caricate i volumi del calcolo non si vedono; con i corpi trasparenti tornano loro, coi colori di
      // riconoscimento, e le persone spariscono.
      const dressed = !!this.people && !st.xray;
      this.bodyMats.forEach((m, i) => {
        m.alpha = st.xray ? 0.28 : 1;
        m.transparencyMode = st.xray ? PBRMaterial.MATERIAL_ALPHABLEND : PBRMaterial.MATERIAL_OPAQUE;
        m.albedoColor = Color3.FromHexString(idColor(OCCUPANTS[i]!)).toLinearSpace();
      });
      for (const b of this.bodyMeshes) {
        const human = this.dress.has(b.occ.id);
        for (const x of b.meshes) x.setEnabled(!(dressed && human));
      }
      for (const d of this.dress.values()) d.mesh.setEnabled(dressed);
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
    const headShots = [...st.a.shots, ...st.b.shots].filter((x) => x.aim === "capo");
    const marks = st.xray || headShots.some((x) => frame >= x.frame - 1 && frame <= x.frame + 12);
    this.headMarks.entry.setEnabled(marks);
    this.headMarks.exit.setEnabled(marks);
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
    this.dropProcedural(this.followBody);
    this.followBody = null;
    V.instance("scorta", this.followCar, {}, "auto di scorta");
    for (const b of this.bikes) {
      for (const m of b.getChildMeshes()) this.shadows.removeShadowCaster(m);
      for (const c of b.getChildren()) c.dispose(false, false);
      V.instance("moto", b, {}, "moto della scorta", true);
      // l'agente in sella: le anche della figura sulla sella (veicoli.py)
      this.people?.instance("poliziotto-moto", b, "agente in moto").position.set(-0.55, 2.72, 0);
    }
  }

  /** Persone sull'auto presidenziale, sulle pedane della scorta e sulle moto. */
  private dressPeople() {
    const P = this.people;
    if (!P) return;
    for (const occ of OCCUPANTS) {
      const mesh = P.occupant(occ.id, this.carFrame, `${occ.label} · persona`);
      if (mesh) this.dress.set(occ.id, { mesh, key: "" });
    }
    for (const a of this.agentNodes) {
      const at = a.position.clone();
      this.shadows.removeShadowCaster(a);
      a.dispose();
      // chi sta sul lato destro dell'auto (z negativa) la tiene con la mano sinistra
      P.instance(at.z < 0 ? "agente-pedana-dx" : "agente-pedana-sx", this.followCar, "agente in piedi").position = at;
    }
    this.agentNodes = [];
  }

  /** Adatta la persona ai volumi del calcolo; si rifà solo quando la postura cambia, non a ogni fotogramma. */
  private placeDress(occ: (typeof OCCUPANTS)[number], parts: ReturnType<typeof partsOf>, st: SceneState) {
    const d = this.dress.get(occ.id);
    if (!d) return;
    const env = st.env;
    const shape = (name: string) => parts.find((p) => p.part === name)?.shape;
    const [capo, td, ts] = [shape(HEAD_PART), shape("coscia destra"), shape("coscia sinistra")];
    if (capo?.kind !== "sfera" || td?.kind !== "capsula" || ts?.kind !== "capsula") return;
    const hip = W(td.a).add(W(ts.a)).scale(0.5);
    // i volumi del calcolo siedono molto bassi: le anche della figura affondano un poco nella seduta, così il busto non si schiaccia
    hip.y -= 0.1;
    d.mesh.position = hip;
    const wd = (v: Vec): V3 => [v.s, v.z, -v.y];
    const axes = (F: Vec, U: Vec, R: Vec): Axes => [wd(F), wd(U), wd({ s: -R.s, y: -R.y, z: -R.z })];
    const straight = axes({ s: 1, y: 0, z: 0 }, { s: 0, y: 0, z: 1 }, { s: 0, y: 1, z: 0 });
    let torso = straight;
    let skull = straight;
    if (occ.anchor === "dorso") {
      const tp = st.terminal;
      const h = headAxes({ yawDeg: tp.headYawDeg, pitchDeg: tp.headPitchDeg, rollDeg: tp.headRollDeg });
      skull = axes(h.F, h.U, h.Rt);
    } else if (occ.anchor === "anteriore") {
      const yaw = ((env.connallyYawDeg ?? 0) * Math.PI) / 180;
      torso = axes({ s: Math.cos(yaw), y: Math.sin(yaw), z: 0 }, { s: 0, y: 0, z: 1 }, { s: -Math.sin(yaw), y: Math.cos(yaw), z: 0 });
      skull = torso;
    }
    const knee = W(td.b).add(W(ts.b)).scale(0.5).subtract(hip);
    const head = W(capo.c).subtract(hip);
    const fit: Fit = {
      head: [head.x, head.y, head.z],
      torso,
      skull,
      floor: -((td.a.s + ts.a.s) / 2) * ANCHORS.tanGrade + 1.62 - hip.y,
      legYaw: Math.atan2(knee.z, knee.x),
    };
    const key = JSON.stringify(fit, (_, v: unknown) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v));
    if (key === d.key) return;
    d.key = key;
    this.people!.fitOccupant(d.mesh, fit);
  }

  private defaultEnvForBuild() {
    return this.state?.env ?? { fps: 18.3, v0: 2160, tempF: 65, pressureInHg: 29.35, windMph: 16, windFromDeg: 250, elmAzimuthDeg: 212.5, boltMinS: 2.3, hRef: 4, headUp: 0.85, yTrack: 1.6, connallyFwd: 2, connallyLat: -0.5, connallyDn: 0.35, foliageScale: 1, curbS: 420, curbY: -20, toleranceIn: 8, daltexS: -90, daltexY: 8, daltexZ: 24, tagueS: 460, tagueY: -70, tagueZ: 2, slumpFrame: 290, slumpLeft: 0.9, slumpDown: 1.0 };
  }

  /** Campioni invisibili (sfera e cilindro unitari) per materiale: i volumi degli occupanti ne sono istanze. */
  private shapeMasters = new Map<string, Mesh>();

  private shapeInstance(name: string, kind: "sfera" | "cilindro", mat: PBRMaterial): InstancedMesh {
    const key = `${kind}|${mat.uniqueId}`;
    let master = this.shapeMasters.get(key);
    if (!master) {
      master = kind === "sfera" ? MeshBuilder.CreateSphere(`campione ${key}`, { diameter: 2, segments: 14 }, this.scene) : MeshBuilder.CreateCylinder(`campione ${key}`, { diameter: 2, height: 1, tessellation: 20 }, this.scene);
      master.material = mat;
      master.isVisible = false;
      master.receiveShadows = true;
      this.shapeMasters.set(key, master);
    }
    const i = master.createInstance(name);
    this.shadows.addShadowCaster(i);
    return i;
  }

  /** Forma unitaria: le dimensioni reali si applicano in placeShape. */
  private shapeMesh(name: string, shape: Shape, mat: PBRMaterial): InstancedMesh {
    const m = this.shapeInstance(name, shape.kind === "sfera" ? "sfera" : "cilindro", mat);
    m.rotationQuaternion = Quaternion.Identity();
    if (shape.kind === "capsula") {
      // Calotte della capsula come figli, scalate con il raggio.
      for (const end of [-0.5, 0.5]) {
        const cap = this.shapeInstance(`${name} calotta`, "sfera", mat);
        cap.parent = m;
        cap.metadata = { end };
      }
    }
    return m;
  }

  private placeShape(m: AbstractMesh, shape: Shape) {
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
    this.impacts = [];
    for (const b of this.bullets) b.dispose(false, true);
    this.bullets = [];
    const scene = this.scene;
    const mk = (name: string, pts: Vector3[], color: Color3, dashed: boolean, side: "a" | "b"): LinesMesh => {
      const l = dashed
        ? MeshBuilder.CreateDashedLines(name, { points: pts, dashSize: 3, gapSize: 2, dashNb: Math.max(20, pts.length * 2) }, scene)
        : MeshBuilder.CreateLines(name, { points: pts }, scene);
      l.color = color;
      l.isPickable = false;
      l.layerMask = ONLY[side];
      this.trajMeshes.push(l);
      return l;
    };
    const brass = Color3.FromHexString("#e0b04f");
    const pale = Color3.FromHexString("#eef3ff");
    const oxide = Color3.FromHexString("#d0573f");
    const bulletMat = new StandardMaterial("proiettile", scene);
    bulletMat.emissiveColor = new Color3(1, 0.85, 0.5);
    bulletMat.disableLighting = true;
    const addSet = (r: ThesisResult, color: Color3, dashed: boolean, side: "a" | "b") => {
      for (const shot of r.shots) {
        const pts = shot.samples.map((x) => W(x.pos));
        pts.push(W(shot.target));
        mk(`traiettoria ${side.toUpperCase()} Z${shot.frame}`, pts, color, dashed, side);
        const hit = MeshBuilder.CreateTorus("impatto", { diameter: 1.2, thickness: 0.12, tessellation: 24 }, scene);
        hit.position = W(shot.target);
        const hm = new StandardMaterial("impattoMat", scene);
        hm.emissiveColor = color;
        hm.disableLighting = true;
        hit.material = hm;
        hit.layerMask = ONLY[side];
        this.trajMeshes.push(hit);
        this.impacts.push(hit);
        const b = MeshBuilder.CreateSphere("proiettile", { diameter: 0.5, segments: 8 }, scene);
        b.material = bulletMat;
        b.setEnabled(false);
        b.metadata = { shot };
        b.layerMask = ONLY[side];
        this.bullets.push(b);
      }
    };
    if (st.show !== "b") addSet(st.a, brass, false, "a");
    if (st.show !== "a") addSet(st.b, pale, true, "b");
    for (const w of this.woundNodes) w.node.dispose(false, true);
    this.woundNodes = [];
    const entryMat = new StandardMaterial("entrata", scene);
    entryMat.emissiveColor = Color3.FromHexString("#ff5a3c");
    entryMat.disableLighting = true;
    const exitMat = new StandardMaterial("uscita", scene);
    exitMat.emissiveColor = Color3.FromHexString("#58e07a");
    exitMat.disableLighting = true;
    const addWounds = (traces: BodyTrace[], color: Color3, side: "a" | "b") => {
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
        for (const m of node.getChildMeshes()) m.layerMask = ONLY[side];
        this.woundNodes.push({ node, frame: tr.frame });
      }
    };
    if (st.show !== "b") addWounds(st.bodiesA, brass, "a");
    if (st.show !== "a") addWounds(st.bodiesB, pale, "b");
    if (st.show2004) {
      if (st.show !== "b") for (const c of st.a2004) mk(`2004 Z${c.frame}`, c.path2004.map(W), oxide, true, "a");
      if (st.show !== "a") for (const c of st.b2004) mk(`2004 Z${c.frame}`, c.path2004.map(W), oxide, true, "b");
    }
  }

  private placeBullets(st: SceneState, frame: number) {
    const t = frame / st.env.fps;
    // proiettili e anelli d'impatto sono segni, non oggetti in scala: si rimpiccioliscono avvicinandosi
    const eye = this.scene.activeCamera!.globalPosition;
    for (const m of [...this.bullets, ...this.impacts]) m.scaling.setAll(Math.min(1, Math.max(0.12, Vector3.Distance(eye, m.position) / 70)));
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
      for (const m of node.getChildMeshes()) m.layerMask = ONLY[f.side];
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
    for (const l of this.markLabels) this.dropLabel(l);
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
    const star: Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      const dir = new Vector3(-st * Math.cos(a), ct * Math.cos(a), Math.sin(a)).scale(0.12);
      star.push(MeshBuilder.CreateTube("incrinatura", { path: [crack.subtract(dir), crack.add(dir)], radius: 0.008 }, this.scene));
    }
    const l = Mesh.MergeMeshes(star, true)!;
    l.name = "incrinatura";
    l.material = crackMat;
    l.parent = node;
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
    for (const l of this.witnessLabels) this.dropLabel(l);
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
    this.pickRaw = false;
    this.scene.defaultCursor = "crosshair";
  }

  private pickRaw = false;
  private pickedAt = -1000;

  /** Al prossimo clic restituisce il punto esatto toccato, anche sull'auto e su chi è a bordo. */
  pickExact(cb: (p: Vec, onCar: boolean) => void) {
    this.pickOnce((p) => cb(p, this.pickOnCar));
    this.pickRaw = true;
  }

  cancelPick() {
    this.pickCb = null;
    this.scene.defaultCursor = "";
  }

  private pickOnCar = false;

  private pickPoint() {
    // auto e occupanti non sono fra le mesh cliccabili, perché di solito il clic posa una postazione sulla piazza
    const mine = (m: AbstractMesh) => m.isDescendantOf(this.carFrame);
    const hit = this.scene.pick(this.scene.pointerX, this.scene.pointerY, (m) => m.isEnabled() && m.isVisible && m.visibility > 0 && (m.isPickable || mine(m)));
    if (!hit.hit || !hit.pickedPoint) return;
    this.pickOnCar = !!hit.pickedMesh && mine(hit.pickedMesh);
    const p = hit.pickedPoint;
    this.endPick({ s: p.x, y: -p.z, z: p.y });
  }

  private endPick(p: Vec) {
    const cb = this.pickCb;
    this.cancelPick();
    this.pickedAt = performance.now();
    cb?.(p);
  }

  /** Mette l'occhio in un punto, rivolto verso un altro: un passo avanti, per non guardare da dentro una testa o un muro. */
  lookAlong(from: Vec, to: Vec) {
    this.setMode("libera");
    this.setLens({ walk: false });
    const [a, b] = [W(from), W(to)];
    const L = Vector3.Distance(a, b);
    this.free.position = Vector3.Lerp(a, b, Math.min(1.2, L * 0.2) / (L || 1));
    this.free.setTarget(b);
    this.wake(1500);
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
