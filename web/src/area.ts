/**
 * Contagens que dependem do raio escolhido no slider, comparadas com a cidade no mesmo raio.
 * A referência é uma amostra dos locais urbanos (pontos com boletim de celular).
 */
import { visiblePoints, type Accidents, type Census, type Data, type Flood, type LngLat, type Transit, type StreetTrees, type Vehicles } from "./data";
import { cityDistribution, Grid, percentile, quantile } from "./radius";

type Theft = readonly [number, number, number, number];
type Crash = readonly [number, number, number, number];
type Car = readonly [number, number, number, number, number];
type Sector = Census["points"][number];

export interface Indexes {
  refs: LngLat[];
  thefts: Grid<Theft> | null;
  calmThefts: Grid<Theft> | null;
  crashes: Grid<Crash> | null;
  floods: Grid<LngLat> | null;
  stops: Grid<LngLat> | null;
  cars: Grid<Car> | null;
  sectors: Grid<Sector> | null;
  trees: Grid<readonly [number, number, number]> | null;
}

export interface Area extends Indexes {
  radius: number;
}

export function buildIndexes(data: Data | null, crashes: Accidents | null, flood: Flood | null, transit: Transit | null, cars: Vehicles | null, census: Census | null, trees: StreetTrees | null): Indexes {
  return {
    refs: data ? data.points.filter((_, i) => i % 20 === 0).map((p) => [p[0], p[1]] as LngLat) : [],
    thefts: data && new Grid<Theft>(visiblePoints(data, true)),
    calmThefts: data && new Grid<Theft>(visiblePoints(data, false)),
    crashes: crashes && new Grid<Crash>(crashes.points),
    floods: flood && new Grid<LngLat>(flood.points),
    stops: transit && transit.stops.length ? new Grid<LngLat>(transit.stops) : null,
    cars: cars && new Grid<Car>(cars.points),
    sectors: census && new Grid<Sector>(census.points),
    trees: trees && new Grid<readonly [number, number, number]>(trees.points),
  };
}

export function safety(area: Area, point: LngLat, hotspots: boolean) {
  const grid = (hotspots ? area.thefts : area.calmThefts)!;
  const r = area.radius;
  const roubo = grid.sum(point, r, (p) => p[2]);
  const furto = grid.sum(point, r, (p) => p[3]);
  const total = roubo + furto;
  const ref = cityDistribution(`celular:${r}:${hotspots}`, area.refs, (q) => grid.sum(q, r, (p) => p[2] + p[3]));
  const pct = percentile(ref, total);
  const level =
    pct > 85
      ? ({ status: "bad", text: "Muito acima da mediana" } as const)
      : pct > 60
        ? ({ status: "warn", text: "Acima da mediana" } as const)
        : pct > 40
          ? ({ status: "ok", text: "Perto da mediana" } as const)
          : ({ status: "good", text: "Abaixo da mediana" } as const);
  return { roubo, furto, total, percentile: pct, median: quantile(ref, 0.5), level } as const;
}

export function accidents(area: Area, point: LngLat) {
  const grid = area.crashes!;
  const r = area.radius;
  const count = grid.sum(point, r);
  const fatal = grid.sum(point, r, (p) => p[2]);
  const pedestrian = grid.sum(point, r, (p) => p[3]);
  const ref = cityDistribution(`acidentes:${r}`, area.refs, (q) => grid.sum(q, r));
  const median = quantile(ref, 0.5);
  const p90 = quantile(ref, 0.9);
  const pct = percentile(ref, count);
  const level =
    count > p90
      ? ({ status: "bad", text: "Muito acima da mediana" } as const)
      : count > median
        ? ({ status: "warn", text: "Acima da mediana" } as const)
        : ({ status: "good", text: count === 0 ? "Nenhum acidente com vítima" : "Na mediana ou abaixo" } as const);
  return { count, fatal, pedestrian, median, p90, percentile: pct, level } as const;
}

