#!/usr/bin/env python3
"""
Atlanti e file unico per le figure di umani.py: ogni figura diventa una sola mesh con una sola texture (una chiamata
di disegno), gli abiti prendono le tinte di umani_figure.py.

Uso: python3 app/blender/umani_atlante.py <assets MakeHuman> <cartella di lavoro> app/public/models/umani
Scrive <uscita>.json, <uscita>.bin e <uscita>/<figura>-<n>.webp. Servono Pillow e numpy.
"""
import glob
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from umani_figure import FIGURE  # noqa: E402

ASSETS, WORK, OUT = sys.argv[1].rstrip("/") + "/", sys.argv[2], sys.argv[3]
S = 1024
# caselle (x, y, larghezza, altezza) nell'atlante da 1024: volto e abito prendono lo spazio maggiore
TILES = {
    "abito": (0, 0, 640, 640), "testa": (640, 0, 384, 512), "capelli": (640, 512, 384, 256), "corpo": (0, 640, 320, 320),
    "scarpa": (320, 640, 256, 192), "cappello": (320, 832, 256, 192), "occhi": (576, 768, 160, 160), "sopracciglia": (736, 768, 256, 96),
}
FLAT = (736, 880)  # caselle in tinta unita, 32 px
PAD = 4
CHIOME = {"short02": None, "bob02": "#b9b3a8", "short03": "#4d3020"}
CAPPELLI = ["#4a443d", "#6b6256", "#2d2c2e"]


def rgb(h):
    return np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)], float) / 255


def texture(part, F):
    if part.startswith("pelle"):
        return next(p for p in sorted(glob.glob(f"{ASSETS}skins/{F['pelle']}/*.png")) if "diffuse" in p)
    if part.startswith("eyes"):
        return f"{ASSETS}eyes/materials/{F.get('occhi', 'brown')}_eye.png"
    c = sorted(glob.glob(f"{ASSETS}{part}/*.png"))
    return next((p for p in c if "diff" in p), c[0])


def kind(part):
    k, _, n = part.partition("/")
    fixed = {"pelle:testa": "testa", "pelle:corpo": "corpo", "hair": "capelli", "eyes": "occhi", "eyebrows": "sopracciglia"}
    return fixed.get(k) or ("scarpa" if "shoes" in n else "cappello" if "fedora" in n else "abito")


