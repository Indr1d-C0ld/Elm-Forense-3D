"""
Auto presidenziale (Lincoln Continental 1961, SS-100-X) per Elm Forense 3D, costruita da zero in Blender.

Uso (headless):  blender -b -P app/blender/ss100x.py -- app/public/models/ss100x
Scrive <uscita>.json (parti, materiali, offset) e <uscita>.bin (Float32 posizioni e normali, Uint32 indici).

Misure (piedi, sistema dell'auto del banco: x avanti dal centro dell'auto, y a sinistra, z dal piano stradale):
- lunghezza 21 ft, passo 156 in, larghezza 80 in: The Henry Ford (scheda SS-100-X), come nel registro dei reperti;
- linea di cintura 3,45 ft, pianale 1,6 ft, apertura dell'abitacolo da x −6,0 al parabrezza, binari delle portiere a
  ±3,2 ft: CABIN e CAR_LAYOUT di body.ts, così la carrozzeria coincide con i volumi del calcolo;
- sedile anteriore (seduta x 0,72–2,72, schienale x 0,4–0,85) come in carGlass;
- sedile posteriore: schienale subito dietro il dorso del Presidente (x −3,5), profondità 18 in (fascia 16–21 in).
Parabrezza, cornice cromata, specchietto e strapuntini restano costruiti dalla scena con la geometria del calcolo.
Le forme (muso, calandra, fari, paraurti, coda) sono una ricostruzione da fotografie generiche del modello 1961:
proporzioni, non un rilievo. Nessun modello di terzi.
"""
import json
import math
import struct
import sys

import bmesh
import bpy
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "ss100x"

L = 21.0
HALF = L / 2
HW = 3.3  # mezza larghezza della scocca (80 in con le modanature)
BELT = 3.45
FLOOR = 1.6
CAB_REAR = -6.0
CAB_FRONT = 4.25  # base del parabrezza (wsGeometry: bottomX ~4,26 con il vetro di 24 in)
WB = 13.0
WHEEL_R = 1.22
AXLE_Z = 1.2
TRACK_HALF = 2.62

# ------------------------------------------------------------------ materiali

MATS = {
    "vernice": {"color": (0.035, 0.05, 0.11), "rough": 0.25, "metal": 0.55, "clearcoat": 1.0},
    "cromo": {"color": (0.86, 0.87, 0.9), "rough": 0.12, "metal": 1.0},
    "gomma": {"color": (0.02, 0.02, 0.02), "rough": 0.9, "metal": 0.0},
    "interni": {"color": (0.05, 0.07, 0.14), "rough": 0.7, "metal": 0.0},
    "nero": {"color": (0.015, 0.015, 0.018), "rough": 0.6, "metal": 0.2},
    "faro": {"color": (0.95, 0.94, 0.88), "rough": 0.1, "metal": 0.0, "emissive": (0.9, 0.88, 0.8)},
    "fanale": {"color": (0.6, 0.04, 0.03), "rough": 0.2, "metal": 0.0, "emissive": (0.25, 0.01, 0.0)},
    "pneumatico_fianco": {"color": (0.03, 0.03, 0.03), "rough": 0.85, "metal": 0.0},
}


def material(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    return m


def assign(obj, name):
    obj.data.materials.clear()
    obj.data.materials.append(material(name))


# ------------------------------------------------------------------ scena pulita

bpy.ops.wm.read_factory_settings(use_empty=True)
coll = bpy.context.scene.collection


def link(obj):
    coll.objects.link(obj)
    return obj


def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new(name, me))


def smooth(obj, angle=40):
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.view_layer.objects:
        o.select_set(o == obj)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))


def boolean(target, cutter, op="DIFFERENCE"):
    mod = target.modifiers.new("taglio", "BOOLEAN")
    mod.operation = op
    mod.object = cutter
    mod.solver = "EXACT"
    mod.material_mode = "TRANSFER"
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = x0 + (v.co.x + 0.5) * (x1 - x0)
        v.co.y = y0 + (v.co.y + 0.5) * (y1 - y0)
        v.co.z = z0 + (v.co.z + 0.5) * (z1 - z0)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=3, affect="EDGES", profile=0.5)
    o = mesh_obj(name, bm)
    assign(o, mat)
    return o


