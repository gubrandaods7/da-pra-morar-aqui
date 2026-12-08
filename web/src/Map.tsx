import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { circle, SCHOOL_LABELS, visiblePoints, type Boundary, type Data, type Flood, type Health, type LngLat, type Schools, type Transit } from "./data";

maplibregl.setWorkerUrl(workerUrl);

const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features,
});
const feature = (coordinates: LngLat | [number, number], properties: Record<string, unknown>): GeoJSON.Feature => ({
  type: "Feature",
  geometry: { type: "Point", coordinates },
  properties,
});

const COLORS = {
  roubo: "#f43f5e",
  furto: "#38bdf8",
  alagamento: "#a78bfa",
  saude: "#34d399",
  metro: "#e879f9",
  trem: "#fb923c",
  terminal: "#facc15",
  onibus: "#cbd5e1",
  publica: "#60a5fa",
  infantil: "#2dd4bf",
  particular: "#f472b6",
};

// grupos que a legenda liga e desliga, e as camadas de cada um
const GROUPS = {
  crime: { label: "Roubo e furto de celular", layers: ["heat", "thefts"] },
  flood: { label: "Alagamento", layers: ["floods"] },
  health: { label: "Saúde pública", layers: ["health", "health-label"] },
  schools: { label: "Escolas", layers: ["schools", "schools-label"] },
  transit: { label: "Transporte", layers: ["stops", "stations", "stations-label"] },
} as const;
type Group = keyof typeof GROUPS;

const label = (field: string, minzoom: number): Omit<maplibregl.SymbolLayerSpecification, "id" | "source"> => ({
  type: "symbol",
  minzoom,
  layout: {
    "text-field": ["get", field],
    "text-font": ["Noto Sans Regular"],
    "text-size": 11,
    "text-offset": [0, 1.2],
    "text-anchor": "top",
    "text-optional": true,
  },
  paint: { "text-color": "#e2e8f0", "text-halo-color": "#0b0f14", "text-halo-width": 1.5 },
});

interface Props {
  data: Data | null;
  flood: Flood | null;
  health: Health | null;
  transit: Transit | null;
  schools: Schools | null;
  boundary: Boundary | null;
  hotspots: boolean;
  point: LngLat | null;
  onPick: (point: LngLat) => void;
}

