"""
Persone realistiche per Elm Forense 3D: corpi, volti e abiti di MakeHuman (estensione MPFB per Blender), posati qui.

Uso (headless), una o più figure per volta:
  blender -b -P app/blender/umani.py -- <cartella assets MakeHuman> <cartella di lavoro> <id figura> [<id> ...] [--prova]
Poi:  python3 app/blender/umani_atlante.py <cartella assets> <cartella di lavoro> app/public/models/umani

Serve l'estensione MPFB (https://extensions.blender.org/add-ons/mpfb/, GPL) e il pacchetto «MakeHuman system assets»
(https://static.makehumancommunity.org, CC0). Le figure esportate da MakeHuman sono CC0.

Figure generiche: nessun volto riproduce una persona reale. Per gli occupanti dell'auto contano la posa e gli abiti
indicativi; la posizione viene dal calcolo (scene/people.ts le adatta ai volumi).

Assi di uscita, piedi: x avanti, y in alto, z verso sinistra; origine fra i piedi (in piedi) o alle anche (sedute).
"""
import json
import math
import os
import struct
import sys

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from umani_figure import FIGURE  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1 :]
PROVA = "--prova" in args
args = [a for a in args if a != "--prova"]
ASSETS, WORK, IDS = args[0].rstrip("/") + "/", args[1], args[2:]
FT = 3.28084

from bl_ext.user_default.mpfb.services.humanservice import HumanService  # noqa: E402
from bl_ext.user_default.mpfb.services.targetservice import TargetService  # noqa: E402


def d(f, l, u):
    """Direzione nel sistema del corpo (avanti, sinistra, alto) → assi di MakeHuman (viso verso −Y, sinistra +X)."""
    return Vector((l, -f, u)).normalized()


# Pose: osso → direzione (avanti, esterno, alto). «esterno» è verso il lato dell'osso, così una riga vale per i due lati.
BASE = {
    "upperarm": (0.02, 0.16, -1), "lowerarm": (0.22, 0.06, -1), "hand": (0.2, -0.02, -1),
    "thigh": (0.02, 0.05, -1), "calf": (-0.03, 0.02, -1),
}
POSE = {
    "piedi": {},
    "mani giunte": {"upperarm": (0.12, 0.2, -1), "lowerarm": (0.62, -0.62, -0.5), "hand": (0.45, -0.75, -0.5)},
    "applaude": {"upperarm": (0.38, 0.2, -1), "lowerarm": (0.72, -0.5, 0.45), "hand": (0.7, -0.35, 0.6)},
    "saluta": {"d": {"upperarm": (0.3, 0.75, 0.45), "lowerarm": (0.15, 0.1, 1), "hand": (0.1, 0.05, 1)}},
    "mano alla fronte": {"d": {"upperarm": (0.55, 0.7, 0.1), "lowerarm": (0.15, -0.75, 0.62), "hand": (0.1, -0.95, 0.15)}},
    "passo": {"s": {"thigh": (0.28, 0.04, -1), "calf": (0.02, 0.0, -1)}, "d": {"thigh": (-0.14, 0.04, -1), "calf": (-0.3, 0, -1)}},
    "cinepresa": {"d": {"upperarm": (0.55, 0.42, -0.5), "lowerarm": (0.42, -0.42, 0.95), "hand": (0.55, -0.4, 0.75)}, "s": {"upperarm": (0.62, 0.22, -0.55), "lowerarm": (0.5, -0.5, 0.85), "hand": (0.75, -0.5, 0.35)}},
    "macchina": {"upperarm": (0.5, 0.5, -0.5), "lowerarm": (0.42, -0.52, 0.9), "hand": (0.55, -0.45, 0.7)},
    # sulle pedane: la mano verso l'auto tiene la maniglia (a sinistra per chi sta sul lato destro, e viceversa)
    "pedana destra": {"s": {"upperarm": (0.4, 0.45, -0.75), "lowerarm": (0.8, 0.4, -0.2), "hand": (0.8, 0.3, -0.3)}},
    "pedana sinistra": {"d": {"upperarm": (0.4, 0.45, -0.75), "lowerarm": (0.8, 0.4, -0.2), "hand": (0.8, 0.3, -0.3)}},
    "seduto": {"thigh": (1, 0.13, 0.12), "calf": (0.72, 0.0, -0.7), "upperarm": (0.22, 0.22, -1), "lowerarm": (0.9, -0.28, -0.12), "hand": (0.95, -0.2, -0.2)},
    "seduta": {"thigh": (1, 0.0, 0.1), "calf": (0.6, 0.02, -0.8), "upperarm": (0.2, 0.14, -1), "lowerarm": (0.85, -0.42, -0.1), "hand": (0.9, -0.4, -0.2)},
    "guida": {"thigh": (1, 0.14, 0.12), "calf": (0.85, 0.0, -0.55), "upperarm": (0.62, 0.14, -0.72), "lowerarm": (0.9, -0.06, 0.22), "hand": (0.9, -0.15, 0.1)},
    "in sella": {"thigh": (0.86, 0.42, -0.36), "calf": (0.02, 0.06, -1), "upperarm": (0.66, 0.42, -0.62), "lowerarm": (0.92, 0.16, -0.14), "hand": (0.95, 0.0, -0.1)},
}
SEDUTE = {"seduto", "seduta", "guida", "in sella"}


