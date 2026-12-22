/**
 * Persone realistiche (app/blender/umani.py): corpi, volti e abiti di MakeHuman (CC0), posati in Blender.
 * Ogni figura è una mesh sola con un atlante; «aspetti» diversi della stessa figura cambiano la tinta degli abiti.
 * Gli occupanti dell'auto si adattano ai volumi del calcolo (fit.ts): il capo sta sulla sfera del modello, con la
 * rotazione del busto e della testa; i volumi non cambiano.
 */
import { fetchBin } from "./download";
import { Color3, Matrix, Mesh, PBRMaterial, Quaternion, Texture, TransformNode, Vector3, VertexData, type CascadedShadowGenerator, type Scene } from "./babylon";
import { fitFigure, type Fit } from "./fit";

export interface HumanFigure {
  id: string;
  v: number;
  i: number;
  at: number;
  aspetti: string[];
  punti: Record<"anche" | "collo" | "testa" | "cima" | "occhi", [number, number, number]>;
}

export interface HumanAssets {
  figures: Map<string, HumanFigure>;
  bin: ArrayBuffer;
  base: string;
}

export async function loadHumans(base: string): Promise<HumanAssets> {
  const get = async (u: string) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`${u}: ${r.status}`);
    return r;
  };
  const [meta, bin] = await Promise.all([get(`${base}.json`).then((r) => r.json() as Promise<{ figure: HumanFigure[] }>), fetchBin(base)]);
  return { figures: new Map(meta.figure.map((f) => [f.id, f])), bin, base };
}

/** Geometria di una figura: posizioni float, normali a 8 bit, UV e indici a 16 bit. */
function geometry(a: HumanAssets, f: HumanFigure): VertexData {
  const vd = new VertexData();
  let o = f.at;
  vd.positions = new Float32Array(a.bin, o, f.v * 3).slice();
  o += f.v * 12;
  const q = new Int8Array(a.bin, o, f.v * 4);
  const n = new Float32Array(f.v * 3);
  for (let i = 0; i < f.v; i++) for (let k = 0; k < 3; k++) n[i * 3 + k] = q[i * 4 + k]! / 127;
  vd.normals = n;
  o += f.v * 4;
  vd.uvs = Float32Array.from(new Uint16Array(a.bin, o, f.v * 2), (x) => x / 65535);
  o += f.v * 4;
  vd.indices = Uint32Array.from(new Uint16Array(a.bin, o, f.i));
  return vd;
}

export class Humans {
  private mats = new Map<string, PBRMaterial>();
  private masters = new Map<string, Mesh>();
  private rest = new Map<Mesh, { p: Float32Array; n: Float32Array; f: HumanFigure }>();

  constructor(
    private scene: Scene,
    private shadows: CascadedShadowGenerator,
    readonly assets: HumanAssets,
  ) {}

  materials(): PBRMaterial[] {
    return [...this.mats.values()];
  }

  has(id: string) {
    return this.assets.figures.has(id);
  }

  private material(look: string): PBRMaterial {
    const hit = this.mats.get(look);
    if (hit) return hit;
    const m = new PBRMaterial(`persona ${look}`, this.scene);
    const t = new Texture(`${this.assets.base}/${look}`, this.scene);
    t.hasAlpha = true;
    t.wrapU = Texture.CLAMP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
    m.albedoTexture = t;
    m.albedoColor = Color3.White();
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    m.alphaCutOff = 0.45;
    m.metallic = 0;
    m.roughness = 0.72;
    m.environmentIntensity = 0.9;
    m.backFaceCulling = false;
    // le foglie hanno normali verso l'esterno della chioma: non vanno rovesciate sul retro dei piani
    m.twoSidedLighting = !look.startsWith("alberi");
    this.mats.set(look, m);
    return m;
  }

  private mesh(id: string, look: number, name: string): Mesh | null {
    const f = this.assets.figures.get(id);
    if (!f) return null;
    const m = new Mesh(name, this.scene);
    geometry(this.assets, f).applyToMesh(m, true);
    m.material = this.material(f.aspetti[look % f.aspetti.length]!);
    m.isPickable = false;
    m.receiveShadows = true;
    return m;
  }

