/**
 * Decision helpers for the park's ambient life (walkers, ducks, the dog's ball, the bench).
 * Decoration only: nothing here touches scores. No DOM, so these are unit tested.
 */
import {
  CELLS,
  SIZE,
  createRng,
  isBed,
  isEdge,
  isPond,
  manhattan,
  neighbors,
  nextFloat,
  pick,
  type Park,
  type Rng,
} from '../rules';

/** Squares a person or dog may wander onto: not water, not flowerbeds. */
export const strollable = (park: Park, cell: number): boolean => !isPond(park, cell) && !isBed(park, cell);

/**
 * Next square for an ambient walker: a neighbouring strollable square, picked with a lean
 * toward busier ground (people follow worn paths), avoiding stepping straight back.
 */
export function nextStroll(park: Park, crowd: readonly number[], rng: Rng, from: number, prev: number): number {
  const open = neighbors(from).filter((n) => strollable(park, n));
  const pool = open.length > 1 ? open.filter((n) => n !== prev) : open;
  if (!pool.length) return from;
  const weights = pool.map((n) => (Math.max(0, crowd[n] ?? 0) + 1) ** 1.5);
  let r = nextFloat(rng) * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** Every pond square. */
export const pondCells = (park: Park): number[] =>
  Array.from({ length: CELLS }, (_, k) => k).filter((k) => isPond(park, k));

/** Next square for a duck: stay put or paddle to a neighbouring pond square. */
export function pondWander(park: Park, rng: Rng, from: number): number {
  return pick(rng, [from, ...neighbors(from).filter((n) => isPond(park, n))]);
}

/**
 * True when a straight line between two points (in square units, 0..SIZE) stays on the board
 * and never crosses the pond. Used so the dog's ball is never thrown into the water.
 */
export function clearLine(park: Park, x0: number, y0: number, x1: number, y1: number): boolean {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 6) + 1;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * i) / n;
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return false;
    if (isPond(park, Math.floor(y) * SIZE + Math.floor(x))) return false;
  }
  return true;
}

/** An edge square for the reading bench: open grass, away from Start, Gate and the fountain. */
export function benchCell(park: Park, seed: number): number | null {
  const options = Array.from({ length: CELLS }, (_, k) => k).filter(
    (k) =>
      isEdge(k) &&
      strollable(park, k) &&
      k !== park.fountain &&
      manhattan(k, park.start) >= 3 &&
      manhattan(k, park.gate) >= 3,
  );
  return options.length ? pick(createRng(seed), options) : null;
}
