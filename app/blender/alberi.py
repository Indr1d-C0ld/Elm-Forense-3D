#!/usr/bin/env python3
"""
Alberi con fogliame per Elm Forense 3D: tronco e rami rastremati, chioma di ciuffi di foglie su piani trasparenti.
Python puro (numpy, Pillow), nessun modello di terzi.

Uso: python3 app/blender/alberi.py app/public/models/alberi
- «quercia A/B/C»: querce sempreverdi a chioma larga, alte 30 ft, base del tronco nell'origine;
- «chioma»: sola chioma in una sfera di raggio 1, per la quercia davanti al deposito, che la scena posa sulla sfera di
  calcolo: ciò che si vede coincide con ciò che il banco considera ostacolo.
Le normali dei ciuffi puntano fuori dalla chioma: la luce la modella come un volume, non come tanti foglietti.
"""
import json
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
S = 1024  # atlante: a sinistra la corteccia, a destra quattro ciuffi


def leaf_atlas():
    rnd = random.Random(4)
    A = Image.new("RGBA", (S, S), (62, 78, 38, 0))
    # corteccia: solchi verticali
    npr = np.random.default_rng(2)
    n = npr.random((S, 256))
    g = Image.fromarray((n * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1))
    streak = np.asarray(g.resize((256, 64)).resize((256, S), Image.BICUBIC), float) / 255
    fine = np.asarray(g, float) / 255
    b = np.clip(0.55 + 1.6 * (streak - 0.5) + 0.7 * (fine - 0.5), 0.15, 1.1)[..., None] * np.array([112, 98, 84])
    A.paste(Image.fromarray(np.clip(b, 0, 255).astype("uint8"), "RGB"), (0, 0))
    # ciuffi: rametti con foglie piccole e strette, tonalità diverse, le ultime più chiare
    for k in range(4):
        q = 2
        T = Image.new("RGBA", (384 * q, 512 * q), (62, 78, 38, 0))
        d = ImageDraw.Draw(T)
        cx, cy = 192 * q, 256 * q
        for layer in range(3):
            for _ in range(26):
                a = rnd.random() * 2 * math.pi
                L = rnd.uniform(0.35, 1.0) * 178 * q
                x1, y1 = cx + math.cos(a) * L, cy + math.sin(a) * L * 1.28
                if layer == 0:
                    d.line([(cx, cy), (x1, y1)], fill=(66, 54, 40, 255), width=2 * q)
                for j in range(11):
                    t = 0.2 + 0.8 * (j + rnd.random()) / 11
                    px, py = cx + (x1 - cx) * t, cy + (y1 - cy) * t
                    b2 = a + rnd.uniform(-1.3, 1.3)
                    l, w = rnd.uniform(15, 25) * q, rnd.uniform(4.5, 7.5) * q
                    ex, ey = px + math.cos(b2) * l, py + math.sin(b2) * l
                    nx, ny = -math.sin(b2) * w / 2, math.cos(b2) * w / 2
                    mx, my = (px + ex) / 2, (py + ey) / 2
                    v = rnd.uniform(0.62, 0.95) + 0.14 * layer
                    base = rnd.choice([(74, 96, 42), (88, 106, 50), (62, 86, 40), (104, 112, 56)])
                    d.polygon([(px, py), (mx + nx, my + ny), (ex, ey), (mx - nx, my - ny)], fill=(*[min(255, int(c * v)) for c in base], 255))
        T = T.resize((384, 512), Image.LANCZOS)
        A.paste(T, (256 + (k % 2) * 384, (k // 2) * 512))
    a = np.asarray(A).copy()
    # sotto il trasparente un verde medio: niente aloni scuri nelle mipmap
    m = a[..., 3] < 8
    a[m, :3] = (70, 88, 42)
    return Image.fromarray(a)


class Geo:
    def __init__(self):
        self.P, self.N, self.T, self.I = [], [], [], []

    def tube(self, pts, radii, segs=9):
        base = len(self.P)
        along = 0
        up = np.array([0.0, 0.0, 1.0])
        for k, (p, r) in enumerate(zip(pts, radii)):
            p = np.array(p, float)
            q = np.array(pts[min(k + 1, len(pts) - 1)], float) - np.array(pts[max(k - 1, 0)], float)
            q /= np.linalg.norm(q) or 1
            e1 = np.cross(q, up if abs(q @ up) < 0.95 else np.array([1.0, 0, 0]))
            e1 /= np.linalg.norm(e1)
            e2 = np.cross(q, e1)
            if k:
                along += np.linalg.norm(p - np.array(pts[k - 1], float))
            for j in range(segs + 1):
                a = 2 * math.pi * j / segs
                n = e1 * math.cos(a) + e2 * math.sin(a)
                self.P.append(p + n * r)
                self.N.append(n)
                self.T.append((0.01 + 0.23 * j / segs, min(0.99, 0.01 + along / 40)))
        for k in range(len(pts) - 1):
            for j in range(segs):
                a = base + k * (segs + 1) + j
                b = a + segs + 1
                self.I += [a, a + 1, b, a + 1, b + 1, b]

    def card(self, c, n, size, rnd, center):
        """Un piano con un ciuffo; normale di luce verso l'esterno della chioma."""
        n = n / (np.linalg.norm(n) or 1)
        t = np.cross(n, np.array([rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)]))
        t /= np.linalg.norm(t) or 1
        b = np.cross(n, t)
        k = rnd.randrange(4)
        u0, v0 = (256 + (k % 2) * 384) / S, 1 - (k // 2) * 0.5
        base = len(self.P)
        for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            p = c + t * x * size * 0.42 + b * y * size * 0.56
            o = p - center
            o = o / (np.linalg.norm(o) or 1)
            o = o + np.array([0, 0, 0.35])
            self.P.append(p)
            self.N.append(o / np.linalg.norm(o))
            self.T.append((u0 + 0.004 + (x + 1) / 2 * 0.367, v0 - 0.004 - (1 - (y + 1) / 2) * 0.492))
        self.I += [base, base + 1, base + 2, base, base + 2, base + 3]

    def data(self):
        """Assi della scena: x, y in alto, z = secondo asse orizzontale."""
        P = np.array(self.P)[:, [0, 2, 1]].astype("<f4")
        N = np.array(self.N)[:, [0, 2, 1]]
        T = np.array(self.T)
        I = np.array(self.I, "<u4")
        q = np.round(np.clip(N, -1, 1) * 127).astype("i1")
        raw = P.tobytes() + np.column_stack([q, np.zeros(len(q), "i1")]).tobytes() + np.round(np.clip(T, 0, 1) * 65535).astype("<u2").tobytes()
        raw += I.astype("<u2").tobytes()
        return raw + bytes(-len(raw) % 4), len(P), len(I)


def crown(g, blobs, cards, size, rnd, center):
    """Ciuffi sulla superficie e poco sotto di più lobi: contorno irregolare, interno non vuoto."""
    w = np.array([b[1] ** 2 for b in blobs])
    w = w / w.sum()
    for _ in range(cards):
        k = rnd.choices(range(len(blobs)), w)[0]
        c, r, sq = blobs[k]
        while True:
            v = np.array([rnd.gauss(0, 1) for _ in range(3)])
            v /= np.linalg.norm(v)
            if v[2] > -0.75:
                break
        p = c + v * r * np.array([1, 1, sq]) * rnd.uniform(0.62, 1.0)
        tilt = v + np.array([rnd.gauss(0, 0.55) for _ in range(3)])
        g.card(p, tilt, size * rnd.uniform(0.8, 1.25), rnd, center)


def oak(seed, spread, cards):
    rnd = random.Random(seed)
    g = Geo()
    lean = (rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6))
    fork = (lean[0], lean[1], 8.5)
    g.tube([(0, 0, -0.6), (0, 0, 0.3), (lean[0] * 0.3, lean[1] * 0.3, 3), fork], [2.0, 1.35, 1.0, 0.95], 11)
    blobs = []
    n = 6
    for i in range(n):
        a = i / n * 2 * math.pi + rnd.uniform(-0.3, 0.3)
        r = spread * rnd.uniform(0.5, 0.68)
        z = rnd.uniform(16, 20.5)
        end = (math.cos(a) * r, math.sin(a) * r, z)
        mid = (math.cos(a) * r * 0.42 + rnd.uniform(-0.8, 0.8), math.sin(a) * r * 0.42 + rnd.uniform(-0.8, 0.8), 12.4 + rnd.uniform(-0.5, 0.8))
        g.tube([fork, mid, end], [0.72, 0.45, 0.14], 7)
        for s in (-1, 1):
            b = a + s * rnd.uniform(0.35, 0.6)
            e2 = (mid[0] + math.cos(b) * r * 0.45, mid[1] + math.sin(b) * r * 0.45, mid[2] + rnd.uniform(3, 6))
            g.tube([mid, e2], [0.3, 0.08], 5)
        blobs.append((np.array(end) + np.array([0, 0, 1.2]), rnd.uniform(5.2, 6.8), 0.72))
    blobs.append((np.array([lean[0], lean[1], 21.5]), spread * 0.52, 0.72))
    g.tube([fork, (lean[0], lean[1], 15), (lean[0], lean[1], 21)], [0.7, 0.4, 0.1], 7)
    crown(g, blobs, cards, 4.4, rnd, np.array([lean[0], lean[1], 15.0]))
    return g


def main():
    os.makedirs(OUT, exist_ok=True)
    leaf_atlas().save(f"{OUT}/alberi.webp", quality=84, method=6, alpha_quality=90)
    ball = Geo()
    rnd = random.Random(8)
    lobes = [(np.zeros(3), 0.86, 0.95)]
    for i in range(11):
        a, z = i * 2.4, rnd.uniform(-0.45, 0.6)
        r = math.sqrt(1 - z * z) * 0.6
        lobes.append((np.array([math.cos(a) * r, math.sin(a) * r, z * 0.62]), 0.36, 0.9))
    crown(ball, lobes, 900, 0.24, rnd, np.zeros(3) - np.array([0, 0, 0.2]))
    items = {"quercia A": oak(3, 16, 780), "quercia B": oak(11, 13.5, 660), "quercia C": oak(29, 18, 860), "chioma": ball}
    buf, figs = bytearray(), []
    for name, g in items.items():
        raw, v, i = g.data()
        assert v < 65536
        figs.append({"id": name, "v": v, "i": i, "at": len(buf), "aspetti": ["alberi.webp"], "punti": {}})
        buf += raw
        print(name, i // 3, "triangoli")
    open(OUT + ".bin", "wb").write(buf)
    json.dump({"units": "ft", "frame": "y in alto", "source": "app/blender/alberi.py", "figure": figs}, open(OUT + ".json", "w"), separators=(",", ":"))
    print(round(len(buf) / 1e6, 2), "MB,", round(os.path.getsize(f"{OUT}/alberi.webp") / 1e6, 2), "MB texture")


main()
