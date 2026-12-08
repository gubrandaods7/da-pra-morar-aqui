# Como é morar aqui?

Raio-x do entorno de um endereço em São Paulo, feito com dados públicos.

**Acesse:** https://gubrandaods7.github.io/da-pra-morar-aqui/

Digite um endereço e veja transporte, segurança, escolas, saúde, lazer, árvores e quem mora no entorno, comparados com o resto da cidade.

**Status:** no ar pelo GitHub Pages; cada push na `main` publica de novo (`.github/workflows/pages.yml`).

Stack: Python (pandas, SciPy), TypeScript, React, Tailwind CSS, Vite, MapLibre GL.

## Rodar o mapa

```powershell
python scripts/gerar_celulares.py data/raw/celulares_2026.xlsx
```

```powershell
npm --prefix web install
```

```powershell
npm --prefix web run dev
```

Para o cartão de saúde, baixe o [CNES](https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/CNES/cnes_estabelecimentos_csv.zip) para `data/raw/cnes/cnes.zip` e rode, depois do primeiro comando:

```powershell
python scripts/gerar_saude.py data/raw/cnes/cnes.zip
```

Para o alagamento, abra no navegador o [serviço do GeoSampa](http://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=geoportal:risco_ocorrencia_alagamento&outputFormat=application/json&srsName=EPSG:4326), salve como `data/raw/alagamento/alagamento.json` e rode:

```powershell
python scripts/gerar_alagamento.py data/raw/alagamento/alagamento.json
```

Para lazer e compras, as camadas do GeoSampa (`equipamento_shopping_center`, `pde_parque_municipal`, `equipamento_cultura_*`, `equipamento_esporte_*` e `equipamento_feira_livre`) são lidas no navegador e salvas em versão compacta em `data/raw/lazer/` (o formato de cada arquivo está no topo do script). Depois rode:

```powershell
python scripts/gerar_lazer.py data/raw/lazer
```

Para as faculdades, baixe os [microdados do Censo da Educação Superior 2024](https://download.inep.gov.br/microdados/microdados_censo_da_educacao_superior_2024.zip) (INEP, cerca de 460 MB) em `data/raw/faculdades/` e rode o script abaixo. Ele converte o endereço da sede em coordenada pelo Nominatim, uma consulta por segundo, e guarda o resultado em `geocode.json` para não repetir:

```powershell
python scripts/gerar_faculdades.py data/raw/faculdades/censo_superior_2024.zip
```

Para os acidentes, baixe a base do [Infosiga](https://infosiga.detran.sp.gov.br/) (Dados abertos, `dados_infosiga.zip`, cerca de 140 MB) em `data/raw/acidentes/` e rode:

```powershell
python scripts/gerar_acidentes.py data/raw/acidentes/dados_infosiga.zip
```

Para roubo e furto de veículos, baixe [VeiculosSubtraidos_2026.xlsx](https://www.ssp.sp.gov.br/assets/estatistica/transparencia/baseDados/veiculosSub/VeiculosSubtraidos_2026.xlsx) (50 MB) em `data/raw/` e rode:

```powershell
python scripts/gerar_veiculos.py data/raw/veiculos_2026.xlsx
```

Ciclovias e bicicletários vêm das camadas `via_bicicleta` e `bicicletario_paraciclo` do GeoSampa, salvas pelo navegador em `data/raw/bike/bike.json`:

```powershell
python scripts/gerar_bike.py
```

Para o perfil dos moradores, baixe do [FTP do IBGE](https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/) a malha `SP_setores_CD2022.gpkg` (malha_com_atributos/setores/gpkg/UF/SP) e `Agregados_por_setores_demografia_BR.zip`, salve em `data/raw/censo/` como `SP_setores.gpkg` e `demografia.zip`, e rode:

```powershell
python scripts/gerar_censo.py
python scripts/gerar_setores.py
```

As árvores de calçada vêm da camada `arvore` do GeoSampa, somadas pelo navegador numa grade de ~100 m e salvas em `data/raw/arvores/arvores.json`; depois rode `python scripts/gerar_arvores.py`.

O segundo gera os polígonos simplificados dos setores (cerca de 3 MB, 1 MB comprimido) para a camada de densidade; o app só baixa esse arquivo quando a camada é ligada.

O primeiro comando exige `pandas`, `openpyxl` e `scipy`.

## Plano

1. Crime, alagamento e transporte
2. Preço de venda (ITBI)
3. Escolas e saúde
4. Censo

## Situação dos dados (08/12/2026)

| Base | Situação |
|---|---|
| SSP-SP, celulares subtraídos 2026 | Validada |
| GeoSampa, ocorrências de alagamento | Validada: 315 registros de 2026 |
| ITBI (Prefeitura) | Não acessada: o site respondeu 403 ao download automático |
| GeoSampa, estações e terminais | Validada: 240 registros em operação |
| GeoSampa, pontos de ônibus | Validada: 22.595 pontos (salvos pelo navegador) |
| CNES (saúde) | Validada: cerca de 2% sem coordenada válida |
| GeoSampa, escolas | Validada: 6.906 escolas públicas e particulares |
| IBGE, limite do município | Validada |
| GeoSampa, lazer e compras | Validada: 116 parques municipais, 56 shoppings, 464 equipamentos de cultura, 555 de esporte e 975 feiras. Parques estaduais não estão na camada |
| INEP, Censo da Educação Superior 2024 | Validada: 147 de 151 instituições com sede e curso presencial na capital localizadas (99,8% das matrículas presenciais têm sede aqui). Um ponto por instituição, não por campus |
| Infosiga (Detran-SP), acidentes de trânsito | Validada: 26.219 acidentes com vítima na capital em 12 meses, 87% com local |
| SSP-SP, veículos subtraídos 2026 | Validada: 28.234 carros e motos roubados ou furtados com local (jan–out), um por boletim |
| GeoSampa, vias para bicicleta e bicicletários | Validada: 2.135 trechos (720 km de ciclofaixa, 192 km de ciclovia, 43 km de ciclorrota) e 121 bicicletários |
| GeoSampa, arborização viária | Validada: 652.976 árvores de calçada, somadas em 68.482 células de ~100 m (salvas pelo navegador) |
| IBGE, Censo 2022 por setor censitário | Validada: 26.889 setores, 11.451.999 pessoas (bate com o total oficial). Sem renda: o IBGE ainda não publicou rendimento por setor |

### SSP-SP

Arquivo: [CelularesSubtraidos_2026.xlsx](https://www.ssp.sp.gov.br/assets/estatistica/transparencia/baseDados/celularesSub/CelularesSubtraidos_2026.xlsx) (82 MB).

- 288.349 linhas no estado, 170.177 na capital
- Capital: 91,7% com coordenada utilizável, 8,2% sem coordenada, 0,1% fora da cidade
- 135.208 boletins únicos utilizáveis
- 548 pontos com 20 ou mais boletins concentram 18,5% deles
- Ocorrências de 2026 vão de janeiro a outubro; 1,4% das linhas são de anos anteriores

Cuidados:

- Filtrar `RUBRICA`: além de furto e roubo há perda/extravio e outras. Os totais acima incluem todas.
- Uma linha é um objeto, não um boletim.
- Tratar à parte os pontos concentrados.

## Reproduzir

```powershell
pip install pandas openpyxl
```

Baixe o arquivo para `data/raw/celulares_2026.xlsx` e rode:

```powershell
python scripts/validar_celulares.py data/raw/celulares_2026.xlsx
```

Os dados brutos não são versionados.

Fonte: Secretaria da Segurança Pública do Estado de São Paulo.
