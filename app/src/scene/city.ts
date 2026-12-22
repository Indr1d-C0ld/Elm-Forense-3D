/**
 * Dealey Plaza dai dati di OpenStreetMap: terreno con prati e piazzali, strade intorno alla piazza, edifici del 1963
 * estrusi con finestre per piano, pergole, vasche e staccionata. Materiali fotografici CC0 di Poly Haven
 * (https://polyhaven.com, licenza CC0), in public/tex a 1k.
 *
 * Serve solo alla scena: il calcolo usa ancora le ostruzioni e le quote del banco.
 */
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, RawTexture, Texture, Vector3, VertexData, type Scene } from "./babylon";
import type { Vec } from "@/forense/model";
import { OSM_PLAZA, type OsmBuilding, type P2 } from "@/forense/osmplaza";

export interface CityCtx {
  scene: Scene;
  W: (v: Vec) => Vector3;
  /** quota del suolo nella scena */
  z: (s: number, y: number) => number;
  add: (m: Mesh, opts?: { shadow?: boolean; receive?: boolean; collide?: boolean }) => Mesh;
}

/** Texture di Poly Haven: cartella in public/tex e lato reale del campione, piedi. */
const TEX = {
  asfalto: { dir: "asphalt_02", ft: 9.84 },
  mattoneRosso: { dir: "red_brick_03", ft: 3.28 },
  mattoneGiallo: { dir: "yellow_bricks", ft: 6.56 },
  pietra: { dir: "sandstone_blocks_05", ft: 9.84 },
  marciapiede: { dir: "concrete_pavement", ft: 5.9 },
  prato: { dir: "leafy_grass", ft: 11 },
  sterrato: { dir: "grass_path_2", ft: 3.28 },
  tetto: { dir: "tarred_gravel", ft: 7.2 },
  cemento: { dir: "concrete_wall_008", ft: 8.9 },
} as const;
type TexKey = keyof typeof TEX;

const url = (dir: string, map: string) => `${import.meta.env.BASE_URL}tex/${dir}/${map}.jpg`;

/** Larghezza di una campata e altezza nominale di un piano nella texture di facciata, piedi. */
const BAY = 10;
const FLOOR = 12.5;

const FACADES: Record<OsmBuilding["mat"], { tex: TexKey; tint: string }> = {
  rosso: { tex: "mattoneRosso", tint: "#ffffff" },
  bruno: { tex: "mattoneRosso", tint: "#c9a48a" },
  giallo: { tex: "mattoneGiallo", tint: "#f2e6d2" },
  pietra: { tex: "pietra", tint: "#e4e0d8" },
  arenaria: { tex: "pietra", tint: "#d99a7e" },
};

/** Materiali della città, creati una volta e riusati a ogni ricostruzione della scena. */
export class CityMaterials {
  private cache = new Map<string, PBRMaterial>();
  constructor(private scene: Scene) {}

  all(): PBRMaterial[] {
    return [...this.cache.values()];
  }

  private maps(m: PBRMaterial, k: TexKey, uScale: number, vScale: number, albedo: boolean) {
    const t = TEX[k];
    const mk = (map: string) => {
      const tx = new Texture(url(t.dir, map), this.scene);
      tx.uScale = uScale;
      tx.vScale = vScale;
      return tx;
    };
    if (albedo) m.albedoTexture = mk("diff");
    m.bumpTexture = mk("nor");
    m.invertNormalMapX = true;
    m.invertNormalMapY = true;
    m.metallicTexture = mk("arm");
    m.useAmbientOcclusionFromMetallicTextureRed = true;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.metallic = 1;
    m.roughness = 1;
  }

