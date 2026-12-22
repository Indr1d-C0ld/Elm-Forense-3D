/**
 * Oggetti di scena dettagliati, costruiti a mano in codice: auto del corteo, alberi,
 * cartelli, pubblico. Proporzioni da dati pubblici generici; nessun asset di terzi.
 */
import {
  Color3,
  Color4,
  DynamicTexture,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  StandardMaterial,
  Vector3,
  VertexData,
  type CascadedShadowGenerator,
  type Scene,
  type TransformNode,
} from "./babylon";

export interface PropCtx {
  scene: Scene;
  shadows: CascadedShadowGenerator;
  mat: (name: string, color: string, rough?: number, metal?: number) => PBRMaterial;
}

function cast(ctx: PropCtx, ...meshes: Mesh[]) {
  for (const m of meshes) {
    ctx.shadows.addShadowCaster(m);
    m.receiveShadows = true;
  }
}

/**
 * Estrude un profilo laterale (x avanti, y in alto) per una larghezza lungo z.
 * Il profilo deve essere stellato rispetto al baricentro: le facce laterali sono a ventaglio.
 */
export function extrudeProfile(name: string, pts: [number, number][], width: number, scene: Scene): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const h = width / 2;
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    return positions.length / 3 - 1;
  };
  for (const side of [1, -1]) {
    const c = push(cx, cy, side * h, 0, 0, side);
    const first = positions.length / 3;
    for (const [x, y] of pts) push(x, y, side * h, 0, 0, side);
    for (let i = 0; i < pts.length; i++) {
      const a = first + i;
      const b = first + ((i + 1) % pts.length);
      if (side > 0) indices.push(c, b, a);
      else indices.push(c, a, b);
    }
  }
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    let nx = y1 - y0;
    let ny = -(x1 - x0);
    const L = Math.hypot(nx, ny) || 1;
    nx /= L;
    ny /= L;
    // normale verso l'esterno rispetto al baricentro
    if ((x0 + x1) / 2 - cx) {
      const ox = (x0 + x1) / 2 - cx;
      const oy = (y0 + y1) / 2 - cy;
      if (ox * nx + oy * ny < 0) {
        nx = -nx;
        ny = -ny;
      }
    }
    const a = push(x0, y0, h, nx, ny, 0);
    const b = push(x1, y1, h, nx, ny, 0);
    const c = push(x1, y1, -h, nx, ny, 0);
    const d = push(x0, y0, -h, nx, ny, 0);
    // orientamento coerente con la normale
    const e1 = new Vector3(x1 - x0, y1 - y0, 0);
    const e2 = new Vector3(0, 0, -2 * h);
    const n = Vector3.Cross(e1, e2);
    if (n.x * nx + n.y * ny > 0) indices.push(a, b, c, a, c, d);
    else indices.push(a, c, b, a, d, c);
  }
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.applyToMesh(m);
  m.sideOrientation = Mesh.DOUBLESIDE;
  return m;
}