def cylinder(name, center, radius, depth, axis, mat, segs=32):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius, radius2=radius, depth=depth)
    rot = {"x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0), "z": (0, 0, 0)}[axis]
    from mathutils import Euler

    m = Euler(rot).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    o = mesh_obj(name, bm)
    assign(o, mat)
    return o


def tube(name, pts, r, mat, segs=12):
    """Tubo lungo una polilinea (modanature, maniglie)."""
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
    bpy.context.view_layer.objects.active = o
    for ob in bpy.context.view_layer.objects:
        ob.select_set(ob == o)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.view_layer.objects.active
    assign(o, mat)
    return o


# ------------------------------------------------------------------ scocca: sezioni lungo x

def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def top_z(x):
    # cofano lievemente più basso davanti, coda piatta; muso e coda arrotondati
    z = 3.36 + 0.09 * smoothstep(9.0, 4.3, x)
    if x < CAB_REAR:
        z = 3.5
    z -= 0.55 * smoothstep(9.7, 10.4, x)
    z -= 0.6 * smoothstep(-9.9, -10.4, x)
    return z


def bottom_z(x):
    return 0.82 + 0.25 * smoothstep(9.3, 10.4, x) + 0.3 * smoothstep(-8.9, -10.4, x)


def half_w(x):
    return HW - 0.28 * smoothstep(9.9, 10.42, x) ** 1.5 - 0.25 * smoothstep(-9.95, -10.42, x) ** 1.5


def profile(x):
    hw = half_w(x)
    zt = top_z(x)
    zb = bottom_z(x)
    k = (zt - zb)
    return [
        (0.0, zb),
        (hw - 0.3, zb),
        (hw - 0.06, zb + 0.12),
        (hw - 0.01, zb + 0.32 * k),
        (hw + 0.02, zb + 0.58 * k),  # spigolo della fiancata
        (hw, zb + 0.78 * k),
        (hw - 0.05, zt - 0.1),
        (hw - 0.16, zt - 0.01),
        (hw - 0.6, zt + 0.015),
        (0.0, zt + 0.04),
    ]


def body():
    xs = []
    n = 90
    for i in range(n + 1):
        t = i / n
        # più sezioni alle estremità
        u = 0.5 - 0.5 * math.cos(math.pi * t)
        xs.append(-10.42 + u * 20.84)
    bm = bmesh.new()
    rings = []
    for x in xs:
        half = profile(x)
        ring = [(x, y, z) for (y, z) in half] + [(x, -y, z) for (y, z) in reversed(half[1:-1])]
        rings.append([bm.verts.new(p) for p in ring])
    m = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for j in range(m):
            bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj("scocca", bm)
    assign(o, "vernice")
    return o


scocca = body()
# abitacolo aperto: vasca fino al pianale, pareti interne a 3,115 ft (CABIN.innerHalfW)
cut = box("vasca", CAB_REAR, CAB_FRONT, -3.115, 3.115, FLOOR, 6.0, "interni", bevel=0.25)
boolean(scocca, cut)
# passaruota
for sx in (WB / 2, -WB / 2):
    c = cylinder("passaruota", (sx, 0, AXLE_Z), 1.45, 8.0, "y", "nero", segs=48)
    boolean(scocca, c)
smooth(scocca, 35)

parts = [scocca]

# pianale (sotto la vasca, visibile dai passaruota) e cruscotto
parts.append(box("cruscotto", 3.35, CAB_FRONT + 0.05, -3.1, 3.1, 2.85, BELT - 0.02, "interni", bevel=0.08))
parts.append(box("palpebra del cruscotto", 3.25, 3.6, -3.1, 3.1, BELT - 0.18, BELT + 0.02, "nero", bevel=0.05))

# sedili
def seat(x_back0, x_back1, x_c0, x_c1, z_c, z_b, name):
    out = [
        box(f"{name} seduta", x_c0, x_c1, -2.95, 2.95, FLOOR, z_c, "interni", bevel=0.12),
        box(f"{name} schienale", x_back0, x_back1, -2.95, 2.95, FLOOR, z_b, "interni", bevel=0.12),
    ]
    # cuciture verticali sullo schienale
    for y in (-1.5, 0.0, 1.5):
        out.append(box(f"{name} cucitura", x_back1 - 0.01, x_back1 + 0.012, y - 0.015, y + 0.015, z_c + 0.1, z_b - 0.12, "nero"))
    return out


parts += seat(0.4, 0.85, 0.72, 2.72, 2.35, 3.6, "sedile anteriore")
# sedile posteriore: schienale dietro il dorso del Presidente (x −3,5), seduta profonda 18 in, rialzata
parts += seat(-4.3, -3.75, -3.75, -2.25, 2.45, 3.75, "sedile posteriore")

# volante e piantone (autista a sinistra, y +1,45)
wheel = bpy.data.meshes.new("volante")
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=False, radius=0.62, segments=40)
bm.to_mesh(wheel)
bm.free()
vo = link(bpy.data.objects.new("volante", wheel))
vo.location = (2.75, 1.45, 3.35)
vo.rotation_euler = (0, math.radians(60), 0)
mod = vo.modifiers.new("spessore", "SKIN")
bpy.context.view_layer.objects.active = vo
for o in bpy.context.view_layer.objects:
    o.select_set(o == vo)
