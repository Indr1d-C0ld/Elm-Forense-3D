"""
Esportazione comune degli script Blender di Elm Forense 3D: un JSON (parti, materiali, offset) e un binario
(Float32 posizioni e normali, Uint32 indici), letti dalla scena senza loader esterni (src/scene/carmodel.ts).

Assi: Blender (x avanti, y sinistra, z su) → scena (x avanti, y su, z sinistra). Lo scambio di assi specchia la
geometria, ma la scena è sinistrorsa: con l'ordine originale dei vertici le facce restano rivolte all'esterno
(prodotto dei lati opposto alla normale, come nelle forme di Babylon). Le normali sono quelle d'angolo (spigoli vivi dove lo dice lo smoothing).
Ogni oggetto può avere la proprietà "asset": raggruppa le parti di uno stesso modello nel file.
"""
import json
import struct

import bpy
from mathutils import Vector


def export_scene(out, mats, extra=None):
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
            mname = me.materials[mi].name if mi < len(me.materials) and me.materials[mi] else next(iter(mats))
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
                        pos += [p.x, p.z, p.y]
                        nrm += [n.x, n.z, n.y]
                    corners.append(k)
                idx += corners
            pad4()
            po = len(buf)
            buf += struct.pack(f"<{len(pos)}f", *pos)
            no = len(buf)
            buf += struct.pack(f"<{len(nrm)}f", *nrm)
            io = len(buf)
            buf += struct.pack(f"<{len(idx)}I", *idx)
            chunks.append({"name": obj.name, "asset": obj.get("asset", ""), "material": mname, "vertices": len(pos) // 3, "indices": len(idx), "positions": po, "normals": no, "index": io})
        ev.to_mesh_clear()

    meta = {"units": "ft", "materials": mats, "chunks": chunks, **(extra or {})}
    with open(out + ".bin", "wb") as f:
        f.write(buf)
    with open(out + ".json", "w") as f:
        json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))
    tri = sum(c["indices"] for c in chunks) // 3
    print(f"{out}: {len(chunks)} parti, {tri} triangoli, {len(buf) / 1e6:.2f} MB")
