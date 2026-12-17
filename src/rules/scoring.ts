import { CELLS, FOUNTAIN_SWING, MAX_CROWD_COST, STEP_COST } from './constants';
import { areNeighbors } from './grid';
import { isPond, terrainCost, type Park } from './park';

/** How many routes touched each square (a route counts once per square). */
export function footfall(routes: readonly (readonly number[])[]): number[] {
  const counts = Array<number>(CELLS).fill(0);
  for (const route of routes) for (const k of new Set(route)) counts[k]++;
  return counts;
}

/**
 * Turns footfall into crowd cost 0..MAX_CROWD_COST, relative to the busiest square.
 * Start and Gate are free because everyone has to use them.
 * cost = round(9 * sqrt(count / busiest))
 */
export function crowdCost(park: Park, counts: readonly number[]): number[] {
  let busiest = 1;
  counts.forEach((v, i) => {
    if (i !== park.start && i !== park.gate && v > busiest) busiest = v;
  });
  return counts.map((v, i) =>
    i === park.start || i === park.gate ? 0 : Math.round(MAX_CROWD_COST * Math.sqrt(v / busiest)),
  );
}

/**
 * Fountain bonus given the share (0..1) of all walkers who visited it.
 * Positive = points taken off your score; negative = a penalty.
 * Nobody: 20, half: 0, everyone: -20.
 */
export function fountainBonus(share: number): number {
  return Math.round(FOUNTAIN_SWING * (1 - 2 * share));
}

/** Share of routes that visited the fountain. */
export function fountainShare(park: Park, routes: readonly (readonly number[])[]): number {
  if (!routes.length) return 0;
  return routes.filter((r) => r.includes(park.fountain)).length / routes.length;
}

/**
 * Route score: for every square after Start, its crowd cost + terrain + 1 step;
 * then minus the fountain bonus if the route visits the fountain. Lower is better.
 */
export function scoreRoute(park: Park, route: readonly number[], cost: readonly number[], bonus: number): number {
  let s = 0;
  for (let i = 1; i < route.length; i++) {
    const k = route[i];
    s += cost[k] + terrainCost(park, k) + STEP_COST;
  }
  if (route.includes(park.fountain)) s -= bonus;
  return s;
}

/** What the route would cost on yesterday's footprints (shown live while drawing; no fountain bonus). */
export function yesterdaysPrice(park: Park, route: readonly number[], yesterday: readonly number[]): number {
  let s = 0;
  for (let i = 1; i < route.length; i++) s += yesterday[route[i]] + terrainCost(park, route[i]) + STEP_COST;
  return s;
}

export type RouteProblem =
  | 'empty'
  | 'wrong-start'
  | 'wrong-end'
  | 'not-adjacent'
  | 'revisits-square'
  | 'enters-pond'
  | 'off-board';

/** Checks that a route is legal. Returns null when it is. The server must run this on every submitted route. */
export function validateRoute(park: Park, route: readonly number[]): RouteProblem | null {
  if (!route.length) return 'empty';
  if (route.some((k) => !Number.isInteger(k) || k < 0 || k >= CELLS)) return 'off-board';
  if (route[0] !== park.start) return 'wrong-start';
  if (route[route.length - 1] !== park.gate) return 'wrong-end';
  if (new Set(route).size !== route.length) return 'revisits-square';
  for (let i = 1; i < route.length; i++) {
    if (!areNeighbors(route[i - 1], route[i])) return 'not-adjacent';
    if (isPond(park, route[i])) return 'enters-pond';
  }
  return null;
}