for v in vo.data.skin_vertices[0].data:
    v.radius = (0.035, 0.035)
bpy.ops.object.modifier_apply(modifier="spessore")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
assign(vo, "nero")
parts.append(vo)
parts.append(tube("piantone", [(2.8, 1.45, 3.3), (3.6, 1.45, 2.95)], 0.05, "nero"))

# modanature cromate: binari delle portiere (CABIN.railHalfW 3,2, raggio 0,06) e linea laterale
for s in (1, -1):
    parts.append(tube("binario portiera", [(CAB_REAR, s * 3.2, BELT), (CAB_FRONT - 0.05, s * 3.2, BELT)], 0.06, "cromo"))
    parts.append(tube("modanatura laterale", [(-10.2, s * (HW + 0.025), 2.55), (10.1, s * (HW + 0.025), 2.55)], 0.025, "cromo"))
    parts.append(tube("filo del parafango", [(CAB_FRONT, s * (HW - 0.12), BELT - 0.06), (9.8, s * (HW - 0.12), 3.33)], 0.03, "cromo"))
    parts.append(tube("filo del baule", [(CAB_REAR, s * (HW - 0.12), 3.46), (-10.0, s * (HW - 0.12), 3.46)], 0.03, "cromo"))

# paraurti
for sx, sign in ((10.45, 1), (-10.45, -1)):
    pts = [(sx - sign * 0.45, -3.25, 1.3), (sx, -2.9, 1.3), (sx + sign * 0.1, 0, 1.3), (sx, 2.9, 1.3), (sx - sign * 0.45, 3.25, 1.3)]
    parts.append(tube("paraurti", pts, 0.2, "cromo"))
    parts.append(tube("paraurti basso", [(p[0], p[1], 1.05) for p in pts[1:-1]], 0.1, "cromo"))

# calandra: fondo nero e barre orizzontali, cornice
parts.append(box("calandra fondo", 10.25, 10.36, -2.45, 2.45, 1.5, 2.45, "nero"))
for i in range(7):
    z = 1.58 + i * 0.13
    parts.append(tube("barra della calandra", [(10.38, -2.4, z), (10.38, 2.4, z)], 0.018, "cromo"))
parts.append(tube("cornice della calandra", [(10.37, -2.5, 1.48), (10.37, 2.5, 1.48), (10.37, 2.5, 2.48), (10.37, -2.5, 2.48), (10.37, -2.5, 1.48)], 0.03, "cromo"))

# fari doppi e fanali posteriori
for y in (2.85, 2.3, -2.3, -2.85):
    parts.append(cylinder("ghiera del faro", (10.33, y, 2.62), 0.25, 0.12, "x", "cromo"))
    parts.append(cylinder("faro", (10.4, y, 2.62), 0.2, 0.04, "x", "faro"))
for y in (2.75, -2.75):
    parts.append(box("fanale", -10.43, -10.36, y - 0.35, y + 0.35, 2.25, 2.55, "fanale", bevel=0.02))
    parts.append(tube("cornice del fanale", [(-10.44, y - 0.37, 2.23), (-10.44, y + 0.37, 2.23), (-10.44, y + 0.37, 2.57), (-10.44, y - 0.37, 2.57), (-10.44, y - 0.37, 2.23)], 0.015, "cromo"))

