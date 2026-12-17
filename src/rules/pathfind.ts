import { CELLS, STEP_COST } from './constants';
import { neighbors } from './grid';
import { isPond, type Park } from './park';

/** Binary min-heap of [priority, cell] pairs. */
class MinHeap {
  private items: [number, number][] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: [number, number]): void {
    const h = this.items;
    h.push(item);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (h[p][0] <= h[i][0]) break;
      [h[p], h[i]] = [h[i], h[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const h = this.items;
    const top = h[0];
    const last = h.pop()!;
    if (h.length) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && h[l][0] < h[m][0]) m = l;
        if (r < h.length && h[r][0] < h[m][0]) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Cheapest path from `from` to `to`, where entering square k costs weights[k].
 * Ponds are never entered. Returns the squares in order, including both ends.
 */
export function cheapestPath(park: Park, weights: readonly number[], from: number, to: number): number[] {
  const dist = new Float64Array(CELLS).fill(Infinity);
  const prev = new Int32Array(CELLS).fill(-1);
  dist[from] = 0;
  const heap = new MinHeap();
  heap.push([0, from]);
  while (heap.size) {
    const [d, u] = heap.pop();
    if (d > dist[u]) continue;
    if (u === to) break;
    for (const v of neighbors(u)) {
      if (isPond(park, v)) continue;
      const nd = d + weights[v];
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
        heap.push([nd, v]);
      }
    }
  }
  if (!Number.isFinite(dist[to])) return [];
  const path: number[] = [];
  for (let k = to; k >= 0; k = prev[k]) path.unshift(k);
  return path;
}

/**
 * Cheapest Start-to-Gate route for a set of per-square weights (step cost added on top),
 * optionally forced through the fountain.
 */
export function bestRoute(park: Park, weights: readonly number[], viaFountain: boolean): number[] {
  const w = weights.map((x) => x + STEP_COST);
  if (!viaFountain) return cheapestPath(park, w, park.start, park.gate);
  const a = cheapestPath(park, w, park.start, park.fountain);
  const b = cheapestPath(park, w, park.fountain, park.gate);
  if (!a.length || !b.length) return [];
  const join = (x: number[], y: number[]) => x.concat(y.slice(1));
  const legal = (r: number[]) => new Set(r).size === r.length;
  if (legal(join(a, b))) return join(a, b);
  // The legs overlap. A route never revisits a square, so re-plan one leg around the other.
  const without = (route: number[]) => {
    const blocked = w.slice();
    for (const k of route) if (k !== park.fountain) blocked[k] = Infinity;
    return blocked;
  };
  const options: number[][] = [];
  const b2 = cheapestPath(park, without(a), park.fountain, park.gate);
  if (b2.length) options.push(join(a, b2));
  const a2 = cheapestPath(park, without(b), park.start, park.fountain);
  if (a2.length) options.push(join(a2, b));
  const cost = (r: number[]) => r.slice(1).reduce((s, k) => s + w[k], 0);
  options.sort((x, y) => cost(x) - cost(y));
  return options[0] ?? [];
}

/** Fewest steps from Start to Gate, walking around the pond. */
export function shortestSteps(park: Park): number {
  return cheapestPath(park, Array<number>(CELLS).fill(1), park.start, park.gate).length - 1;
}
