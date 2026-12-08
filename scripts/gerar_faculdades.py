"""Gera as faculdades públicas e particulares com curso presencial na capital (Censo da Educação Superior, INEP).

Uso: python scripts/gerar_faculdades.py data/raw/faculdades/censo_superior_2024.zip
Saída: web/public/data/faculdades.json

O censo traz o endereço da sede de cada instituição, não de cada campus. Entram as instituições
com sede na capital e pelo menos um curso presencial aqui (99,8% das matrículas presenciais).
O endereço vira coordenada pelo Nominatim (OpenStreetMap), uma consulta por segundo,
guardada em geocode.json ao lado do zip para não repetir.
"""
import io
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

CAPITAL = 3550308
COUNT_RADIUS_M = 2000
PUBLIC = {1, 2, 3}  # federal, estadual, municipal
ZIP = Path(sys.argv[1])
CACHE = ZIP.with_name("geocode.json")
OUT = Path(__file__).resolve().parents[1] / "web/public/data/faculdades.json"

with zipfile.ZipFile(ZIP) as z:
    base = next(n for n in z.namelist() if n.endswith("/dados/MICRODADOS_ED_SUP_IES_2024.CSV")).rsplit("/", 1)[0]
    ies = pd.read_csv(z.open(f"{base}/MICRODADOS_ED_SUP_IES_2024.CSV"), sep=";", encoding="latin-1", low_memory=False)
    courses = pd.read_csv(
        z.open(f"{base}/MICRODADOS_CADASTRO_CURSOS_2024.CSV"),
        sep=";",
        encoding="latin-1",
        usecols=["CO_MUNICIPIO", "CO_IES", "TP_MODALIDADE_ENSINO", "QT_MAT"],
        low_memory=False,
    )

present = courses[(courses.CO_MUNICIPIO == CAPITAL) & (courses.TP_MODALIDADE_ENSINO == 1)]
students = present.groupby("CO_IES").QT_MAT.sum()
ies = ies[(ies.CO_MUNICIPIO_IES == CAPITAL) & ies.CO_IES.isin(students.index)].copy()

cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}


def ask(params: dict) -> dict | None:
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"format": "json", "limit": 1, "countrycodes": "br", "viewbox": "-46.83,-23.35,-46.36,-24.01", "bounded": 1, "addressdetails": 1, **params}
    )
    request = urllib.request.Request(url, headers={"User-Agent": "da-pra-morar-aqui/0.1 (projeto pessoal de dados abertos)"})
    for wait in (1.1, 5, 15, 30):  # o serviço às vezes demora; tenta de novo com mais calma
        time.sleep(wait)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                hits = json.load(response)
            break
        except (urllib.error.URLError, TimeoutError) as error:
            print("tentando de novo:", error)
    else:
        raise RuntimeError("Nominatim não respondeu")
    # resultado genérico (a cidade, o estado) não serve: é o centro de São Paulo, não o endereço
    if not hits or hits[0].get("addresstype") in {"city", "municipality", "state", "country", "region"}:
        return None
    hit = hits[0]
    postcode = re.sub(r"\D", "", hit.get("address", {}).get("postcode", ""))
    return {"point": [float(hit["lon"]), float(hit["lat"])], "class": hit["class"], "type": hit["type"], "postcode": postcode}


def metres(a, b):
    return float(np.hypot((a[0] - b[0]) * 111_320 * np.cos(np.radians(-23.6)), (a[1] - b[1]) * 110_750))