/** Auto scoperta degli anni '60, lunghezza L (ft). x avanti, z laterale. */
export function buildOpenCar(
  ctx: PropCtx,
  parent: TransformNode,
  opts: { color: string; length: number; wheelbase?: number; flags?: boolean; flagsOnly?: boolean; runningBoards?: boolean; seat: string },
) {
  const { scene } = ctx;
  if (opts.flagsOnly) {
    buildFlags(ctx, parent, opts.length / 2, 6.67, 3.45);
    return;
  }
  const L = opts.length;
  const W = 6.67;
  const wb = opts.wheelbase ?? L - 6.9;
  const paint = ctx.mat(`vernice ${opts.color}`, opts.color, 0.22, 0.6);
  paint.clearCoat.isEnabled = true;
  paint.clearCoat.intensity = 0.8;
  paint.clearCoat.roughness = 0.05;
  const chrome = ctx.mat("cromo", "#d8dade", 0.12, 1);
  const rubber = ctx.mat("gomma", "#151515", 0.95);
  const seat = ctx.mat(`sedili ${opts.seat}`, opts.seat, 0.75);
  const half = L / 2;

  // Scocca bassa: profilo laterale con muso e coda inclinati.
  const lower = extrudeProfile(
    "scocca",
    [
      [-half, 1.05],
      [-half + 0.25, 0.85],
      [half - 0.4, 0.85],
      [half, 1.2],
      [half + 0.05, 2.2],
      [half - 0.35, 2.85],
      [-half + 0.3, 2.95],
      [-half - 0.05, 2.4],
    ],
    W,
    scene,
  );
  lower.material = paint;
  lower.parent = parent;

  // Cofano e baule pieni fino alla linea di cintura; abitacolo aperto con fiancate.
  const belt = 3.45;
  const hoodLen = L * 0.33;
  const deckLen = L * 0.2;
  const hood = MeshBuilder.CreateBox("cofano", { width: hoodLen, depth: W - 0.1, height: belt - 2.85 }, scene);
  hood.position = new Vector3(half - hoodLen / 2 - 0.3, (belt + 2.85) / 2, 0);
  const deck = MeshBuilder.CreateBox("baule", { width: deckLen, depth: W - 0.1, height: belt - 2.95 }, scene);
  deck.position = new Vector3(-half + deckLen / 2 + 0.3, (belt + 2.95) / 2, 0);
  const cabin = L - hoodLen - deckLen - 0.6;
  const cabinMid = -half + 0.3 + deckLen + cabin / 2;
  const sides = [1, -1].map((s) => {
    const p = MeshBuilder.CreateBox("fiancata", { width: cabin, depth: 0.22, height: belt - 2.85 }, scene);
    p.position = new Vector3(cabinMid, (belt + 2.85) / 2, (s * (W - 0.22)) / 2);
    return p;
  });
  for (const m of [hood, deck, ...sides]) {
    m.material = paint;
    m.parent = parent;
  }
  // Pavimento e sedili.
  const floor = MeshBuilder.CreateBox("pianale", { width: cabin, depth: W - 0.5, height: 0.2 }, scene);
  floor.position = new Vector3(cabinMid, 1.6, 0);
  floor.material = seat;
  floor.parent = parent;
  const rows = [-half + 0.3 + deckLen + 1.3, -half + 0.3 + deckLen + cabin - 1.6];
  for (const x of rows) {
    const cushion = MeshBuilder.CreateBox("seduta", { width: 2.0, depth: W - 0.6, height: 0.6 }, scene);
    cushion.position = new Vector3(x, 2.05, 0);
    const back = MeshBuilder.CreateBox("schienale", { width: 0.45, depth: W - 0.6, height: 1.7 }, scene);
    back.position = new Vector3(x - 1.1, 2.75, 0);
    for (const m of [cushion, back]) {
      m.material = seat;
      m.parent = parent;
    }
  }
  // Parabrezza, cornice cromata e specchietto: costruiti dalla scena con la geometria del calcolo (CAR_LAYOUT).
  // Paraurti, cornice, fari.
  for (const sx of [half + 0.15, -half - 0.12]) {
    const b = MeshBuilder.CreateBox("paraurti", { width: 0.35, depth: W + 0.1, height: 0.45 }, scene);
    b.position = new Vector3(sx, 1.25, 0);
    b.material = chrome;
    b.parent = parent;
  }
  const trim = MeshBuilder.CreateBox("modanatura", { width: L - 0.4, depth: W + 0.04, height: 0.07 }, scene);
  trim.position = new Vector3(0, belt - 0.02, 0);
  trim.material = chrome;
  trim.parent = parent;
  const lamp = new StandardMaterial("faro", scene);
  lamp.emissiveColor = new Color3(0.95, 0.93, 0.85);
  for (const z of [2.3, 1.6, -1.6, -2.3]) {
    const f = MeshBuilder.CreateCylinder("faro", { diameter: 0.5, height: 0.1, tessellation: 16 }, scene);
    f.rotation.z = Math.PI / 2;
    f.position = new Vector3(half + 0.08, 2.0, z);
    f.material = lamp;
    f.parent = parent;
  }
  const grille = MeshBuilder.CreateBox("calandra", { width: 0.1, depth: W - 2.2, height: 0.55 }, scene);
  grille.position = new Vector3(half + 0.06, 1.8, 0);
  grille.material = chrome;
  grille.parent = parent;
  // Ruote: pneumatico e coppa cromata.
  for (const [x, z] of [
    [wb / 2, W / 2 - 0.25],
    [wb / 2, -W / 2 + 0.25],
    [-wb / 2, W / 2 - 0.25],
    [-wb / 2, -W / 2 + 0.25],
  ] as const) {
    const t = MeshBuilder.CreateTorus("pneumatico", { diameter: 2.0, thickness: 0.62, tessellation: 24 }, scene);
    t.rotation.x = Math.PI / 2;
    t.position = new Vector3(x, 1.2, z);
    t.material = rubber;
    t.parent = parent;
    const cap = MeshBuilder.CreateCylinder("coppa", { diameter: 1.35, height: 0.5, tessellation: 20 }, scene);
    cap.rotation.x = Math.PI / 2;
    cap.position = new Vector3(x, 1.2, z);
    cap.material = chrome;
    cap.parent = parent;
    cast(ctx, t);
  }
  if (opts.flags) buildFlags(ctx, parent, half, W, belt);
  if (opts.runningBoards) {
    for (const z of [W / 2 + 0.45, -W / 2 - 0.45]) {
      const rb = MeshBuilder.CreateBox("pedana", { width: cabin + 1, depth: 0.9, height: 0.15 }, scene);
      rb.position = new Vector3(cabinMid, 1.3, z);
      rb.material = rubber;
      rb.parent = parent;
    }
  }
  cast(ctx, lower, hood, deck, ...sides);
}

