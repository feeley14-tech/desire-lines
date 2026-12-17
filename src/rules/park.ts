import { BED_COST, POND } from './constants';

/** One day's park layout. Everyone in a tier plays the same park on the same day. */
export interface Park {
  start: number;
  gate: number;
  fountain: number;
  /** Per square: 0 = grass, BED_COST = flowerbed, POND = water (no entry). */
  terrain: number[];
  /** 0.15-0.75: how tempting the fountain looks to the crowd today. Only the simulated crowd uses it. */
  buzz: number;
}

export const isPond = (park: Park, cell: number): boolean => park.terrain[cell] >= POND;
export const isBed = (park: Park, cell: number): boolean => park.terrain[cell] === BED_COST;
/** Extra points for stepping on a square because of its terrain (flowerbed), 0 otherwise. */
export const terrainCost = (park: Park, cell: number): number => (isPond(park, cell) ? 0 : park.terrain[cell]);
