import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { circle, visiblePoints, type Data, type LngLat } from "./data";

maplibregl.setWorkerUrl(workerUrl);

const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features,
});

interface Props {
  data: Data | null;
  hotspots: boolean;
  point: LngLat | null;
  onPick: (point: LngLat) => void;
}

export function Map({ data, hotspots, point, onPick }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const instance = new maplibregl.Map({
      container: container.current!,
      style: "https://tiles.openfreemap.org/styles/dark",
      center: [-46.6333, -23.5505],
      zoom: 11,
    });
    instance.addControl(new maplibregl.NavigationControl(), "top-right");
    instance.on("click", (e: maplibregl.MapMouseEvent) => pick.current([e.lngLat.lng, e.lngLat.lat]));
    instance.on("load", () => {
      instance.addSource("thefts", { type: "geojson", data: collection([]) });
      instance.addLayer({
        id: "heat",
        type: "heatmap",
        source: "thefts",
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "n"], 1, 0.02, 40, 1],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 10, 0.15, 15, 1],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 15, 24],
          "heatmap-color": [
            "interpolate", ["linear"], ["heatmap-density"],
            0, "rgba(0,0,0,0)", 0.2, "#1e3a8a", 0.45, "#7c3aed", 0.7, "#f43f5e", 1, "#fde047",
          ],
          "heatmap-opacity": 0.75,
        },
      });
      instance.addSource("area", { type: "geojson", data: collection([]) });
      instance.addLayer({
        id: "area",
        type: "line",
        source: "area",
        paint: { "line-color": "#34d399", "line-width": 2 },
      });
      setReady(true);
    });
    map.current = instance;
    return () => instance.remove();
  }, []);

  useEffect(() => {
    if (!ready || !data) return;
    const features = visiblePoints(data, hotspots).map(([lon, lat, r, f]): GeoJSON.Feature => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties: { n: r + f },
    }));
    (map.current!.getSource("thefts") as maplibregl.GeoJSONSource).setData(collection(features));
  }, [ready, data, hotspots]);

  useEffect(() => {
    if (!ready || !data) return;
    const area = map.current!.getSource("area") as maplibregl.GeoJSONSource;
    area.setData(collection(point ? [circle(point, data.radius)] : []));
    marker.current?.remove();
    if (!point) return;
    marker.current = new maplibregl.Marker({ color: "#34d399" }).setLngLat(point).addTo(map.current!);
    // deixa o ponto fora da área coberta pelo painel
    const wide = window.innerWidth >= 768;
    map.current!.flyTo({
      center: point,
      zoom: 14.5,
      padding: wide ? { left: 420, top: 0, right: 0, bottom: 0 } : { left: 0, top: 0, right: 0, bottom: window.innerHeight * 0.55 },
    });
  }, [ready, data, point]);

  return <div ref={container} className="map" />;
}