# maniglie e predellini posteriori per gli agenti
for y in (2.4, -2.4):
    parts.append(tube("maniglia del baule", [(-9.7, y, 3.5), (-9.7, y, 3.85), (-8.7, y, 3.85), (-8.7, y, 3.5)], 0.035, "cromo"))
    parts.append(box("predellino", -11.0, -10.55, y - 0.45, y + 0.45, 1.1, 1.18, "cromo", bevel=0.02))

# ruote: pneumatico, coppa
for sx in (WB / 2, -WB / 2):
    for s in (1, -1):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=WHEEL_R, radius2=WHEEL_R, depth=0.62)
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z) > 0.3 and abs(e.verts[1].co.z) > 0.3], offset=0.12, segments=4, affect="EDGES")
        from mathutils import Euler

        bmesh.ops.transform(bm, matrix=Euler((math.pi / 2, 0, 0)).to_matrix().to_4x4(), verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector((sx, s * TRACK_HALF, AXLE_Z)), verts=bm.verts)
        tire = mesh_obj("pneumatico", bm)
        assign(tire, "gomma")
        smooth(tire, 50)
        parts.append(tire)
        parts.append(cylinder("coppa", (sx, s * (TRACK_HALF + 0.3), AXLE_Z), 0.68, 0.06, "y", "cromo", segs=40))
        parts.append(cylinder("mozzo", (sx, s * (TRACK_HALF + 0.34), AXLE_Z), 0.22, 0.06, "y", "cromo", segs=24))

# ------------------------------------------------------------------ esportazione

dg = bpy.context.evaluated_depsgraph_get()
chunks = []
buf = bytearray()


def pad4():
    while len(buf) % 4:
        buf.append(0)


for obj in bpy.context.scene.objects:
    if obj.type != "MESH":
        continue
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    mw = obj.matrix_world
    nm = mw.to_3x3().inverted().transposed()
    corner_normals = [Vector(cn.vector) for cn in me.corner_normals]
    by_mat = {}
    for tri in me.loop_triangles:
        by_mat.setdefault(tri.material_index, []).append(tri)
    for mi, tris in by_mat.items():
        mname = me.materials[mi].name if mi < len(me.materials) and me.materials[mi] else "vernice"
        verts = {}
        pos, nrm, idx = [], [], []
        for tri in tris:
            corners = []
            for li in tri.loops:
                vi = me.loops[li].vertex_index
                p = mw @ me.vertices[vi].co
                n = (nm @ corner_normals[li]).normalized()
                key = (round(p.x, 4), round(p.y, 4), round(p.z, 4), round(n.x, 3), round(n.y, 3), round(n.z, 3))
                k = verts.get(key)
                if k is None:
                    k = len(pos) // 3
                    verts[key] = k
                    # Blender (x avanti, y sinistra, z su) → Babylon (x avanti, y su, z sinistra)
                    pos += [p.x, p.z, p.y]
                    nrm += [n.x, n.z, n.y]
                corners.append(k)
            # il cambio di assi specchia: si inverte il verso dei triangoli
            idx += [corners[0], corners[2], corners[1]]
        pad4()
        po = len(buf)
        buf += struct.pack(f"<{len(pos)}f", *pos)
        no = len(buf)
        buf += struct.pack(f"<{len(nrm)}f", *nrm)
        io = len(buf)
        buf += struct.pack(f"<{len(idx)}I", *idx)
        chunks.append({"name": obj.name, "material": mname, "vertices": len(pos) // 3, "indices": len(idx), "positions": po, "normals": no, "index": io})
    ev.to_mesh_clear()

meta = {
    "units": "ft",
    "frame": "x avanti dal centro dell'auto, y in alto dal piano stradale, z verso sinistra",
    "source": "app/blender/ss100x.py",
    "materials": MATS,
    "chunks": chunks,
}
with open(OUT + ".bin", "wb") as f:
    f.write(buf)
with open(OUT + ".json", "w") as f:
    json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))
tri = sum(c["indices"] for c in chunks) // 3
print(f"SS-100-X: {len(chunks)} parti, {tri} triangoli, {len(buf) / 1e6:.2f} MB")
