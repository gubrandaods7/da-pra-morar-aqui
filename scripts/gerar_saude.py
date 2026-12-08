"""Extrai UBS, hospitais e pronto atendimento ativos da capital a partir do CNES.

Uso: python scripts/gerar_saude.py data/raw/cnes/cnes.zip
Saída: web/public/data/saude.json
"""
import json
import sys
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parents[1] / "web/public/data/saude.json"
CRIME = OUT.with_name("celulares.json")
KINDS = {"1": "ubs", "2": "ubs", "5": "hospital", "7": "hospital", "20": "urgencia", "21": "urgencia", "73": "urgencia"}

with zipfile.ZipFile(sys.argv[1]) as z:
    df = pd.read_csv(z.open("cnes_estabelecimentos.csv"), sep=";", encoding="latin-1", dtype=str)

df = df[(df["CO_IBGE"] == "355030") & df["CO_MOTIVO_DESAB"].isna()]
df = df.assign(kind=df["TP_UNIDADE"].map(KINDS), sus=df["CO_AMBULATORIAL_SUS"] == "SIM")
df = df.dropna(subset=["kind"])
# posto e centro de saúde só contam como UBS quando atendem pelo SUS
df = df[(df["kind"] != "ubs") | df["sus"]]
# hospital privado com algum convênio SUS não é porta aberta: para hospital, exige
# natureza jurídica de administração pública (grupo 1)
publico = df["CO_NATUREZA_JUR"].fillna("").str.startswith("1")
df = df.assign(sus=df["sus"] & ((df["kind"] != "hospital") | publico))

df = df.assign(
    lat=pd.to_numeric(df["NU_LATITUDE"], errors="coerce"),
    lon=pd.to_numeric(df["NU_LONGITUDE"], errors="coerce"),
)
valid = df["lat"].between(-24.01, -23.35) & df["lon"].between(-46.83, -46.36)
for kind, group in df.assign(valid=valid).groupby("kind"):
    print(f"{kind}: {len(group)} ativos, {group['sus'].sum()} SUS, {1 - group['valid'].mean():.1%} sem coordenada válida")
df = df[valid]

# referência da cidade: distância à unidade SUS mais próxima, nos locais com boletins
kx = 111_320 * np.cos(np.radians(-23.6))
city = np.array([[p[0] * kx, p[1] * 110_750] for p in json.loads(CRIME.read_text())["points"]])
city = city[::10]
median = {}
for kind in ("ubs", "hospital", "urgencia"):
    s = df[(df["kind"] == kind) & df["sus"]]
    dist, _ = cKDTree(np.column_stack([s["lon"] * kx, s["lat"] * 110_750])).query(city)
    median[kind] = int(round(float(np.median(dist)), -1))

payload = {
    "median": median,
    "places": [
        [round(float(r.lon), 5), round(float(r.lat), 5), r.kind, int(r.sus), r.NO_FANTASIA]
        for r in df.itertuples()
    ],
}
OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("gravados:", len(payload["places"]), "| medianas (m):", median)
