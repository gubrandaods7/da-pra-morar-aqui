"""Gera os pontos de alagamento a partir da camada do GeoSampa.

Uso: python scripts/gerar_alagamento.py data/raw/alagamento/alagamento.json
Saída: web/public/data/alagamento.json
"""
import json
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

RADIUS_M = 500
OUT = Path(__file__).resolve().parents[1] / "web/public/data/alagamento.json"

features = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))["features"]
points = [[round(c, 5) for c in f["geometry"]["coordinates"][:2]] for f in features]
dates = sorted(f["properties"]["dt_ocorrencia"][:10] for f in features)

# referência: parcela dos locais urbanos (os que têm boletins) sem nenhum registro no raio
kx = 111_320 * np.cos(np.radians(-23.6))
scale = np.array([kx, 110_750])
city = np.array([p[:2] for p in json.loads(OUT.with_name("celulares.json").read_text())["points"]])[::10]
dist, _ = cKDTree(np.array(points) * scale).query(city * scale)

br = lambda d: "/".join(reversed(d.split("-")))
payload = {
    "period": [br(dates[0]), br(dates[-1])],
    "radius": RADIUS_M,
    "shareWithout": int(round(float((dist > RADIUS_M).mean()) * 100)),
    "points": points,
}
OUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
print(len(points), "ocorrências |", payload["period"], "| sem registro no raio:", payload["shareWithout"], "%")
