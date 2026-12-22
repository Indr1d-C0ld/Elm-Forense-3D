/**
 * Carrozzeria dell'auto presidenziale costruita in Blender (app/blender/ss100x.py) ed esportata in un formato
 * semplice: un JSON con parti e materiali e un file binario con posizioni, normali e indici. Niente loader esterni.
 * Unità piedi, sistema dell'auto della scena: x avanti dal centro, y in alto dal piano stradale, z verso sinistra.
 */
import { Color3, Mesh, PBRMaterial, VertexData, type Scene, type TransformNode } from "./babylon";

export interface Chunk {
  name: string;
  asset?: string;
  material: string;
  vertices: number;
  indices: number;
  positions: number;
  normals: number;
  index: number;
}

export interface MatDef {
  color: [number, number, number];
  rough: number;
  metal: number;
  clearcoat?: number;
  emissive?: [number, number, number];
  alpha?: number;
}

export interface CarFile {
  materials: Record<string, MatDef>;
  chunks: Chunk[];
}

/** Scarica un modello esportato da blender/esporta.py: metadati e buffer binario. */
export async function fetchModel(base: string): Promise<{ meta: CarFile; bin: ArrayBuffer }> {
  const [meta, bin] = await Promise.all([
    fetch(`${base}.json`).then((r) => {
      if (!r.ok) throw new Error(`${base}.json: ${r.status}`);
      return r.json() as Promise<CarFile>;
    }),
    fetch(`${base}.bin`).then((r) => {
      if (!r.ok) throw new Error(`${base}.bin: ${r.status}`);
      return r.arrayBuffer();
    }),
  ]);
  return { meta, bin };
}

/** Geometria di una parte (viste sul buffer, senza copie). */
export function chunkData(bin: ArrayBuffer, c: Chunk): VertexData {
  const vd = new VertexData();
  vd.positions = new Float32Array(bin, c.positions, c.vertices * 3);
  vd.normals = new Float32Array(bin, c.normals, c.vertices * 3);
  vd.indices = new Uint32Array(bin, c.index, c.indices);
  return vd;
}

export async function loadCarModel(scene: Scene, parent: TransformNode, base: string): Promise<Mesh[]> {
  const { meta, bin } = await fetchModel(base);
  const mats = new Map<string, PBRMaterial>();
  const matOf = (name: string) => {
    const hit = mats.get(name);
    if (hit) return hit;
    const d = meta.materials[name] ?? meta.materials.vernice!;
    const m = new PBRMaterial(`SS-100-X ${name}`, scene);
    m.albedoColor = new Color3(...d.color);
    m.roughness = d.rough;
    m.metallic = d.metal;
    if (d.clearcoat) {
      m.clearCoat.isEnabled = true;
      m.clearCoat.intensity = d.clearcoat;
      m.clearCoat.roughness = 0.04;
    }
    if (d.emissive) m.emissiveColor = new Color3(...d.emissive);
    mats.set(name, m);
    return m;
  };
  // Una mesh per materiale: le 66 parti diventano una decina di chiamate di disegno.
  const byMat = new Map<string, VertexData>();
  for (const c of meta.chunks) {
    const vd = chunkData(bin, c);
    const prev = byMat.get(c.material);
    if (prev) prev.merge(vd, true);
    else byMat.set(c.material, vd);
  }
  const out: Mesh[] = [];
  for (const [mat, vd] of byMat) {
    const m = new Mesh(`SS-100-X · ${mat}`, scene);
    vd.applyToMesh(m);
    m.material = matOf(mat);
    m.parent = parent;
    m.isPickable = false;
    out.push(m);
  }
  return out;
}
