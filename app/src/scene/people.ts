/**
 * Persone costruite in Blender (app/blender/persone.py): figure in piedi per pubblico e agenti, e le parti che
 * vestono gli occupanti senza toccare i volumi del calcolo (teste, polpacci con scarpe, mani).
 * Ogni asset è diviso per materiale (abiti, pelle, capelli, scarpe, cappello, camicia): la scena sceglie i colori.
 */
import { Color3, Matrix, Mesh, PBRMaterial, Quaternion, TransformNode, Vector3, VertexData, type CascadedShadowGenerator, type Scene } from "./babylon";
import { chunkData, fetchModel, type MatDef } from "./carmodel";

export type PersonPart = "abiti" | "pelle" | "capelli" | "scarpe" | "cappello" | "camicia";
export type StandingKind = "in piedi uomo" | "in piedi donna" | "in piedi cappello";

export interface PeopleAssets {
  /** geometria per asset e materiale */
  parts: Map<string, Map<string, VertexData>>;
  materials: Record<string, MatDef>;
}

export async function loadPeople(base: string): Promise<PeopleAssets> {
  const { meta, bin } = await fetchModel(base);
  const parts = new Map<string, Map<string, VertexData>>();
  for (const c of meta.chunks) {
    const asset = c.asset ?? "";
    const byMat = parts.get(asset) ?? new Map<string, VertexData>();
    const vd = chunkData(bin, c);
    const plain = new VertexData();
    plain.positions = Array.from(vd.positions!);
    plain.normals = Array.from(vd.normals!);
    plain.indices = Array.from(vd.indices!);
    const prev = byMat.get(c.material);
    if (prev) prev.merge(plain, true);
    else byMat.set(c.material, plain);
    parts.set(asset, byMat);
  }
  return { parts, materials: meta.materials };
}

const SKIN = ["#e8c4a6", "#d9ad8c", "#c99773", "#a8775a", "#7d5440", "#5c3d2e"];
const HAIR = ["#1d1611", "#2e2118", "#4a3423", "#6b4d32", "#8c8780", "#b9a27a"];
const CLOTHES = ["#3b3f48", "#6b5a45", "#8a8f96", "#2e3b52", "#7a3b33", "#c7b89a", "#4c5a3a", "#9a7a5a", "#d9d3c7", "#5a4f6b", "#b5543e", "#2d2d30"];

function matFor(scene: Scene, cache: Map<string, PBRMaterial>, key: string, color: string, rough: number, def?: MatDef) {
  const hit = cache.get(key);
  if (hit) return hit;
  const m = new PBRMaterial(key, scene);
  m.albedoColor = Color3.FromHexString(color).toLinearSpace();
  m.roughness = rough;
  m.metallic = def?.metal ?? 0;
  if (def?.clearcoat) {
    m.clearCoat.isEnabled = true;
    m.clearCoat.intensity = def.clearcoat;
    m.clearCoat.roughness = 0.05;
  }
  if (def?.emissive) m.emissiveColor = new Color3(...def.emissive);
  cache.set(key, m);
  return m;
}

export class People {
  private mats = new Map<string, PBRMaterial>();
  /** mesh campione, invisibili: le figure mobili ne sono istanze (una sola chiamata di disegno per campione) */
  private masters = new Map<string, Mesh>();
  constructor(
    private scene: Scene,
    private shadows: CascadedShadowGenerator,
    readonly assets: PeopleAssets,
  ) {}

  materials(): PBRMaterial[] {
    return [...this.mats.values()];
  }

  /**
   * Un'istanza di un asset con i colori indicati (materiali senza colore: quelli dell'esportazione).
   * shared: per ciò che resta in scena (auto, moto, occupanti) usa istanze di un campione comune; le figure
   * ricostruite con la scena statica hanno invece mesh proprie, che poi vengono unite.
   */
  instance(asset: string, parent: TransformNode, colors: Partial<Record<PersonPart, string>>, name = asset, shared = false): TransformNode {
    const root = new TransformNode(name, this.scene);
    root.parent = parent;
    const byMat = this.assets.parts.get(asset);
    if (!byMat) return root;
    if (shared && ![...byMat.keys()].some((k) => (this.assets.materials[k]?.metal ?? 0) > 0.3)) {
      // persone: tutte le parti in una mesh sola, con il colore nei vertici
      const i = this.painted(asset, byMat, colors).createInstance(name);
      i.parent = root;
      i.isPickable = false;
      this.shadows.addShadowCaster(i);
      return root;
    }
    for (const [mat, vd] of byMat) {
      const def = this.assets.materials[mat];
      const color = colors[mat as PersonPart] ?? (def ? Color3.FromArray(def.color).toGammaSpace().toHexString() : "#888888");
      const material = matFor(this.scene, this.mats, `persona ${mat} ${color}`, color, def?.rough ?? 0.8, colors[mat as PersonPart] ? undefined : def);
      if (shared) {
        const key = `${asset}|${mat}|${color}`;
        let master = this.masters.get(key);
        if (!master) {
          master = new Mesh(`campione ${key}`, this.scene);
          vd.applyToMesh(master);
          master.material = material;
          master.isVisible = false;
          master.isPickable = false;
          master.receiveShadows = true;
          this.masters.set(key, master);
        }
        const i = master.createInstance(`${name} · ${mat}`);
        i.parent = root;
        i.isPickable = false;
        this.shadows.addShadowCaster(i);
        continue;
      }
      const m = new Mesh(`${name} · ${mat}`, this.scene);
      vd.applyToMesh(m);
      m.material = material;
      m.parent = root;
      m.isPickable = false;
      this.shadows.addShadowCaster(m);
      m.receiveShadows = true;
    }
    return root;
  }

