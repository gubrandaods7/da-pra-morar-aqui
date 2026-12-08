"""Agrega roubos e furtos de celular da capital para o mapa.

Uso: python scripts/gerar_celulares.py data/raw/celulares_2026.xlsx
Saída: web/public/data/celulares.json (só coordenada e contagens).
"""
import json
import sys
from pathlib import Path

import numpy as np
import openpyxl
import pandas as pd
from scipy.spatial import cKDTree

RADIUS_M = 500
HOTSPOT_MIN = 20
OUT = Path(__file__).resolve().parents[1] / "web/public/data/celulares.json"

wb = openpyxl.load_workbook(sys.argv[1], read_only=True)
frames = []
for name in wb.sheetnames:
    if name.upper().startswith("CELULAR"):
        rows = wb[name].iter_rows(values_only=True)
        header = next(rows)
        frames.append(pd.DataFrame(rows, columns=header))
df = pd.concat(frames, ignore_index=True)

df = df[df["NOME_MUNICIPIO"].astype(str).str.strip().str.upper().isin(["S.PAULO", "SAO PAULO", "SÃO PAULO"])]
rubrica = df["RUBRICA"].astype(str)
df = df.assign(
    tipo=np.select([rubrica.str.startswith("Roubo"), rubrica.str.startswith("Furto")], ["roubo", "furto"], ""),
    lat=pd.to_numeric(df["LATITUDE"].astype(str).str.replace(",", "."), errors="coerce"),
    lon=pd.to_numeric(df["LONGITUDE"].astype(str).str.replace(",", "."), errors="coerce"),
    data=pd.to_datetime(df["DATA_OCORRENCIA_BO"], errors="coerce", dayfirst=True),
)
df = df[(df["tipo"] != "") & (df["data"].dt.year == 2026)]
df = df[df["lat"].between(-24.01, -23.35) & df["lon"].between(-46.83, -46.36)]
# um boletim conta uma vez; se tiver roubo e furto, vale roubo
df = df.sort_values("tipo", ascending=False).drop_duplicates(["ANO_BO", "NUM_BO", "NOME_DELEGACIA"])

points = (
    df.assign(lat=df["lat"].round(5), lon=df["lon"].round(5))
    .pivot_table(index=["lat", "lon"], columns="tipo", aggfunc="size", fill_value=0)
    .reset_index()
)
total = (points["roubo"] + points["furto"]).to_numpy()

# projeção plana local, suficiente para distâncias dentro da cidade
kx = 111_320 * np.cos(np.radians(-23.6))
xy = np.column_stack([points["lon"] * kx, points["lat"] * 110_750])
tree = cKDTree(xy)

# referência da cidade: grade a cada 500 m, apenas onde há algum boletim no raio
gx, gy = np.meshgrid(
    np.arange(xy[:, 0].min(), xy[:, 0].max(), RADIUS_M),
    np.arange(xy[:, 1].min(), xy[:, 1].max(), RADIUS_M),
)
neighbours = tree.query_ball_point(np.column_stack([gx.ravel(), gy.ravel()]), RADIUS_M)


def percentiles(weights):
    sums = np.array([weights[i].sum() for i in neighbours if i])
    return [int(v) for v in np.percentile(sums, range(101))]


payload = {
    "period": [df["data"].min().strftime("%d/%m/%Y"), df["data"].max().strftime("%d/%m/%Y")],
    "radius": RADIUS_M,
    "hotspotMin": HOTSPOT_MIN,
    "reference": {
        "all": percentiles(total),
        "noHotspots": percentiles(np.where(total >= HOTSPOT_MIN, 0, total)),
    },
    "points": [[float(p.lon), float(p.lat), int(p.roubo), int(p.furto)] for p in points.itertuples()],
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
print("boletins:", len(df), "| pontos:", len(points), "| KB:", OUT.stat().st_size // 1024)
print("período:", payload["period"], "| mediana:", payload["reference"]["all"][50])
