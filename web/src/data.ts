export type LngLat = [number, number];
type Point = [lon: number, lat: number, roubo: number, furto: number];

export interface Data {
  period: [string, string];
  radius: number;
  hotspotMin: number;
  reference: { all: number[]; noHotspots: number[] };
  points: Point[];
}

export interface Place {
  point: LngLat;
  label: string;
}

const KX = 111_320;
const KY = 110_750;
const cos = (lat: number) => Math.cos((lat * Math.PI) / 180);

export const visiblePoints = (data: Data, hotspots: boolean) =>
  data.points.filter((p) => hotspots || p[2] + p[3] < data.hotspotMin);

export function safety(data: Data, [lon, lat]: LngLat, hotspots: boolean) {
  let roubo = 0;
  let furto = 0;
  for (const p of visiblePoints(data, hotspots)) {
    if (Math.hypot((p[0] - lon) * KX * cos(lat), (p[1] - lat) * KY) <= data.radius) {
      roubo += p[2];
      furto += p[3];
    }
  }
  const total = roubo + furto;
  const ref = data.reference[hotspots ? "all" : "noHotspots"];
  const percentile = Math.min(ref.filter((v) => v < total).length, 99);
  const level =
    percentile > 85
      ? { text: "Muito acima da mediana", color: "text-rose-400", headline: "Muito roubo e furto de celular por perto" }
      : percentile > 60
        ? { text: "Acima da mediana", color: "text-amber-300", headline: "Atenção com o celular nesta região" }
        : percentile > 40
          ? { text: "Perto da mediana", color: "text-sky-300", headline: "Roubo e furto de celular no padrão da cidade" }
          : { text: "Abaixo da mediana", color: "text-emerald-300", headline: "Poucos boletins de celular por perto" };
  return { roubo, furto, total, median: ref[50], percentile, level };
}

export function circle([lon, lat]: LngLat, radius: number): GeoJSON.Feature {
  const ring = Array.from({ length: 65 }, (_, i) => {
    const a = (i / 64) * 2 * Math.PI;
    return [lon + (radius * Math.cos(a)) / (KX * cos(lat)), lat + (radius * Math.sin(a)) / KY];
  });
  return { type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: {} };
}

export async function geocode(query: string): Promise<Place | null> {
  const params = new URLSearchParams({
    format: "json",
    limit: "1",
    countrycodes: "br",
    bounded: "1",
    viewbox: "-46.83,-23.35,-46.36,-24.01",
    q: query,
  });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
  if (!response.ok) throw new Error(String(response.status));
  const [hit] = await response.json();
  return hit ? { point: [Number(hit.lon), Number(hit.lat)], label: query } : null;
}

export interface Health {
  median: Record<HealthKind, number>;
  places: [lon: number, lat: number, kind: HealthKind, sus: number, name: string][];
}
export type HealthKind = "ubs" | "hospital" | "urgencia";

const HEALTH_LABELS: Record<HealthKind, string> = {
  ubs: "UBS",
  hospital: "Hospital geral público",
  urgencia: "Pronto atendimento",
};

/** Unidade SUS mais próxima de cada tipo, em linha reta. */
export function nearestHealth(health: Health, [lon, lat]: LngLat) {
  return (Object.keys(HEALTH_LABELS) as HealthKind[]).map((kind) => {
    let name = "";
    let metres = Infinity;
    for (const p of health.places) {
      if (p[2] !== kind || !p[3]) continue;
      const d = Math.hypot((p[0] - lon) * KX * cos(lat), (p[1] - lat) * KY);
      if (d < metres) [metres, name] = [d, p[4]];
    }
    return { kind, label: HEALTH_LABELS[kind], name, metres, median: health.median[kind] };
  });
}

export interface Flood {
  period: [string, string];
  radius: number;
  shareWithout: number;
  points: LngLat[];
}

export function floods(flood: Flood, [lon, lat]: LngLat) {
  const distances = flood.points.map((p) => Math.hypot((p[0] - lon) * KX * cos(lat), (p[1] - lat) * KY));
  return { count: distances.filter((d) => d <= flood.radius).length, nearest: Math.min(...distances) };
}

export interface Accidents {
  period: [string, string];
  radius: number;
  median: number;
  p90: number;
  missing: number;
  points: [lon: number, lat: number, fatal: number, pedestrian: number][];
}

/** Acidentes com vítima no raio, comparados à mediana dos locais urbanos. */
export function accidents(data: Accidents, [lon, lat]: LngLat) {
  let count = 0;
  let fatal = 0;
  let pedestrian = 0;
  for (const p of data.points) {
    if (Math.hypot((p[0] - lon) * KX * cos(lat), (p[1] - lat) * KY) > data.radius) continue;
    count++;
    fatal += p[2];
    pedestrian += p[3];
  }
  const level =
    count > data.p90
      ? { text: "Muito acima da mediana", color: "text-rose-400" }
      : count > data.median
        ? { text: "Acima da mediana", color: "text-amber-300" }
        : { text: count === 0 ? "Nenhum acidente com vítima" : "Na mediana ou abaixo", color: "text-emerald-300" };
  return { count, fatal, pedestrian, level };
}

