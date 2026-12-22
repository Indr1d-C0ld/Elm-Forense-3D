"""
Persone per Elm Forense 3D, costruite da zero in Blender: figure in piedi per il pubblico e gli agenti, e le parti
che vestono gli occupanti dell'auto senza toccare i volumi del calcolo (teste, polpacci con scarpe, mani).

Uso (headless):  blender -b -P app/blender/persone.py -- app/public/models/persone

Figure generiche: nessuna persona reale è ritratta. Corpi da uno scheletro con il modificatore Skin più
suddivisione; abiti, pelle, capelli e scarpe sono parti separate perché la scena varia i colori per istanza.
Unità piedi. Blender: x avanti, y sinistra, z su; ogni asset ha l'origine indicata qui sotto.
- agente in piedi (dettaglio pieno) e in piedi (uomo, donna, cappello: versioni leggere per il pubblico): piedi a terra in z = 0, rivolti verso +x, alti ~5,8 ft;
- capo (uomo, donna): centro della sfera del capo del calcolo (raggio 0,31 ft), viso verso +x, alto +z;
- gamba seduta: ginocchio nell'origine, tibia verso il basso fino al pianale (1,45 ft), punta verso +x;
- mano: polso nell'origine, dita verso +x.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from esporta import export_scene  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "persone"

MATS = {
    "abiti": {"color": (1.0, 1.0, 1.0), "rough": 0.85, "metal": 0.0},
    "pelle": {"color": (1.0, 1.0, 1.0), "rough": 0.6, "metal": 0.0},
    "capelli": {"color": (0.08, 0.06, 0.05), "rough": 0.75, "metal": 0.0},
    "scarpe": {"color": (0.04, 0.035, 0.03), "rough": 0.35, "metal": 0.0},
    "cappello": {"color": (0.18, 0.17, 0.16), "rough": 0.8, "metal": 0.0},
    "camicia": {"color": (0.92, 0.92, 0.9), "rough": 0.7, "metal": 0.0},
    "apparecchio": {"color": (0.04, 0.04, 0.045), "rough": 0.4, "metal": 0.6},
}

bpy.ops.wm.read_factory_settings(use_empty=True)
coll = bpy.context.scene.collection


def mat(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def finish(obj, asset, material, subsurf=2, smooth_angle=None):
    obj["asset"] = asset
    obj.data.materials.clear()
    obj.data.materials.append(mat(material))
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.view_layer.objects:
        o.select_set(o == obj)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    if subsurf:
        m = obj.modifiers.new("liscio", "SUBSURF")
        m.levels = subsurf
        bpy.ops.object.modifier_apply(modifier=m.name)
    if smooth_angle:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
    else:
        bpy.ops.object.shade_smooth()
    return obj


def skeleton(name, nodes, edges):
    """nodes: [(x, y, z, rx, ry)], edges: [(i, j)]. Corpo dallo scheletro con il modificatore Skin."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([n[:3] for n in nodes], edges, [])
    obj = bpy.data.objects.new(name, me)
    coll.objects.link(obj)
    sk = obj.modifiers.new("pelle", "SKIN")
    sk.use_smooth_shade = True
    bpy.context.view_layer.objects.active = obj
    for i, n in enumerate(nodes):
        obj.data.skin_vertices[0].data[i].radius = (n[3], n[4])
    obj.data.skin_vertices[0].data[0].use_root = True
    return obj


def mirror_pairs(base, sym):
    """Raddoppia i nodi con y ≠ 0 (lato sinistro e destro)."""
    nodes, idx = [], {}
    for key, (x, y, z, rx, ry) in base.items():
        if y == 0:
            idx[key] = len(nodes)
            nodes.append((x, 0, z, rx, ry))
        else:
            for s, tag in ((1, "s"), (-1, "d")):
                idx[key + tag] = len(nodes)
                nodes.append((x, s * y, z, rx, ry))
    edges = []
    for a, b in sym:
        if a + "s" in idx or b + "s" in idx:
            for tag in ("s", "d"):
                edges.append((idx.get(a + tag, idx.get(a)), idx.get(b + tag, idx.get(b))))
        else:
            edges.append((idx[a], idx[b]))
    return nodes, edges