def aim(rig, bone, direction):
    pb = rig.pose.bones[bone]
    m = pb.matrix.copy()
    q = (m.to_3x3() @ Vector((0, 1, 0))).rotation_difference(direction)
    r = q.to_matrix() @ m.to_3x3()
    pb.matrix = Matrix.Translation(m.translation) @ r.to_4x4()
    bpy.context.view_layer.update()


# Mani a un punto preciso: (avanti, esterno, alto) in piedi dal punto fra gli occhi o dalle anche.
POLSI = {
    "cinepresa": {"d": ("occhi", 0.42, 0.12, -0.24), "s": ("occhi", 0.55, 0.12, -0.33)},
    "macchina": {"d": ("occhi", 0.3, 0.36, -0.3), "s": ("occhi", 0.3, 0.36, -0.3)},
    "seduto": {"d": ("anche", 0.95, 0.38, 0.36), "s": ("anche", 0.85, 0.3, 0.34)},
    "seduta": {"d": ("anche", 0.72, 0.1, 0.36), "s": ("anche", 0.78, 0.1, 0.4)},
    "guida": {"d": ("anche", 1.55, 0.5, 0.95), "s": ("anche", 1.55, 0.5, 0.95)},
    "in sella": {"d": ("anche", 1.62, 1.02, 0.55), "s": ("anche", 1.62, 1.02, 0.55)},
}
DORSO = {"cinepresa": (0.45, -0.25, 0.8), "macchina": (0.12, -0.3, 0.95), "guida": (0.75, -0.3, 0.5), "in sella": (0.95, -0.15, -0.25)}


def reach(rig, side, target, pole):
    """Spalla–gomito–polso verso un punto, con il gomito dalla parte di pole (legge del coseno)."""
    up, lo = rig.pose.bones[f"upperarm_{side}"], rig.pose.bones[f"lowerarm_{side}"]
    a = (lo.head - up.head).length
    b = (lo.tail - lo.head).length
    v = target - up.head
    L = min(max(v.length, 0.05), (a + b) * 0.995)
    ax = v.normalized()
    k = (a * a + L * L - b * b) / (2 * L)
    h = math.sqrt(max(0.0, a * a - k * k))
    out = (pole - ax * pole.dot(ax)).normalized()
    elbow = up.head + ax * k + out * h
    aim(rig, f"upperarm_{side}", (elbow - up.head).normalized())
    lo = rig.pose.bones[f"lowerarm_{side}"]
    aim(rig, f"lowerarm_{side}", (target - lo.head).normalized())