export function floods(area: Area, flood: Flood, point: LngLat) {
  const r = area.radius;
  const count = area.floods!.sum(point, r);
  const [lon, lat] = point;
  const kx = 111_320 * Math.cos((lat * Math.PI) / 180);
  const nearest = Math.min(...flood.points.map((p) => Math.hypot((p[0] - lon) * kx, (p[1] - lat) * 110_750)));
  const ref = cityDistribution(`alagamento:${r}`, area.refs, (q) => area.floods!.sum(q, r));
  const shareWithout = Math.round((ref.filter((v) => v === 0).length / Math.max(1, ref.length)) * 100);
  return { count, nearest, shareWithout };
}

export function busStops(area: Area, point: LngLat) {
  if (!area.stops) return null;
  const r = area.radius;
  const count = area.stops.sum(point, r);
  const ref = cityDistribution(`onibus:${r}`, area.refs, (q) => area.stops!.sum(q, r));
  return { count, median: quantile(ref, 0.5) };
}

export function vehicles(area: Area, point: LngLat) {
  const grid = area.cars!;
  const r = area.radius;
  const roubo = grid.sum(point, r, (p) => p[2]);
  const furto = grid.sum(point, r, (p) => p[3]);
  const moto = grid.sum(point, r, (p) => p[4]);
  const total = roubo + furto;
  const ref = cityDistribution(`veiculos:${r}`, area.refs, (q) => grid.sum(q, r, (p) => p[2] + p[3]));
  const pct = percentile(ref, total);
  const level =
    pct > 85
      ? ({ status: "bad", text: "Muito acima da mediana" } as const)
      : pct > 60
        ? ({ status: "warn", text: "Acima da mediana" } as const)
        : pct > 40
          ? ({ status: "ok", text: "Perto da mediana" } as const)
          : ({ status: "good", text: "Abaixo da mediana" } as const);
  return { roubo, furto, moto, total, percentile: pct, median: quantile(ref, 0.5), level } as const;
}

/** Quem mora no raio: soma dos setores censitários cujo centro cai dentro dele. */
export function profile(area: Area, census: Census, point: LngLat) {
  const grid = area.sectors!;
  const r = area.radius;
  const km2 = (Math.PI * r * r) / 1e6;
  const sum = (i: number) => grid.sum(point, r, (p) => p[i]);
  const people = sum(2);
  const homes = sum(3);
  const aged = sum(4) + sum(5) + sum(6) + sum(7) || 1;
  const density = people / km2;
  const ref = cityDistribution(`densidade:${r}`, area.refs, (q) => grid.sum(q, r, (p) => p[2]) / km2);
  // distrito do setor mais próximo
  const [lon, lat] = point;
  let best = Infinity;
  let district = "";
  for (const p of census.points) {
    const d = (p[0] - lon) ** 2 + (p[1] - lat) ** 2;
    if (d < best) {
      best = d;
      district = census.districts[p[9]];
    }
  }
  return {
    people,
    density,
    median: quantile(ref, 0.5),
    percentile: percentile(ref, density),
    perHome: homes ? people / homes : 0,
    kids: sum(4) / aged,
    young: sum(5) / aged,
    adult: sum(6) / aged,
    old: sum(7) / aged,
    favela: people ? sum(8) / people : 0,
    district,
  };
}

/** Árvores de calçada no raio (pela grade de ~100 m), comparadas com a cidade. Mais é melhor. */
export function greenery(area: Area, point: LngLat) {
  const grid = area.trees!;
  const r = area.radius;
  const count = grid.sum(point, r, (p) => p[2]);
  const ref = cityDistribution(`arvores:${r}`, area.refs, (q) => grid.sum(q, r, (p) => p[2]));
  const pct = percentile(ref, count);
  const level =
    pct >= 75
      ? ({ status: "good", text: "Bem mais arborizado que a mediana" } as const)
      : pct >= 50
        ? ({ status: "good", text: "Mais arborizado que a mediana" } as const)
        : pct >= 25
          ? ({ status: "ok", text: "Um pouco menos que a mediana" } as const)
          : ({ status: "warn", text: "Pouca árvore na calçada" } as const);
  return { count, median: quantile(ref, 0.5), percentile: pct, perKm: count / ((Math.PI * r * r) / 1e6), level } as const;
}