def ellipsoid(name, center, radii, segs=24, rings=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co = Vector((center[0] + v.co.x * radii[0], center[1] + v.co.y * radii[1], center[2] + v.co.z * radii[2]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    return o


def rounded_box(name, center, size, bevel):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((center[0] + v.co.x * size[0], center[1] + v.co.y * size[1], center[2] + v.co.z * size[2]))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=3, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    return o


def cylinder(name, center, r1, r2, depth, segs=32, axis="z"):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth)
    if axis == "x":
        bmesh.ops.transform(bm, matrix=Euler((0, math.pi / 2, 0)).to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    return o


# ------------------------------------------------------------------ teste

def head(asset, center, hair="corti"):
    """Capo: cranio, naso, orecchie, capelli. center = centro della sfera del capo."""
    cx, cy, cz = center
    finish(ellipsoid(f"{asset}:cranio", (cx, cy, cz), (0.29, 0.25, 0.33)), asset, "pelle", subsurf=0)
    finish(ellipsoid(f"{asset}:mento", (cx + 0.07, cy, cz - 0.19), (0.18, 0.17, 0.12), 16, 10), asset, "pelle", subsurf=0)
    for s in (1, -1):
        finish(ellipsoid(f"{asset}:occhio", (cx + 0.255, cy + s * 0.09, cz + 0.05), (0.02, 0.035, 0.022), 10, 6), asset, "scarpe", subsurf=0)
        finish(ellipsoid(f"{asset}:sopracciglio", (cx + 0.26, cy + s * 0.095, cz + 0.11), (0.02, 0.055, 0.012), 10, 6), asset, "capelli", subsurf=0)
    nose = ellipsoid(f"{asset}:naso", (cx + 0.28, cy, cz - 0.02), (0.05, 0.035, 0.08), 12, 8)
    finish(nose, asset, "pelle", subsurf=0)
    for s in (1, -1):
        finish(ellipsoid(f"{asset}:orecchio", (cx - 0.01, cy + s * 0.25, cz - 0.01), (0.05, 0.03, 0.09), 12, 8), asset, "pelle", subsurf=0)
    if hair == "corti":
        h = ellipsoid(f"{asset}:capelli", (cx - 0.03, cy, cz + 0.06), (0.3, 0.265, 0.3))
        # tagli: niente capelli sul viso e sotto le orecchie
        bm = bmesh.new()
        bm.from_mesh(h.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co.x - cx > 0.12 and v.co.z - cz < 0.2) or v.co.z - cz < -0.02], context="VERTS")
        bm.to_mesh(h.data)
        bm.free()
        sol = h.modifiers.new("spessore", "SOLIDIFY")
        sol.thickness = 0.02
        finish(h, asset, "capelli", subsurf=1)
    else:
        h = ellipsoid(f"{asset}:capelli", (cx - 0.05, cy, cz + 0.03), (0.33, 0.31, 0.35))
        bm = bmesh.new()
        bm.from_mesh(h.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co.x - cx > 0.1 and v.co.z - cz < 0.22) or v.co.z - cz < -0.22], context="VERTS")
        bm.to_mesh(h.data)
        bm.free()
        sol = h.modifiers.new("spessore", "SOLIDIFY")
        sol.thickness = 0.03
        finish(h, asset, "capelli", subsurf=1)


# ------------------------------------------------------------------ figure in piedi