export function Map({ data, flood, health, transit, schools, boundary, hotspots, point, onPick }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState<Record<Group, boolean>>({ crime: true, flood: true, health: true, schools: true, transit: true });

  useEffect(() => {
    const instance = new maplibregl.Map({
      container: container.current!,
      style: "https://tiles.openfreemap.org/styles/dark",
      center: [-46.6333, -23.5505],
      zoom: 11,
    });
    instance.addControl(new maplibregl.NavigationControl(), "top-right");
    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "tip" });
    const interactive = ["thefts", "floods", "health", "schools", "stations", "stops"];

    instance.on("click", (e: maplibregl.MapMouseEvent) => {
      // clicar num ponto mostra o que ele é; clicar no vazio escolhe o local
      if (instance.queryRenderedFeatures(e.point, { layers: interactive }).length) return;
      pick.current([e.lngLat.lng, e.lngLat.lat]);
    });
    instance.on("mousemove", (e: maplibregl.MapMouseEvent) => {
      const [hit] = instance.queryRenderedFeatures(e.point, { layers: interactive });
      instance.getCanvas().style.cursor = hit ? "pointer" : "";
      if (!hit) return void popup.remove();
      popup.setLngLat(e.lngLat).setText(String(hit.properties.tip)).addTo(instance);
    });

    instance.on("load", () => {
      // fora do município fica escurecido: os dados cobrem só a capital
      instance.addSource("boundary", { type: "geojson", data: collection([]) });
      instance.addLayer({
        id: "outside",
        type: "fill",
        source: "boundary",
        filter: ["==", ["get", "part"], "outside"],
        paint: { "fill-color": "#020617", "fill-opacity": 0.6 },
      });
      instance.addLayer({
        id: "boundary-line",
        type: "line",
        source: "boundary",
        filter: ["==", ["get", "part"], "outside"],
        paint: { "line-color": "#e2e8f0", "line-width": 1.5, "line-dasharray": [3, 2], "line-opacity": 0.7 },
      });
      for (const id of ["thefts", "floods", "health", "schools", "stops", "stations", "area"]) {
        instance.addSource(id, { type: "geojson", data: collection([]) });
      }
      instance.addLayer({
        id: "heat",
        type: "heatmap",
        source: "thefts",
        maxzoom: 15,
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "n"], 1, 0.02, 40, 1],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 14, 1],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 14, 18],
          "heatmap-color": [
            "interpolate", ["linear"], ["heatmap-density"],
            0, "rgba(0,0,0,0)", 0.2, "#1e3a8a", 0.45, "#7c3aed", 0.7, "#f43f5e", 1, "#fde047",
          ],
          // o calor dá lugar aos pontos quando o mapa aproxima
          "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 12.5, 0.75, 14, 0],
        },
      });
      instance.addLayer({
        id: "thefts",
        type: "circle",
        source: "thefts",
        minzoom: 12.5,
        paint: {
          "circle-color": ["case", [">=", ["get", "r"], ["get", "f"]], COLORS.roubo, COLORS.furto],
          "circle-radius": ["interpolate", ["linear"], ["sqrt", ["get", "n"]], 1, 3, 10, 12],
          "circle-opacity": ["interpolate", ["linear"], ["zoom"], 12.5, 0, 13.5, 0.85],
          "circle-stroke-color": "#0b0f14",
          "circle-stroke-width": 0.5,
        },
      });
      instance.addLayer({
        id: "floods",
        type: "circle",
        source: "floods",
        paint: {
          "circle-color": COLORS.alagamento,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3, 15, 7],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.5,
        },
      });
      instance.addLayer({
        id: "stops",
        type: "circle",
        source: "stops",
        minzoom: 14,
        paint: {
          "circle-color": COLORS.onibus,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 1.5, 17, 4],
          "circle-opacity": 0.8,
        },
      });
      instance.addLayer({
        id: "stations",
        type: "circle",
        source: "stations",
        paint: {
          "circle-color": ["match", ["get", "kind"], "metro", COLORS.metro, "trem", COLORS.trem, COLORS.terminal],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3.5, 15, 8],
          "circle-stroke-color": "#0b0f14",
          "circle-stroke-width": 2,
        },
      });
      instance.addLayer({ id: "stations-label", source: "stations", ...label("name", 13) });
      instance.addLayer({
        id: "health",
        type: "circle",
        source: "health",
        minzoom: 11.5,
        paint: {
          "circle-color": COLORS.saude,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3, 15, 6],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1,
        },
      });
      instance.addLayer({ id: "health-label", source: "health", ...label("name", 14.5) });
      instance.addLayer({
        id: "schools",
        type: "circle",
        source: "schools",
        minzoom: 12.5,
        paint: {
          "circle-color": ["match", ["get", "kind"], "publica", COLORS.publica, "infantil", COLORS.infantil, COLORS.particular],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 2.5, 16, 5.5],
          "circle-stroke-color": "#0b0f14",
          "circle-stroke-width": 1,
        },
      });
      instance.addLayer({ id: "schools-label", source: "schools", ...label("name", 15.5) });
      instance.addLayer({
        id: "area",
        type: "line",
        source: "area",
        paint: { "line-color": "#34d399", "line-width": 2 },
      });
      setReady(true);
    });
    map.current = instance;
    return () => {
      setReady(false);
      instance.remove();
    };
  }, []);

  const setSource = (id: string, features: GeoJSON.Feature[]) =>
    (map.current?.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(collection(features));

  useEffect(() => {
    if (!ready || !data) return;
    setSource(
      "thefts",
      visiblePoints(data, hotspots).map(([lon, lat, r, f]) =>
        feature([lon, lat], {
          n: r + f,
          r,
          f,
          tip: [r && `${r} ${r > 1 ? "roubos" : "roubo"}`, f && `${f} ${f > 1 ? "furtos" : "furto"}`].filter(Boolean).join(" e ") + " neste ponto",
        }),
      ),
    );
  }, [ready, data, hotspots]);

  useEffect(() => {
    if (!ready || !flood) return;
    setSource("floods", flood.points.map((p) => feature(p, { tip: "Ocorrência de alagamento (Defesa Civil)" })));
  }, [ready, flood]);

  useEffect(() => {
    if (!ready || !health) return;
    const kinds = { ubs: "UBS", hospital: "Hospital geral público", urgencia: "Pronto atendimento" };
    setSource(
      "health",
      health.places
        .filter((p) => p[3])
        .map(([lon, lat, kind, , name]) => feature([lon, lat], { name, tip: `${kinds[kind]}: ${name}` })),
    );
  }, [ready, health]);

  useEffect(() => {
    if (!ready || !boundary) return;
    const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
    setSource("boundary", [
      { type: "Feature", geometry: { type: "Polygon", coordinates: [world, ...boundary.rings] }, properties: { part: "outside" } },
    ]);
  }, [ready, boundary]);

  useEffect(() => {
    if (!ready || !schools) return;
    setSource(
      "schools",
      schools.schools.map(([lon, lat, kind, name, network]) =>
        feature([lon, lat], { kind, name, tip: `${SCHOOL_LABELS[kind]}: ${name}${network && kind !== "particular" ? ` (${network})` : ""}` }),
      ),
    );
  }, [ready, schools]);

  useEffect(() => {
    if (!ready || !transit) return;
    const kinds = { metro: "Metrô", trem: "Trem", terminal: "" };
    setSource(
      "stations",
      transit.stations.map(([lon, lat, kind, name, lines]) =>
        feature([lon, lat], {
          kind,
          name,
          tip: kind === "terminal" ? name : `${kinds[kind]} ${name} · ${lines}`,
        }),
      ),
    );
    setSource("stops", transit.stops.map((p) => feature(p, { tip: "Ponto de ônibus" })));
  }, [ready, transit]);

  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    const apply = () => {
      for (const [group, on] of Object.entries(shown) as [Group, boolean][]) {
        for (const layer of GROUPS[group].layers) {
          if (instance.getLayer(layer)) instance.setLayoutProperty(layer, "visibility", on ? "visible" : "none");
        }
      }
    };
    // o estilo pode estar recarregando; nesse caso aplica quando o mapa assentar
    try {
      apply();
    } catch {
      instance.once("idle", apply);
    }
  }, [ready, shown]);

  useEffect(() => {
    if (!ready || !data) return;
    setSource("area", point ? [circle(point, data.radius)] : []);
    marker.current?.remove();
    if (!point) return;
    marker.current = new maplibregl.Marker({ color: "#34d399" }).setLngLat(point).addTo(map.current!);
    // deixa o ponto fora da área coberta pelo painel
    const wide = window.innerWidth >= 768;
    map.current!.flyTo({
      center: point,
      zoom: 15,
      padding: wide ? { left: 420, top: 0, right: 0, bottom: 0 } : { left: 0, top: 0, right: 0, bottom: window.innerHeight * 0.55 },
    });
  }, [ready, data, point]);

  const dot = (color: string, ring = false) => (
    <span className="inline-block h-3 w-3 rounded-full" style={{ background: color, boxShadow: ring ? "0 0 0 1.5px #fff" : undefined }} />
  );

  return (
    <>
      <div ref={container} className="map" />
      <div className="absolute bottom-8 right-3 z-20 hidden w-60 rounded-2xl border border-white/10 bg-slate-950/90 p-3 text-xs shadow-2xl backdrop-blur md:block">
        {(Object.keys(GROUPS) as Group[]).map((group) => (
          <label key={group} className="flex items-center gap-2 py-1 font-medium">
            <input type="checkbox" checked={shown[group]} onChange={(e) => setShown({ ...shown, [group]: e.target.checked })} />
            {GROUPS[group].label}
          </label>
        ))}
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-white/10 pt-2 text-slate-300">
          <span className="flex items-center gap-2">{dot(COLORS.roubo)} Roubo</span>
          <span className="flex items-center gap-2">{dot(COLORS.furto)} Furto</span>
          <span className="flex items-center gap-2">{dot(COLORS.alagamento, true)} Alagamento</span>
          <span className="flex items-center gap-2">{dot(COLORS.saude, true)} Saúde</span>
          <span className="flex items-center gap-2">{dot(COLORS.publica)} Escola pública</span>
          <span className="flex items-center gap-2">{dot(COLORS.infantil)} Infantil pública</span>
          <span className="flex items-center gap-2">{dot(COLORS.particular)} Particular</span>
          <span className="flex items-center gap-2">{dot(COLORS.metro)} Metrô</span>
          <span className="flex items-center gap-2">{dot(COLORS.trem)} Trem</span>
          <span className="flex items-center gap-2">{dot(COLORS.terminal)} Terminal</span>
          <span className="flex items-center gap-2">{dot(COLORS.onibus)} Ponto de ônibus</span>
        </div>
        <p className="mt-2 text-slate-500">Aproxime para ver cada boletim. Passe o mouse num ponto para detalhes.</p>
      </div>
    </>
  );
}
