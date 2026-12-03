/**
 * Persone costruite in Blender (app/blender/persone.py): figure in piedi per pubblico e agenti, e le parti che
 * vestono gli occupanti senza toccare i volumi del calcolo (teste, polpacci con scarpe, mani).
 * Ogni asset è diviso per materiale (abiti, pelle, capelli, scarpe, cappello, camicia): la scena sceglie i colori.
 */
import { Color3, Matrix, Mesh, PBRMaterial, Quaternion, TransformNode, Vector3, VertexData, type CascadedShadowGenerator, type Scene } from "@babylonjs/core";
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
  constructor(
    private scene: Scene,
    private shadows: CascadedShadowGenerator,
    readonly assets: PeopleAssets,
  ) {}

  materials(): PBRMaterial[] {
    return [...this.mats.values()];
  }

  /** Un'istanza di un asset con i colori indicati (materiali senza colore: quelli dell'esportazione). */
  instance(asset: string, parent: TransformNode, colors: Partial<Record<PersonPart, string>>, name = asset): TransformNode {
    const root = new TransformNode(name, this.scene);
    root.parent = parent;
    const byMat = this.assets.parts.get(asset);
    if (!byMat) return root;
    for (const [mat, vd] of byMat) {
      const m = new Mesh(`${name} · ${mat}`, this.scene);
      vd.applyToMesh(m);
      const def = this.assets.materials[mat];
      const color = colors[mat as PersonPart] ?? (def ? Color3.FromArray(def.color).toGammaSpace().toHexString() : "#888888");
      m.material = matFor(this.scene, this.mats, `persona ${mat} ${color}`, color, def?.rough ?? 0.8, colors[mat as PersonPart] ? undefined : def);
      m.parent = root;
      m.isPickable = false;
      this.shadows.addShadowCaster(m);
      m.receiveShadows = true;
    }
    return root;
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