/** Bandierine sui parafanghi anteriori. */
function buildFlags(ctx: PropCtx, parent: TransformNode, half: number, W: number, belt: number) {
  const { scene } = ctx;
  const pole = ctx.mat("asta", "#c9c9c9", 0.3, 1);
  const flagMats = [ctx.mat("bandiera1", "#a3322f", 0.9), ctx.mat("bandiera2", "#2f3d73", 0.9)];
  [W / 2 - 0.4, -W / 2 + 0.4].forEach((z, i) => {
    const p = MeshBuilder.CreateCylinder("asta", { diameter: 0.06, height: 1.6 }, scene);
    p.position = new Vector3(half - 1.0, belt + 0.8, z);
    p.material = pole;
    p.parent = parent;
    const f = MeshBuilder.CreatePlane("bandiera", { width: 1.0, height: 0.65, sideOrientation: Mesh.DOUBLESIDE }, scene);
    f.position = new Vector3(half - 1.55, belt + 1.3, z);
    f.material = flagMats[i]!;
    f.parent = parent;
  });
}

/** Motocicletta della scorta con agente seduto (schema). */
export function buildMotorcycle(ctx: PropCtx, parent: TransformNode, uniform: PBRMaterial, skin: PBRMaterial) {
  const { scene } = ctx;
  const metal = ctx.mat("moto metallo", "#1e1f22", 0.3, 0.8);
  const white = ctx.mat("moto carenatura", "#e8e6e0", 0.35, 0.1);
  const rubber = ctx.mat("gomma", "#151515", 0.95);
  for (const x of [2.6, -2.6]) {
    const w = MeshBuilder.CreateTorus("ruota moto", { diameter: 2.0, thickness: 0.4, tessellation: 20 }, scene);
    w.rotation.x = Math.PI / 2;
    w.position = new Vector3(x, 1.05, 0);
    w.material = rubber;
    w.parent = parent;
    cast(ctx, w);
  }
  const frame = MeshBuilder.CreateBox("telaio", { width: 4.6, depth: 0.7, height: 0.9 }, scene);
  frame.position = new Vector3(0, 1.8, 0);
  frame.material = metal;
  const tank = MeshBuilder.CreateCapsule("serbatoio", { radius: 0.5, height: 2.2, orientation: new Vector3(1, 0, 0) }, scene);
  tank.position = new Vector3(0.6, 2.5, 0);
  tank.material = white;
  const shield = MeshBuilder.CreateBox("parabrezza moto", { width: 0.1, depth: 1.8, height: 1.5 }, scene);
  shield.position = new Vector3(2.1, 3.4, 0);
  shield.rotation.z = 0.25;
  shield.material = white;
  for (const m of [frame, tank, shield]) {
    m.parent = parent;
    cast(ctx, m);
  }
  const body = MeshBuilder.CreateCapsule("agente", { radius: 0.62, height: 2.5 }, scene);
  body.position = new Vector3(-0.4, 3.9, 0);
  body.material = uniform;
  const head = MeshBuilder.CreateSphere("agente capo", { diameter: 0.75 }, scene);
  head.position = new Vector3(-0.3, 5.45, 0);
  head.material = skin;
  const helmet = MeshBuilder.CreateSphere("casco", { diameter: 0.85, slice: 0.55 }, scene);
  helmet.position = new Vector3(-0.3, 5.5, 0);
  helmet.material = white;
  for (const m of [body, head, helmet]) {
    m.parent = parent;
    cast(ctx, m);
  }
}

