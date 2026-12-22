"""
Parti di dettaglio comuni ai veicoli (ss100x.py, veicoli.py): ruote, sedili trapuntati, giunture, griglie.
Ogni funzione riceve mk(nome, bmesh, materiale), che crea l'oggetto nel modo dello script che la usa.
Unità piedi; x avanti, y a sinistra, z in alto.
"""
import math

import bmesh
from mathutils import Matrix, Vector


def lathe(profile, segs, center, side=1):
    """Solido di rotazione attorno all'asse y: profile = [(raggio, scostamento verso l'esterno)]."""
    bm = bmesh.new()
    rings = []
    for r, o in profile:
        rings.append([bm.verts.new((center[0] + r * math.cos(2 * math.pi * k / segs), center[1] + side * o, center[2] + r * math.sin(2 * math.pi * k / segs))) for k in range(segs)])
    for a, b in zip(rings, rings[1:]):
        for k in range(segs):
            f = (a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k])
            bm.faces.new(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def bar(bm, a, b, r, segs=6):
    """Asta tonda fra due punti."""
    a, b = Vector(a), Vector(b)
    d = b - a
    q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    v = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=d.length)["verts"]
    m = Matrix.Translation((a + b) / 2) @ q
    for x in v:
        x.co = m @ x.co


def car_wheel(mk, x, y, z, r, w):
    s = 1 if y > 0 else -1
    c = (x, y, z)
    h = w / 2
    # pneumatico: battistrada appena bombato, spalla tonda, fianco; chiuso verso l'interno
    mk("pneumatico", lathe([(0.2, -h), (r * 0.62, -h), (r * 0.9, -h * 0.98), (r * 0.985, -h * 0.78), (r, -h * 0.4), (r, h * 0.4), (r * 0.985, h * 0.78), (r * 0.9, h * 0.98), (r * 0.62, h * 0.9), (r * 0.58, h * 0.6)], 56, c, s), "gomma")
    mk("fascia bianca", lathe([(r * 0.66, h * 0.965), (r * 0.69, h * 1.0), (r * 0.82, h * 1.01), (r * 0.84, h * 0.985)], 56, c, s), "fascia bianca")
    # coppa: disco a gradini con corona di nervature e mozzo
    mk("coppa", lathe([(r * 0.62, h * 0.86), (r * 0.61, h * 0.98), (r * 0.56, h * 1.02), (r * 0.52, h * 0.93), (r * 0.3, h * 0.96), (r * 0.27, h * 1.1), (r * 0.2, h * 1.2), (0.01, h * 1.24)], 56, c, s), "cromo")
    bm = bmesh.new()
    for k in range(30):
        a = 2 * math.pi * k / 30
        e = lambda q, o: (x + q * math.cos(a), y + s * o, z + q * math.sin(a))
        bar(bm, e(r * 0.31, h * 0.97), e(r * 0.51, h * 0.95), 0.014, 5)
    mk("nervature", bm, "cromo")


def spoke_wheel(mk, x, z, r, w):
    mk("pneumatico", lathe([(r * 0.74, -w * 0.35), (r * 0.86, -w * 0.5), (r * 0.96, -w * 0.36), (r, 0), (r * 0.96, w * 0.36), (r * 0.86, w * 0.5), (r * 0.74, w * 0.35), (r * 0.72, 0), (r * 0.74, -w * 0.35)], 48, (x, 0, z)), "gomma")
    mk("cerchio", lathe([(r * 0.75, -w * 0.3), (r * 0.7, 0), (r * 0.75, w * 0.3)], 48, (x, 0, z)), "cromo")
    bm = bmesh.new()
    for k in range(32):
        a = 2 * math.pi * k / 32
        t = a + (0.35 if k % 4 < 2 else -0.35)
        s = 1 if k % 2 else -1
        bar(bm, (x + 0.12 * math.cos(t), s * w * 0.35, z + 0.12 * math.sin(t)), (x + r * 0.72 * math.cos(a), 0, z + r * 0.72 * math.sin(a)), 0.008, 4)
    mk("raggi", bm, "cromo")
    mk("mozzo", lathe([(0.02, -w * 0.45), (0.14, -w * 0.4), (0.14, w * 0.4), (0.02, w * 0.45)], 20, (x, 0, z)), "metallo scuro")


