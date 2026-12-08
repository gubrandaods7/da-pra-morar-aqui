"""Árvores de calçada (arborização viária, GeoSampa), somadas numa grade de ~100 m.

Entrada: data/raw/arvores/arvores.json, extrato feito no navegador (o GeoSampa não responde pelo proxy):
  {"cell": [0.001, 0.0009], "total": n, "cells": [[i, j, árvores], ...]}
  i = floor(lon / 0.001), j = floor(lat / 0.0009): células de ~100 x 100 m.
Uso: python scripts/gerar_arvores.py
Saída: web/public/data/arvores.json com [lon, lat, árvores] no centro de cada célula.

Se existir data/raw/arvores/pontos.json (cada árvore, em inteiros de 1e-5 grau: o primeiro ponto absoluto e
os demais como diferença do anterior), gera também web/public/data/arvores_pontos.json, que o mapa usa de perto.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
raw = json.loads((ROOT / "data/raw/arvores/arvores.json").read_text(encoding="utf-8"))
dx, dy = raw["cell"]
points = [[round((i + 0.5) * dx, 5), round((j + 0.5) * dy, 5), c] for i, j, c in raw["cells"]]
total = sum(p[2] for p in points)
assert total == raw["total"], (total, raw["total"])

OUT = ROOT / "web/public/data/arvores.json"
OUT.write_text(json.dumps({"total": total, "cell": 100, "points": points}, separators=(",", ":")), encoding="utf-8")
counts = sorted(p[2] for p in points)
print("árvores:", total, "| células:", len(points), "| KB:", OUT.stat().st_size // 1024)
print("árvores por célula p50/p90/máx:", counts[len(counts) // 2], counts[int(len(counts) * 0.9)], counts[-1])

pontos = ROOT / "data/raw/arvores/pontos.json"
if pontos.exists():
    deltas = json.loads(pontos.read_text(encoding="utf-8"))
    assert len(deltas) == 2 * total, (len(deltas) // 2, total)
    OUT2 = ROOT / "web/public/data/arvores_pontos.json"
    OUT2.write_text(json.dumps({"count": total, "deltas": deltas}, separators=(",", ":")), encoding="utf-8")
    print("pontos:", total, "| KB:", OUT2.stat().st_size // 1024)
