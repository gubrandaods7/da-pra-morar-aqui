"""Valida a planilha "Celulares subtraídos" da SSP-SP.

Uso: python scripts/validar_celulares.py data/raw/celulares_2026.xlsx
"""
import sys

import openpyxl
import pandas as pd

wb = openpyxl.load_workbook(sys.argv[1], read_only=True)
print("Abas:", wb.sheetnames)

frames = []
for name in wb.sheetnames:
    if not name.upper().startswith("CELULAR"):
        continue
    rows = wb[name].iter_rows(values_only=True)
    header = next(rows)
    frames.append(pd.DataFrame(rows, columns=header))
df = pd.concat(frames, ignore_index=True)
print("Linhas:", len(df), "| Colunas:", list(df.columns))

city = df[df["NOME_MUNICIPIO"].astype(str).str.strip().str.upper().isin(["S.PAULO", "SAO PAULO", "SÃO PAULO"])].copy()
print("Linhas na capital:", len(city))

lat = pd.to_numeric(city["LATITUDE"].astype(str).str.replace(",", "."), errors="coerce")
lon = pd.to_numeric(city["LONGITUDE"].astype(str).str.replace(",", "."), errors="coerce")
empty = lat.isna() | lon.isna() | (lat == 0) | (lon == 0)
inside = lat.between(-24.01, -23.35) & lon.between(-46.83, -46.36)
print(f"Sem coordenada: {empty.mean():.1%}")
print(f"Fora da caixa da capital: {(~empty & ~inside).mean():.1%}")
print(f"Utilizáveis: {inside.mean():.1%}")

ok = city[inside].assign(lat=lat[inside], lon=lon[inside])
bo_cols = [c for c in ("ANO_BO", "NUM_BO", "NOME_DELEGACIA") if c in ok.columns]
print("Chave de boletim:", bo_cols)
bos = ok.drop_duplicates(bo_cols)
print("Boletins únicos utilizáveis:", len(bos))
per_point = bos.groupby(["lat", "lon"]).size()
heavy = per_point[per_point >= 20]
print(f"Pontos com 20+ boletins: {len(heavy)} ({heavy.sum() / len(bos):.1%} dos boletins)")

dates = pd.to_datetime(city["DATA_OCORRENCIA_BO"], errors="coerce", dayfirst=True)
print("Ocorrências de 2026 por mês:")
print(dates[dates.dt.year == 2026].dt.month.value_counts().sort_index().to_string())
print(f"Datas anteriores a 2026: {(dates.dt.year < 2026).mean():.1%}")
if "RUBRICA" in city:
    print(city["RUBRICA"].value_counts().head(6).to_string())
