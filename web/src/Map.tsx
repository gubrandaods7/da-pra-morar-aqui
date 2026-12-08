import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { Ambulance, Baby, Bike, Car, CircleParking, TreeDeciduous, Users, LocateFixed, BookOpen, Carrot, CarFront, Clapperboard, Dumbbell, Landmark, Palette, ShoppingBag, Trees, Trophy, University, Bus, BusFront, ChevronDown, Droplets, GraduationCap, Hospital, Layers, School, Smartphone, Stethoscope, TrainFront, TrainFrontTunnel, type LucideIcon } from "lucide-react";
import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { circle, SCHOOL_LABELS, visiblePoints, type Accidents, type Bike as BikeData, type Boundary, type Colleges, type Leisure, type Data, type Flood, type Health, type LngLat, type Schools, type Transit, type StreetTrees, type Vehicles, LANE_LABELS } from "./data";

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

type Kind =
  | "roubo" | "furto" | "veic_roubo" | "veic_furto" | "alagamento" | "acidente" | "fatal"
  | "ciclovia" | "ciclofaixa" | "ciclorrota" | "bicicletario"
  | "densidade" | "arvore"
  | "ubs" | "hospital" | "urgencia"
  | "publica" | "infantil" | "particular"
  | "metro" | "trem" | "terminal" | "onibus"
  | "parque" | "esporte" | "clube"
  | "biblioteca" | "centro_cultural" | "museu" | "palco"
  | "shopping" | "feira"
  | "fac_publica" | "fac_particular";
export type Group = "crime" | "vehicles" | "bike" | "green" | "people" | "traffic" | "flood" | "health" | "schools" | "transit" | "colleges" | "leisure" | "culture" | "shops";

// cada item da legenda: lugares viram ícones, ocorrências continuam pontos
const ITEMS: Record<Kind, { group: Group; label: string; color: string; Icon: LucideIcon; place: boolean; area?: boolean; line?: "solid" | "dashed" }> = {
  roubo: { group: "crime", label: "Roubo", color: "#f43f5e", Icon: Smartphone, place: false },
  furto: { group: "crime", label: "Furto", color: "#38bdf8", Icon: Smartphone, place: false },
  veic_roubo: { group: "vehicles", label: "Roubo", color: "#fb7185", Icon: Car, place: false },
  veic_furto: { group: "vehicles", label: "Furto", color: "#818cf8", Icon: Car, place: false },
  acidente: { group: "traffic", label: "Com feridos", color: "#fcd34d", Icon: CarFront, place: false },
  fatal: { group: "traffic", label: "Com morte", color: "#dc2626", Icon: CarFront, place: false },
  alagamento: { group: "flood", label: "Ocorrência", color: "#a78bfa", Icon: Droplets, place: false },
  ubs: { group: "health", label: "UBS", color: "#34d399", Icon: Stethoscope, place: true },
  hospital: { group: "health", label: "Hospital", color: "#10b981", Icon: Hospital, place: true },
  urgencia: { group: "health", label: "Pronto atend.", color: "#6ee7b7", Icon: Ambulance, place: true },
  publica: { group: "schools", label: "Pública", color: "#60a5fa", Icon: School, place: true },
  infantil: { group: "schools", label: "Infantil", color: "#2dd4bf", Icon: Baby, place: true },
  particular: { group: "schools", label: "Particular", color: "#f472b6", Icon: GraduationCap, place: true },
  metro: { group: "transit", label: "Metrô", color: "#e879f9", Icon: TrainFrontTunnel, place: true },
  trem: { group: "transit", label: "Trem", color: "#fb923c", Icon: TrainFront, place: true },
  terminal: { group: "transit", label: "Terminal", color: "#facc15", Icon: BusFront, place: true },
  onibus: { group: "transit", label: "Ponto de ônibus", color: "#cbd5e1", Icon: Bus, place: true },
  ciclovia: { group: "bike", label: "Ciclovia", color: "#22c55e", Icon: Bike, place: false, line: "solid" },
  ciclofaixa: { group: "bike", label: "Ciclofaixa", color: "#14b8a6", Icon: Bike, place: false, line: "solid" },
  ciclorrota: { group: "bike", label: "Ciclorrota", color: "#14b8a6", Icon: Bike, place: false, line: "dashed" },
  bicicletario: { group: "bike", label: "Bicicletário", color: "#5eead4", Icon: CircleParking, place: true },
  arvore: { group: "green", label: "Árvores de calçada", color: "#16a34a", Icon: TreeDeciduous, place: false },
  densidade: { group: "people", label: "Moradores por km²", color: "#a855f7", Icon: Users, place: false, area: true },
  fac_publica: { group: "colleges", label: "Pública", color: "#7dd3fc", Icon: University, place: true },
  fac_particular: { group: "colleges", label: "Particular", color: "#f0abfc", Icon: University, place: true },
  parque: { group: "leisure", label: "Parque", color: "#4ade80", Icon: Trees, place: false, area: true },
  esporte: { group: "leisure", label: "Esporte público", color: "#a3e635", Icon: Dumbbell, place: true },
  clube: { group: "leisure", label: "Clube particular", color: "#86efac", Icon: Trophy, place: true },
  biblioteca: { group: "culture", label: "Biblioteca", color: "#fdba74", Icon: BookOpen, place: true },
  centro_cultural: { group: "culture", label: "Centro cultural", color: "#fca5a5", Icon: Palette, place: true },
  museu: { group: "culture", label: "Museu", color: "#fcd34d", Icon: Landmark, place: true },
  palco: { group: "culture", label: "Teatro e cinema", color: "#f9a8d4", Icon: Clapperboard, place: true },
  shopping: { group: "shops", label: "Shopping", color: "#c4b5fd", Icon: ShoppingBag, place: true },
  feira: { group: "shops", label: "Feira livre", color: "#bef264", Icon: Carrot, place: true },
};
const KINDS = Object.keys(ITEMS) as Kind[];
const START_OFF: Kind[] = ["arvore", "densidade", "veic_roubo", "veic_furto", "ciclovia", "ciclofaixa", "ciclorrota", "bicicletario", "esporte", "clube", "biblioteca", "centro_cultural", "museu", "palco", "feira"];
// faixas de moradores por km² em cada setor censitário, do claro ao escuro
const DENSITY = [
  { upTo: 5_000, color: "#f3e8ff", label: "até 5 mil" },
  { upTo: 15_000, color: "#d8b4fe", label: "5 a 15 mil" },
  { upTo: 30_000, color: "#a855f7", label: "15 a 30 mil" },
  { upTo: 60_000, color: "#7e22ce", label: "30 a 60 mil" },
  { upTo: Infinity, color: "#4c1d95", label: "mais de 60 mil" },
];
const DENSITY_COLOR: maplibregl.ExpressionSpecification = [
  "step", ["get", "d"], DENSITY[0].color,
  ...DENSITY.slice(0, -1).flatMap((b, i) => [b.upTo, DENSITY[i + 1].color]),
] as unknown as maplibregl.ExpressionSpecification;

