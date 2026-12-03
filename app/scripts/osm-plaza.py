#!/usr/bin/env python3
"""
Genera app/src/forense/osmplaza.ts dagli edifici e dalle strade di OpenStreetMap intorno a Dealey Plaza.

Uso: python3 -I app/scripts/osm-plaza.py <plaza.json di Overpass> app/src/forense/osmplaza.ts

plaza.json (non versionato, in work/osm) viene da https://overpass-api.de/api/interpreter con:
  [out:json];(way[building](B);relation[building](B);way[highway](B);way[railway](B);way[bridge](B);
  way[leisure](B);way[historic](B);way[barrier](B);way[natural](B);way[landuse](B);way[amenity=parking](B);
  way[man_made](B););out body geom;
  dove B = 32.7765,-96.8125,32.7815,-96.8050

Trasformazione: proiezione equirettangolare locale in piedi, rotazione sulla rotta della corda di Elm (212,5°),
angolo SE del deposito di libri (vertice OSM 32.7796613, -96.808271) sulla volata del banco. Con questa posa
l'asse di Elm in OSM sta sulla curva del banco con uno scarto medio di 1,2 ft (massimo 1,9 ft).
Dati © OpenStreetMap contributors, ODbL.
"""
import json, math, sys

R = math.pi / 180
FT = 3.28084
LAT0, LON0 = 32.7790, -96.8085
CORNER = (32.7796613, -96.808271)
MUZZLE = (-24.46, 18.75)
BEARING = 212.5

def en(lat, lon):
    return ((lon - LON0) * 111320 * math.cos(LAT0 * R) * FT, (lat - LAT0) * 110574 * FT)

C = en(*CORNER)
th = BEARING * R
US = (math.sin(th), math.cos(th))
UY = (math.sin(th + math.pi / 2), math.cos(th + math.pi / 2))

def plaza(lat, lon):
    e, n = en(lat, lon)
    e, n = e - C[0], n - C[1]
    return (round(e * US[0] + n * US[1] + MUZZLE[0], 1), round(e * UY[0] + n * UY[1] + MUZZLE[1], 1))

# Edifici presenti nel 1963 (esclusi: museo dell'Olocausto 2019, Hyatt 1978, tribunale Allen 1966, centro visitatori
# del deposito, parcheggi multipiano). Materiale: rosso = mattone rosso, giallo = mattone chiaro, pietra = granito/arenaria.
KEEP = {
    727595366: ("Texas School Book Depository", "rosso"),
    727591237: ("Dal-Tex", "bruno"),
    727591238: (None, "rosso"),
    727591239: (None, "giallo"),
    727591240: (None, "rosso"),
    727600552: ("County Records", "pietra"),
    727600553: (None, "giallo"),
    727600554: ("Isolato Elm–Houston sud-est", "giallo"),  # senza nome in OSM: non identificato con certezza
    27940349: ("Old Red Courthouse", "arenaria"),
    27940244: ("Purse Building", "rosso"),
}
PERGOLAS = [471938571, 763162034, 763162035]
POOLS = [610131551, 610131552]
PARK = 138670473
PARKING = [419522524, 421594110]
FENCE = 763162036
# Elm nel tratto della piazza la disegna il banco (curva posata sul rilievo)
ELM_BANCO = {143940200, 102686403, 102686354, 9991197}
ROAD_KINDS = {"secondary", "tertiary", "unclassified", "residential", "secondary_link", "primary"}

def ring(geom):
    pts = [plaza(p["lat"], p["lon"]) for p in geom]
    if len(pts) > 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    return pts

# Tratti di Elm, Main e Commerce sotto il ponte ferroviario (layer −1): i loro estremi danno le facce est e ovest
# della Triple Underpass.
UNDER = [102686403, 102686379, 102686368]


def underpass(by):
    east, west = [], []
    for i in UNDER:
        pts = ring(by[i]["geometry"])
        a, b = (pts[0], pts[-1]) if pts[0][0] < pts[-1][0] else (pts[-1], pts[0])
        east.append(a)
        west.append(b)
    return {"east": east, "west": west}


def main(src, out):
    els = json.load(open(src))["elements"]
    by = {e["id"]: e for e in els if e["type"] == "way"}
    buildings = []
    for i, (name, mat) in KEEP.items():
        e = by[i]
        t = e.get("tags", {})
        h = float(t["height"]) * FT if "height" in t else None
        lv = int(t["building:levels"]) if "building:levels" in t else None
        if i == 27940349:
            h, lv = 80.0, 4  # Old Red: senza altezza in OSM; corpo principale a quattro piani
        if h is None:
            h = (lv or 4) * 13 + 4
        if lv is None:
            lv = max(1, round((h - 4) / 13))
        buildings.append({"id": i, "name": name or t.get("name"), "h": round(h, 1), "floors": lv, "mat": mat, "pts": ring(e["geometry"])})
    roads = []
    for e in els:
        t = e.get("tags", {})
        if e["type"] != "way" or t.get("highway") not in ROAD_KINDS or e["id"] in ELM_BANCO:
            continue
        pts = ring(e["geometry"])
        if not any(-560 < s < 820 and -600 < y < 520 for s, y in pts):
            continue
        lanes = int(t.get("lanes", "2").split(";")[0])
        roads.append({"name": t.get("name") or "", "w": lanes * 11 + 4, "pts": pts})
    data = {
        "buildings": buildings,
        "pergolas": [ring(by[i]["geometry"]) for i in PERGOLAS],
        "pools": [ring(by[i]["geometry"]) for i in POOLS],
        "park": ring(by[PARK]["geometry"]),
        "parking": [ring(by[i]["geometry"]) for i in PARKING],
        "fence": [plaza(p["lat"], p["lon"]) for p in by[FENCE]["geometry"]],
        "roads": roads,
        "underpass": underpass(by),
    }
    head = """/**
 * Dealey Plaza da OpenStreetMap, nel sistema del banco (s lungo la corda di Elm, y verso la finestra, piedi).
 * Generato da app/scripts/osm-plaza.py: non modificare a mano.
 *
 * Dati © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright), scaricati il 3 dicembre 2026.
 * Posa: angolo SE del deposito sulla volata del banco, rotta della corda 212,5°; l'asse di Elm in OSM cade sulla
 * curva del banco con uno scarto medio di 1,2 ft. Solo edifici presenti nel 1963. Altezze da OSM (tag height o
 * piani); usati dalla scena e, dal 3 dicembre 2026, dal calcolo (ostruzioni, staccionata, cordolo, Dal-Tex: plazaosm.ts).
 */
export type P2 = [number, number];
export interface OsmBuilding { id: number; name: string | null; h: number; floors: number; mat: "rosso" | "bruno" | "giallo" | "pietra" | "arenaria"; pts: P2[] }
export interface OsmRoad { name: string; w: number; pts: P2[] }
export interface OsmPlaza { buildings: OsmBuilding[]; pergolas: P2[][]; pools: P2[][]; park: P2[]; parking: P2[][]; fence: P2[]; roads: OsmRoad[]; underpass: { east: P2[]; west: P2[] } }

"""
    body = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    open(out, "w").write(head + "export const OSM_PLAZA: OsmPlaza = " + body + ";\n")
    print(len(buildings), "edifici,", len(roads), "strade,", len(body), "byte")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
