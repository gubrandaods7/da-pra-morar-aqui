import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "./style.css";

maplibregl.setWorkerUrl(workerUrl);

type Point = [lon: number, lat: number, roubo: number, furto: number];
interface Data {
  period: [string, string];
  radius: number;
  hotspotMin: number;
  reference: { all: number[]; noHotspots: number[] };
  points: Point[];
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const result = $("result");
const hotspots = $<HTMLInputElement>("hotspots");

const map = new maplibregl.Map({
  container: "map",
  style: "https://tiles.openfreemap.org/styles/positron",
  center: [-46.6333, -23.5505],
  zoom: 11,
});
map.addControl(new maplibregl.NavigationControl(), "top-right");

let data: Data;
let selected: [number, number] | null = null;
let marker: maplibregl.Marker | null = null;

const visible = () =>
  data.points.filter((p) => hotspots.checked || p[2] + p[3] < data.hotspotMin);

const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features,
});

const asGeoJson = () =>
  collection(
    visible().map(([lon, lat, r, f]) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties: { n: r + f },
    })),
  );

function metres([lon, lat]: [number, number], p: Point) {
  const x = (p[0] - lon) * 111320 * Math.cos((lat * Math.PI) / 180);
  const y = (p[1] - lat) * 110750;
  return Math.hypot(x, y);
}

function circle([lon, lat]: [number, number], radius: number): GeoJSON.Feature {
  const ring = Array.from({ length: 65 }, (_, i) => {
    const a = (i / 64) * 2 * Math.PI;
    return [
      lon + (radius * Math.cos(a)) / (111320 * Math.cos((lat * Math.PI) / 180)),
      lat + (radius * Math.sin(a)) / 110750,
    ];
  });
  return { type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: {} };
}

function report() {
  if (!selected) {
    result.textContent = "Escolha um endereço para ver o entorno.";
    return;
  }
  let roubo = 0;
  let furto = 0;
  for (const p of visible()) {
    if (metres(selected, p) <= data.radius) {
      roubo += p[2];
      furto += p[3];
    }
  }
  const total = roubo + furto;
  const ref = data.reference[hotspots.checked ? "all" : "noHotspots"];
  const below = Math.min(ref.filter((v) => v < total).length, 99);
  const fmt = (n: number) => n.toLocaleString("pt-BR");
  result.innerHTML = `<strong>${fmt(total)}</strong>boletins a até ${data.radius} m
    (${fmt(roubo)} roubos, ${fmt(furto)} furtos).
    <p>A mediana da cidade é ${fmt(ref[50])}. Este ponto fica acima de cerca de
    <b>${below}%</b> das áreas comparadas.</p>`;
}

function select(point: [number, number]) {
  selected = point;
  marker ??= new maplibregl.Marker();
  marker.setLngLat(point).addTo(map);
  (map.getSource("area") as GeoJSONSource).setData(collection([circle(point, data.radius)]));
  report();
}

map.on("load", async () => {
  const response = await fetch(`${import.meta.env.BASE_URL}data/celulares.json`);
  if (!response.ok) {
    result.textContent = "Dados não encontrados. Rode scripts/gerar_celulares.py.";
    return;
  }
  data = await response.json();

  map.addSource("thefts", { type: "geojson", data: asGeoJson() });
  map.addLayer({
    id: "heat",
    type: "heatmap",
    source: "thefts",
    paint: {
      "heatmap-weight": ["interpolate", ["linear"], ["get", "n"], 1, 0.02, 40, 1],
      "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 10, 0.15, 15, 1],
      "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 15, 24],
      "heatmap-opacity": 0.7,
    },
  });
  map.addSource("area", { type: "geojson", data: collection([]) });
  map.addLayer({
    id: "area",
    type: "line",
    source: "area",
    paint: { "line-color": "#1b1f24", "line-width": 2 },
  });

  $("source").textContent =
    `Fonte: SSP-SP, ${data.period[0]} a ${data.period[1]}. Mais gente circulando tende a gerar mais boletins; ` +
    "o número não mede o risco por pessoa. Registros sem coordenada ficam de fora.";
  report();

  map.on("click", (e) => select([e.lngLat.lng, e.lngLat.lat]));
  hotspots.addEventListener("change", () => {
    (map.getSource("thefts") as GeoJSONSource).setData(asGeoJson());
    report();
  });
});

$("search").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!data) return;
  result.textContent = "Buscando…";
  const params = new URLSearchParams({
    format: "json",
    limit: "1",
    countrycodes: "br",
    bounded: "1",
    viewbox: "-46.83,-23.35,-46.36,-24.01",
    q: $<HTMLInputElement>("query").value,
  });
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
    const [hit] = await response.json();
    if (!hit) {
      result.textContent = "Endereço não encontrado em São Paulo.";
      return;
    }
    const point: [number, number] = [Number(hit.lon), Number(hit.lat)];
    select(point);
    map.flyTo({ center: point, zoom: 15 });
  } catch {
    result.textContent = "A busca falhou. Tente clicar no mapa.";
  }
});