interface Sectors {
  districts: string[];
  sectors: [density: number, people: number, district: number, rings: number[][]][];
}
/** Anéis em inteiros de 1e-5 grau, com o primeiro ponto absoluto e os demais como diferença. */
const decodeRing = (ring: number[]) => {
  const out: [number, number][] = [];
  let x = 0, y = 0;
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i];
    y += ring[i + 1];
    out.push([x / 1e5, y / 1e5]);
  }
  return out;
};

const HEAT_FADE: maplibregl.ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 12.5, 0.75, 14, 0];

const GROUPS: Record<Group, { label: string; source: string; Icon?: LucideIcon }> = {
  crime: { label: "Celular roubado ou furtado", source: "SSP-SP", Icon: Smartphone },
  vehicles: { label: "Carro e moto levados", source: "SSP-SP", Icon: Car },
  bike: { label: "Bicicleta", source: "Prefeitura", Icon: Bike },
  green: { label: "Árvores nas calçadas", source: "Prefeitura", Icon: TreeDeciduous },
  people: { label: "Quem mora (densidade)", source: "IBGE", Icon: Users },
  traffic: { label: "Acidentes de trânsito", source: "Detran-SP", Icon: CarFront },
  flood: { label: "Alagamento", source: "Defesa Civil", Icon: Droplets },
  health: { label: "Saúde pública", source: "SUS", Icon: Stethoscope },
  schools: { label: "Escolas", source: "Prefeitura", Icon: School },
  transit: { label: "Transporte", source: "Metrô, CPTM e SPTrans", Icon: TrainFront },
  colleges: { label: "Faculdades (sede)", source: "MEC (INEP)", Icon: University },
  leisure: { label: "Parques e esporte", source: "Prefeitura", Icon: Trees },
  culture: { label: "Cultura", source: "Prefeitura", Icon: Palette },
  shops: { label: "Compras", source: "Prefeitura", Icon: ShoppingBag },
};

// desenha o ícone do lucide dentro de um círculo colorido, em resolução dobrada
function badge(kind: Kind) {
  const { color, Icon } = ITEMS[kind];
  const glyph = renderToStaticMarkup(createElement(Icon, { size: 16, x: 6, y: 6, color: "#0b0f14", strokeWidth: 2.25 }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 28 28"><circle cx="14" cy="14" r="12.5" fill="${color}" stroke="#0b0f14" stroke-width="2"/>${glyph}</svg>`;
  const image = new Image(56, 56);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return image.decode().then(() => image);
}

export type Theme = "light" | "dark";
/** Fundo do mapa: "map" segue o tema claro/escuro. */
export type Base = "map" | "streets" | "satellite";

// fotos de satélite (Esri World Imagery); as fontes dos rótulos vêm do OpenFreeMap
const SATELLITE: maplibregl.StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    satellite: {
      type: "raster",
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "Imagens © Esri, Maxar, Earthstar Geographics",
    },
  },
  layers: [{ id: "satellite", type: "raster", source: "satellite" }],
};

// cores do que o mapa desenha por conta própria, por fundo
const LOOK = {
  dark: { style: "https://tiles.openfreemap.org/styles/dark" as string | maplibregl.StyleSpecification, text: "#e2e8f0", halo: "#0b0f14", park: "#bbf7d0", shade: "#020617", shadeOpacity: 0.6, edge: "#e2e8f0", fillOpacity: 0.5 },
  light: { style: "https://tiles.openfreemap.org/styles/positron", text: "#1e293b", halo: "#ffffff", park: "#166534", shade: "#334155", shadeOpacity: 0.28, edge: "#334155", fillOpacity: 0.55 },
  streets: { style: "https://tiles.openfreemap.org/styles/liberty", text: "#1e293b", halo: "#ffffff", park: "#166534", shade: "#334155", shadeOpacity: 0.3, edge: "#334155", fillOpacity: 0.55 },
  streetsDark: { style: "https://tiles.openfreemap.org/styles/fiord", text: "#e2e8f0", halo: "#0b0f14", park: "#bbf7d0", shade: "#020617", shadeOpacity: 0.55, edge: "#e2e8f0", fillOpacity: 0.5 },
  satellite: { style: SATELLITE, text: "#ffffff", halo: "#0b0f14", park: "#bbf7d0", shade: "#020617", shadeOpacity: 0.5, edge: "#fde047", fillOpacity: 0.45 },
};
type Look = keyof typeof LOOK;

