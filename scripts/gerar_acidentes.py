"""Gera os acidentes de trânsito com vítimas da capital a partir do Infosiga (Detran-SP).

Uso: python scripts/gerar_acidentes.py data/raw/acidentes/dados_infosiga.zip
Saída: web/public/data/acidentes.json

Entram só sinistros com vítima (fatal e não fatal), que têm boletim de ocorrência.
As "notificações" ficam de fora: não têm boletim e quase nunca trazem coordenada.
Janela: os 12 meses mais recentes da base.
"""
import json
import sys
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

RADIUS_M = 300
CAPITAL = 3550308
OUT = Path(__file__).resolve().parents[1] / "web/public/data/acidentes.json"

with zipfile.ZipFile(sys.argv[1]) as z:
    name = max(n for n in z.namelist() if n.startswith("sinistros_"))  # o arquivo mais recente
    with z.open(name) as f:
        df = pd.read_csv(
            f,
            sep=";",
            encoding="latin-1",
            decimal=",",
            usecols=["tipo_registro", "data_sinistro", "latitude", "longitude", "cod_ibge", "tp_sinistro_atrop_pedestre"],
            low_memory=False,
        )

df = df[(df.cod_ibge == CAPITAL) & df.tipo_registro.isin(["SINISTRO FATAL", "SINISTRO NAO FATAL"])].copy()
df["data"] = pd.to_datetime(df.data_sinistro, dayfirst=True)
last = df.data.max()
start = (last.to_period("M") - 11).to_timestamp()
df = df[df.data >= start]
total = len(df)
df = df[df.latitude.between(-24.1, -23.3) & df.longitude.between(-46.9, -46.3)]

points = [
    [round(lon, 5), round(lat, 5), int(fatal), int(ped)]
    for lon, lat, fatal, ped in zip(
        df.longitude, df.latitude, df.tipo_registro.eq("SINISTRO FATAL"), df.tp_sinistro_atrop_pedestre.eq("S")
    )
]

# referência: quantos acidentes há no raio dos locais urbanos (os que têm boletins de celular)
kx = 111_320 * np.cos(np.radians(-23.6))
scale = np.array([kx, 110_750])
city = np.array([p[:2] for p in json.loads(OUT.with_name("celulares.json").read_text())["points"]])[::10]
tree = cKDTree(np.array([p[:2] for p in points]) * scale)
counts = np.array([len(i) for i in tree.query_ball_point(city * scale, RADIUS_M)])

payload = {
    "period": [start.strftime("%m/%Y"), last.strftime("%m/%Y")],
    "radius": RADIUS_M,
    "median": int(np.median(counts)),
    "p90": int(np.percentile(counts, 90)),
    "missing": int(round((1 - len(points) / total) * 100)),
    "points": points,
}
OUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
print(
    f"{len(points)} de {total} acidentes com local ({len(points) / total:.0%}) | {payload['period']} |",
    f"fatais: {sum(p[2] for p in points)} | atropelamentos: {sum(p[3] for p in points)} |",
    f"mediana no raio: {payload['median']} | p90: {payload['p90']}",
)
