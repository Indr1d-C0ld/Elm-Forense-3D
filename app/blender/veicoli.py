"""
Auto di scorta e moto della polizia per Elm Forense 3D, costruiti da zero in Blender.

Uso (headless):  blender -b -P app/blender/veicoli.py -- app/public/models/veicoli

- «scorta»: decappottabile del 1956 dei Servizi Segreti con pedane laterali per gli agenti in piedi (proporzioni
  generiche: ~20 ft, passo ~12,4 ft, pinne posteriori, paraurti a proiettile). Origine al centro, z dal piano stradale,
  x avanti, y a sinistra. Nessun rilievo del veicolo reale.
- «moto»: motocicletta della polizia (proporzioni generiche), ruote a ±2,6 ft; l'agente in sella viene da umani.py.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parti  # noqa: E402
from esporta import export_scene  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "veicoli"

MATS = {
    "vernice nera": {"color": (0.008, 0.009, 0.011), "rough": 0.3, "metal": 0.2, "clearcoat": 1.0},
    "cromo": {"color": (0.86, 0.87, 0.9), "rough": 0.12, "metal": 1.0},
    "gomma": {"color": (0.02, 0.02, 0.02), "rough": 0.9, "metal": 0.0},
    "interni": {"color": (0.08, 0.07, 0.07), "rough": 0.7, "metal": 0.0},
    "vetro": {"color": (0.6, 0.68, 0.72), "rough": 0.03, "metal": 0.1, "alpha": 0.2},
    "fascia bianca": {"color": (0.78, 0.77, 0.73), "rough": 0.8, "metal": 0.0},
    "nero": {"color": (0.015, 0.015, 0.018), "rough": 0.6, "metal": 0.2},
    "pelle chiara": {"color": (0.32, 0.27, 0.22), "rough": 0.55, "metal": 0.0},
    "faro": {"color": (0.95, 0.94, 0.88), "rough": 0.1, "metal": 0.0, "emissive": (0.9, 0.88, 0.8)},
    "fanale": {"color": (0.6, 0.04, 0.03), "rough": 0.2, "metal": 0.0, "emissive": (0.25, 0.01, 0.0)},
    "bianco moto": {"color": (0.86, 0.85, 0.82), "rough": 0.3, "metal": 0.1, "clearcoat": 0.6},
    "metallo scuro": {"color": (0.06, 0.06, 0.065), "rough": 0.35, "metal": 0.8},
}

bpy.ops.wm.read_factory_settings(use_empty=True)
coll = bpy.context.scene.collection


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


def maker(asset):
    return lambda name, bm, material: smooth(mesh_obj(name, bm, asset, material), 45)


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
    mk = maker(A)
    for xb, xc0, xc1 in ((0.2, 0.55, 2.5), (-4.6, -4.25, -2.3)):
        parti.bench_seat(mk, xb - 0.15, xb + 0.35, xc0, xc1, 1.55, 2.35, 3.6, 2.9, "pelle chiara", "interni")
    # portiere, maniglie, cruscotto, volante
    for s in (1, -1):
        for x in (3.1, 0.05, -2.9):
            parti.seam(mk, [(x, s * (HW + 0.025), z) for z in (1.35, 1.9, 2.4, 2.9, 3.3)])
        for x in (0.55, -0.45):
            parti.handle(mk, x, s * (HW + 0.09), 2.85, s)
    box("cruscotto", A, 2.75, 3.4, -2.95, 2.95, 2.8, 3.4, "interni", bevel=0.1)
    ring = [(2.35 + 0.3 * math.cos(a), 1.4 + 0.6 * math.sin(a), 3.3 + 0.52 * math.cos(a)) for a in [2 * math.pi * k / 28 for k in range(29)]]
    tube("volante", A, ring, 0.035, "interni")
    tube("piantone", A, [(2.35, 1.4, 3.3), (3.1, 1.4, 2.9)], 0.05, "cromo")
    # paraurti con «proiettili», calandra, fari, fanali
    tube("paraurti", A, [(9.7, -3.2, 1.35), (10.2, -2.6, 1.35), (10.3, 0, 1.35), (10.2, 2.6, 1.35), (9.7, 3.2, 1.35)], 0.22, "cromo")
    for y in (1.4, -1.4):
        ellipsoid("proiettile del paraurti", A, (10.45, y, 1.75), (0.3, 0.2, 0.2), "cromo")
    box("calandra", A, 9.95, 10.08, -2.2, 2.2, 1.7, 2.5, "metallo scuro")
    parti.grille(mk, 10.12, -2.18, 2.18, 1.72, 2.48, 6, 24, 0.014)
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
            parti.car_wheel(mk, sx, s * 2.62, 1.25, 1.25, 0.66)


# ------------------------------------------------------------------ moto della polizia

def motorcycle():
    A = "moto"
    for x in (2.6, -2.6):
        parti.spoke_wheel(maker(A), x, 1.05, 1.05, 0.4)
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


escort()
motorcycle()

export_scene(OUT, MATS, {"source": "app/blender/veicoli.py", "frame": "x avanti, y su, z sinistra; origini nel commento dello script"})