// ícone com nome que aparece ao aproximar
const places = (labelZoom: number, overlap: boolean, look: Look): Omit<maplibregl.SymbolLayerSpecification, "id" | "source"> => ({
  type: "symbol",
  layout: {
    "icon-image": ["concat", "icon-", ["get", "kind"]],
    "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.55, 15, 0.9, 17, 1],
    "icon-allow-overlap": overlap,
    "icon-padding": 1,
    "text-field": ["step", ["zoom"], "", labelZoom, ["get", "name"]],
    "text-font": ["Noto Sans Regular"],
    "text-size": 11,
    "text-offset": [0, 1.3],
    "text-anchor": "top",
    "text-optional": true,
  },
  paint: { "text-color": LOOK[look].text, "text-halo-color": LOOK[look].halo, "text-halo-width": 1.5 },
});

/** Botão que volta o mapa para o endereço analisado. */
class RecenterControl implements maplibregl.IControl {
  private box?: HTMLDivElement;
  constructor(private readonly where: () => LngLat | null) {}
  onAdd(map: maplibregl.Map) {
    this.box = document.createElement("div");
    this.box.className = "maplibregl-ctrl maplibregl-ctrl-group";
    const button = document.createElement("button");
    button.type = "button";
    button.title = "Voltar ao endereço analisado";
    button.setAttribute("aria-label", button.title);
    button.innerHTML = renderToStaticMarkup(createElement(LocateFixed, { size: 16, style: { margin: "auto" } }));
    button.onclick = () => {
      const point = this.where();
      if (point) map.flyTo({ center: point, zoom: Math.max(map.getZoom(), 15) });
    };
    this.box.appendChild(button);
    return this.box;
  }
  onRemove() {
    this.box?.remove();
  }
}

interface Props {
  theme: Theme;
  base: Base;
  data: Data | null;
  flood: Flood | null;
  crashes: Accidents | null;
  leisure: Leisure | null;
  colleges: Colleges | null;
  health: Health | null;
  transit: Transit | null;
  schools: Schools | null;
  cars: Vehicles | null;
  bike: BikeData | null;
  trees: StreetTrees | null;
  /** card aberto no painel: só as camadas dele ficam visíveis */
  focus: { label: string; groups: Group[] } | null;
  boundary: Boundary | null;
  hotspots: boolean;
  radius: number;
  point: LngLat | null;
  onPick: (point: LngLat) => void;
}