def locate(row) -> list | None:
    """Coordenada da sede: [lon, lat, como foi achada].

    1. Endereço. Se o Nominatim não conhece o número, ele devolve um trecho qualquer da rua ("rua").
    2. Nome da instituição. Vale se for uma faculdade no OpenStreetMap e estiver perto do endereço
       (1,5 km, ou 2,5 km quando o endereço só achou a rua): senão é outro campus ("nome").
    3. Rua e bairro, depois CEP, quando nada acima deu certo.
    """
    key = str(row.CO_IES)
    if key in cache:
        return cache[key]
    # o censo traz números como "116/120/140" ou "2.200" e ruas como "Av. Paulista, 1009 - 21o andar"
    inline = re.search(r",\s*(\d+)", str(row.DS_ENDERECO_IES))  # número escrito na própria rua vale mais
    found = inline or re.search(r"\d+", str(row.DS_NUMERO_ENDERECO_IES).replace(".", ""))
    road = re.split(r"\s+-\s+|,", str(row.DS_ENDERECO_IES))[0]
    road = re.sub(r"\bn[ºo°]\s*\d*\b", "", re.sub(r"^Av\.?\s", "Avenida ", road)).strip()
    number = found.group(1) if inline else found.group() if found else ""
    street = f"{road}, {number}" if number else road
    cep = f"{int(row.NU_CEP_IES):08d}" if pd.notna(row.NU_CEP_IES) else ""

    # o bairro desfaz ruas homônimas (há mais de uma Rua Genebra na cidade)
    address = ask({"q": f"{street}, {row.NO_BAIRRO_IES}, São Paulo"}) or ask({"street": street, "city": "São Paulo", "state": "SP"})
    # rua homônima em outra zona: os dois primeiros dígitos do CEP dizem a região da cidade
    if address and cep and address["postcode"][:2] and address["postcode"][:2] != cep[:2]:
        address = None
    exact = address and address["class"] != "highway"
    named = ask({"q": f"{row.NO_IES}, São Paulo"})
    is_college = named and named["type"] in {"university", "college", "school"}
    # o nome só vale perto do endereço: senão é outro campus, não a sede
    if is_college and (not address or metres(named["point"], address["point"]) < (1500 if exact else 2500)):
        point, how = named["point"], "nome"
    elif address:
        point, how = address["point"], "endereco" if exact else "rua"
    else:
        hit = ask({"q": f"{road}, {row.NO_BAIRRO_IES}, São Paulo"})
        how = "rua e bairro"
        if hit is None and cep:
            hit = ask({"postalcode": f"{cep[:5]}-{cep[5:]}", "city": "São Paulo", "state": "SP"})
            how = "cep"
        point = hit and hit["point"]
    cache[key] = point and [round(point[0], 5), round(point[1], 5), how]
    CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=0), encoding="utf-8")
    return cache[key]


SMALL = {"de", "da", "do", "das", "dos", "e", "em", "a", "o"}


def tidy(name: str) -> str:
    """Tira o caixa alta dos nomes que vêm todos em maiúsculas."""
    name = re.sub(r"\s+", " ", name).strip()
    if not name.isupper():
        return name
    words = name.lower().split(" ")
    return " ".join(w if i and w in SMALL else w.capitalize() for i, w in enumerate(words))


colleges = []
missing = []
for row in ies.itertuples():
    found = locate(row)
    inside = found and -46.83 <= found[0] <= -46.36 and -24.01 <= found[1] <= -23.35
    if not inside:
        missing.append(row.NO_IES)
        continue
    kind = "publica" if row.TP_CATEGORIA_ADMINISTRATIVA in PUBLIC else "particular"
    acronym = "" if pd.isna(row.SG_IES) else str(row.SG_IES).strip()
    colleges.append([found[0], found[1], kind, tidy(row.NO_IES), acronym, int(students[row.CO_IES])])

# referência: locais urbanos (os que têm boletins de celular)
kx = 111_320 * np.cos(np.radians(-23.6))
scale = np.array([kx, 110_750])
city = np.array([p[:2] for p in json.loads(OUT.with_name("celulares.json").read_text())["points"]])[::10] * scale
median = {}
for kind in ("publica", "particular"):
    tree = cKDTree(np.array([c[:2] for c in colleges if c[2] == kind]) * scale)
    within = np.array([len(i) for i in tree.query_ball_point(city, COUNT_RADIUS_M)])
    median[kind] = {"nearest": int(np.median(tree.query(city)[0])), "count": int(np.median(within))}

payload = {"year": 2024, "countRadius": COUNT_RADIUS_M, "median": median, "colleges": colleges}
OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
how = {}
for value in cache.values():
    if value:
        how[value[2]] = how.get(value[2], 0) + 1
print(f"{len(colleges)} de {len(ies)} instituições com local | como: {how} | sem local: {missing}")
print("públicas:", sum(c[2] == "publica" for c in colleges), "| medianas:", median)