type StationKind = "metro" | "trem" | "terminal";
export interface Transit {
  stopRadius: number;
  median: Record<StationKind, number> & { stops?: number };
  stations: [lon: number, lat: number, kind: StationKind, name: string, lines: string][];
  stops: LngLat[];
}

const metres = ([lon, lat]: LngLat, p: LngLat | [number, number, ...unknown[]]) =>
  Math.hypot((p[0] - lon) * KX * cos(lat), (p[1] - lat) * KY);

export function transit(t: Transit, point: LngLat) {
  const nearest = (kind: StationKind) => {
    let best = { name: "", lines: "", metres: Infinity, median: t.median[kind] };
    for (const s of t.stations) {
      if (s[2] !== kind) continue;
      const m = metres(point, s);
      if (m < best.metres) best = { name: s[3], lines: s[4], metres: m, median: t.median[kind] };
    }
    return best;
  };
  const rail = Math.min(nearest("metro").metres, nearest("trem").metres);
  const stops = t.stops.length ? t.stops.filter((s) => metres(point, s) <= t.stopRadius).length : null;
  const level =
    rail <= 800
      ? { text: "Muito bom", color: "text-emerald-300" }
      : rail <= 1500 || (stops ?? 0) >= 10
        ? { text: "Bom", color: "text-sky-300" }
        : { text: "Depende de ônibus", color: "text-amber-300" };
  return { metro: nearest("metro"), trem: nearest("trem"), terminal: nearest("terminal"), stops, level };
}

export type SchoolKind = "publica" | "infantil" | "particular";
export interface Schools {
  countRadius: number;
  median: Record<SchoolKind, { nearest: number; count: number }>;
  schools: [lon: number, lat: number, kind: SchoolKind, name: string, network: string][];
}

export const SCHOOL_LABELS: Record<SchoolKind, string> = {
  publica: "Escola pública (fundamental e médio)",
  infantil: "Educação infantil pública",
  particular: "Escola particular",
};

export function nearestSchools(data: Schools, point: LngLat) {
  return (Object.keys(SCHOOL_LABELS) as SchoolKind[]).map((kind) => {
    let best = { name: "", network: "", metres: Infinity };
    let count = 0;
    for (const s of data.schools) {
      if (s[2] !== kind) continue;
      const m = metres(point, s);
      if (m <= data.countRadius) count++;
      if (m < best.metres) best = { name: s[3], network: s[4], metres: m };
    }
    return { kind, label: SCHOOL_LABELS[kind], ...best, count, median: data.median[kind] };
  });
}

export interface Boundary {
  rings: LngLat[][];
}