/** Figura umana generica (pubblico, agenti in piedi). */
export function figureMesh(ctx: PropCtx, name: string): Mesh {
  const { scene } = ctx;
  const legs = MeshBuilder.CreateCapsule(`${name} gambe`, { radius: 0.38, height: 3.1 }, scene);
  legs.position.y = 1.55;
  const torso = MeshBuilder.CreateCapsule(`${name} busto`, { radius: 0.62, height: 2.4 }, scene);
  torso.position.y = 3.9;
  const head = MeshBuilder.CreateSphere(`${name} capo`, { diameter: 0.72, segments: 10 }, scene);
  head.position.y = 5.45;
  const m = Mesh.MergeMeshes([legs, torso, head], true, true)!;
  m.name = name;
  return m;
}

/** Pubblico lungo i marciapiedi: istanze sottili con colori variati. */
export function buildCrowd(ctx: PropCtx, parent: TransformNode, spots: Vector3[], seed = 7) {
  if (!spots.length) return;
  const base = figureMesh(ctx, "pubblico");
  const mat = ctx.mat("abiti pubblico", "#ffffff", 0.85);
  base.material = mat;
  base.parent = parent;
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const palette = ["#3b3f48", "#6b5a45", "#8a8f96", "#2e3b52", "#7a3b33", "#c7b89a", "#4c5a3a", "#9a7a5a", "#d9d3c7"];
  const matrices = new Float32Array(spots.length * 16);
  const colors = new Float32Array(spots.length * 4);
  spots.forEach((p, i) => {
    const sc = 0.92 + r() * 0.14;
    const m = Matrix.Compose(new Vector3(sc, sc, sc), Quaternion.RotationAxis(Vector3.Up(), r() * Math.PI * 2), p);
    m.copyToArray(matrices, i * 16);
    const c = Color3.FromHexString(palette[Math.floor(r() * palette.length)]!).toLinearSpace();
    colors.set([c.r, c.g, c.b, 1], i * 4);
  });
  base.thinInstanceSetBuffer("matrix", matrices, 16);
  base.thinInstanceSetBuffer("color", colors, 4);
  ctx.shadows.addShadowCaster(base);
  base.receiveShadows = true;
  return base;
}

/** Albero a chioma larga (contesto): tronco, rami e ammassi di fogliame. */
export function buildTree(ctx: PropCtx, parent: TransformNode, at: Vector3, height: number, seed: number) {
  const { scene } = ctx;
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const bark = ctx.mat("corteccia", "#4a3b2c", 1);
  const leafA = ctx.mat("fogliame A", "#3d5527", 1);
  const leafB = ctx.mat("fogliame B", "#4b6330", 1);
  const trunk = MeshBuilder.CreateCylinder("tronco", { diameterTop: height * 0.05, diameterBottom: height * 0.09, height: height * 0.5, tessellation: 10 }, scene);
  trunk.position = at.add(new Vector3(0, height * 0.25, 0));
  trunk.material = bark;
  trunk.parent = parent;
  cast(ctx, trunk);
  const crownC = at.add(new Vector3(0, height * 0.62, 0));
  const R = height * 0.42;
  for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2;
    const br = MeshBuilder.CreateCylinder("ramo", { diameterTop: height * 0.015, diameterBottom: height * 0.04, height: R * 0.9, tessellation: 6 }, scene);
    br.position = at.add(new Vector3(Math.cos(a) * R * 0.3, height * 0.55, Math.sin(a) * R * 0.3));
    br.rotation = new Vector3(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
    br.material = bark;
    br.parent = parent;
  }
  for (let i = 0; i < 14; i++) {
    const u = r() * 2 - 1;
    const th = r() * Math.PI * 2;
    const q = Math.sqrt(1 - u * u);
    const rr = R * (0.35 + 0.45 * r());
    const blob = MeshBuilder.CreateIcoSphere("chioma", { radius: R * (0.38 + 0.2 * r()), subdivisions: 2, flat: true }, scene);
    blob.position = crownC.add(new Vector3(rr * q * Math.cos(th), rr * u * 0.45, rr * q * Math.sin(th)));
    blob.scaling.y = 0.75;
    blob.material = r() > 0.5 ? leafA : leafB;
    blob.parent = parent;
    cast(ctx, blob);
  }
}