def pleated(profile, y0, y1, pitch, depth, face):
    """
    Profilo chiuso (x, z) estruso lungo y con trapuntatura: sulle facce indicate i cannelli rientrano fra una cucitura e
    l'altra. face(x, z) → quota di trapuntatura 0–1.
    """
    n = max(2, round((y1 - y0) / pitch)) * 8
    cx = sum(p[0] for p in profile) / len(profile)
    cz = sum(p[1] for p in profile) / len(profile)
    bm = bmesh.new()
    rings = []
    for i in range(n + 1):
        y = y0 + (y1 - y0) * i / n
        edge = min(1.0, min(y - y0, y1 - y) / 0.14)
        round_ = 0.10 * (1 - math.sqrt(max(0.0, 1 - (1 - edge) ** 2)))
        g = depth * (1 - abs(math.sin(math.pi * (y - y0) / pitch)) ** 0.5)
        ring = []
        for px, pz in profile:
            d = Vector((px - cx, 0, pz - cz))
            L = d.length or 1
            k = (g * face(px, pz) + round_) / L
            ring.append(bm.verts.new((px - d.x * k, y, pz - d.z * k)))
        rings.append(ring)
    m = len(profile)
    for a, b in zip(rings, rings[1:]):
        for j in range(m):
            bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def _rounded(x0, x1, z0, z1, r, n=5):
    pts = []
    for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, 90), (x0 + r, z0 + r, 180), (x1 - r, z0 + r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def bench_seat(mk, xb0, xb1, xc0, xc1, floor, zc, zb, half, light="interni chiari", dark="interni"):
    """Divano: seduta e schienale trapuntati, con bordo scuro in alto e bracciolo centrale accennato."""
    lean = 0.16
    back = [(x - lean * (z - zc) / (zb - zc) * (1 if z > zc else 0), z) for x, z in _rounded(xb0, xb1, floor, zb, 0.13)]
    mk("schienale", pleated(back, -half, half, 0.42, 0.045, lambda x, z: 1.0 if z > zc and z < zb - 0.32 else 0.0), light)
    mk("bordo dello schienale", pleated([(x - lean, z) for x, z in _rounded(xb0 - 0.02, xb1 + 0.035, zb - 0.27, zb + 0.02, 0.1)], -half, half, 50, 0, lambda x, z: 0), dark)
    mk("seduta", pleated(_rounded(xc0 - 0.1, xc1, floor + 0.25, zc, 0.14), -half, half, 0.42, 0.045, lambda x, z: 1.0 if z > zc - 0.1 else 0.0), light)
    mk("base della seduta", pleated(_rounded(xc0, xc1 - 0.12, floor, floor + 0.32, 0.03), -half + 0.05, half - 0.05, 50, 0, lambda x, z: 0), dark)


def seam(mk, pts, r=0.011, mat="nero"):
    bm = bmesh.new()
    for a, b in zip(pts, pts[1:]):
        bar(bm, a, b, r, 5)
    mk("giuntura", bm, mat)


def grille(mk, x, y0, y1, z0, z1, rows, cols, r=0.013):
    bm = bmesh.new()
    for i in range(rows):
        z = z0 + (z1 - z0) * (i + 0.5) / rows
        bar(bm, (x, y0, z), (x, y1, z), r, 5)
    for i in range(cols + 1):
        y = y0 + (y1 - y0) * i / cols
        bar(bm, (x - 0.02, y, z0), (x - 0.02, y, z1), r * 0.8, 4)
    mk("griglia", bm, "cromo")


def handle(mk, x, y, z, s):
    bm = bmesh.new()
    bar(bm, (x - 0.26, y, z), (x + 0.2, y, z), 0.026, 8)
    for dx in (-0.24, 0.18):
        bar(bm, (x + dx, y, z), (x + dx, y - s * 0.06, z), 0.022, 6)
    mk("maniglia", bm, "cromo")