def pose(rig, name):
    p = POSE[name]
    if name in SEDUTE:
        aim(rig, "spine_01", d(-0.1, 0, 1))
        aim(rig, "spine_03", d(-0.02, 0, 1))
    for side, tag, sg in (("l", "s", 1), ("r", "d", -1)):
        for bone in ("thigh", "calf", "upperarm", "lowerarm", "hand"):
            f, o, u = p.get(tag, {}).get(bone) or p.get(bone) or BASE.get(bone) or (0.2, 0, -1)
            aim(rig, f"{bone}_{side}", d(f, o * sg, u))
        w = POLSI.get(name, {}).get(tag)
        if w:
            if w[0] == "occhi":
                base = rig.pose.bones["head"].head.lerp(rig.pose.bones["head"].tail, 0.42)
            else:
                base = (rig.pose.bones["thigh_l"].head + rig.pose.bones["thigh_r"].head) / 2
            reach(rig, side, base + Vector((w[2] * sg, -w[1], w[3])) / FT, d(-0.15, 0.45 * sg, -1))
            h = DORSO.get(name, (0.9, -0.35, -0.3))
            aim(rig, f"hand_{side}", d(h[0], h[1] * sg, h[2]))
        aim(rig, f"foot_{side}", d(0.85, 0.12 * sg, -0.5))
        # dita appena piegate, di più quando stringono qualcosa
        curl = 38 if name in ("cinepresa", "macchina", "guida", "in sella") else 16
        for fin in ("index", "middle", "ring", "pinky"):
            for k in (1, 2, 3):
                pb = rig.pose.bones[f"{fin}_0{k}_{side}"]
                pb.rotation_mode = "QUATERNION"
                pb.rotation_quaternion = Quaternion((1, 0, 0), math.radians(curl))
    bpy.context.view_layer.update()


def prop(name, make, color, at=(0, 0, 0)):
    """Oggetto semplice in tinta unita: parte «piatto:#colore», una sola casella dell'atlante."""
    bm = bmesh.new()
    make(bm)
    me = bpy.data.meshes.new(name)
    bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    for f in me.polygons:
        f.use_smooth = name not in ("macchina", "cinepresa")
    if not me.uv_layers:
        me.uv_layers.new()
    for x in me.uv_layers[0].data:
        x.uv = (0.5, 0.5)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return (f"piatto:{color}", o)


def _box(bm, sx, sy, sz, x=0, y=0, z=0):
    for v in bmesh.ops.create_cube(bm, size=1)["verts"]:
        v.co = Vector((v.co.x * sx + x, v.co.y * sy + y, v.co.z * sz + z))


def _cyl(bm, r1, r2, h, axis="z", segs=20):
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=h)
    m = Matrix.Rotation(math.pi / 2, 4, "X") if axis == "y" else Matrix.Identity(4)
    for v in r["verts"]:
        v.co = m @ v.co


def props(F, ec):
    out = []
    if F["posa"] == "macchina":  # 35 mm: corpo, mirino, obiettivo (metri; il viso guarda −Y)
        def cam(bm):
            _box(bm, 0.14, 0.035, 0.085)
            _box(bm, 0.045, 0.035, 0.025, z=0.05)
        out.append(prop("macchina", cam, "#26272a", ec + Vector((0, -0.075, -0.02))))
        out.append(prop("obiettivo", lambda bm: _cyl(bm, 0.03, 0.032, 0.05, "y"), "#8d9096", ec + Vector((0, -0.117, -0.025))))
    if F["posa"] == "cinepresa":
        def cine(bm):
            _box(bm, 0.05, 0.14, 0.11)
            _box(bm, 0.03, 0.03, 0.1, y=0.01, z=-0.1)
        out.append(prop("cinepresa", cine, "#3a3b3e", ec + Vector((-0.03, -0.12, -0.02))))
        out.append(prop("obiettivo", lambda bm: _cyl(bm, 0.018, 0.024, 0.05, "y"), "#a5a8ad", ec + Vector((-0.03, -0.215, -0.005))))
    if F.get("cappellino"):  # tamburello
        def pill(bm):
            _cyl(bm, 0.083, 0.076, 0.055, segs=32)
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.012, segments=3, affect="EDGES")
        n, o = prop("cappellino", pill, F["cappellino"])
        o.matrix_world = Matrix.Translation(ec + Vector((0, 0.115, 0.125))) @ Matrix.Rotation(-0.42, 4, "X")
        out.append((n, o))
    if F.get("casco"):
        def helm(bm):
            bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=0.113)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.02], context="VERTS")
            for v in bm.verts:
                v.co.y *= 1.16
        out.append(prop("casco", helm, "#e9e7e1", ec + Vector((0, 0.085, 0.032))))
        out.append(prop("visiera", lambda bm: _cyl(bm, 0.1, 0.095, 0.01, segs=28), "#17181b", ec + Vector((0, 0.035, 0.026))))
    return out


