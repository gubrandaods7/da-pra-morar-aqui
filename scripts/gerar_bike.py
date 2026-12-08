"""Ciclovias, ciclofaixas, ciclorrotas e bicicletários (GeoSampa).

Entrada: data/raw/bike/bike.json, extrato compacto das camadas geoportal:via_bicicleta e
geoportal:bicicletario_paraciclo (lido no navegador, porque o GeoSampa não responde pelo proxy).
Saída: web/public/data/bike.json
"""
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web/public/data/bike.json"
raw = json.loads((ROOT / "data/raw/bike/bike.json").read_text(encoding="utf-8"))
KX, KY = 111_320 * np.cos(np.radians(-23.6)), 110_750

lanes = []
for kind, name, parts in raw["lanes"]:
    for part in parts:
        if len(part) >= 2:
            lanes.append([kind, (name or "").strip().title(), part])

# distância mediana da cidade até a via de bicicleta mais próxima (vértices a cada ~20 m)
dense = []
for _, _, line in lanes:
    p = np.array(line)
    for a, b in zip(p[:-1], p[1:]):
        n = max(1, int(np.hypot((b[0] - a[0]) * KX, (b[1] - a[1]) * KY) // 20))
        dense.extend(a + (b - a) * t for t in np.linspace(0, 1, n, endpoint=False))
tree = cKDTree(np.array(dense) * [KX, KY])
cel = json.loads((ROOT / "web/public/data/celulares.json").read_text(encoding="utf-8"))["points"][::10]
d, _ = tree.query(np.array([[p[0], p[1]] for p in cel]) * [KX, KY])

payload = {
    "median": int(np.median(d)),
    "km": {k: round(sum(np.hypot(np.diff(np.array(l)[:, 0]) * KX, np.diff(np.array(l)[:, 1]) * KY).sum()
                        for kk, _, l in lanes if kk == k) / 1000) for k in sorted({l[0] for l in lanes})},
    "lanes": lanes,
    "racks": [[lon, lat, kind.lower(), (name or "").strip().title(), spots] for lon, lat, kind, name, spots in raw["racks"]],
}
OUT.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
print("trechos:", len(lanes), "| km:", payload["km"], "| bicicletários:", len(payload["racks"]),
      "| mediana:", payload["median"], "m | KB:", OUT.stat().st_size // 1024)
