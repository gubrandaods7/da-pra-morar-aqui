"""Polígonos dos setores censitários da capital, para a camada de densidade.

Entrada: data/raw/censo/SP_setores.gpkg (malha do Censo 2022 com atributos, IBGE)
Uso: python scripts/gerar_setores.py
Saída: web/public/data/setores.json
  districts: nomes dos distritos
  sectors:   [moradores por km², moradores, índice do distrito, anéis]
  Cada anel vem em inteiros de 1e-5 grau: o primeiro ponto absoluto, os demais como diferença do anterior.
  Os contornos são simplificados (Douglas-Peucker, ~5 m).
"""
import json
import sqlite3
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web/public/data/setores.json"
SP = "3550308"
EPS = 5e-5  # graus, ~5 m
ENVELOPE = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}


def rings_of(blob: bytes):
    """Lê Polygon ou MultiPolygon do WKB que segue o cabeçalho GeoPackage."""
    flags = blob[3]
    pos = 8 + ENVELOPE[(flags >> 1) & 7]

    def read(fmt, size):
        nonlocal pos, order
        value = struct.unpack_from(order + fmt, blob, pos)
        pos += size
        return value

    def polygon():
        (n,) = read("I", 4)
        out = []
        for _ in range(n):
            (m,) = read("I", 4)
            pts = struct.unpack_from(order + f"{2 * m}d", blob, pos)
            advance(16 * m)
            out.append(list(zip(pts[0::2], pts[1::2])))
        return out

    def advance(n):
        nonlocal pos
        pos += n

    def header():
        nonlocal order
        order = "<" if blob[pos] == 1 else ">"
        advance(1)
        (kind,) = read("I", 4)
        return kind % 1000

    order = "<"
    kind = header()
    if kind == 3:
        return polygon()
    if kind == 6:
        (n,) = read("I", 4)
        out = []
        for _ in range(n):
            header()
            out.extend(polygon())
        return out
    return []


def simplify(points, eps):
    if len(points) < 4:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = points[a], points[b]
        dx, dy = bx - ax, by - ay
        norm = (dx * dx + dy * dy) ** 0.5
        best, index = 0.0, None
        for i in range(a + 1, b):
            px, py = points[i]
            # anel fechado: a base tem comprimento zero, então mede a distância ao ponto
            d = abs(dy * (px - ax) - dx * (py - ay)) / norm if norm else ((px - ax) ** 2 + (py - ay) ** 2) ** 0.5
            if d > best:
                best, index = d, i
        if index is not None and best > eps:
            keep[index] = True
            stack += [(a, index), (index, b)]
    return [p for p, k in zip(points, keep) if k]


def encode(ring):
    ints = [(round(x * 1e5), round(y * 1e5)) for x, y in ring]
    out = [ints[0][0], ints[0][1]]
    for (x0, y0), (x1, y1) in zip(ints, ints[1:]):
        if (x1, y1) != (x0, y0):
            out += [x1 - x0, y1 - y0]
    return out


db = sqlite3.connect(ROOT / "data/raw/censo/SP_setores.gpkg")
table = db.execute("select table_name from gpkg_contents").fetchone()[0]
districts, sectors, vertices = [], [], 0
for geom, district, people, area in db.execute(
    f"select geom, NM_DIST, v0001, AREA_KM2 from '{table}' where CD_MUN = ?", (SP,)
):
    rings = []
    for ring in rings_of(geom):
        small = simplify(ring, EPS)
        if len(small) >= 4:
            rings.append(encode(small))
            vertices += len(small)
    if not rings:
        continue
    if district not in districts:
        districts.append(district)
    people = int(people or 0)
    sectors.append([round(people / area) if area else 0, people, districts.index(district), rings])

OUT.write_text(json.dumps({"districts": districts, "sectors": sectors}, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
densities = sorted(s[0] for s in sectors if s[1])
print("setores:", len(sectors), "| vértices:", vertices, "| KB:", OUT.stat().st_size // 1024)
print("densidade p25/p50/p75/p90:", [densities[int(len(densities) * q)] for q in (0.25, 0.5, 0.75, 0.9)])