/** Ponto dentro do município (teste do raio cruzando as bordas). */
export function insideCity(boundary: Boundary, [x, y]: LngLat) {
  let inside = false;
  for (const ring of boundary.rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

export type LeisureKind = "shopping" | "biblioteca" | "centro_cultural" | "museu" | "palco" | "esporte" | "clube" | "feira";
type Ring = [number, number][];
export interface Leisure {
  countRadius: number;
  median: {
    parque: number;
    shopping: { nearest: number; count: number };
    cultura: { nearest: number; count: number };
    esporte: { nearest: number; count: number };
    feira: { nearest: number; count: number };
  };
  parks: [name: string, category: string, rings: Ring[]][];
  /** extra: número de lojas no shopping, dia da feira */
  places: [lon: number, lat: number, kind: LeisureKind, name: string, extra: number | string][];
}

export const LEISURE_LABELS: Record<LeisureKind, string> = {
  shopping: "Shopping",
  biblioteca: "Biblioteca",
  centro_cultural: "Centro cultural",
  museu: "Museu",
  palco: "Teatro ou cinema",
  esporte: "Esporte público",
  clube: "Clube particular",
  feira: "Feira livre",
};

/** Distância em metros até a borda mais próxima de um anel (0 se o ponto está dentro). */
function ringDistance(ring: Ring, [lon, lat]: LngLat) {
  const kx = KX * cos(lat);
  let inside = false;
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    // distância ao segmento, em metros
    const ax = (xj - lon) * kx, ay = (yj - lat) * KY;
    const bx = (xi - lon) * kx, by = (yi - lat) * KY;
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return inside ? 0 : best;
}

const WEEK = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

/** Parque mais próximo e, para cada grupo, o lugar mais próximo e quantos há no raio. */
export function nearestLeisure(data: Leisure, point: LngLat) {
  const [lon, lat] = point;
  let park = { name: "", metres: Infinity };
  for (const [name, , rings] of data.parks) {
    for (const ring of rings) {
      const d = ringDistance(ring, point);
      if (d < park.metres) park = { name, metres: d };
    }
  }
  const group = (kinds: LeisureKind[]) => {
    let best = { name: "", kind: kinds[0], extra: "" as number | string, metres: Infinity };
    let count = 0;
    const days = new Set<string>();
    for (const [x, y, kind, name, extra] of data.places) {
      if (!kinds.includes(kind)) continue;
      const d = Math.hypot((x - lon) * KX * cos(lat), (y - lat) * KY);
      if (d <= data.countRadius) {
        count++;
        if (kind === "feira") days.add(String(extra));
      }
      if (d < best.metres) best = { name, kind, extra, metres: d };
    }
    return { ...best, count, days: WEEK.filter((day) => days.has(day)) };
  };
  return {
    park,
    shopping: group(["shopping"]),
    cultura: group(["biblioteca", "centro_cultural", "museu", "palco"]),
    esporte: group(["esporte"]),
    feira: group(["feira"]),
  };
}

export type CollegeKind = "publica" | "particular";
export interface Colleges {
  year: number;
  countRadius: number;
  median: Record<CollegeKind, { nearest: number; count: number }>;
  colleges: [lon: number, lat: number, kind: CollegeKind, name: string, acronym: string, students: number][];
}

/** Faculdade mais próxima de cada tipo (pela sede) e quantas há no raio. */
export function nearestColleges(data: Colleges, [lon, lat]: LngLat) {
  return (["publica", "particular"] as CollegeKind[]).map((kind) => {
    let best = { name: "", acronym: "", students: 0, metres: Infinity };
    let count = 0;
    for (const [x, y, k, name, acronym, students] of data.colleges) {
      if (k !== kind) continue;
      const d = Math.hypot((x - lon) * KX * cos(lat), (y - lat) * KY);
      if (d <= data.countRadius) count++;
      if (d < best.metres) best = { name, acronym, students, metres: d };
    }
    return { kind, label: kind === "publica" ? "Faculdade pública" : "Faculdade particular", ...best, count, median: data.median[kind] };
  });
}

/* ---------- veículos (SSP-SP) ---------- */

export interface Vehicles {
  period: [string, string];
  total: number;
  motoShare: number;
  /** [lon, lat, roubos, furtos, motos] */
  points: [number, number, number, number, number][];
}

/* ---------- bicicleta (GeoSampa) ---------- */

export type LaneKind = "ciclovia" | "ciclofaixa" | "ciclorrota" | "ciclopassarela";
export interface Bike {
  /** distância mediana da cidade até a via de bicicleta mais próxima */
  median: number;
  km: Record<LaneKind, number>;
  lanes: [LaneKind, string, LngLat[]][];
  /** [lon, lat, bicicletario | paraciclo, local, vagas] */
  racks: [number, number, string, string, number][];
}

export const LANE_LABELS: Record<LaneKind, string> = {
  ciclovia: "Ciclovia",
  ciclofaixa: "Ciclofaixa",
  ciclorrota: "Ciclorrota",
  ciclopassarela: "Ciclopassarela",
};

/** Via de bicicleta mais próxima, metros de via dentro do raio e bicicletário mais próximo. */
export function nearestBike(bike: Bike, [lon, lat]: LngLat, radius: number) {
  const kx = 111_320 * Math.cos((lat * Math.PI) / 180);
  const ky = 110_750;
  let best = { metres: Infinity, kind: "ciclofaixa" as LaneKind, name: "" };
  let inside = 0;
  for (const [kind, name, line] of bike.lanes) {
    for (let i = 1; i < line.length; i++) {
      const ax = (line[i - 1][0] - lon) * kx, ay = (line[i - 1][1] - lat) * ky;
      const bx = (line[i][0] - lon) * kx, by = (line[i][1] - lat) * ky;
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best.metres) best = { metres: d, kind, name };
      // trecho dentro do raio, por amostragem: basta para um total em km
      if (d <= radius) {
        const len = Math.sqrt(len2);
        const steps = Math.max(1, Math.ceil(len / 25));
        let n = 0;
        for (let s = 0; s < steps; s++) {
          const u = (s + 0.5) / steps;
          if (Math.hypot(ax + u * dx, ay + u * dy) <= radius) n++;
        }
        inside += (len * n) / steps;
      }
    }
  }
  let rack = { metres: Infinity, name: "", kind: "", spots: 0 };
  for (const [x, y, kind, name, spots] of bike.racks) {
    const d = Math.hypot((x - lon) * kx, (y - lat) * ky);
    if (d < rack.metres) rack = { metres: d, name, kind, spots };
  }
  return { lane: { ...best, metres: Math.round(best.metres) }, inside: Math.round(inside), rack: { ...rack, metres: Math.round(rack.metres) } };
}

/* ---------- Censo 2022 (IBGE) ---------- */

export interface Census {
  year: number;
  people: number;
  share: { kids: number; young: number; adult: number; old: number; favela: number; perHome: number };
  districts: string[];
  /** [lon, lat, pessoas, domicílios, 0-14, 15-29, 30-59, 60+, pessoas em favela, distrito] */
  points: [number, number, number, number, number, number, number, number, number, number][];
}

/* ---------- árvores de calçada (GeoSampa) ---------- */

export interface StreetTrees {
  total: number;
  /** lado da célula da grade, em metros */
  cell: number;
  /** [lon, lat, árvores] no centro de cada célula */
  points: [number, number, number][];
}