def standing(asset, kind, pose=None):
    """pose: None (braccia lungo i fianchi), "cinepresa" o "macchina" (braccia alzate, apparecchio davanti al viso)."""
    base = {
        "bacino": (0.0, 0, 3.05, 0.42, 0.55),
        "anca": (0.0, 0.3, 2.95, 0.3, 0.3),
        "ginocchio": (0.03, 0.31, 1.62, 0.2, 0.2),
        "caviglia": (0.0, 0.31, 0.24, 0.15, 0.15),
        "vita": (0.0, 0, 3.55, 0.4, 0.55),
        "petto": (0.02, 0, 4.25, 0.45, 0.62),
        "spalla": (0.0, 0.66, 4.52, 0.2, 0.2),
        "gomito": (0.05, 0.78, 3.72, 0.15, 0.15),
        "polso": (0.12, 0.76, 3.0, 0.12, 0.12),
        "collo": (0.0, 0, 4.7, 0.19, 0.19),
    }
    sym = [("bacino", "anca"), ("anca", "ginocchio"), ("ginocchio", "caviglia"), ("bacino", "vita"), ("vita", "petto"), ("petto", "spalla"), ("spalla", "gomito"), ("gomito", "polso"), ("petto", "collo")]
    if kind == "donna":
        base["spalla"] = (0.0, 0.6, 4.45, 0.17, 0.17)
        base["petto"] = (0.03, 0, 4.2, 0.42, 0.55)
        base["vita"] = (0.0, 0, 3.55, 0.34, 0.45)
        base["gomito"] = (0.05, 0.7, 3.68, 0.13, 0.13)
        base["polso"] = (0.12, 0.69, 3.0, 0.1, 0.1)
    if pose:
        base["gomito"] = (0.42, 0.62, 4.3, 0.15, 0.15)
        base["polso"] = (0.58, 0.26, 5.0, 0.12, 0.12)
    nodes, edges = mirror_pairs(base, sym)
    body = skeleton(f"{asset}:abiti", nodes, edges)
    finish(body, asset, "abiti", subsurf=2)
    if kind == "donna":
        # gonna-cappotto a campana fino al ginocchio, gambe in pelle sotto
        bpy.data.objects.remove(body, do_unlink=True)
        top = {k: v for k, v in base.items() if k not in ("anca", "ginocchio", "caviglia")}
        nodes, edges = mirror_pairs(top, [e for e in sym if "anca" not in e and "ginocchio" not in e and "caviglia" not in e])
        finish(skeleton(f"{asset}:abiti", nodes, edges), asset, "abiti", subsurf=2)
        finish(cylinder(f"{asset}:gonna", (0.0, 0, 2.55), 0.62, 0.5, 1.15, 40), asset, "abiti", subsurf=0, smooth_angle=60)
        legs = {"anca": (0.0, 0.22, 2.4, 0.18, 0.18), "ginocchio": (0.03, 0.22, 1.62, 0.14, 0.14), "caviglia": (0.0, 0.22, 0.22, 0.1, 0.1)}
        nodes, edges = mirror_pairs(legs, [("anca", "ginocchio"), ("ginocchio", "caviglia")])
        finish(skeleton(f"{asset}:gambe", nodes, edges), asset, "pelle", subsurf=2)
    # colletto della camicia
    finish(cylinder(f"{asset}:colletto", (0.02, 0, 4.72), 0.21, 0.19, 0.12, 24), asset, "camicia", subsurf=0, smooth_angle=60)
    # collo e testa (capo centrato a 5,3 ft)
    neck = {"base": (0.0, 0, 4.7, 0.15, 0.15), "alto": (0.03, 0, 5.05, 0.14, 0.14)}
    nodes, edges = mirror_pairs(neck, [("base", "alto")])
    finish(skeleton(f"{asset}:collo", nodes, edges), asset, "pelle", subsurf=1)
    head(asset, (0.04, 0, 5.32), "lunghi" if kind == "donna" else "corti")
    for s in (1, -1):
        y = s * (0.69 if kind == "donna" else 0.76)
        hand = (0.66, s * 0.22, 5.1) if pose else (0.14, y, 2.9)
        finish(ellipsoid(f"{asset}:mano", hand, (0.1, 0.065, 0.17), 12, 8), asset, "pelle", subsurf=0)
        finish(rounded_box(f"{asset}:scarpa", (0.14, s * (0.22 if kind == "donna" else 0.31), 0.11), (0.82, 0.3, 0.22), 0.08), asset, "scarpe", subsurf=0, smooth_angle=50)
    if pose == "cinepresa":
        # cinepresa 8 mm tenuta all'occhio: corpo, obiettivo e impugnatura
        finish(rounded_box(f"{asset}:corpo", (0.62, 0.0, 5.3), (0.42, 0.24, 0.36), 0.04), asset, "apparecchio", subsurf=0, smooth_angle=40)
        finish(cylinder(f"{asset}:obiettivo", (0.9, 0.0, 5.32), 0.08, 0.09, 0.2, 20, axis="x"), asset, "apparecchio", subsurf=0, smooth_angle=40)
    elif pose == "macchina":
        # macchina fotografica 35 mm: corpo largo e obiettivo
        finish(rounded_box(f"{asset}:corpo", (0.6, 0.0, 5.3), (0.22, 0.52, 0.3), 0.04), asset, "apparecchio", subsurf=0, smooth_angle=40)
        finish(cylinder(f"{asset}:obiettivo", (0.78, 0.0, 5.3), 0.11, 0.11, 0.22, 20, axis="x"), asset, "apparecchio", subsurf=0, smooth_angle=40)
    if kind == "cappello":
        finish(cylinder(f"{asset}:tesa", (0.02, 0, 5.52), 0.48, 0.48, 0.03, 40), asset, "cappello", subsurf=0, smooth_angle=50)
        finish(cylinder(f"{asset}:calotta", (0.02, 0, 5.67), 0.3, 0.26, 0.3, 32), asset, "cappello", subsurf=0, smooth_angle=50)
        finish(cylinder(f"{asset}:nastro", (0.02, 0, 5.57), 0.305, 0.3, 0.06, 32), asset, "scarpe", subsurf=0, smooth_angle=50)