def lighten(o, name, ratio):
    """
    Semplifica una parte. Il viso non sopporta la riduzione del vestito (occhi e bocca si spostano, il volto diventa
    storto): la testa si riduce da sola e molto meno, risparmiando i lineamenti; cappelli, occhi e sopracciglia restano interi.
    """
    if ratio >= 1 or "fedora" in name or name.startswith(("eyes", "eyebrows")) or len(o.data.polygons) <= 60:
        return

    def step(group, k):
        md = o.modifiers.new("leggero", "DECIMATE")
        md.ratio = k
        if group:
            md.vertex_group = group

    if name != "pelle":
        step(None, max(ratio, 0.35) if name.startswith("hair") else ratio)
        return
    head = [d.value for d in o.data.attributes["e_testa"].data]
    pts = [v.co for v in o.data.vertices]
    hs = [p for p, h in zip(pts, head) if h]
    front, back = min(p.y for p in hs), max(p.y for p in hs)
    gh, gb = o.vertex_groups.new(name="riduci testa"), o.vertex_groups.new(name="riduci corpo")
    for i, (p, h) in enumerate(zip(pts, head)):
        if not h:
            gb.add([i], 1.0, "REPLACE")
            continue
        # 0 = non si tocca; dai lineamenti (metà anteriore) alla nuca il peso cresce
        t = max(0.0, min(1.0, (p.y - front) / (back - front) * 2 - 0.35))
        gh.add([i], 0.12 + 0.88 * t, "REPLACE")

    def faces():
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        me.calc_loop_triangles()
        att = me.attributes["e_testa"].data
        n = sum(1 for t in me.loop_triangles if sum(att[k].value for k in t.vertices) > 1.5)
        return n, len(me.loop_triangles)

    kh = max(ratio, 0.34) if ratio < 0.3 else max(ratio, 0.6)
    nh, tot = faces()
    step("riduci testa", (tot - nh * (1 - kh)) / tot)
    nh, tot = faces()
    step("riduci corpo", (nh + (tot - nh) * ratio) / tot)
    print(f"  testa {nh} triangoli, corpo {int((tot - nh) * ratio)}")