  /** Campione di un asset con i materiali fusi in uno solo e il colore di ogni parte scritto nei vertici. */
  private painted(asset: string, byMat: Map<string, VertexData>, colors: Partial<Record<PersonPart, string>>): Mesh {
    const key = `${asset}|dipinto|${JSON.stringify(colors)}`;
    const hit = this.masters.get(key);
    if (hit) return hit;
    let all: VertexData | null = null;
    for (const [mat, vd] of byMat) {
      const def = this.assets.materials[mat];
      const hex = colors[mat as PersonPart];
      const c = hex ? Color3.FromHexString(hex).toLinearSpace() : Color3.FromArray(def?.color ?? [0.5, 0.5, 0.5]);
      const n = vd.positions!.length / 3;
      const part = new VertexData();
      part.positions = Array.from(vd.positions!);
      part.normals = Array.from(vd.normals!);
      part.indices = Array.from(vd.indices!);
      part.colors = Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? c.r : i % 4 === 1 ? c.g : i % 4 === 2 ? c.b : 1));
      if (all) all.merge(part, true);
      else all = part;
    }
    const m = new Mesh(`campione ${key}`, this.scene);
    all!.applyToMesh(m);
    m.material = matFor(this.scene, this.mats, "persona dipinta", "#ffffff", 0.75);
    m.isVisible = false;
    m.isPickable = false;
    m.receiveShadows = true;
    this.masters.set(key, m);
    return m;
  }

  /** Istanze sottili di un asset con i suoi colori (alberi): una mesh per materiale. */
  thin(asset: string, parent: TransformNode, matrices: Matrix[]): Mesh[] {
    const byMat = this.assets.parts.get(asset);
    if (!byMat || !matrices.length) return [];
    const buf = new Float32Array(matrices.length * 16);
    matrices.forEach((m, i) => m.copyToArray(buf, i * 16));
    const out: Mesh[] = [];
    for (const [mat, vd] of byMat) {
      const m = new Mesh(`${asset} · ${mat}`, this.scene);
      vd.applyToMesh(m);
      const def = this.assets.materials[mat];
      m.material = matFor(this.scene, this.mats, `${asset} ${mat}`, def ? Color3.FromArray(def.color).toGammaSpace().toHexString() : "#888888", def?.rough ?? 0.8, def);
      m.parent = parent;
      m.isPickable = false;
      m.thinInstanceSetBuffer("matrix", buf.slice(), 16);
      this.shadows.addShadowCaster(m);
      m.receiveShadows = true;
      out.push(m);
    }
    return out;
  }

  /**
   * Pubblico: per ogni posto una figura in piedi rivolta verso il punto `face`, con abiti, pelle e capelli variati.
   * Istanze sottili: una mesh per variante e materiale, colori per istanza.
   */
  crowd(parent: TransformNode, spots: { p: Vector3; face: Vector3 }[], seed = 7): Mesh[] {
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const kinds: StandingKind[] = ["in piedi uomo", "in piedi donna", "in piedi cappello"];
    const groups = new Map<StandingKind, { m: Matrix; clothes: Color3; skin: Color3; hair: Color3 }[]>();
    for (const sp of spots) {
      const kind = kinds[Math.floor(r() * 2.999)]!;
      const d = sp.face.subtract(sp.p);
      const yaw = Math.atan2(-d.z, d.x) + (r() - 0.5) * 0.9;
      const sc = 0.93 + r() * 0.12;
      const lin = (hex: string) => Color3.FromHexString(hex).toLinearSpace();
      const item = {
        m: Matrix.Compose(new Vector3(sc, sc, sc), Quaternion.RotationAxis(Vector3.Up(), yaw), sp.p),
        clothes: lin(CLOTHES[Math.floor(r() * CLOTHES.length)]!),
        skin: lin(SKIN[Math.floor(r() * SKIN.length)]!),
        hair: lin(HAIR[Math.floor(r() * HAIR.length)]!),
      };
      const list = groups.get(kind) ?? [];
      list.push(item);
      groups.set(kind, list);
    }
    const out: Mesh[] = [];
    for (const [kind, items] of groups) {
      const byMat = this.assets.parts.get(kind);
      if (!byMat) continue;
      const matrices = new Float32Array(items.length * 16);
      items.forEach((it, i) => it.m.copyToArray(matrices, i * 16));
      for (const [mat, vd] of byMat) {
        const m = new Mesh(`pubblico · ${kind} · ${mat}`, this.scene);
        vd.applyToMesh(m);
        const tinted = mat === "abiti" || mat === "pelle" || mat === "capelli";
        const def = this.assets.materials[mat];
        m.material = tinted
          ? matFor(this.scene, this.mats, `pubblico ${mat}`, "#ffffff", def?.rough ?? 0.8)
          : matFor(this.scene, this.mats, `pubblico ${mat} fisso`, def ? Color3.FromArray(def.color).toGammaSpace().toHexString() : "#888888", def?.rough ?? 0.8);
        m.parent = parent;
        m.isPickable = false;
        m.thinInstanceSetBuffer("matrix", matrices.slice(), 16);
        if (tinted) {
          const colors = new Float32Array(items.length * 4);
          items.forEach((it, i) => {
            const c = mat === "abiti" ? it.clothes : mat === "pelle" ? it.skin : it.hair;
            colors.set([c.r, c.g, c.b, 1], i * 4);
          });
          m.thinInstanceSetBuffer("color", colors, 4);
        }
        this.shadows.addShadowCaster(m);
        m.receiveShadows = true;
        out.push(m);
      }
    }
    return out;
  }
}