def lighten(asset, ratio):
    """Alleggerisce le parti di un asset: il pubblico conta centinaia di figure, viste quasi sempre da lontano."""
    for o in [x for x in bpy.context.scene.objects if x.get("asset") == asset and len(x.data.polygons) > 60]:
        bpy.context.view_layer.objects.active = o
        for x in bpy.context.view_layer.objects:
            x.select_set(x == o)
        m = o.modifiers.new("leggero", "DECIMATE")
        m.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=m.name)


standing("agente in piedi", "uomo")
for asset, kind in (("in piedi uomo", "uomo"), ("in piedi donna", "donna"), ("in piedi cappello", "cappello")):
    standing(asset, kind)
    lighten(asset, 0.2)
standing("fotografo cinepresa", "uomo", "cinepresa")
standing("fotografa cinepresa", "donna", "cinepresa")
standing("fotografo macchina", "uomo", "macchina")
standing("fotografa macchina", "donna", "macchina")

# ------------------------------------------------------------------ parti per gli occupanti

head("capo uomo", (0, 0, 0), "corti")
head("capo donna", (0, 0, 0), "lunghi")
# gamba seduta: dal ginocchio (origine) giù alla caviglia, scarpa in avanti
leg = {"ginocchio": (0.0, 0, 0.0, 0.2, 0.2), "polpaccio": (0.04, 0, -0.55, 0.19, 0.19), "caviglia": (0.08, 0, -1.25, 0.12, 0.12)}
nodes, edges = mirror_pairs(leg, [("ginocchio", "polpaccio"), ("polpaccio", "caviglia")])
finish(skeleton("gamba seduta:pantalone", nodes, edges), "gamba seduta", "abiti", subsurf=2)
finish(rounded_box("gamba seduta:scarpa", (0.2, 0, -1.35), (0.82, 0.3, 0.22), 0.08), "gamba seduta", "scarpe", subsurf=0, smooth_angle=50)
finish(ellipsoid("mano:palmo", (0.1, 0, 0), (0.13, 0.06, 0.1), 14, 10), "mano", "pelle", subsurf=0)

export_scene(OUT, MATS, {"source": "app/blender/persone.py", "frame": "x avanti, y su, z sinistra; origini nel commento dello script"})