  /** Superficie con coordinate in piedi (suolo, strade, tetti). */
  surface(k: TexKey, tint = "#ffffff"): PBRMaterial {
    const key = `sup:${k}:${tint}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const m = new PBRMaterial(`città ${k}`, this.scene);
    this.maps(m, k, 1 / TEX[k].ft, 1 / TEX[k].ft, true);
    m.albedoColor = Color3.FromHexString(tint);
    m.backFaceCulling = false;
    // Variazione ampia (chiazze di 20–150 ft) sopra la texture: da lontano le piastrelle non si riconoscono più.
    m.detailMap.texture = this.patches(k === "prato" ? 170 : 260);
    m.detailMap.isEnabled = true;
    m.detailMap.diffuseBlendLevel = k === "prato" ? 0.4 : 0.26;
    m.detailMap.bumpLevel = 0;
    m.detailMap.roughnessBlendLevel = 0;
    this.cache.set(key, m);
    return m;
  }

  private patchTex: RawTexture | null = null;

  /** Rumore a più ottave, ripetibile ai bordi (canale rosso della mappa di dettaglio), lato in piedi. */
  private patches(ft: number): Texture {
    const n = 256;
    if (!this.patchTex) {
      let seed = 5;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const acc = new Float32Array(n * n);
      for (const [cells, amp] of [[4, 1], [9, 0.7], [23, 0.45], [64, 0.3]] as const) {
        const g = Float32Array.from({ length: cells * cells }, r);
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            const [u, v] = [(x / n) * cells, (y / n) * cells];
            const [i, j] = [Math.floor(u), Math.floor(v)];
            const f = (t: number) => t * t * (3 - 2 * t);
            const [a, b] = [f(u - i), f(v - j)];
            const at = (p: number, q: number) => g[(q % cells) * cells + (p % cells)]!;
            acc[y * n + x]! += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
          }
      }
      const data = new Uint8Array(n * n * 4);
      let mean = 0;
      for (const v of acc) mean += v / acc.length;
      acc.forEach((v, i) => data.set([Math.max(0, Math.min(255, 128 + (v - mean) * 190)), 128, 128, 128], i * 4));
      this.patchTex = RawTexture.CreateRGBATexture(data, n, n, this.scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    }
    const t = this.patchTex.clone() as Texture;
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.uScale = t.vScale = 1 / ft;
    return t;
  }

  /** Facciata: campata e piano per unità di texture, mattone o pietra con finestre disegnate sopra. */
  facade(kind: OsmBuilding["mat"]): PBRMaterial {
    const key = `fac:${kind}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const f = FACADES[kind];
    const t = TEX[f.tex];
    const m = new PBRMaterial(`facciata ${kind}`, this.scene);
    this.maps(m, f.tex, BAY / t.ft, FLOOR / t.ft, false);
    const W = 512;
    const H = Math.round((W * FLOOR) / BAY);
    const dt = new DynamicTexture(`facciata ${kind}`, { width: W, height: H }, this.scene, true);
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    const pxFt = W / BAY;
    const windows = () => {
      // finestra: 4,6 ft × 6,6 ft, davanzale a 2,8 ft dal pavimento; vetri scuri con riflesso, telaio chiaro
      const ww = 4.6 * pxFt;
      const wh = 6.6 * pxFt;
      const x = (W - ww) / 2;
      const y = H - (2.8 * pxFt + wh);
      ctx.fillStyle = "rgba(225,215,195,0.9)";
      ctx.fillRect(x - 6, y + wh, ww + 12, 7);
      ctx.fillStyle = "#ece4d2";
      ctx.fillRect(x - 4, y - 4, ww + 8, wh + 8);
      const g = ctx.createLinearGradient(0, y, 0, y + wh);
      g.addColorStop(0, "#5f6f7c");
      g.addColorStop(0.45, "#2d3740");
      g.addColorStop(1, "#1c2328");
      ctx.fillStyle = g;
      ctx.fillRect(x, y, ww, wh);
      ctx.fillStyle = "#e6dece";
      ctx.fillRect(x, y + wh / 2 - 2, ww, 4);
      ctx.fillRect(x + ww / 2 - 2, y, 4, wh);
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(0, H - 5, W, 5);
    };
    ctx.fillStyle = "#8d6a55";
    ctx.fillRect(0, 0, W, H);
    windows();
    dt.update();
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const tile = t.ft * pxFt;
      for (let x = 0; x < W; x += tile) for (let y = H; y > -tile; y -= tile) ctx.drawImage(img, x, y - tile, tile, tile);
      windows();
      dt.update();
    };
    img.src = url(t.dir, "diff");
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    m.albedoTexture = dt;
    m.albedoColor = Color3.FromHexString(f.tint);
    m.backFaceCulling = false;
    this.cache.set(key, m);
    return m;
  }

  plain(name: string, color: string, rough: number): PBRMaterial {
    const key = `plain:${name}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const m = new PBRMaterial(name, this.scene);
    m.albedoColor = Color3.FromHexString(color).toLinearSpace();
    m.roughness = rough;
    m.metallic = 0;
    m.backFaceCulling = false;
    this.cache.set(key, m);
    return m;
  }
}

// ------------------------------------------------------------------ geometria piana

const area = (p: P2[]) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [s0, y0] = p[i]!;
    const [s1, y1] = p[(i + 1) % p.length]!;
    a += s0 * y1 - s1 * y0;
  }
  return a / 2;
};

export function inPolygon(s: number, y: number, p: P2[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [si, yi] = p[i]!;
    const [sj, yj] = p[j]!;
    if (yi > y !== yj > y && s < ((sj - si) * (y - yi)) / (yj - yi) + si) inside = !inside;
  }
  return inside;
}

export const centroid = (p: P2[]): P2 => {
  let s = 0;
  let y = 0;
  for (const [a, b] of p) {
    s += a;
    y += b;
  }
  return [s / p.length, y / p.length];
};

/** Triangolazione per orecchie di un poligono semplice; indici nel poligono. */
function triangulate(p: P2[]): number[] {
  const idx = p.map((_, i) => i);
  if (area(p) < 0) idx.reverse();
  const cross = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  const inTri = (q: P2, a: P2, b: P2, c: P2) => cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0;
  const out: number[] = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length]!;
      const b = idx[i]!;
      const c = idx[(i + 1) % idx.length]!;
      if (cross(p[a]!, p[b]!, p[c]!) <= 1e-9) continue;
      if (idx.some((j) => j !== a && j !== b && j !== c && inTri(p[j]!, p[a]!, p[b]!, p[c]!))) continue;
      out.push(a, b, c);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(idx[0]!, idx[1]!, idx[2]!);
  return out;
}

class Geo {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  indices: number[] = [];
  vert(p: Vector3, n: Vector3, u: number, v: number) {
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, v);
    return this.positions.length / 3 - 1;
  }
  mesh(name: string, scene: Scene): Mesh {
    const m = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = this.positions;
    vd.normals = this.normals;
    vd.uvs = this.uvs;
    vd.indices = this.indices;
    vd.applyToMesh(m);
    return m;
  }
}

const UP = new Vector3(0, 1, 0);

/** Pareti verticali lungo un anello. uv: u lungo la parete / uScale, v = (z − zRef) / vScale. */
function walls(g: Geo, c: CityCtx, p: P2[], z0: number, z1: number, zRef: number, uScale: number, vScale: number) {
  const ccw = area(p) > 0;
  let along = 0;
  for (let i = 0; i < p.length; i++) {
    const [sa, ya] = p[i]!;
    const [sb, yb] = p[(i + 1) % p.length]!;
    const L = Math.hypot(sb - sa, yb - ya);
    if (L < 0.05) continue;
    let ns = (yb - ya) / L;
    let ny = -(sb - sa) / L;
    if (!ccw) {
      ns = -ns;
      ny = -ny;
    }
    const n = new Vector3(ns, 0, -ny);
    const u0 = along / uScale;
    const u1 = (along + L) / uScale;
    const a = g.vert(c.W({ s: sa, y: ya, z: z0 }), n, u0, (z0 - zRef) / vScale);
    g.vert(c.W({ s: sb, y: yb, z: z0 }), n, u1, (z0 - zRef) / vScale);
    g.vert(c.W({ s: sb, y: yb, z: z1 }), n, u1, (z1 - zRef) / vScale);
    g.vert(c.W({ s: sa, y: ya, z: z1 }), n, u0, (z1 - zRef) / vScale);
    g.indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
    along += L;
  }
}

/** Faccia orizzontale a quota z, uv in piedi. */
function cap(g: Geo, c: CityCtx, p: P2[], z: number, n = UP) {
  const base = g.positions.length / 3;
  for (const [s, y] of p) g.vert(c.W({ s, y, z }), n, s, y);
  for (const i of triangulate(p)) g.indices.push(base + i);
}

// ------------------------------------------------------------------ costruzione

export interface CityBuild {
  /** etichette degli edifici con nome: testo e punto sopra il tetto */
  labels: { text: string; at: Vec }[];
  /** il deposito: angolo SE, direzione della facciata sud (verso ovest) e verso l'interno (nord), quota della base e altezza */
  tsbd: { corner: P2; along: P2; inward: P2; base: number; h: number; center: P2 } | null;
  /** il punto è dentro un edificio? (per alberi e pubblico) */
  inside: (s: number, y: number) => boolean;
  /** facciate per i dettagli da Blender: sagoma, quota della base dei piani (zRef), cima, piani, altezza di un piano */
  facades: { id: number; name: string | null; pts: P2[]; zRef: number; top: number; floors: number; fh: number }[];
}

export const GROUND = { s0: -560, s1: 820, y0: -600, y1: 520, step: 5 };

export function buildCity(c: CityCtx, mats: CityMaterials, opts: { tsbdId: number; muzzle: Vec }): CityBuild {
  const { scene } = c;
  const D = OSM_PLAZA;

  // Terreno: prati del parco, piazzali di sosta, il resto pavimentato.
  {
    const G = GROUND;
    const ns = Math.round((G.s1 - G.s0) / G.step);
    const ny = Math.round((G.y1 - G.y0) / G.step);
    const pos: number[] = [];
    const uv: number[] = [];
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= ns; i++) {
        const s = G.s0 + i * G.step;
        const y = G.y0 + j * G.step;
        const w = c.W({ s, y, z: c.z(s, y) - 0.05 });
        pos.push(w.x, w.y, w.z);
        uv.push(s, y);
      }
    const all: number[] = [];
    const parts: Record<"prato" | "piazzale" | "suolo", number[]> = { prato: [], piazzale: [], suolo: [] };
    const kind = (s: number, y: number) => (inPolygon(s, y, D.park) ? "prato" : D.parking.some((p) => inPolygon(s, y, p)) ? "piazzale" : "suolo");
    // Le celle a cavallo di un confine si dividono in quadretti di mezzo piede: bordi netti, senza scalette.
    const FINE = 10;
    const at = (s: number, y: number) => {
      const w = c.W({ s, y, z: c.z(s, y) - 0.05 });
      pos.push(w.x, w.y, w.z);
      uv.push(s, y);
      return pos.length / 3 - 1;
    };
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < ns; i++) {
        const a = j * (ns + 1) + i;
        const b = a + 1;
        const d = a + ns + 1;
        const e = d + 1;
        const s = G.s0 + i * G.step;
        const y = G.y0 + j * G.step;
        const probes = [0.02, 0.5, 0.98].flatMap((u) => [0.02, 0.5, 0.98].map((v) => kind(s + u * G.step, y + v * G.step)));
        if (probes.every((k) => k === probes[0])) {
          parts[probes[0]!].push(a, b, e, a, e, d);
          all.push(a, b, e, a, e, d);
          continue;
        }
        const h = G.step / FINE;
        const grid = Array.from({ length: (FINE + 1) ** 2 }, (_, k) => at(s + (k % (FINE + 1)) * h, y + Math.floor(k / (FINE + 1)) * h));
        for (let v = 0; v < FINE; v++)
          for (let u = 0; u < FINE; u++) {
            const q = v * (FINE + 1) + u;
            const [p0, p1, p2, p3] = [grid[q]!, grid[q + 1]!, grid[q + FINE + 2]!, grid[q + FINE + 1]!];
            parts[kind(s + (u + 0.5) * h, y + (v + 0.5) * h)].push(p0, p1, p2, p0, p2, p3);
            all.push(p0, p1, p2, p0, p2, p3);
          }
      }
    const nrm: number[] = [];
    VertexData.ComputeNormals(pos, all, nrm);
    if ((nrm[1] ?? 0) < 0) for (let i = 0; i < nrm.length; i++) nrm[i] = -nrm[i]!;
    const matOf = { prato: mats.surface("prato", "#c9e08f"), piazzale: mats.surface("sterrato"), suolo: mats.surface("marciapiede") };
    for (const k of ["prato", "piazzale", "suolo"] as const) {
      if (!parts[k].length) continue;
      const m = new Mesh("terreno", scene);
      const vd = new VertexData();
      vd.positions = pos;
      vd.normals = nrm;
      vd.uvs = uv;
      vd.indices = parts[k];
      vd.applyToMesh(m);
      m.material = matOf[k];
      // niente collisione: chi cammina segue la quota del suolo (plaza3d.ts, followGround)
      c.add(m, { shadow: false });
    }
  }

  // Strade intorno alla piazza (Elm nel tratto della piazza la disegna il banco).
  {
    const g = new Geo();
    const G = GROUND;
    const ok = (s: number, y: number) => s > G.s0 && s < G.s1 && y > G.y0 && y < G.y1;
    for (const r of D.roads) {
      const pts = r.pts;
      const half = r.w / 2;
      let prev: [number, number] | null = null;
      for (let i = 0; i < pts.length; i++) {
        const [s, y] = pts[i]!;
        const [s2, y2] = pts[Math.min(pts.length - 1, i + 1)]!;
        const [s1, y1] = pts[Math.max(0, i - 1)]!;
        const L = Math.hypot(s2 - s1, y2 - y1) || 1;
        const ns = -(y2 - y1) / L;
        const ny = (s2 - s1) / L;
        const A = { s: s + ns * half, y: y + ny * half };
        const B = { s: s - ns * half, y: y - ny * half };
        if (!ok(s, y)) {
          prev = null;
          continue;
        }
        const ia = g.vert(c.W({ ...A, z: c.z(A.s, A.y) + 0.05 }), UP, A.s, A.y);
        const ib = g.vert(c.W({ ...B, z: c.z(B.s, B.y) + 0.05 }), UP, B.s, B.y);
        if (prev) g.indices.push(prev[0], prev[1], ib, prev[0], ib, ia);
        prev = [ia, ib];
      }
    }
    const m = g.mesh("strada", scene);
    m.material = mats.surface("asfalto");
    c.add(m, { shadow: false });
  }

  // Edifici.
  const labels: CityBuild["labels"] = [];
  const facades: CityBuild["facades"] = [];
  let tsbd: CityBuild["tsbd"] = null;
  for (const b of D.buildings) {
    const zs = b.pts.map(([s, y]) => c.z(s, y));
    const zMin = Math.min(...zs);
    const zMax = Math.max(...zs);
    const top = zMax + b.h;
    const fh = (b.h - 3) / b.floors;
    facades.push({ id: b.id, name: b.name, pts: b.pts, zRef: zMax, top, floors: b.floors, fh });
    const g = new Geo();
    walls(g, c, b.pts, zMin - 2, top, zMax, BAY, fh);
    const wallMesh = g.mesh(`edificio ${b.name ?? b.id}`, scene);
    wallMesh.material = mats.facade(b.mat);
    c.add(wallMesh, { collide: true });
    // parapetto e tetto
    const r = new Geo();
    cap(r, c, b.pts, top - 1.2);
    const roof = r.mesh(`tetto ${b.name ?? b.id}`, scene);
    roof.material = mats.surface("tetto", "#b8b2a8");
    c.add(roof, { collide: true });
    const k = new Geo();
    walls(k, c, b.pts, top - 2.2, top + 0.6, 0, 1, 1);
    const cornice = k.mesh("cornicione", scene);
    cornice.material = mats.surface("cemento", "#e8e0cc");
    c.add(cornice);
    const [cs, cy] = centroid(b.pts);
    if (b.name) labels.push({ text: b.name === "Texas School Book Depository" ? "Deposito (TSBD)" : b.name, at: { s: cs, y: cy, z: top + 4 } });
    if (b.id === opts.tsbdId) {
      let best = 0;
      let bd = Infinity;
      b.pts.forEach(([s, y], i) => {
        const d = Math.hypot(s - opts.muzzle.s, y - opts.muzzle.y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      const P = b.pts[best]!;
      const unit = (q: P2): P2 => {
        const L = Math.hypot(q[0] - P[0], q[1] - P[1]) || 1;
        return [(q[0] - P[0]) / L, (q[1] - P[1]) / L];
      };
      const n1 = unit(b.pts[(best + 1) % b.pts.length]!);
      const n2 = unit(b.pts[(best + b.pts.length - 1) % b.pts.length]!);
      // facciata sud: quella che va verso ovest lungo Elm a est di Houston (direzione +s, +y nel banco)
      const west = (q: P2) => q[0] * 0.74 + q[1] * 0.67;
      const along = west(n1) > west(n2) ? n1 : n2;
      const inward = along === n1 ? n2 : n1;
      tsbd = { corner: P, along, inward, base: zMin, h: b.h, center: [cs, cy] };
    }
  }

  // Pergole: soletta su colonne.
  {
    const slab = new Geo();
    const cols: Mesh[] = [];
    for (const p of D.pergolas) {
      const zb = Math.min(...p.map(([s, y]) => c.z(s, y)));
      walls(slab, c, p, zb + 10.4, zb + 12, 0, 1, 1);
      cap(slab, c, p, zb + 12);
      cap(slab, c, p, zb + 10.4, new Vector3(0, -1, 0));
      // colonne lungo il perimetro, rientrate di 1,2 ft verso il baricentro
      const [cs, cy] = centroid(p);
      let acc = 0;
      for (let i = 0; i < p.length; i++) {
        const [sa, ya] = p[i]!;
        const [sb, yb] = p[(i + 1) % p.length]!;
        const L = Math.hypot(sb - sa, yb - ya);
        for (let t = (9 - acc) % 9; t < L; t += 9) {
          const s = sa + ((sb - sa) * t) / L;
          const y = ya + ((yb - ya) * t) / L;
          const d = Math.hypot(cs - s, cy - y) || 1;
          const q = { s: s + ((cs - s) / d) * 1.2, y: y + ((cy - y) / d) * 1.2 };
          if (!inPolygon(q.s, q.y, p)) continue;
          const col = MeshBuilder.CreateCylinder("colonna", { diameter: 1.3, height: 10.6, tessellation: 12 }, scene);
          col.position = c.W({ ...q, z: zb + 5.2 });
          cols.push(col);
        }
        acc = (acc + L) % 9;
      }
    }
    const mat = mats.surface("cemento", "#efe6d2");
    const sm = slab.mesh("pergola", scene);
    sm.material = mat;
    c.add(sm, { collide: true });
    if (cols.length) {
      const merged = Mesh.MergeMeshes(cols, true, true);
      if (merged) {
        merged.name = "colonne della pergola";
        merged.material = mat;
        c.add(merged, { collide: true });
      }
    }
  }

  // Vasche lungo Houston.
  for (const p of D.pools) {
    const zs = p.map(([s, y]) => c.z(s, y));
    const zTop = Math.max(...zs) + 0.3;
    const w = new Geo();
    cap(w, c, p, zTop);
    const water = w.mesh("vasca", scene);
    const wm = mats.plain("acqua", "#3e5866", 0.06);
    wm.alpha = 0.92;
    water.material = wm;
    c.add(water, { shadow: false });
    // bordo: solo pareti (una faccia superiore piena coprirebbe l'acqua)
    const k2 = new Geo();
    walls(k2, c, p, Math.min(...zs) - 0.5, zTop + 0.7, 0, 1, 1);
    const kerb2 = k2.mesh("bordo della vasca", scene);
    kerb2.material = mats.surface("cemento", "#e6ddc8");
    c.add(kerb2, { collide: true });
  }

  // Staccionata di legno (tracciato OSM).
  {
    const planks: Mesh[] = [];
    const f = D.fence;
    for (let i = 0; i + 1 < f.length; i++) {
      const [sa, ya] = f[i]!;
      const [sb, yb] = f[i + 1]!;
      const L = Math.hypot(sb - sa, yb - ya);
      const n = Math.max(1, Math.ceil(L / 8));
      const psi = Math.atan2(yb - ya, sb - sa);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const s = sa + (sb - sa) * t;
        const y = ya + (yb - ya) * t;
        const p = MeshBuilder.CreateBox("asse", { width: L / n + 0.05, depth: 0.2, height: 4.8 }, scene);
        p.position = c.W({ s, y, z: c.z(s, y) + 2.4 });
        p.rotation.y = psi;
        planks.push(p);
      }
    }
    const merged = Mesh.MergeMeshes(planks, true, true);
    if (merged) {
      merged.name = "staccionata";
      merged.material = mats.plain("legno della staccionata", "#8a7558", 0.95);
      c.add(merged, { collide: true });
    }
  }

  const inside = (s: number, y: number) => D.buildings.some((b) => inPolygon(s, y, b.pts)) || D.pergolas.some((p) => inPolygon(s, y, p)) || D.pools.some((p) => inPolygon(s, y, p));
  return { labels, tsbd, inside, facades };
}

/**
 * Triple Underpass dalla piazza OSM: le facce est e ovest passano per gli estremi dei tratti di Elm, Main e Commerce
 * sotto il ponte (layer −1). Impalcato, parapetti, setti fra le carreggiate e spalle oltre Elm e oltre Commerce.
 * La quota dell'impalcato è quella della scena precedente (18 ft sopra la strada al sottopasso del banco); il calcolo
 * usa ancora la sua scatola dell'impalcato (obstacles.ts).
 */
export function buildUnderpass(c: CityCtx, mats: CityMaterials, deckZ: number): { label: Vec } {
  const { scene } = c;
  const U = OSM_PLAZA.underpass;
  const E = [...U.east].sort((a, b) => b[1] - a[1]);
  const Wp = [...U.west].sort((a, b) => b[1] - a[1]);
  const dir = (a: P2, b: P2): P2 => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  };
  const at = (p: P2, d: P2, k: number): P2 => [p[0] + d[0] * k, p[1] + d[1] * k];
  const dE = dir(E[0]!, E[E.length - 1]!);
  const dW = dir(Wp[0]!, Wp[Wp.length - 1]!);
  const ext = 70;
  const e0 = at(E[0]!, dE, -ext);
  const e1 = at(E[E.length - 1]!, dE, ext);
  const w0 = at(Wp[0]!, dW, -ext);
  const w1 = at(Wp[Wp.length - 1]!, dW, ext);
  const mat = mats.surface("cemento", "#d6cfbf");
  const g = new Geo();
  const deck: P2[] = [e0, e1, w1, w0];
  walls(g, c, deck, deckZ, deckZ + 6, 0, 1, 1);
  cap(g, c, deck, deckZ + 6);
  cap(g, c, deck, deckZ, new Vector3(0, -1, 0));
  // parapetti lungo le due facce
  const strip = (a: P2, b: P2, toward: P2, w: number): P2[] => {
    const n = dir(a, toward);
    return [a, b, at(b, n, w), at(a, n, w)];
  };
  for (const st of [strip(e0, e1, w0, 1.2), strip(w0, w1, e0, 1.2)]) {
    walls(g, c, st, deckZ + 6, deckZ + 9.5, 0, 1, 1);
    cap(g, c, st, deckZ + 9.5);
  }
  // setti fra le carreggiate (fra Elm e Main, fra Main e Commerce) e spalle oltre le carreggiate esterne
  const ground = (pts: P2[]) => Math.min(...pts.map(([s, y]) => c.z(s, y))) - 1;
  for (let i = 0; i + 1 < E.length; i++) {
    const a = at(E[i]!, dE, (Math.hypot(E[i + 1]![0] - E[i]![0], E[i + 1]![1] - E[i]![1])) / 2);
    const b = at(Wp[i]!, dW, (Math.hypot(Wp[i + 1]![0] - Wp[i]![0], Wp[i + 1]![1] - Wp[i]![1])) / 2);
    const pier = [at(a, dE, -1.2), at(a, dE, 1.2), at(b, dW, 1.2), at(b, dW, -1.2)];
    walls(g, c, pier, ground(pier), deckZ, 0, 1, 1);
  }
  const north = [e0, at(E[0]!, dE, -24), at(Wp[0]!, dW, -24), w0];
  const south = [at(E[E.length - 1]!, dE, 20), e1, w1, at(Wp[Wp.length - 1]!, dW, 20)];
  for (const ab of [north, south]) {
    walls(g, c, ab, ground(ab), deckZ, 0, 1, 1);
  }
  const m = g.mesh("sottopasso", scene);
  m.material = mat;
  c.add(m, { collide: true });
  const [cs, cy] = centroid(deck);
  return { label: { s: cs, y: cy, z: deckZ + 12 } };
}

/** Linea mediana di Houston fra Main ed Elm (per il pubblico), dal tracciato OSM. */
export function houstonPolyline(): P2[] {
  const segs = OSM_PLAZA.roads.filter((r) => r.name === "North Houston Street" || r.name === "South Houston Street");
  const pts = segs.flatMap((r) => r.pts).filter(([s, y]) => y < -40 && y > -270 && s > -60 && s < 170);
  return pts.sort((a, b) => b[1] - a[1]);
}

export { OSM_PLAZA };
