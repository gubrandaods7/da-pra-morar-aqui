"""Perfil de quem mora no entorno: Censo 2022 do IBGE por setor censitário.

Entradas em data/raw/censo/:
  SP_setores.gpkg  malha de setores de SP com atributos básicos (pessoas, domicílios, tipo do setor)
  demografia.zip   agregados por setor, tema Demografia (idade)
Uso: python scripts/gerar_censo.py
Saída: web/public/data/censo.json, um ponto por setor da capital:
  [lon, lat, pessoas, domicílios ocupados, 0-14, 15-29, 30-59, 60+, pessoas em favela, distrito]
O ponto é o centro do retângulo do setor (setores urbanos têm poucas centenas de metros).
"""
import csv
import io
import json
import sqlite3
import struct
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw/censo"
OUT = ROOT / "web/public/data/censo.json"
SP = "3550308"


def centre(blob: bytes):
    # cabeçalho GeoPackage: "GP", versão, flags, srs_id e, se houver, o envelope [minx, maxx, miny, maxy]
    flags = blob[3]
    order = "<" if flags & 1 else ">"
    if (flags >> 1) & 7 == 0:
        return None
    minx, maxx, miny, maxy = struct.unpack(order + "4d", blob[8:40])
    return round((minx + maxx) / 2, 5), round((miny + maxy) / 2, 5)


db = sqlite3.connect(RAW / "SP_setores.gpkg")
table = db.execute("select table_name from gpkg_contents").fetchone()[0]
sectors = {}
districts = []
for code, geom, kind, district, people, homes in db.execute(
    f"select CD_SETOR, geom, CD_TIPO, NM_DIST, v0001, v0007 from '{table}' where CD_MUN = ?", (SP,)
):
    point = centre(geom)
    if not point or not people:
        continue
    if district not in districts:
        districts.append(district)
    sectors[code] = {
        "point": point,
        "people": int(people),
        "homes": int(homes or 0),
        "favela": int(people) if str(kind) == "1" else 0,
        "district": districts.index(district),
    }

# idade: V01031..V01041 = 0-4, 5-9, 10-14, 15-19, 20-24, 25-29, 30-39, 40-49, 50-59, 60-69, 70+
BANDS = {"kids": ["V01031", "V01032", "V01033"], "young": ["V01034", "V01035", "V01036"],
         "adult": ["V01037", "V01038", "V01039"], "old": ["V01040", "V01041"]}
with zipfile.ZipFile(RAW / "demografia.zip") as z:
    name = next(n for n in z.namelist() if n.endswith(".csv"))
    with z.open(name) as f:
        reader = csv.DictReader(io.TextIOWrapper(f, encoding="latin-1"), delimiter=";")
        ages = 0
        for row in reader:
            code = row.get("CD_SETOR") or row.get("CD_setor")
            if not code or not code.startswith(SP) or code not in sectors:
                continue
            num = lambda k: int(row[k]) if row.get(k, "").isdigit() else 0  # "X" = sigilo
            for band, cols in BANDS.items():
                sectors[code][band] = sum(num(c) for c in cols)
            ages += 1

points = [
    [s["point"][0], s["point"][1], s["people"], s["homes"], s.get("kids", 0), s.get("young", 0),
     s.get("adult", 0), s.get("old", 0), s["favela"], s["district"]]
    for s in sectors.values()
]
people = sum(p[2] for p in points)
aged = sum(p[4] + p[5] + p[6] + p[7] for p in points)
payload = {
    "year": 2022,
    "people": people,
    "share": {  # perfil da cidade, para comparar
        "kids": round(sum(p[4] for p in points) / aged, 3),
        "young": round(sum(p[5] for p in points) / aged, 3),
        "adult": round(sum(p[6] for p in points) / aged, 3),
        "old": round(sum(p[7] for p in points) / aged, 3),
        "favela": round(sum(p[8] for p in points) / people, 3),
        "perHome": round(people / sum(p[3] for p in points), 2),
    },
    "districts": districts,
    "points": points,
}
OUT.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
print("setores:", len(points), "| com idade:", ages, "| pessoas:", people, "| idade cobre:", round(aged / people, 3))
print("cidade:", payload["share"], "| distritos:", len(districts), "| KB:", OUT.stat().st_size // 1024)
