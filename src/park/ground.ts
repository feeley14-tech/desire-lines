/**
 * How worn the ground looks for a crowd number. Pure data, no DOM, so it can be tested.
 * The drawing code and the on-screen key both read from here, so they always agree.
 */

/** 0 lush grass, 1 faint trail, 2 trampled, 3 dirt path, 4 mud. */
export type Wear = 0 | 1 | 2 | 3 | 4;

export function wearOf(crowd: number): Wear {
  if (crowd <= 0) return 0;
  if (crowd <= 2) return 1;
  if (crowd <= 5) return 2;
  if (crowd <= 7) return 3;
  return 4;
}

export interface WearStyle {
  /** Crowd numbers this look covers, for the key. */
  range: string;
  name: string;
  color: string;
  /** Width of the worn track, as a share of a square. */
  width: number;
}

export const WEAR: readonly WearStyle[] = [
  { range: '0', name: 'Lush grass', color: '#5e9445', width: 0 },
  { range: '1–2', name: 'Faint trail', color: '#86a85a', width: 0.34 },
  { range: '3–5', name: 'Trampled', color: '#ad9c62', width: 0.58 },
  { range: '6–7', name: 'Dirt path', color: '#c08c58', width: 0.74 },
  { range: '8–9', name: 'Mud', color: '#6e4f37', width: 0.86 },
];
