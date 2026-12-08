"""Gera escolas públicas e particulares a partir das camadas de educação do GeoSampa.

Uso: python scripts/gerar_escolas.py data/raw/escolas
Lê escolas_publicas.json, escolas_infantis.json, escolas_privadas.json e escolas_ceu.json
(GeoJSON das camadas equipamento_educacao_*).
Saída: web/public/data/escolas.json
"""
import json
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

COUNT_RADIUS = 1000
OUT = Path(__file__).resolve().parents[1] / "web/public/data/escolas.json"
NETWORK = {"ESTADUAL-SE": "Estadual", "MUNICIPAL": "Municipal", "PRIVADA": "Particular"}


def load(name):
    return json.loads((Path(sys.argv[1]) / name).read_text(encoding="utf-8-sig"))["features"]


def kind(file: str, props: dict) -> str:
    if file == "escolas_privadas.json" or props["nm_esfera_administrativa_equipamento"] == "PRIVADA":
        return "particular"
    if file == "escolas_infantis.json":
        return "infantil"
    if file == "escolas_ceu.json":
        # CEU reúne CEI, EMEI e EMEF; só a EMEF é ensino fundamental
        return "publica" if "EMEF" in (props["nm_tipo_equipamento"] or "") else "infantil"
    return "publica"


schools, seen, counts = [], set(), {}
for file in ("escolas_publicas.json", "escolas_infantis.json", "escolas_privadas.json", "escolas_ceu.json"):
    features = load(file)
    counts[file] = len(features)
    for f in features:
        if not f.get("geometry"):
            continue
        p = f["properties"]
        lon, lat = (round(c, 5) for c in f["geometry"]["coordinates"][:2])
        key = (lon, lat, p["nm_equipamento"])
        if key in seen or not (-24.01 <= lat <= -23.35 and -46.83 <= lon <= -46.36):
            continue
        seen.add(key)
        name = " ".join(p["nm_equipamento"].split())
        network = NETWORK.get(p["nm_esfera_administrativa_equipamento"], "")
        schools.append([lon, lat, kind(file, p), name, network])

kx = 111_320 * np.cos(np.radians(-23.6))
scale = np.array([kx, 110_750])
city = np.array([p[:2] for p in json.loads(OUT.with_name("celulares.json").read_text())["points"]])[::10] * scale
median = {}
for k in ("publica", "infantil", "particular"):
    tree = cKDTree(np.array([s[:2] for s in schools if s[2] == k]) * scale)
    median[k] = {
        "nearest": int(round(float(np.median(tree.query(city)[0])), -1)),
        "count": int(np.median(tree.query_ball_point(city, COUNT_RADIUS, return_length=True))),
    }

payload = {"countRadius": COUNT_RADIUS, "median": median, "schools": schools}
OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
by_kind = {k: sum(s[2] == k for s in schools) for k in median}
print("lidos:", counts, "| gravados:", len(schools), by_kind, "| medianas:", median)