/** Cartello stradale su due montanti, pannello verde con bordo bianco. */
export function buildRoadSign(ctx: PropCtx, parent: TransformNode, center: Vector3, width: number, height: number, bottom: number, yaw: number, lines: string[]) {
  const { scene } = ctx;
  const post = ctx.mat("montante", "#7d7f82", 0.5, 0.7);
  const panel = MeshBuilder.CreatePlane("cartello", { width, height, sideOrientation: Mesh.FRONTSIDE }, scene);
  // Retro del pannello: lamiera grigia, così il testo non appare specchiato da dietro.
  const back = MeshBuilder.CreatePlane("retro cartello", { width, height, sideOrientation: Mesh.FRONTSIDE }, scene);
  back.position = center.add(new Vector3(0, bottom + height / 2, 0));
  back.rotation.y = yaw + Math.PI;
  back.material = ctx.mat("retro cartello", "#8c9094", 0.6, 0.4);
  back.parent = parent;
  panel.position = center.add(new Vector3(0, bottom + height / 2, 0));
  panel.rotation.y = yaw;
  const pm = new StandardMaterial("cartello", scene);
  const tw = 512;
  const th = Math.max(64, Math.round((tw * height) / width));
  const dt = new DynamicTexture("cartello testo", { width: tw, height: th }, scene, true);
  const g = dt.getContext() as unknown as CanvasRenderingContext2D;
  g.fillStyle = "#1d5e36";
  g.fillRect(0, 0, tw, th);
  g.strokeStyle = "#f2f2ec";
  g.lineWidth = 8;
  g.strokeRect(10, 10, tw - 20, th - 20);
  g.fillStyle = "#f2f2ec";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let fs = Math.floor((th - 40) / (lines.length + 0.6));
  g.font = `bold ${fs}px sans-serif`;
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > tw - 60) {
    fs = Math.floor((fs * (tw - 60)) / widest);
    g.font = `bold ${fs}px sans-serif`;
  }
  lines.forEach((l, i) => g.fillText(l, tw / 2, th / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
  dt.update();
  pm.diffuseTexture = dt;
  pm.specularColor = new Color3(0.08, 0.08, 0.08);
  pm.emissiveTexture = dt;
  pm.emissiveColor = new Color3(0.45, 0.45, 0.45);
  panel.material = pm;
  panel.parent = parent;
  ctx.shadows.addShadowCaster(panel);
  panel.metadata = { lines };
  for (const dx of [-width * 0.35, width * 0.35]) {
    const p = MeshBuilder.CreateCylinder("montante", { diameter: 0.3, height: bottom + height }, scene);
    // Appena dietro il pannello, così non passa davanti al testo.
    const off = new Vector3(Math.cos(yaw) * dx + Math.sin(yaw) * 0.18, 0, -Math.sin(yaw) * dx + Math.cos(yaw) * 0.18);
    p.position = center.add(off).add(new Vector3(0, (bottom + height) / 2, 0));
    p.material = post;
    p.parent = parent;
    cast(ctx, p);
  }
  return panel;
}

export const SKY_FALLBACK = new Color4(0.72, 0.8, 0.9, 1);