def tint(a, part, color, F):
    """Ricolora tenendo pieghe e cuciture: la luminosità della stoffa modula la tinta."""
    if not color:
        return a
    x = a[..., :3].copy()
    lum = x.mean(-1)
    sat = x.max(-1) - x.min(-1)
    H, W = lum.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    yy, xx = yy / H, xx / W
    c = rgb(color)
    if "/male_elegantsuit" in part:
        # camicia, cravatta e scarpe disegnate restano come sono
        mask = (lum < 0.3) & (sat < 0.08) & ~((xx > 0.72) & (yy > 0.46) & (yy < 0.74))
        ref = 0.16
    elif "female_elegantsuit" in part:
        # righe della camicetta sfumate: resta la forma, sparisce il motivo
        im = Image.fromarray((lum * 255).astype("uint8")).resize((W // 24, H // 24), Image.BOX).resize((W, H), Image.BICUBIC)
        lum = np.asarray(im, float) / 255 * 0.93 + lum * 0.07
        mask, ref = np.ones_like(lum, bool), 0.27
    elif "casualsuit01" in part:
        trousers = (xx > 0.36) & (xx < 0.715)
        x[trousers] = (np.clip(0.45 + 0.75 * lum / 0.3, 0.3, 1.6)[..., None] * rgb(F.get("calzoni", "#3a3b40")))[trousers]
        mask, ref = ~trousers, 0.36
    else:
        solid = a[..., 3] > 0.5
        mask, ref = np.ones_like(lum, bool), max(0.05, float(np.median(lum[solid])) if solid.any() else 0.3)
    shade = np.clip(0.35 + 0.65 * lum / ref, 0.25, 1.7)[..., None]
    x[mask] = np.clip(shade * c, 0, 1)[mask]
    return np.dstack([x, a[..., 3]])


def one(fid):
    F = FIGURE[fid]
    meta = json.load(open(f"{WORK}/{fid}.json"))
    raw = open(f"{WORK}/{fid}.bin", "rb").read()
    P, N, T, I, jobs, flats, base = [], [], [], [], [], [], 0
    for c in meta["parti"]:
        v, i, at = c["v"], c["i"], c["at"]
        p = np.frombuffer(raw, "<f4", v * 3, at).reshape(-1, 3)
        n = np.frombuffer(raw, "<f4", v * 3, at + v * 12).reshape(-1, 3)
        t = np.frombuffer(raw, "<f4", v * 2, at + v * 24).reshape(-1, 2).copy()
        ix = np.frombuffer(raw, "<u4", i, at + v * 32)
        part = c["parte"]
        if part == "calza" or part.startswith("piatto:"):
            k = len(flats)
            flats.append(part[7:] if part.startswith("piatto:") else "pelle" if F["sesso"] < 0.5 else "#1b1b1e")
            t[:] = ((FLAT[0] + (k % 8) * 32 + 16) / S, 1 - (FLAT[1] + (k // 8) * 32 + 16) / S)
        else:
            x, y, w, h = TILES[kind(part)]
            lo, hi = np.clip(t.min(0) - 0.004, 0, 1), np.clip(t.max(0) + 0.004, 0, 1)
            jobs.append((part, kind(part), lo, hi))
            u = (t - lo) / np.maximum(hi - lo, 1e-6)
            t[:, 0] = (x + PAD + u[:, 0] * (w - 2 * PAD)) / S
            t[:, 1] = 1 - (y + PAD + (1 - u[:, 1]) * (h - 2 * PAD)) / S
        P.append(p)
        N.append(n)
        T.append(t)
        I.append(ix + base)
        base += v
    P, N, T, I = map(np.concatenate, (P, N, T, I))
    # posizioni in float, normali in 8 bit, UV e indici in 16: metà del peso
    q = np.round(np.clip(N, -1, 1) * 127).astype("i1")
    geo = P.astype("<f4").tobytes() + np.column_stack([q, np.zeros(len(q), "i1")]).tobytes()
    assert len(P) < 65536, fid
    geo += np.round(np.clip(T, 0, 1) * 65535).astype("<u2").tobytes() + I.astype("<u2").tobytes()
    geo += bytes(-len(geo) % 4)
    looks, cache = [], {}
    for k, tn in enumerate(F["tinte"]):
        A = np.zeros((S, S, 4))
        skin = rgb("#c99773")
        for part, kd, lo, hi in jobs:
            f = texture(part, F)
            if f not in cache:
                im = Image.open(f).convert("RGBA")
                if im.width > 1536:
                    im = im.resize((1536, round(1536 * im.height / im.width)), Image.LANCZOS)
                cache[f] = np.asarray(im, float) / 255
            name = part.split("/")[-1]
            color = tn.get(name)
            if kd in ("capelli", "sopracciglia"):
                color = F.get("chioma") or (CHIOME.get(name) if kd == "capelli" else None)
            if kd == "cappello":
                color = CAPPELLI[k % 3]
            t1 = tint(cache[f], part, color, F)
            H, W = t1.shape[:2]
            x0, y0 = int(lo[0] * W), int((1 - hi[1]) * H)
            box = (x0, y0, max(int(hi[0] * W), x0 + 2), max(int((1 - lo[1]) * H), y0 + 2))
            x, y, w, h = TILES[kd]
            im = Image.fromarray((np.clip(t1, 0, 1) * 255).astype("uint8"), "RGBA").crop(box).resize((w - 2 * PAD, h - 2 * PAD), Image.LANCZOS)
            tile = np.pad(np.asarray(im, float) / 255, ((PAD, PAD), (PAD, PAD), (0, 0)), "edge")
            if kd in ("capelli", "sopracciglia"):
                # sotto le ciocche trasparenti il colore medio, così i bordi non diventano neri
                m = tile[..., 3] > 0.5
                if m.any():
                    tile[~m, :3] = tile[m, :3].mean(0)
            else:
                tile[..., 3] = 1
            A[y : y + h, x : x + w] = tile
            if kd == "corpo":
                skin = np.median(tile[..., :3].reshape(-1, 3), 0)
        for j, col in enumerate(flats):
            fx, fy = FLAT[0] + (j % 8) * 32, FLAT[1] + (j // 8) * 32
            A[fy : fy + 32, fx : fx + 32] = [*(skin * 0.86 if col == "pelle" else rgb(col)), 1]
        im = Image.fromarray((np.clip(A, 0, 1) * 255).astype("uint8"), "RGBA")
        if fid.startswith("p-"):
            im = im.resize((512, 512), Image.LANCZOS)
        looks.append(f"{fid}-{k + 1}.webp")
        im.save(f"{OUT}/{looks[-1]}", quality=80, method=6, alpha_quality=80)
    pts = {k: [round(x, 3) for x in v] for k, v in meta["punti"].items()}
    return geo, {"id": fid, "v": len(P), "i": len(I), "aspetti": looks, "punti": pts}


def main():
    os.makedirs(OUT, exist_ok=True)
    ids = [f for f in FIGURE if os.path.exists(f"{WORK}/{f}.json")]
    print("mancano:", [f for f in FIGURE if f not in ids] or "nessuna")
    buf, figs = bytearray(), []
    with ProcessPoolExecutor(8) as ex:
        for geo, f in ex.map(one, ids):
            figs.append({**f, "at": len(buf)})
            buf += geo
    open(OUT + ".bin", "wb").write(buf)
    head = {"units": "ft", "frame": "x avanti, y su, z sinistra", "source": "app/blender/umani.py e umani_atlante.py; corpi e abiti MakeHuman, CC0", "figure": figs}
    json.dump(head, open(OUT + ".json", "w"), separators=(",", ":"))
    tex = sum(os.path.getsize(f) for f in glob.glob(OUT + "/*.webp"))
    print(len(figs), "figure,", sum(f["i"] for f in figs) // 3, "triangoli,", round(len(buf) / 1e6, 2), "MB geometria,", round(tex / 1e6, 2), "MB texture")


if __name__ == "__main__":
    main()
