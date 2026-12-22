"""
Elementi di dettaglio per Elm Forense 3D, costruiti da zero in Blender: pezzi di facciata in mattoni e pietra per il
deposito e il Dal-Tex, la scala antincendio del Dal-Tex, il lampione stradale.

Uso (headless):  blender -b -P app/blender/arredi.py -- app/public/models/arredi

Pezzi modulari che la scena ripete lungo le facciate OSM (x lungo la facciata, y verso l'esterno, z in alto):
- «lesena»: pilastro in mattoni largo 1,6 ft, sporgente 0,6 ft, alto 1 (la scena lo scala sull'altezza dell'edificio);
- «fascia»: marcapiano in pietra lungo 1 (scalato sulla facciata), alto 1,2 ft, sporgente 0,4 ft;
- «arco»: cornice ad arco in pietra per una finestra di 4,6 ft (ultimo piano del deposito, finestre ad arco);
- «scala antincendio»: un piano di scala (11 ft): ballatoio con ringhiera e rampa diagonale;
- «lampione»: palo con base sagomata, braccio curvo e lanterna, alto 18 ft.
Forme generiche dell'architettura commerciale di inizio Novecento, non rilievi delle facciate.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from esporta import export_scene  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "arredi"

MATS = {
    "mattone": {"color": (0.2, 0.075, 0.048), "rough": 0.9, "metal": 0.0},
    "pietra": {"color": (0.72, 0.66, 0.55), "rough": 0.8, "metal": 0.0},
    "ferro": {"color": (0.05, 0.05, 0.055), "rough": 0.55, "metal": 0.7},
    "palo": {"color": (0.22, 0.23, 0.24), "rough": 0.5, "metal": 0.6},
    "lanterna": {"color": (0.92, 0.9, 0.82), "rough": 0.2, "metal": 0.0, "emissive": (0.35, 0.33, 0.28)},
}

bpy.ops.wm.read_factory_settings(use_empty=True)
coll = bpy.context.scene.collection


def mat(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def mesh_obj(name, bm, asset, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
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


def box(asset, name, x0, x1, y0, y1, z0, z1, material, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((x0 + (v.co.x + 0.5) * (x1 - x0), y0 + (v.co.y + 0.5) * (y1 - y0), z0 + (v.co.z + 0.5) * (z1 - z0)))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", profile=0.5)
    return smooth(mesh_obj(name, bm, asset, material), 30)


def tube(asset, name, pts, r, material, res=2):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = r
    curve.bevel_resolution = res
    curve.use_fill_caps = True
    sp = curve.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (q[0], q[1], q[2], 1)
    o = bpy.data.objects.new(name, curve)
    coll.objects.link(o)
    select(o)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.view_layer.objects.active
    o["asset"] = asset
    o.data.materials.clear()
    o.data.materials.append(mat(material))
    return o


def lathe(asset, name, profile, material, segs=24, z0=0.0):
    """Solido di rotazione attorno a z da un profilo [(r, z)]."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = [bm.verts.new((r * math.cos(2 * math.pi * k / segs), r * math.sin(2 * math.pi * k / segs), z0 + z)) for k in range(segs)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(segs):
            bm.faces.new((a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return smooth(mesh_obj(name, bm, asset, material), 45)


# ------------------------------------------------------------------ facciate

# lesena: base in pietra, fusto in mattoni, capitello in pietra (altezza unitaria: la scena scala z)
box("lesena", "fusto", -0.8, 0.8, 0.0, 0.6, 0.0, 1.0, "mattone", bevel=0.03)

# marcapiano: modanatura in pietra a tre gradini, lunghezza unitaria lungo x
for i, (dy, z0, z1) in enumerate(((0.4, 0.0, 0.35), (0.28, 0.35, 0.85), (0.4, 0.85, 1.2))):
    box("fascia", f"modanatura {i}", -0.5, 0.5, 0.0, dy, z0, z1, "pietra")

# arco: archivolto a tutto sesto con chiave, per una finestra larga 4,6 ft (centro della finestra nell'origine, z = imposta)
bm = bmesh.new()
W, T, D = 2.3, 0.45, 0.35
segs = 18
outer = [(math.cos(math.pi * k / segs) * (W + T), math.sin(math.pi * k / segs) * (W + T)) for k in range(segs + 1)]
inner = [(math.cos(math.pi * k / segs) * W, math.sin(math.pi * k / segs) * W) for k in range(segs + 1)]
vf_o = [bm.verts.new((x, D, z)) for x, z in outer]
vf_i = [bm.verts.new((x, D, z)) for x, z in inner]
vb_o = [bm.verts.new((x, 0, z)) for x, z in outer]
vb_i = [bm.verts.new((x, 0, z)) for x, z in inner]
for k in range(segs):
    bm.faces.new((vf_o[k], vf_o[k + 1], vf_i[k + 1], vf_i[k]))
    bm.faces.new((vf_o[k + 1], vf_o[k], vb_o[k], vb_o[k + 1]))
    bm.faces.new((vf_i[k], vf_i[k + 1], vb_i[k + 1], vb_i[k]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
smooth(mesh_obj("archivolto", bm, "arco", "pietra"), 30)
box("arco", "chiave", -0.3, 0.3, 0.0, D + 0.08, W - 0.1, W + T + 0.25, "pietra", bevel=0.03)
for s in (1, -1):
    box("arco", "imposta", s * (W + T * 0.5) - 0.4, s * (W + T * 0.5) + 0.4, 0.0, D + 0.05, -0.25, 0.0, "pietra", bevel=0.02)

# scala antincendio: un piano (11 ft). Ballatoio davanti alla facciata, ringhiera, rampa che scende al piano sotto.
A = "scala antincendio"
box(A, "ballatoio", -4.0, 4.0, 0.0, 3.0, -0.08, 0.0, "ferro")
for x in (-4.0, 4.0):
    tube(A, "staffa", [(x, 0.0, -1.2), (x, 3.0, -0.05)], 0.05, "ferro")
tube(A, "corrimano", [(-4.0, 0.05, 3.0), (-4.0, 3.0, 3.0), (4.0, 3.0, 3.0), (4.0, 0.05, 3.0)], 0.05, "ferro")
for i in range(17):
    x = -4.0 + i * 0.5
    tube(A, "bacchetta", [(x, 3.0, 0.0), (x, 3.0, 3.0)], 0.018, "ferro")
for s in (1, -1):
    for i in range(6):
        tube(A, "bacchetta laterale", [(s * 4.0, 0.05 + i * 0.5, 0.0), (s * 4.0, 0.05 + i * 0.5, 3.0)], 0.018, "ferro")
# rampa: dal ballatoio di questo piano (lato −x) al ballatoio del piano sotto (lato +x), 11 ft più in basso
for y in (1.0, 2.6):
    tube(A, "cosciale", [(-3.0, y, 0.0), (3.2, y, -11.0)], 0.04, "ferro")
for i in range(14):
    t = (i + 0.5) / 14
    x = -3.0 + 6.2 * t
    z = -11.0 * t
    box(A, "gradino", x - 0.22, x + 0.22, 1.0, 2.6, z - 0.04, z, "ferro")
tube(A, "corrimano della rampa", [(-3.0, 2.65, 3.0), (3.2, 2.65, -8.0)], 0.03, "ferro")

# ------------------------------------------------------------------ lampione

L = "lampione"
lathe(L, "base", [(0.0, 0.0), (0.75, 0.0), (0.75, 0.25), (0.55, 0.45), (0.5, 1.6), (0.32, 2.0), (0.0, 2.0)], "palo")
lathe(L, "fusto", [(0.0, 2.0), (0.24, 2.0), (0.17, 15.5), (0.21, 15.8), (0.0, 15.8)], "palo", segs=16)
tube(L, "braccio", [(0.0, 0.0, 15.4), (0.9, 0.0, 16.6), (2.2, 0.0, 17.2), (3.4, 0.0, 17.0)], 0.07, "palo")
lathe(L, "cappello", [(0.0, 0.0), (0.55, -0.15), (0.6, -0.3), (0.0, -0.3)], "palo", segs=20, z0=17.3)
o = lathe(L, "lanterna", [(0.0, 0.0), (0.42, -0.1), (0.46, -0.45), (0.3, -0.75), (0.0, -0.8)], "lanterna", segs=20, z0=17.0)
for ob in list(bpy.context.scene.objects):
    if ob.get("asset") == L and ob.name.startswith(("cappello", "lanterna")):
        ob.location.x += 3.4
        select(ob)
        bpy.ops.object.transform_apply(location=True)

export_scene(OUT, MATS, {"source": "app/blender/arredi.py", "frame": "x lungo la facciata (o avanti), y su, z verso l'esterno; origini nel commento dello script"})