  /** Istanza di una figura: chi sta sulle auto e i fotografi. */
  instance(id: string, parent: TransformNode, name: string): TransformNode {
    const root = new TransformNode(name, this.scene);
    root.parent = parent;
    let master = this.masters.get(id);
    if (!master) {
      const m = this.mesh(id, 0, `campione ${id}`);
      if (!m) return root;
      m.isVisible = false;
      this.masters.set(id, m);
      master = m;
    }
    const i = master.createInstance(name);
    i.parent = root;
    i.isPickable = false;
    this.shadows.addShadowCaster(i);
    return root;
  }

  /** Pubblico: figure, tinte, statura e rotta variate, istanze sottili (una chiamata di disegno per aspetto). */
  crowd(parent: TransformNode, spots: { p: Vector3; face: Vector3 }[], seed = 7) {
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const looks = [...this.assets.figures.values()].filter((f) => f.id.startsWith("p-")).flatMap((f) => f.aspetti.map((_, k) => ({ f, k })));
    if (!looks.length) return;
    const groups = new Map<(typeof looks)[number], Matrix[]>();
    // un mazzo mescolato: vicini di posto quasi mai uguali
    let deck: typeof looks = [];
    for (const sp of spots) {
      if (!deck.length) deck = looks.map((l) => ({ l, k: r() })).sort((a, b) => a.k - b.k).map((x) => x.l);
      const look = deck.pop()!;
      const d = sp.face.subtract(sp.p);
      const yaw = Math.atan2(-d.z, d.x) + (r() - 0.5) * 0.8;
      const k = 0.95 + r() * 0.09;
      const list = groups.get(look) ?? [];
      list.push(Matrix.Compose(new Vector3(k, k * (0.98 + r() * 0.04), k), Quaternion.RotationAxis(Vector3.Up(), yaw), sp.p));
      groups.set(look, list);
    }
    for (const [{ f, k }, ms] of groups) {
      const m = this.mesh(f.id, k, `pubblico · ${f.id} ${k + 1}`)!;
      const buf = new Float32Array(ms.length * 16);
      ms.forEach((x, i) => x.copyToArray(buf, i * 16));
      m.thinInstanceSetBuffer("matrix", buf, 16);
      m.parent = parent;
      this.shadows.addShadowCaster(m);
    }
  }

  /** Copie sparse di una figura (alberi): istanze sottili. */
  scatter(id: string, parent: TransformNode, ms: Matrix[]) {
    const f = this.assets.figures.get(id);
    const m = f && ms.length ? this.mesh(id, 0, id) : null;
    if (!m) return;
    const buf = new Float32Array(ms.length * 16);
    ms.forEach((x, i) => x.copyToArray(buf, i * 16));
    m.thinInstanceSetBuffer("matrix", buf, 16);
    m.parent = parent;
    this.shadows.addShadowCaster(m);
  }

  /** Un occupante: mesh propria, che fitOccupant adatta alla postura del calcolo. */
  occupant(id: string, parent: TransformNode, name: string): Mesh | null {
    const f = this.assets.figures.get(id);
    const m = this.mesh(id, 0, name);
    if (!f || !m) return null;
    m.parent = parent;
    this.shadows.addShadowCaster(m);
    this.rest.set(m, { p: Float32Array.from(m.getVerticesData("position")!), n: Float32Array.from(m.getVerticesData("normal")!), f });
    return m;
  }

  /** Adatta la figura ai punti del calcolo (fit.ts): la testa resta rigida, il viso non si deforma. */
  fitOccupant(m: Mesh, t: Fit) {
    const r = this.rest.get(m);
    if (!r) return;
    const { p, n } = fitFigure(r.p, r.n, r.f.punti, t);
    m.updateVerticesData("position", p);
    m.updateVerticesData("normal", n);
    m.refreshBoundingInfo();
  }
}
