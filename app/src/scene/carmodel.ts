/**
 * Carrozzeria dell'auto presidenziale costruita in Blender (app/blender/ss100x.py) ed esportata in un formato
 * semplice: un JSON con parti e materiali e un file binario con posizioni, normali e indici. Niente loader esterni.
 * Unità piedi, sistema dell'auto della scena: x avanti dal centro, y in alto dal piano stradale, z verso sinistra.
 */
import { Color3, Mesh, PBRMaterial, VertexData, type Scene, type TransformNode } from "@babylonjs/core";

interface Chunk {
  name: string;
  material: string;
  vertices: number;
  indices: number;
  positions: number;
  normals: number;
  index: number;
}

interface MatDef {
  color: [number, number, number];
  rough: number;
  metal: number;
  clearcoat?: number;
  emissive?: [number, number, number];
}

interface CarFile {
  materials: Record<string, MatDef>;
  chunks: Chunk[];
}

export async function loadCarModel(scene: Scene, parent: TransformNode, base: string): Promise<Mesh[]> {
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
  const out: Mesh[] = [];
  for (const c of meta.chunks) {
    const m = new Mesh(`SS-100-X · ${c.name}`, scene);
    const vd = new VertexData();
    vd.positions = new Float32Array(bin, c.positions, c.vertices * 3);
    vd.normals = new Float32Array(bin, c.normals, c.vertices * 3);
    vd.indices = new Uint32Array(bin, c.index, c.indices);
    vd.applyToMesh(m);
    m.material = matOf(c.material);
    m.parent = parent;
    m.isPickable = false;
    out.push(m);
  }
  return out;
}
