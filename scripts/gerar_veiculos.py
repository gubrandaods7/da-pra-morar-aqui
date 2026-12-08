"""Agrega roubos e furtos de veículos (carro e moto) na capital.

Uso: python scripts/gerar_veiculos.py data/raw/veiculos_2026.xlsx
Saída: web/public/data/veiculos.json com [lon, lat, roubos, furtos, motos] por coordenada.
"""
import json
import sys
from pathlib import Path

import numpy as np
import openpyxl
import pandas as pd

OUT = Path(__file__).resolve().parents[1] / "web/public/data/veiculos.json"
COLS = ["ANO_BO", "NUM_BO", "NOME_DELEGACIA", "NOME_MUNICIPIO", "RUBRICA", "DESCR_OCORRENCIA_VEICULO",
        "DESCR_TIPO_VEICULO", "DATA_OCORRENCIA_BO", "LATITUDE", "LONGITUDE", "PLACA_VEICULO"]

wb = openpyxl.load_workbook(sys.argv[1], read_only=True)
ws = next(wb[n] for n in wb.sheetnames if n.upper().startswith("VEICULOS"))
rows = ws.iter_rows(values_only=True)
header = list(next(rows))
idx = [header.index(c) for c in COLS]
df = pd.DataFrame(([r[i] for i in idx] for r in rows), columns=COLS)

df = df[df["NOME_MUNICIPIO"].astype(str).str.strip().str.upper().isin(["S.PAULO", "SAO PAULO", "SÃO PAULO"])]
rubrica = df["RUBRICA"].astype(str)
df = df.assign(
    tipo=np.select([rubrica.str.startswith("Roubo"), rubrica.str.startswith("Furto")], ["roubo", "furto"], ""),
    moto=df["DESCR_TIPO_VEICULO"].astype(str).str.startswith(("Moto", "Ciclo")).astype(int),
    lat=pd.to_numeric(df["LATITUDE"].astype(str).str.replace(",", "."), errors="coerce"),
    lon=pd.to_numeric(df["LONGITUDE"].astype(str).str.replace(",", "."), errors="coerce"),
    data=pd.to_datetime(df["DATA_OCORRENCIA_BO"], errors="coerce", dayfirst=True),
)
# só o veículo levado; "Localizado" e afins são o mesmo veículo achado depois
levado = df["DESCR_OCORRENCIA_VEICULO"].astype(str).str.contains("Roubad|Furtad", case=False)
df = df[(df["tipo"] != "") & levado & (df["data"].dt.year == 2026)]
df = df[df["lat"].between(-24.01, -23.35) & df["lon"].between(-46.83, -46.36)]
# um veículo por boletim; se o boletim tiver roubo e furto do mesmo veículo, vale roubo
df = df.sort_values("tipo", ascending=False).drop_duplicates(["ANO_BO", "NUM_BO", "NOME_DELEGACIA", "PLACA_VEICULO"])

points = (
    df.assign(lat=df["lat"].round(5), lon=df["lon"].round(5))
    .groupby(["lat", "lon"])
    .agg(roubo=("tipo", lambda s: int((s == "roubo").sum())), furto=("tipo", lambda s: int((s == "furto").sum())), moto=("moto", "sum"))
    .reset_index()
)

payload = {
    "period": [df["data"].min().strftime("%d/%m/%Y"), df["data"].max().strftime("%d/%m/%Y")],
    "total": len(df),
    "motoShare": round(float(df["moto"].mean()), 3),
    "points": [[float(p.lon), float(p.lat), int(p.roubo), int(p.furto), int(p.moto)] for p in points.itertuples()],
}
OUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
print("veículos:", len(df), "| roubos:", int((df.tipo == "roubo").sum()), "| motos:", payload["motoShare"],
      "| pontos:", len(points), "| KB:", OUT.stat().st_size // 1024, "| período:", payload["period"])
