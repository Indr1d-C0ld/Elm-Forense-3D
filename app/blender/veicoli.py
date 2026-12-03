"""
Auto di scorta, moto della polizia e alberi per Elm Forense 3D, costruiti da zero in Blender.

Uso (headless):  blender -b -P app/blender/veicoli.py -- app/public/models/veicoli

- «scorta»: decappottabile del 1956 dei Servizi Segreti con pedane laterali per gli agenti in piedi (proporzioni
  generiche: ~20 ft, passo ~12,4 ft, pinne posteriori, paraurti a proiettile). Origine al centro, z dal piano stradale,
  x avanti, y a sinistra. Nessun rilievo del veicolo reale.
- «moto»: motocicletta della polizia con agente in sella e casco bianco (proporzioni generiche), ruote a ±2,6 ft.
- «albero A», «albero B»: alberi a chioma larga alti 30 ft, base del tronco nell'origine; la scena li scala.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from esporta import export_scene  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "veicoli"

MATS = {
    "vernice nera": {"color": (0.012, 0.013, 0.016), "rough": 0.22, "metal": 0.5, "clearcoat": 1.0},
    "cromo": {"color": (0.86, 0.87, 0.9), "rough": 0.12, "metal": 1.0},
    "gomma": {"color": (0.02, 0.02, 0.02), "rough": 0.9, "metal": 0.0},
    "interni": {"color": (0.08, 0.07, 0.07), "rough": 0.7, "metal": 0.0},
    "vetro": {"color": (0.55, 0.62, 0.66), "rough": 0.05, "metal": 0.0},
    "faro": {"color": (0.95, 0.94, 0.88), "rough": 0.1, "metal": 0.0, "emissive": (0.9, 0.88, 0.8)},
    "fanale": {"color": (0.6, 0.04, 0.03), "rough": 0.2, "metal": 0.0, "emissive": (0.25, 0.01, 0.0)},
    "bianco moto": {"color": (0.86, 0.85, 0.82), "rough": 0.3, "metal": 0.1, "clearcoat": 0.6},
    "metallo scuro": {"color": (0.06, 0.06, 0.065), "rough": 0.35, "metal": 0.8},
    "divisa": {"color": (0.08, 0.1, 0.16), "rough": 0.85, "metal": 0.0},
    "pelle": {"color": (0.72, 0.52, 0.4), "rough": 0.6, "metal": 0.0},
    "corteccia": {"color": (0.17, 0.13, 0.1), "rough": 0.95, "metal": 0.0},
    "foglie A": {"color": (0.13, 0.2, 0.08), "rough": 0.9, "metal": 0.0},
    "foglie B": {"color": (0.17, 0.24, 0.09), "rough": 0.9, "metal": 0.0},
    "foglie C": {"color": (0.24, 0.24, 0.1), "rough": 0.9, "metal": 0.0},
}

bpy.ops.wm.read_factory_settings(use_empty=True)
coll = bpy.context.scene.collection
random.seed(1963)


def mat(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def link(o):
    coll.objects.link(o)
    return o


def mesh_obj(name, bm, asset, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new(name, me))
    o["asset"] = asset
    o.data.materials.append(mat(material))
    return o


def select(o):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.view_layer.objects:
        x.select_set(x == o)


def smooth(o, angle=40):
    select(o)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return o


def apply_mods(o):
    select(o)
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def boolean(target, cutter):
    mod = target.modifiers.new("taglio", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.object = cutter
    mod.solver = "EXACT"
    mod.material_mode = "TRANSFER"
    select(target)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def box(name, asset, x0, x1, y0, y1, z0, z1, material, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((x0 + (v.co.x + 0.5) * (x1 - x0), y0 + (v.co.y + 0.5) * (y1 - y0), z0 + (v.co.z + 0.5) * (z1 - z0)))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=3, affect="EDGES", profile=0.5)
    return mesh_obj(name, bm, asset, material)


def cylinder(name, asset, center, r1, r2, depth, axis, material, segs=32):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth)
    rot = {"x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0), "z": (0, 0, 0)}[axis]
    bmesh.ops.transform(bm, matrix=Euler(rot).to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return mesh_obj(name, bm, asset, material)


def ellipsoid(name, asset, center, radii, material, segs=24, rings=14):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co = Vector((center[0] + v.co.x * radii[0], center[1] + v.co.y * radii[1], center[2] + v.co.z * radii[2]))
    return smooth(mesh_obj(name, bm, asset, material), 60)


def tube(name, asset, pts, r, material):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = r
    curve.bevel_resolution = 3
    curve.use_fill_caps = True
    sp = curve.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (q[0], q[1], q[2], 1)
    o = link(bpy.data.objects.new(name, curve))
    select(o)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.view_layer.objects.active
    o["asset"] = asset
    o.data.materials.clear()
    o.data.materials.append(mat(material))
    return o


def skin(name, asset, nodes, edges, material, subsurf=2):
    me = bpy.data.meshes.new(name)
    me.from_pydata([n[:3] for n in nodes], edges, [])
    o = link(bpy.data.objects.new(name, me))
    o["asset"] = asset
    o.modifiers.new("pelle", "SKIN")
    for i, n in enumerate(nodes):
        o.data.skin_vertices[0].data[i].radius = (n[3], n[4])
    o.data.skin_vertices[0].data[0].use_root = True
    if subsurf:
        o.modifiers.new("liscio", "SUBSURF").levels = subsurf
    apply_mods(o)
    o.data.materials.append(mat(material))
    return smooth(o, 60)


def wheel(asset, x, y, r, width, hub_mat="cromo"):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=40, radius1=r, radius2=r, depth=width)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z) > width * 0.4 and abs(e.verts[1].co.z) > width * 0.4], offset=width * 0.2, segments=4, affect="EDGES")
    bmesh.ops.transform(bm, matrix=Euler((math.pi / 2, 0, 0)).to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector((x, y, r)), verts=bm.verts)
    smooth(mesh_obj("pneumatico", bm, asset, "gomma"), 50)
    side = 1 if y >= 0 else -1
    cylinder("coppa", asset, (x, y + side * width * 0.5, r), r * 0.55, r * 0.5, 0.05, "y", hub_mat, segs=32)


# ------------------------------------------------------------------ auto di scorta

def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def escort():
    A = "scorta"
    HALF, HW = 10.0, 3.25

    def top(x):
        z = 3.35 + 0.08 * smoothstep(8.5, 3.6, x)
        z -= 0.6 * smoothstep(9.3, 10.0, x)
        z -= 0.35 * smoothstep(-9.2, -10.0, x)
        return z

    def bottom(x):
        return 1.0 + 0.3 * smoothstep(9.0, 10.0, x) + 0.35 * smoothstep(-8.6, -10.0, x)

    def hw(x):
        return HW - 0.3 * smoothstep(9.4, 10.02, x) ** 1.5 - 0.25 * smoothstep(-9.5, -10.02, x) ** 1.5

    def fin(x, y):
        # pinne posteriori: rialzo dei parafanghi verso la coda
        return 0.35 * smoothstep(-5.5, -9.6, x) * smoothstep(HW - 0.9, HW - 0.2, abs(y))

    xs = [-10.02 + (0.5 - 0.5 * math.cos(math.pi * i / 80)) * 20.04 for i in range(81)]
    bm = bmesh.new()
    rings = []
    for x in xs:
        w, zt, zb = hw(x), top(x), bottom(x)
        k = zt - zb
        half = [(0.0, zb), (w - 0.3, zb), (w - 0.05, zb + 0.15), (w, zb + 0.45 * k), (w + 0.02, zb + 0.7 * k), (w - 0.04, zt - 0.08), (w - 0.18, zt), (w - 0.55, zt + 0.02), (0.0, zt + 0.05)]
        half = [(y, z + (fin(x, y) if z > zb + 0.6 * k else 0)) for y, z in half]
        ring = [(x, y, z) for y, z in half] + [(x, -y, z) for y, z in reversed(half[1:-1])]
        rings.append([bm.verts.new(p) for p in ring])
    m = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for j in range(m):
            bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = mesh_obj("scocca", bm, A, "vernice nera")
    boolean(body, box("vasca", A, -5.2, 3.4, -3.0, 3.0, 1.55, 6.0, "interni", bevel=0.3))
    for sx in (6.2, -6.2):
        boolean(body, cylinder("passaruota", A, (sx, 0, 1.25), 1.5, 1.5, 8.0, "y", "gomma", segs=48))
    smooth(body, 35)
    # parabrezza con cornice cromata
    for s in (1, -1):
        tube("montante", A, [(3.45, s * 2.95, 3.4), (3.0, s * 2.85, 4.6)], 0.05, "cromo")
    tube("cornice del parabrezza", A, [(3.0, -2.85, 4.6), (3.0, 2.85, 4.6)], 0.05, "cromo")
    wbm = bmesh.new()
    v = [wbm.verts.new(p) for p in ((3.45, -2.9, 3.42), (3.45, 2.9, 3.42), (3.02, 2.82, 4.58), (3.02, -2.82, 4.58))]
    wbm.faces.new(v)
    mesh_obj("parabrezza", wbm, A, "vetro")
    # sedili
    for xb, xc0, xc1 in ((0.2, 0.55, 2.5), (-4.6, -4.25, -2.3)):
        box("seduta", A, xc0, xc1, -2.9, 2.9, 1.55, 2.35, "interni", bevel=0.12)
        box("schienale", A, xb - 0.15, xb + 0.35, -2.9, 2.9, 1.55, 3.6, "interni", bevel=0.12)
    # paraurti con «proiettili», calandra, fari, fanali
    tube("paraurti", A, [(9.7, -3.2, 1.35), (10.2, -2.6, 1.35), (10.3, 0, 1.35), (10.2, 2.6, 1.35), (9.7, 3.2, 1.35)], 0.22, "cromo")
    for y in (1.4, -1.4):
        ellipsoid("proiettile del paraurti", A, (10.45, y, 1.75), (0.3, 0.2, 0.2), "cromo")
    box("calandra", A, 9.95, 10.08, -2.2, 2.2, 1.7, 2.4, "metallo scuro")
    for i in range(5):
        tube("barra della calandra", A, [(10.1, -2.15, 1.78 + i * 0.14), (10.1, 2.15, 1.78 + i * 0.14)], 0.02, "cromo")
    for y in (2.55, -2.55):
        cylinder("ghiera del faro", A, (9.92, y, 2.55), 0.3, 0.3, 0.15, "x", "cromo")
        cylinder("faro", A, (10.0, y, 2.55), 0.24, 0.24, 0.04, "x", "faro")
        box("fanale", A, -10.06, -9.98, y - 0.15, y + 0.15, 2.6, 3.4, "fanale", bevel=0.03)
    tube("paraurti posteriore", A, [(-9.7, -3.2, 1.4), (-10.2, -2.6, 1.4), (-10.3, 0, 1.4), (-10.2, 2.6, 1.4), (-9.7, 3.2, 1.4)], 0.2, "cromo")
    # pedane per gli agenti in piedi e maniglie
    for s in (1, -1):
        box("pedana", A, -5.4, 3.3, s * 3.3 - 0.45, s * 3.3 + 0.45, 1.25, 1.4, "gomma", bevel=0.04)
        tube("bordo della pedana", A, [(-5.4, s * 3.76, 1.33), (3.3, s * 3.76, 1.33)], 0.03, "cromo")
        tube("maniglia", A, [(-3.5, s * 3.05, 3.45), (-3.5, s * 3.05, 4.4), (1.5, s * 3.05, 4.4), (1.5, s * 3.05, 3.45)], 0.04, "cromo")
        tube("modanatura", A, [(-9.8, s * (HW + 0.025), 2.35), (9.6, s * (HW + 0.025), 2.35)], 0.025, "cromo")
    for sx in (6.2, -6.2):
        for s in (1, -1):
            wheel(A, sx, s * 2.62, 1.25, 0.65)


# ------------------------------------------------------------------ moto della polizia

def motorcycle():
    A = "moto"
    for x in (2.6, -2.6):
        wheel(A, x, 0, 1.05, 0.38, hub_mat="metallo scuro")
        # parafango bianco sopra la ruota
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=False, segments=32, radius1=1.22, radius2=1.22, depth=0.42)
        bmesh.ops.transform(bm, matrix=Euler((math.pi / 2, 0, 0)).to_matrix().to_4x4(), verts=bm.verts)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 0.15], context="VERTS")
        bmesh.ops.translate(bm, vec=Vector((x, 0, 1.05)), verts=bm.verts)
        f = mesh_obj("parafango", bm, A, "bianco moto")
        f.modifiers.new("spessore", "SOLIDIFY").thickness = 0.04
        apply_mods(f)
        smooth(f, 50)
    # telaio, forcella, motore, serbatoio, sella, borse, parabrezza, faro, manubrio
    tube("telaio", A, [(-2.6, 0, 1.05), (-1.2, 0, 1.0), (0.9, 0, 1.0), (1.7, 0, 2.7), (0.2, 0, 2.6), (-1.8, 0, 2.3), (-2.6, 0, 1.05)], 0.08, "metallo scuro")
    for s in (1, -1):
        tube("forcella", A, [(2.6, s * 0.22, 1.05), (1.85, s * 0.22, 2.95)], 0.07, "cromo")
    box("motore", A, -0.6, 0.9, -0.55, 0.55, 0.85, 1.85, "metallo scuro", bevel=0.12)
    for s in (1, -1):
        cylinder("cilindro", A, (0.15 + s * 0.35, 0, 2.05), 0.28, 0.24, 0.55, "z", "cromo", segs=20)
    tube("scarico", A, [(0.3, -0.5, 1.0), (-1.5, -0.62, 1.0), (-3.0, -0.62, 1.15)], 0.08, "cromo")
    ellipsoid("serbatoio", A, (0.85, 0, 2.6), (0.95, 0.5, 0.38), "bianco moto")
    ellipsoid("sella", A, (-0.55, 0, 2.55), (0.75, 0.45, 0.14), "interni")
    for s in (1, -1):
        box("borsa", A, -2.7, -1.6, s * 0.9 - 0.32, s * 0.9 + 0.32, 1.55, 2.45, "bianco moto", bevel=0.12)
        box("paracolpi", A, 1.0, 1.15, s * 0.75 - 0.06, s * 0.75 + 0.06, 1.0, 2.0, "cromo", bevel=0.03)
    wbm = bmesh.new()
    v = [wbm.verts.new(p) for p in ((2.15, -0.85, 3.05), (2.15, 0.85, 3.05), (1.85, 0.75, 4.4), (1.85, -0.75, 4.4))]
    wbm.faces.new(v)
    mesh_obj("parabrezza", wbm, A, "vetro")
    cylinder("faro", A, (2.35, 0, 2.95), 0.3, 0.3, 0.2, "x", "faro")
    tube("manubrio", A, [(1.6, -1.1, 3.35), (1.85, -0.5, 3.15), (1.85, 0.5, 3.15), (1.6, 1.1, 3.35)], 0.04, "cromo")
    # agente in sella: busto, braccia al manubrio, gambe, capo e casco bianco
    nodes = [(-0.55, 0, 2.75, 0.42, 0.5), (-0.45, 0, 3.55, 0.45, 0.55), (-0.35, 0, 4.25, 0.45, 0.6), (-0.3, 0.6, 4.45, 0.17, 0.17), (-0.3, -0.6, 4.45, 0.17, 0.17), (0.6, 0.85, 3.85, 0.14, 0.14), (0.6, -0.85, 3.85, 0.14, 0.14), (1.55, 1.05, 3.4, 0.11, 0.11), (1.55, -1.05, 3.4, 0.11, 0.11), (-0.3, 0, 4.65, 0.17, 0.17)]
    edges = [(0, 1), (1, 2), (2, 3), (2, 4), (3, 5), (4, 6), (5, 7), (6, 8), (2, 9)]
    skin("agente", A, nodes, edges, "divisa")
    legs = [(-0.5, 0.35, 2.7, 0.27, 0.27), (0.7, 0.55, 2.55, 0.22, 0.22), (1.0, 0.65, 1.3, 0.17, 0.17), (-0.5, -0.35, 2.7, 0.27, 0.27), (0.7, -0.55, 2.55, 0.22, 0.22), (1.0, -0.65, 1.3, 0.17, 0.17)]
    skin("gambe", A, legs, [(0, 1), (1, 2), (3, 4), (4, 5)], "divisa")
    for s in (1, -1):
        box("stivale", A, 0.85, 1.45, s * 0.65 - 0.13, s * 0.65 + 0.13, 1.0, 1.3, "metallo scuro", bevel=0.06)
    ellipsoid("capo", A, (-0.25, 0, 5.0), (0.28, 0.25, 0.32), "pelle")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=0.36)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.02], context="VERTS")
    bmesh.ops.translate(bm, vec=Vector((-0.28, 0, 5.08)), verts=bm.verts)
    h = mesh_obj("casco", bm, A, "bianco moto")
    h.modifiers.new("spessore", "SOLIDIFY").thickness = 0.03
    apply_mods(h)
    smooth(h, 60)
    cylinder("visiera", A, (0.03, 0, 5.08), 0.2, 0.2, 0.03, "z", "metallo scuro", segs=16)


# ------------------------------------------------------------------ alberi

def tree(asset, seed, spread):
    rnd = random.Random(seed)
    H = 30.0
    nodes = [(0, 0, 0, 1.3, 1.3), (0, 0, H * 0.35, 0.95, 0.95)]
    edges = [(0, 1)]
    tips = []
    for i in range(6):
        a = i / 6 * 2 * math.pi + rnd.random() * 0.6
        r1 = spread * (0.35 + 0.2 * rnd.random())
        z1 = H * (0.5 + 0.1 * rnd.random())
        mid = (math.cos(a) * r1 * 0.5, math.sin(a) * r1 * 0.5, H * 0.43)
        end = (math.cos(a) * r1, math.sin(a) * r1, z1)
        nodes.append((*mid, 0.55, 0.55))
        edges.append((1, len(nodes) - 1))
        nodes.append((*end, 0.28, 0.28))
        edges.append((len(nodes) - 2, len(nodes) - 1))
        tips.append(end)
    skin(f"{asset}:tronco", asset, nodes, edges, "corteccia", subsurf=1)
    # chioma: grappoli di foglie a superficie mossa attorno alle punte dei rami e sopra
    centers = []
    for e in tips:
        for _ in range(4):
            centers.append((e[0] + rnd.uniform(-4, 4), e[1] + rnd.uniform(-4, 4), e[2] + rnd.uniform(0, 5)))
    for _ in range(10):
        a = rnd.random() * 2 * math.pi
        r = spread * 0.3 * rnd.random()
        centers.append((math.cos(a) * r, math.sin(a) * r, H * 0.72 + rnd.uniform(-2, 3)))
    for i, c in enumerate(centers):
        bm = bmesh.new()
        rad = rnd.uniform(3.2, 5.2)
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rad)
        for v in bm.verts:
            n = noise.noise(Vector((v.co.x + c[0], v.co.y + c[1], v.co.z + c[2])) * 0.45)
            v.co *= 1 + 0.28 * n + rnd.uniform(-0.06, 0.06)
            v.co.z *= 0.78
            v.co += Vector(c)
        mesh_obj(f"{asset}:chioma", bm, asset, rnd.choice(["foglie A", "foglie B", "foglie A", "foglie C"]))


escort()
motorcycle()
tree("albero A", 7, 15.0)
tree("albero B", 23, 12.0)

export_scene(OUT, MATS, {"source": "app/blender/veicoli.py", "frame": "x avanti, y su, z sinistra; origini nel commento dello script"})
