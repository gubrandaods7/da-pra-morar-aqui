"""Gera estações de metrô e trem, terminais e pontos de ônibus para o mapa.

Uso: python scripts/gerar_transporte.py data/raw/transporte
Lê estacoes.json (camadas estacao_metro, estacao_trem e terminal_onibus do GeoSampa,
já consolidadas) e, se existir, ponto_onibus.json (GeoJSON da camada ponto_onibus).
Saída: web/public/data/transporte.json
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

STOP_RADIUS = 400
OUT = Path(__file__).resolve().parents[1] / "web/public/data/transporte.json"
FIXES = {
    r"\b(De|Da|Do|Das|Dos)\b": lambda m: m.group(0).lower(),
    r"\bIi\b": "II", r"\bUsp\b": "USP", r"\bAacd\b": "AACD", r"\bMasp\b": "MASP",
    r"\bLilas\b": "Lilás", r"\bEmtu\b": "EMTU", r"\bRodoviario\b": "Rodoviário",
    r"\bTiete\b": "Tietê", r"\bCarrao\b": "Carrão", r"\bGrajau\b": "Grajaú",
    r"\bSacoma\b": "Sacomã", r"\bSao\b": "São", r"\bJoao\b": "João",
    r"\bAngela\b": "Ângela", r"\bBritania\b": "Britânia",
}


def tidy(text: str) -> str:
    for pattern, repl in FIXES.items():
        text = re.sub(pattern, repl, text)
    return text


src = Path(sys.argv[1])
stations = [
    [lon, lat, kind, tidy(name), tidy(lines)]
    for lon, lat, kind, name, lines in json.loads((src / "estacoes.json").read_text(encoding="utf-8"))
]

stops = []
stops_file = src / "ponto_onibus.json"
if stops_file.exists():
    features = json.loads(stops_file.read_text(encoding="utf-8-sig"))["features"]
    stops = sorted({(round(f["geometry"]["coordinates"][0], 5), round(f["geometry"]["coordinates"][1], 5)) for f in features})
    stops = [list(p) for p in stops]

# referência da cidade: locais com boletins (amostra), como nos outros cartões
kx = 111_320 * np.cos(np.radians(-23.6))
scale = np.array([kx, 110_750])
city = np.array([p[:2] for p in json.loads(OUT.with_name("celulares.json").read_text())["points"]])[::10] * scale

median = {}
for kind in ("metro", "trem", "terminal"):
    pts = np.array([s[:2] for s in stations if s[2] == kind]) * scale
    median[kind] = int(round(float(np.median(cKDTree(pts).query(city)[0])), -1))
if stops:
    counts = cKDTree(np.array(stops) * scale).query_ball_point(city, STOP_RADIUS, return_length=True)
    median["stops"] = int(np.median(counts))

payload = {"stopRadius": STOP_RADIUS, "median": median, "stations": stations, "stops": stops}
OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(stations), "estações e terminais |", len(stops), "pontos de ônibus | medianas:", median)
