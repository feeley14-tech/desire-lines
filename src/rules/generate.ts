import {
  BED_CHANCE,
  BED_COST,
  CELLS,
  MAX_FOUNTAIN_DETOUR,
  MIN_DOOR_DISTANCE,
  MIN_FOUNTAIN_DISTANCE,
  POND,
  POND_WALK,
} from './constants';
import { EDGE_CELLS, isEdge, manhattan, neighbors, sideOf } from './grid';
import type { Park } from './park';
import { bestRoute, shortestSteps } from './pathfind';
import { nextFloat, nextInt, pick, type Rng } from './rng';

/** Builds a new random park. Start and Gate sit on different edges, far apart; the fountain is reachable. */
export function generatePark(rng: Rng): Park {
  let start: number;
  let gate: number;
  for (;;) {
    start = pick(rng, EDGE_CELLS);
    gate = pick(rng, EDGE_CELLS);
    if (sideOf(start) !== sideOf(gate) && manhattan(start, gate) >= MIN_DOOR_DISTANCE) break;
  }
  const buzz = 0.15 + nextFloat(rng) * 0.6;

  const terrain = Array<number>(CELLS).fill(0);
  for (let i = 0; i < CELLS; i++) if (nextFloat(rng) < BED_CHANCE) terrain[i] = BED_COST;

  // Pond: a short random walk through the interior.
  let c: number;
  do c = nextInt(rng, CELLS);
  while (isEdge(c));
  for (let j = 0; j < POND_WALK; j++) {
    if (!isEdge(c)) terrain[c] = POND;
    c = pick(rng, neighbors(c));
  }

  terrain[start] = 0;
  terrain[gate] = 0;
  const draft: Park = { start, gate, fountain: -1, terrain, buzz };
  const zero = Array<number>(CELLS).fill(0);
  let fountain: number;
  let tries = 0;
  do {
    fountain = nextInt(rng, CELLS);
    draft.fountain = fountain;
    if (++tries > 2000) return generatePark(rng); // pathological layout: start over
  } while (
    isEdge(fountain) ||
    manhattan(fountain, start) < MIN_FOUNTAIN_DISTANCE ||
    manhattan(fountain, gate) < MIN_FOUNTAIN_DISTANCE ||
    terrain[fountain] !== 0 ||
    manhattan(start, fountain) + manhattan(fountain, gate) > manhattan(start, gate) + MAX_FOUNTAIN_DETOUR ||
    shortestSteps(draft) < 0 ||
    bestRoute(draft, zero, true).length === 0
  );
  return draft;
}
