"""Contorno do município de São Paulo (IBGE, malha municipal).

Uso: python scripts/gerar_limite.py data/raw/limite/sp.json
Fonte: https://servicodados.ibge.gov.br/api/v3/malhas/municipios/3550308?formato=application/vnd.geo+json&qualidade=maxima
Saída: web/public/data/limite.json
"""
import json
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "web/public/data/limite.json"
geometry = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))["features"][0]["geometry"]
polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
rings = [[[round(x, 5), round(y, 5)] for x, y in poly[0]] for poly in polygons]
OUT.write_text(json.dumps({"rings": rings}, separators=(",", ":")), encoding="utf-8")
print(geometry["type"], len(rings), "anel(is),", sum(len(r) for r in rings), "pontos")
