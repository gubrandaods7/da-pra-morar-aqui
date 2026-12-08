import type { LngLat } from "./data";

const KX = 111_320;
const KY = 110_750;
const CELL = 0.005; // graus, ~500 m

/** Índice em grade para somar pontos dentro de um raio sem percorrer todos. */
export class Grid<P extends readonly number[]> {
  private cells = new Map<string, P[]>();

  constructor(points: readonly P[]) {
    for (const p of points) {
      const key = `${Math.floor(p[0] / CELL)}:${Math.floor(p[1] / CELL)}`;
      const cell = this.cells.get(key);
      if (cell) cell.push(p);
      else this.cells.set(key, [p]);
    }
  }

  /** Soma weight(p) dos pontos a até r metros. */
  sum([lon, lat]: LngLat, r: number, weight: (p: P) => number = () => 1) {
    const kx = KX * Math.cos((lat * Math.PI) / 180);
    const dx = Math.ceil(r / kx / CELL);
    const dy = Math.ceil(r / KY / CELL);
    const cx = Math.floor(lon / CELL);
    const cy = Math.floor(lat / CELL);
    let total = 0;
    for (let x = cx - dx; x <= cx + dx; x++) {
      for (let y = cy - dy; y <= cy + dy; y++) {
        const cell = this.cells.get(`${x}:${y}`);
        if (!cell) continue;
        for (const p of cell) {
          if (Math.hypot((p[0] - lon) * kx, (p[1] - lat) * KY) <= r) total += weight(p);
        }
      }
    }
    return total;
  }
}

const cache = new Map<string, number[]>();

/**
 * Distribuição ordenada de um valor medido em cada local de referência (amostra dos locais urbanos).
 * Guardada por chave, para o slider não recalcular o que já viu.
 */
export function cityDistribution(key: string, refs: readonly LngLat[], measure: (p: LngLat) => number) {
  let values = cache.get(key);
  if (!values) {
    values = refs.map(measure).sort((a, b) => a - b);
    cache.set(key, values);
  }
  return values;
}

export const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;

/** Parcela (0 a 99) dos locais com valor menor que v. */
export function percentile(sorted: number[], v: number) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return Math.min(99, Math.round((lo / Math.max(1, sorted.length)) * 100));
}