export function Map({ theme, base, data, flood, crashes, leisure, colleges, health, transit, schools, cars, bike, trees, focus, boundary, hotspots, radius, point, onPick }: Props) {
  const look: Look = base === "map" ? theme : base === "streets" && theme === "dark" ? "streetsDark" : base;
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const pick = useRef(onPick);
  const target = useRef<LngLat | null>(null);
  target.current = point;
  pick.current = onPick;
  const [ready, setReady] = useState(false);
  // começa só com o essencial; o resto liga pelo painel de camadas
  const [off, setOff] = useState<Set<Kind>>(() => new Set(START_OFF));
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Group | null>(null);
  const [heatOnly, setHeatOnly] = useState(false);
  // a malha dos setores é pesada: só baixa quando a camada é ligada
  const [sectors, setSectors] = useState<Sectors | null>(null);
  // cada árvore (650 mil pontos): também só baixa quando a camada é ligada
  const [treeDots, setTreeDots] = useState<GeoJSON.Feature[] | null>(null);
  // com um card aberto, vale o foco; senão, a escolha do painel
  const groupsKey = focus?.groups.join() ?? "";
  const hidden = useMemo(
    () => (focus ? new Set(KINDS.filter((k) => !focus.groups.includes(ITEMS[k].group))) : off),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groupsKey, off],
  );

  useEffect(() => {
    const instance = new maplibregl.Map({
      container: container.current!,
      style: LOOK[look].style,
      center: [-46.6333, -23.5505],
      zoom: 11,
    });
    instance.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    // minha localização: centraliza e já analisa o ponto
    const locate = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, fitBoundsOptions: { maxZoom: 15 } });
    locate.on("geolocate", (e) => pick.current([e.coords.longitude, e.coords.latitude]));
    instance.addControl(locate, "top-right");
    instance.addControl(new RecenterControl(() => target.current), "top-right");
    instance.addControl(new maplibregl.FullscreenControl({ container: document.querySelector("main") ?? undefined }), "top-right");
    instance.addControl(new maplibregl.ScaleControl({ unit: "metric", maxWidth: 120 }), "bottom-left");
    // rodinha do mouse um pouco mais rápida que o padrão
    instance.scrollZoom.setWheelZoomRate(1 / 300);
    // segurar a rodinha (botão do meio) e arrastar também move o mapa
    const canvas = instance.getCanvasContainer();
    canvas.addEventListener("mousedown", (down: MouseEvent) => {
      if (down.button !== 1) return;
      down.preventDefault(); // evita o modo de rolagem automática do navegador
      let x = down.clientX, y = down.clientY;
      canvas.style.cursor = "grabbing";
      const move = (e: MouseEvent) => {
        instance.panBy([x - e.clientX, y - e.clientY], { duration: 0 });
        x = e.clientX; y = e.clientY;
      };
      const up = () => {
        canvas.style.cursor = "";
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    });
    canvas.addEventListener("auxclick", (e) => { if (e.button === 1) e.preventDefault(); });
    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "tip" });
    const hoverOnly = ["sectors-fill"];
    const interactive = ["thefts", "vehicles", "bike-lanes", "racks", "accidents", "floods", "leisure", "colleges", "health", "schools", "stations", "stops", "stops-icon"];

    instance.on("click", (e: maplibregl.MapMouseEvent) => {
      // clicar num ponto mostra o que ele é; clicar no vazio escolhe o local
      if (instance.queryRenderedFeatures(e.point, { layers: interactive }).length) return;
      pick.current([e.lngLat.lng, e.lngLat.lat]);
    });
    // a dica dos setores cobre a cidade toda: só aparece com o mouse parado e o mapa aproximado
    let dwell: ReturnType<typeof setTimeout> | undefined;
    instance.on("mousemove", (e: maplibregl.MapMouseEvent) => {
      clearTimeout(dwell);
      const [hit] = instance.queryRenderedFeatures(e.point, { layers: interactive.filter((id) => instance.getLayer(id)) });
      instance.getCanvas().style.cursor = hit ? "pointer" : "";
      popup.remove();
      if (hit) return void popup.setLngLat(e.lngLat).setText(String(hit.properties.tip)).addTo(instance);
      if (instance.getZoom() < 14) return;
      dwell = setTimeout(() => {
        const [sector] = instance.queryRenderedFeatures(e.point, { layers: hoverOnly.filter((id) => instance.getLayer(id)) });
        if (sector) popup.setLngLat(e.lngLat).setText(String(sector.properties.tip)).addTo(instance);
      }, 500);
    });
    instance.on("mouseout", () => {
      clearTimeout(dwell);
      popup.remove();
    });

    instance.on("load", async () => {
      const icons = KINDS.filter((kind) => ITEMS[kind].place);
      const images = await Promise.all(icons.map(badge));
      icons.forEach((kind, i) => instance.addImage(`icon-${kind}`, images[i], { pixelRatio: 2 }));
      // fora do município fica escurecido: os dados cobrem só a capital
      instance.addSource("boundary", { type: "geojson", data: collection([]) });
      instance.addLayer({
        id: "outside",
        type: "fill",
        source: "boundary",
        filter: ["==", ["get", "part"], "outside"],
        paint: { "fill-color": LOOK[look].shade, "fill-opacity": LOOK[look].shadeOpacity },
      });
      instance.addLayer({
        id: "boundary-line",
        type: "line",
        source: "boundary",
        filter: ["==", ["get", "part"], "outside"],
        paint: { "line-color": LOOK[look].edge, "line-width": look === "satellite" ? 2.5 : 1.5, "line-dasharray": [3, 2], "line-opacity": 0.7 },
      });
      for (const id of ["sectors", "trees", "tree-dots", "parks", "leisure", "colleges", "thefts", "vehicles", "bike-lanes", "racks", "accidents", "floods", "health", "schools", "stops", "stations", "area"]) {
        instance.addSource(id, { type: "geojson", data: collection([]) });
      }
      // densidade por baixo de tudo, depois os parques
      instance.addLayer({
        id: "sectors-fill",
        type: "fill",
        source: "sectors",
        paint: { "fill-color": DENSITY_COLOR, "fill-opacity": LOOK[look].fillOpacity },
      });
      instance.addLayer({
        id: "sectors-line",
        type: "line",
        source: "sectors",
        minzoom: 14,
        paint: { "line-color": LOOK[look].halo, "line-width": 0.5, "line-opacity": 0.6 },
      });
      instance.addLayer({
        id: "parks-fill",
        type: "fill",
        source: "parks",
        paint: { "fill-color": ITEMS.parque.color, "fill-opacity": 0.16 },
      });
      instance.addLayer({
        id: "parks-line",
        type: "line",
        source: "parks",
        paint: { "line-color": ITEMS.parque.color, "line-width": 1, "line-opacity": 0.6 },
      });
      instance.addLayer({
        id: "parks-label",
        type: "symbol",
        source: "parks",
        minzoom: 13,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11 },
        paint: { "text-color": LOOK[look].park, "text-halo-color": LOOK[look].halo, "text-halo-width": 1.5 },
      });
      instance.addLayer({
        id: "bike-lanes",
        type: "line",
        source: "bike-lanes",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["match", ["get", "kind"], "ciclovia", ITEMS.ciclovia.color, ITEMS.ciclofaixa.color],
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1, 15, 3, 18, 6],
          "line-dasharray": ["match", ["get", "kind"], "ciclorrota", ["literal", [1.5, 1.5]], ["literal", [1, 0]]],
          "line-opacity": 0.9,
        },
      });
      instance.addLayer({
        id: "heat",
        type: "heatmap",
        source: "thefts",
        maxzoom: 15,
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "n"], 1, 0.02, 40, 1],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 14, 1],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 14, 18, 17, 45],
          "heatmap-color": [
            "interpolate", ["linear"], ["heatmap-density"],
            0, "rgba(0,0,0,0)", 0.2, "#1e3a8a", 0.45, "#7c3aed", 0.7, "#f43f5e", 1, "#fde047",
          ],
          // o calor dá lugar aos pontos quando o mapa aproxima
          "heatmap-opacity": HEAT_FADE,
        },
      });
      // de longe: mancha suave de onde há mais árvores, que some ao aproximar
      instance.addLayer({
        id: "trees-heat",
        type: "heatmap",
        source: "trees",
        maxzoom: 15,
        paint: {
          "heatmap-weight": ["/", ["get", "n"], 40],
          // o raio acompanha ~300 m no chão, então a mancha tem a mesma força em qualquer zoom
          "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], 10, 3, 15, 96],
          "heatmap-intensity": 0.7,
          "heatmap-color": [
            "interpolate", ["linear"], ["heatmap-density"],
            0, "rgba(22,163,74,0)", 0.15, "rgba(74,222,128,0)", 0.35, "rgba(74,222,128,0.45)", 0.6, "rgba(34,197,94,0.65)", 0.85, "rgba(21,128,61,0.8)", 1, "rgba(20,83,45,0.85)",
          ],
          "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 13.5, 1, 15, 0],
        },
      });
      // de perto: cada árvore no lugar onde está
      instance.addLayer({
        id: "tree-dots",
        type: "circle",
        source: "tree-dots",
        minzoom: 13.5,
        paint: {
          "circle-color": "#22c55e",
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 1.6, 16, 3, 18, 5.5],
          "circle-opacity": ["interpolate", ["linear"], ["zoom"], 13.5, 0, 14.5, 0.85],
          "circle-stroke-color": "#14532d",
          "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 14, 0, 16, 0.8],
          "circle-stroke-opacity": ["interpolate", ["linear"], ["zoom"], 13.5, 0, 14.5, 0.9],
        },
      });
      instance.addLayer({
        id: "thefts",
        type: "circle",
        source: "thefts",
        minzoom: 12.5,
        paint: {
          "circle-color": ["case", [">=", ["get", "r"], ["get", "f"]], ITEMS.roubo.color, ITEMS.furto.color],
          "circle-radius": ["interpolate", ["linear"], ["sqrt", ["get", "n"]], 1, 3, 10, 12],
          "circle-opacity": ["interpolate", ["linear"], ["zoom"], 12.5, 0, 13.5, 0.85],
          "circle-stroke-color": "#0b0f14",
          "circle-stroke-width": 0.5,
        },
      });
      instance.addLayer({
        id: "vehicles",
        type: "circle",
        source: "vehicles",
        minzoom: 12,
        paint: {
          "circle-color": ["case", [">=", ["get", "r"], ["get", "f"]], ITEMS.veic_roubo.color, ITEMS.veic_furto.color],
          "circle-radius": ["interpolate", ["linear"], ["sqrt", ["get", "n"]], 1, 2.5, 8, 10],
          "circle-opacity": ["interpolate", ["linear"], ["zoom"], 12, 0, 13, 0.85],
          "circle-stroke-color": "#0b0f14",
          "circle-stroke-width": 0.5,
        },
      });
      instance.addLayer({
        id: "accidents",
        type: "circle",
        source: "accidents",
        minzoom: 12,
        paint: {
          "circle-color": ["match", ["get", "kind"], "fatal", ITEMS.fatal.color, ITEMS.acidente.color],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, ["match", ["get", "kind"], "fatal", 2.5, 1.5], 16, ["match", ["get", "kind"], "fatal", 6, 4]],
          "circle-opacity": ["interpolate", ["linear"], ["zoom"], 12, 0, 13, 0.85],
          "circle-stroke-color": ["match", ["get", "kind"], "fatal", "#ffffff", "#0b0f14"],
          "circle-stroke-width": ["match", ["get", "kind"], "fatal", 1, 0.5],
        },
      });
      instance.addLayer({
        id: "floods",
        type: "circle",
        source: "floods",
        paint: {
          "circle-color": ITEMS.alagamento.color,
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
        maxzoom: 15.5,
        paint: {
          "circle-color": ITEMS.onibus.color,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 1.5, 17, 4],
          "circle-opacity": 0.8,
        },
      });
      // de perto, cada ponto vira o ícone de ônibus
      instance.addLayer({
        id: "stops-icon",
        type: "symbol",
        source: "stops",
        minzoom: 15.5,
        layout: {
          "icon-image": "icon-onibus",
          "icon-size": ["interpolate", ["linear"], ["zoom"], 15.5, 0.5, 18, 0.75],
          "icon-padding": 0,
        },
      });
      instance.addLayer({ id: "leisure", source: "leisure", minzoom: 13, ...places(15.5, false, look) });
      instance.addLayer({ id: "schools", source: "schools", minzoom: 12.5, ...places(15.5, false, look) });
      instance.addLayer({ id: "health", source: "health", minzoom: 11.5, ...places(14.5, false, look) });
      instance.addLayer({ id: "racks", source: "racks", minzoom: 12, ...places(15, false, look) });
      instance.addLayer({ id: "stations", source: "stations", ...places(13, true, look) });
      // faculdades por cima dos outros ícones, um pouco maiores: são poucas e fáceis de perder
      const college = places(13, true, look);
      instance.addLayer({
        id: "colleges",
        source: "colleges",
        minzoom: 11,
        ...college,
        layout: { ...college.layout, "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.7, 15, 1.05] },
      });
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
      visiblePoints(data, hotspots).flatMap(([lon, lat, r0, f0]) => {
        const r = hidden.has("roubo") ? 0 : r0;
        const f = hidden.has("furto") ? 0 : f0;
        if (!r && !f) return [];
        return feature([lon, lat], {
          n: r + f,
          r,
          f,
          tip: [r && `${r} ${r > 1 ? "roubos" : "roubo"}`, f && `${f} ${f > 1 ? "furtos" : "furto"}`].filter(Boolean).join(" e ") + " neste ponto",
        });
      }),
    );
  }, [ready, data, hotspots, hidden]);

  useEffect(() => {
    if (!ready || !cars) return;
    setSource(
      "vehicles",
      cars.points.flatMap(([lon, lat, r0, f0, moto]) => {
        const r = hidden.has("veic_roubo") ? 0 : r0;
        const f = hidden.has("veic_furto") ? 0 : f0;
        if (!r && !f) return [];
        const parts = [r && `${r} ${r > 1 ? "roubados" : "roubado"}`, f && `${f} ${f > 1 ? "furtados" : "furtado"}`].filter(Boolean).join(" e ");
        return feature([lon, lat], { n: r + f, r, f, tip: `Veículos ${parts} neste ponto${moto ? ` (${moto} ${moto > 1 ? "motos" : "moto"})` : ""}` });
      }),
    );
  }, [ready, cars, hidden]);

  useEffect(() => {
    if (!ready || !bike) return;
    setSource(
      "bike-lanes",
      bike.lanes.map(([kind, name, line]) => ({
        type: "Feature",
        geometry: { type: "LineString", coordinates: line },
        // ciclopassarela é um trecho de ciclovia sobre ponte ou viaduto
        properties: { kind: kind === "ciclopassarela" ? "ciclovia" : kind, tip: `${LANE_LABELS[kind]}${name ? `: ${name}` : ""}` },
      })),
    );
    setSource(
      "racks",
      bike.racks.map(([lon, lat, kind, name, spots]) =>
        feature([lon, lat], { kind: "bicicletario", name, tip: `${kind === "paraciclo" ? "Paraciclo" : "Bicicletário"}: ${name}${spots ? ` · ${spots} vagas` : ""}` }),
      ),
    );
  }, [ready, bike]);

  const wantSectors = !hidden.has("densidade");
  useEffect(() => {
    if (!wantSectors || sectors) return;
    fetch(`${import.meta.env.BASE_URL}data/setores.json`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setSectors)
      .catch(() => {});
  }, [wantSectors, sectors]);

  useEffect(() => {
    if (!ready || !sectors) return;
    const fmt = (n: number) => n.toLocaleString("pt-BR");
    setSource(
      "sectors",
      sectors.sectors.map(([d, people, district, rings]) => ({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: rings.map(decodeRing) },
        properties: {
          d,
          tip: people
            ? `${fmt(people)} moradores · ${fmt(Math.round(d / 100) * 100)} hab/km² · ${sectors.districts[district]} (Censo 2022)`
            : `Sem moradores · ${sectors.districts[district]} (Censo 2022)`,
        },
      })),
    );
  }, [ready, sectors]);

  useEffect(() => {
    if (!ready || !trees) return;
    setSource("trees", trees.points.map(([lon, lat, n]) => feature([lon, lat], { n })));
  }, [ready, trees]);

  const wantTrees = !hidden.has("arvore");
  useEffect(() => {
    if (!wantTrees || treeDots) return;
    fetch(`${import.meta.env.BASE_URL}data/arvores_pontos.json`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(({ deltas }: { deltas: number[] }) => {
        // inteiros de 1e-5 grau, cada ponto como diferença do anterior
        const out: GeoJSON.Feature[] = new Array(deltas.length / 2);
        let x = 0, y = 0;
        for (let i = 0; i < deltas.length; i += 2) {
          x += deltas[i]; y += deltas[i + 1];
          out[i / 2] = { type: "Feature", geometry: { type: "Point", coordinates: [x / 1e5, y / 1e5] }, properties: {} };
        }
        setTreeDots(out);
      })
      .catch(() => {});
  }, [wantTrees, treeDots]);

  useEffect(() => {
    if (!ready || !treeDots) return;
    setSource("tree-dots", treeDots);
  }, [ready, treeDots]);

  useEffect(() => {
    if (!ready || !flood) return;
    setSource("floods", flood.points.map((p) => feature(p, { tip: "Ocorrência de alagamento (Defesa Civil)" })));
  }, [ready, flood]);

  useEffect(() => {
    if (!ready || !colleges) return;
    setSource(
      "colleges",
      colleges.colleges.map(([lon, lat, kind, name, acronym, students]) =>
        feature([lon, lat], {
          kind: `fac_${kind}`,
          name: acronym || name,
          tip: `Faculdade ${kind === "publica" ? "pública" : "particular"}: ${name} · ${students.toLocaleString("pt-BR")} matrículas presenciais (sede)`,
        }),
      ),
    );
  }, [ready, colleges]);

  useEffect(() => {
    if (!ready || !leisure) return;
    const labels: Record<string, string> = {
      shopping: "Shopping", biblioteca: "Biblioteca", centro_cultural: "Centro cultural", museu: "Museu",
      palco: "Teatro ou cinema", esporte: "Esporte público", clube: "Clube particular", feira: "Feira livre",
    };
    setSource(
      "parks",
      leisure.parks.map(([name, category, rings]) => ({
        type: "Feature",
        geometry: { type: "MultiPolygon", coordinates: rings.map((ring) => [ring]) },
        properties: { name, category },
      })),
    );
    setSource(
      "leisure",
      leisure.places.map(([lon, lat, kind, name, extra]) =>
        feature([lon, lat], {
          kind,
          name,
          tip: `${labels[kind]}: ${name}${kind === "feira" ? ` · ${extra}` : kind === "shopping" && extra ? ` · ${extra} lojas` : ""}`,
        }),
      ),
    );
  }, [ready, leisure]);

  useEffect(() => {
    if (!ready || !crashes) return;
    setSource(
      "accidents",
      // os fatais por cima dos demais
      [...crashes.points]
        .sort((a, b) => a[2] - b[2])
        .map(([lon, lat, fatal, pedestrian]) =>
          feature([lon, lat], {
            kind: fatal ? "fatal" : "acidente",
            tip: `Acidente ${fatal ? "com morte" : "com feridos"}${pedestrian ? " · atropelamento" : ""} (Infosiga)`,
          }),
        ),
    );
  }, [ready, crashes]);

  useEffect(() => {
    if (!ready || !health) return;
    const kinds = { ubs: "UBS", hospital: "Hospital geral público", urgencia: "Pronto atendimento" };
    setSource(
      "health",
      health.places
        .filter((p) => p[3])
        .map(([lon, lat, kind, , name]) => feature([lon, lat], { kind, name, tip: `${kinds[kind]}: ${name}` })),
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
      const visible = (layer: string, on: boolean) =>
        instance.getLayer(layer) && instance.setLayoutProperty(layer, "visibility", on ? "visible" : "none");
      visible("floods", !hidden.has("alagamento"));
      visible("stops", !hidden.has("onibus"));
      visible("stops-icon", !hidden.has("onibus"));
      const crime = !(hidden.has("roubo") && hidden.has("furto"));
      visible("heat", crime);
      visible("thefts", crime && !heatOnly);
      // no modo calor a mancha fica em qualquer zoom; no modo pontos ela cede lugar aos boletins
      instance.setLayerZoomRange("heat", 0, heatOnly ? 24 : 15);
      instance.setPaintProperty("heat", "heatmap-opacity", heatOnly ? 0.8 : HEAT_FADE);
      for (const layer of ["parks-fill", "parks-line", "parks-label"]) visible(layer, !hidden.has("parque"));
      for (const layer of ["sectors-fill", "sectors-line"]) visible(layer, !hidden.has("densidade"));
      visible("trees-heat", !hidden.has("arvore"));
      visible("tree-dots", !hidden.has("arvore"));
      for (const layer of ["stations", "health", "schools", "accidents", "leisure", "colleges", "racks", "bike-lanes"]) {
        const kinds = KINDS.filter((kind) => !hidden.has(kind));
        if (instance.getLayer(layer)) instance.setFilter(layer, ["in", ["get", "kind"], ["literal", kinds]]);
      }
    };
    // o estilo pode estar recarregando; nesse caso aplica quando o mapa assentar
    try {
      apply();
    } catch {
      instance.once("idle", apply);
    }
  }, [ready, hidden, heatOnly]);

  // o círculo acompanha o slider; o mapa só se move quando o endereço muda
  useEffect(() => {
    if (!ready) return;
    setSource("area", point ? [circle(point, radius)] : []);
  }, [ready, point, radius]);

  useEffect(() => {
    if (!ready || !data) return;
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

  const toggle = (kind: Kind) => {
    const next = new Set(off);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    setOff(next);
  };
  const toggleGroup = (kinds: Kind[], allOn: boolean) => {
    const next = new Set(off);
    for (const kind of kinds) {
      if (allOn) next.add(kind);
      else next.delete(kind);
    }
    setOff(next);
  };

  // quantos itens de cada tipo existem nos dados, para a dica da legenda
  const counts = useMemo(() => {
    const result: Partial<Record<Kind, number>> = {};
    const add = (kind: Kind, n = 1) => (result[kind] = (result[kind] ?? 0) + n);
    data?.points.forEach((p) => {
      add("roubo", p[2]);
      add("furto", p[3]);
    });
    cars?.points.forEach((p) => {
      add("veic_roubo", p[2]);
      add("veic_furto", p[3]);
    });
    bike?.lanes.forEach((l) => add(l[0] === "ciclopassarela" ? "ciclovia" : l[0]));
    if (bike) result.bicicletario = bike.racks.length;
    if (flood) result.alagamento = flood.points.length;
    if (sectors) result.densidade = sectors.sectors.length;
    if (trees) result.arvore = trees.total;
    crashes?.points.forEach((p) => add(p[2] ? "fatal" : "acidente"));
    if (leisure) result.parque = leisure.parks.length;
    colleges?.colleges.forEach((p) => add(`fac_${p[2]}`));
    leisure?.places.forEach((p) => add(p[2]));
    health?.places.filter((p) => p[3]).forEach((p) => add(p[2]));
    schools?.schools.forEach((p) => add(p[2]));
    transit?.stations.forEach((p) => add(p[2]));
    if (transit) result.onibus = transit.stops.length;
    return result;
  }, [data, cars, bike, trees, sectors, flood, crashes, leisure, colleges, health, schools, transit]);

  const setAll = (kinds: Kind[]) => setOff(new Set(kinds));
  const groups = Object.keys(GROUPS) as Group[];

  return (
    <>
      <div ref={container} className="map" />
      <div className="absolute bottom-8 right-3 z-20 hidden w-72 overflow-hidden rounded-2xl border border-line bg-panel text-xs shadow-2xl backdrop-blur md:block">
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2.5 font-semibold text-ink hover:bg-raised">
          <Layers size={15} className="text-accent" />
          Camadas
          <span className="ml-auto font-normal text-faint">
            {KINDS.length - hidden.size} de {KINDS.length}
          </span>
          <ChevronDown size={15} className={`text-muted transition-transform ${open ? "" : "-rotate-90"}`} />
        </button>
        {focus && (
          <div className="flex items-center gap-2 border-t border-line bg-accent/10 px-3 py-2 text-ink">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            <span className="min-w-0 flex-1">
              Mostrando só <b className="font-semibold">{focus.label}</b>
              <span className="block text-[10px] text-faint">Volte ao resumo para ver todas as camadas</span>
            </span>
          </div>
        )}
        {open && !focus && (
          <>
            <div className="flex gap-1 border-t border-line px-3 py-2">
              {[
                { label: "Essencial", kinds: START_OFF },
                { label: "Tudo", kinds: [] as Kind[] },
                { label: "Nada", kinds: KINDS },
              ].map((preset) => (
                <button
                  key={preset.label}
                  onClick={() => setAll(preset.kinds)}
                  className="flex-1 rounded-lg border border-line py-1 text-muted hover:border-accent/50 hover:text-ink"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <ul className="max-h-[calc(100vh-15rem)] overflow-y-auto border-t border-line py-1">
              {groups.map((group) => {
                const kinds = KINDS.filter((kind) => ITEMS[kind].group === group);
                const on = kinds.filter((kind) => !off.has(kind)).length;
                const first = ITEMS[kinds[0]];
                const GroupIcon = GROUPS[group].Icon ?? first.Icon;
                const isOpen = expanded === group;
                return (
                  <li key={group} className={isOpen ? "bg-raised" : ""}>
                    <div className="flex items-center gap-2 px-3 py-1.5">
                      <button
                        onClick={() => setExpanded(isOpen ? null : group)}
                        aria-expanded={isOpen}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className="grid h-6 w-6 shrink-0 place-items-center rounded-lg"
                          style={{ background: on ? first.color : "transparent", border: on ? "none" : "1px solid var(--line)" }}
                        >
                          <GroupIcon size={13} color={on ? "#0b0f14" : "var(--faint)"} strokeWidth={2.25} />
                        </span>
                        <span className="min-w-0">
                          <span className={`block truncate font-medium ${on ? "text-ink" : "text-faint"}`}>{GROUPS[group].label}</span>
                          <span className="block text-[10px] text-faint">
                            {GROUPS[group].source}
                            {kinds.length > 1 && ` · ${on} de ${kinds.length}`}
                          </span>
                        </span>
                        <ChevronDown size={14} className={`ml-auto shrink-0 text-faint transition-transform ${isOpen ? "" : "-rotate-90"}`} />
                      </button>
                      <button
                        role="switch"
                        aria-checked={on > 0}
                        aria-label={`Mostrar ${GROUPS[group].label}`}
                        onClick={() => toggleGroup(kinds, on > 0)}
                        className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${on === 0 ? "bg-faint/40" : on === kinds.length ? "bg-accent" : "bg-accent/50"}`}
                      >
                        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${on ? "left-3.5" : "left-0.5"}`} />
                      </button>
                    </div>
                    {isOpen && (
                      <div className="space-y-2 px-3 pb-2.5 pl-11">
                        {group === "crime" && (
                          <div className="grid grid-cols-2 rounded-lg bg-panel p-0.5 text-[11px]">
                            {[false, true].map((mode) => (
                              <button
                                key={String(mode)}
                                onClick={() => setHeatOnly(mode)}
                                aria-pressed={heatOnly === mode}
                                className={`rounded-md py-1 transition ${heatOnly === mode ? "bg-raised text-ink shadow" : "text-muted hover:text-ink"}`}
                              >
                                {mode ? "Mapa de calor" : "Cada boletim"}
                              </button>
                            ))}
                          </div>
                        )}
                        {group === "green" && (
                          <div className="space-y-1">
                            <div className="h-2 rounded-full" style={{ background: "linear-gradient(to right, rgba(74,222,128,0.25), #22c55e, #15803d, #14532d)" }} />
                            <div className="flex justify-between text-[10px] text-faint"><span>poucas</span><span>muitas</span></div>
                            <p className="text-[10px] text-faint">De longe, a mancha mostra onde há mais árvores de calçada. Aproxime para ver cada uma.</p>
                          </div>
                        )}
                        {group === "people" && (
                          <div className="space-y-0.5">
                            {DENSITY.map((b) => (
                              <div key={b.label} className="flex items-center gap-2 text-[11px] text-muted">
                                <span className="h-2.5 w-4 rounded-sm" style={{ background: b.color }} />
                                {b.label}
                              </div>
                            ))}
                            <p className="pt-0.5 text-[10px] text-faint">Moradores por km² em cada setor censitário</p>
                          </div>
                        )}
                        <div className="flex flex-col gap-1">
                          {kinds.map((kind) => {
                            const { label, color, Icon, place, area, line } = ITEMS[kind];
                            const hidden = off.has(kind);
                            return (
                              <label key={kind} className="flex cursor-pointer items-center gap-2 rounded-md py-0.5 hover:text-ink">
                                <input type="checkbox" checked={!hidden} onChange={() => toggle(kind)} className="accent-[var(--accent)]" />
                                {line ? (
                                  <span className="w-4" style={{ borderTop: `3px ${line} ${color}` }} />
                                ) : area ? (
                                  <span className="h-3 w-3 rounded-sm border" style={{ background: `${color}40`, borderColor: color }} />
                                ) : place ? (
                                  <span className="grid h-4 w-4 place-items-center rounded-full" style={{ background: color }}>
                                    <Icon size={10} color="#0b0f14" strokeWidth={2.5} />
                                  </span>
                                ) : kind === "arvore" ? (
                                  <span className="h-2.5 w-4 rounded-sm" style={{ background: "linear-gradient(90deg, #bbf7d0, #16a34a, #14532d)" }} />
                                ) : (
                                  <span className="mx-0.5 h-2.5 w-2.5 rounded-full" style={{ background: color, boxShadow: kind === "alagamento" ? "0 0 0 1.5px #fff" : undefined }} />
                                )}
                                <span className={hidden ? "text-faint" : "text-ink"}>{label}</span>
                                {counts[kind] != null && <span className="ml-auto tabular-nums text-faint">{counts[kind].toLocaleString("pt-BR")}</span>}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-line px-3 py-2 text-faint">
              Boletins, acidentes e pontos de ônibus aparecem ao aproximar. Passe o mouse num ícone para detalhes.
            </p>
          </>
        )}
      </div>
    </>
  );
}
