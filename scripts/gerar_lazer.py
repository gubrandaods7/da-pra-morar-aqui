"""Gera parques, shoppings, cultura, esporte e feiras livres a partir do GeoSampa.

Uso: python scripts/gerar_lazer.py data/raw/lazer
Lê arquivos compactos extraídos das camadas do GeoSampa pelo navegador (o proxy bloqueia o WFS):
  shopping.json  equipamento_shopping_center: [lon, lat, nome, lojas, salas de cinema] (centro do polígono)
  parques.json   pde_parque_municipal, só "Existente": [nome, categoria, anéis simplificados]
  culture.json   equipamento_cultura_{bibliotecas,espacos_culturais,museus,teatro_cinema_show}: [lon, lat, tipo, nome]
  sport.json     equipamento_esporte_{centro_esportivo,clubesdacomunidade,clubes}: [lon, lat, tipo, nome]
  markets.json   equipamento_feira_livre: [lon, lat, nome, dia]
Saída: web/public/data/lazer.json
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

COUNT_RADIUS_M = 1000
RAW = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[1] / "web/public/data/lazer.json"

KEEP_UPPER = {"CEU", "CEE", "CDC", "SP", "JK", "D&D", "SESC", "MASP", "CCSP", "II", "III", "IV"}
SMALL = {"de", "da", "do", "das", "dos", "e", "a", "o"}


def tidy(name: str) -> str:
    """Tira o caixa alta dos nomes que vêm todos em maiúsculas."""
    name = re.sub(r"^\d+\s+", "", re.sub(r"\s+", " ", name).strip())  # alguns cinemas trazem um código na frente
    if not name.isupper():
        return name
    words = []
    for i, word in enumerate(name.split(" ")):
        lower = word.lower()
        if word in KEEP_UPPER:
            words.append(word)
        elif i and lower in SMALL:
            words.append(lower)
        else:
            words.append(lower.capitalize())
    return " ".join(words)


load = lambda name: json.loads((RAW / name).read_text(encoding="utf-8"))

CULTURE = {"b": "biblioteca", "c": "centro_cultural", "m": "museu", "t": "palco", "n": "palco"}
SPORT = {"e": "esporte", "d": "esporte", "l": "clube"}
DAYS = {"DOM": "domingo", "SEG": "segunda", "TER": "terça", "QUA": "quarta", "QUI": "quinta", "SEX": "sexta", "SAB": "sábado"}

places = [[lon, lat, "shopping", tidy(name), shops] for lon, lat, name, shops, _ in load("shopping.json")]
places += [[lon, lat, CULTURE[k], tidy(name), ""] for lon, lat, k, name in load("culture.json")]
places += [[lon, lat, SPORT[k], tidy(name), ""] for lon, lat, k, name in load("sport.json")]
places += [[lon, lat, "feira", tidy(name), DAYS.get(day, day.lower())] for lon, lat, name, day in load("markets.json")]
parks = [[name, category, rings] for name, category, rings in load("parques.json") if rings]

# referência: locais urbanos (os que têm boletins de celular)
kx = 111_320 * np.cos(np.radians(-23.6))
scale = np.array([kx, 110_750])
city = np.array([p[:2] for p in json.loads(OUT.with_name("celulares.json").read_text())["points"]])[::10] * scale


def densify(ring, step_m=25):
    """Pontos a cada ~25 m ao longo do contorno, para medir a distância até a borda do parque."""
    pts = np.array(ring) * scale
    out = []
    for a, b in zip(pts[:-1], pts[1:]):
        n = max(1, int(np.hypot(*(b - a)) // step_m))
        out.extend(a + (b - a) * t for t in np.linspace(0, 1, n, endpoint=False))
    out.append(pts[-1])
    return out


median = {}
edge = np.array([p for _, _, rings in parks for ring in rings for p in densify(ring)])
median["parque"] = int(np.median(cKDTree(edge).query(city)[0]))
groups = {
    "shopping": {"shopping"},
    "cultura": {"biblioteca", "centro_cultural", "museu", "palco"},
    "esporte": {"esporte"},
    "feira": {"feira"},
}
for key, kinds in groups.items():
    tree = cKDTree(np.array([p[:2] for p in places if p[2] in kinds]) * scale)
    nearest = tree.query(city)[0]
    within = np.array([len(i) for i in tree.query_ball_point(city, COUNT_RADIUS_M)])
    median[key] = {"nearest": int(np.median(nearest)), "count": int(np.median(within))}

payload = {"countRadius": COUNT_RADIUS_M, "median": median, "parks": parks, "places": places}
OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
counts = {k: sum(1 for p in places if p[2] == k) for k in sorted({p[2] for p in places})}
print(len(parks), "parques |", counts)
print("medianas:", median)