def build(fid):
    F = FIGURE[fid]
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    m = TargetService.get_default_macro_info_dict()
    m.update(gender=F.get("sesso", 1.0), age=F.get("eta", 0.6), height=F.get("altezza", 0.5), weight=F.get("peso", 0.5), muscle=F.get("muscoli", 0.45), proportions=0.6)
    r = F.get("razza", "caucasian")
    m["race"] = {k: 1.0 if k == r else 0.0 for k in ("asian", "caucasian", "african")}
    body = HumanService.create_human(macro_detail_dict=m)
    rig = HumanService.add_builtin_rig(body, "game_engine")
    parts = [("pelle", body)]

    def wear(kind, name, atype):
        path = f"{ASSETS}{kind}/{name}/"
        f = next(x for x in sorted(os.listdir(path)) if x.endswith(".mhclo"))
        o = HumanService.add_mhclo_asset(path + f, body, asset_type=atype, subdiv_levels=0, material_type="MAKESKIN")
        parts.append((f"{kind}/{name}", o))

    for c in F["abiti"]:
        wear("clothes", c, "Clothes")
    if F.get("capelli"):
        wear("hair", F["capelli"], "Hair")
    wear("eyes", "low-poly", "Eyes")
    wear("eyebrows", F.get("ciglia", "eyebrow001"), "Eyebrows")
    pose(rig, F["posa"])
    head = rig.pose.bones["head"]
    neck = rig.pose.bones["neck_01"]
    hips = [rig.pose.bones[f"thigh_{s}"].head.copy() for s in "lr"]
    hip = (hips[0] + hips[1]) / 2
    eyes_obj = next(o for n, o in parts if n.startswith("eyes/"))
    # quali vertici della pelle sono testa e collo: servono dopo i modificatori, quindi come attributo
    groups = {g.index: g.name for g in body.vertex_groups}
    heady = [1.0 if sum(g.weight for g in v.groups if groups.get(g.group) in ("head", "neck_01")) > 0.5 else 0.0 for v in body.data.vertices]
    body.data.attributes.new("e_testa", "FLOAT", "POINT")
    body.data.attributes["e_testa"].data.foreach_set("value", heady)
    dg = bpy.context.evaluated_depsgraph_get()

    ev = eyes_obj.evaluated_get(dg)
    ec = sum((ev.matrix_world @ v.co for v in ev.data.vertices), Vector()) / len(ev.data.vertices)
    origin = hip if F["posa"] in SEDUTE else Vector((0, 0, 0))

    def out(p):
        q = p - origin
        return Vector((-q.y, q.z, q.x)) * FT

    def outn(n):
        return Vector((-n.y, n.z, n.x))

    parts += props(F, ec)
    bpy.context.view_layer.update()
    # sotto cappello e casco i capelli si vedono solo dalla tesa in giù
    brim = ec.z + 0.055 if any("fedora" in n for n, _ in parts) else ec.z + 0.02 if F.get("casco") else None
    buf = bytearray()
    chunks = []
    tris = 0
    ratio = F.get("dettaglio", 1.0)
    for name, o in parts:
        lighten(o, name, ratio)
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = ev.to_mesh()
        me.calc_loop_triangles()
        uv = me.uv_layers.active.data
        mw = o.matrix_world
        nm = mw.to_3x3().inverted().transposed()
        cn = me.corner_normals
        att = me.attributes.get("e_testa")
        # la pelle si divide in testa e resto (mani, gambe), le scarpe in scarpa e calza: caselle diverse nell'atlante
        piles = {}
        for t in me.loop_triangles:
            if name.startswith("hair") and brim and sum((mw @ me.vertices[k].co).z for k in t.vertices) / 3 > brim:
                continue
            key = name
            if name == "pelle":
                key = "pelle:testa" if att and sum(att.data[k].value for k in t.vertices) > 1.5 else "pelle:corpo"
            elif "shoes" in name and sum(uv[li].uv.y for li in t.loops) / 3 > 0.79:
                key = "calza"
            piles.setdefault(key, []).append(t)
        for key, ts in piles.items():
            seen, P, N, T, I = {}, [], [], [], []
            for t in ts:
                for li in t.loops:
                    p = out(mw @ me.vertices[me.loops[li].vertex_index].co)
                    n = outn((nm @ Vector(cn[li].vector)).normalized())
                    w = uv[li].uv
                    kk = (round(p.x, 4), round(p.y, 4), round(p.z, 4), round(w.x, 4), round(w.y, 4), round(n.x, 1), round(n.y, 1), round(n.z, 1))
                    k = seen.get(kk)
                    if k is None:
                        k = seen[kk] = len(P) // 3
                        P += p[:]
                        N += n[:]
                        T += [w.x, w.y]
                    I.append(k)
            a = len(buf)
            buf += struct.pack(f"<{len(P)}f", *P) + struct.pack(f"<{len(N)}f", *N) + struct.pack(f"<{len(T)}f", *T) + struct.pack(f"<{len(I)}I", *I)
            chunks.append({"parte": key, "at": a, "v": len(P) // 3, "i": len(I)})
            tris += len(I) // 3
        ev.to_mesh_clear()
    meta = {"id": fid, "parti": chunks, "punti": {"anche": out(hip)[:], "collo": out(neck.head)[:], "testa": out(head.head)[:], "cima": out(head.tail)[:], "occhi": out(ec)[:]}}
    os.makedirs(WORK, exist_ok=True)
    open(f"{WORK}/{fid}.bin", "wb").write(buf)
    json.dump(meta, open(f"{WORK}/{fid}.json", "w"))
    print(f"FIGURA {fid}: {tris} triangoli, occhi a {out(ec).y:.2f} ft")
    if PROVA:
        render(fid, rig, ec)


def render(fid, rig, ec):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    pref = bpy.context.preferences.addons["cycles"].preferences
    pref.compute_device_type = "OPTIX"
    pref.get_devices()
    for x in pref.devices:
        x.use = x.type == "OPTIX"
    sc.cycles.device = "GPU"
    sc.cycles.samples = 24
    sc.render.resolution_x, sc.render.resolution_y = 500, 800
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.85, 0.95, 1)
    sun = bpy.data.objects.new("sole", bpy.data.lights.new("sole", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.8, 0.2, 0.6)
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 55
    cam.location = (1.7, -3.6, 1.5)
    cam.rotation_euler = (Vector((0, 0, 0.9)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = f"{WORK}/prova-{fid}.png"
    bpy.ops.render.render(write_still=True)


for f in IDS:
    build(f)
