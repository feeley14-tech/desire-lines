import { CELLS, SIZE } from './constants';

export const rowOf = (cell: number): number => Math.floor(cell / SIZE);
export const colOf = (cell: number): number => cell % SIZE;
export const cellAt = (row: number, col: number): number => row * SIZE + col;

/** Steps between two squares when walking only up, down, left and right. */
export const manhattan = (a: number, b: number): number =>
  Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b));

const NEIGHBORS: readonly (readonly number[])[] = Array.from({ length: CELLS }, (_, k) => {
  const r = rowOf(k);
  const c = colOf(k);
  const out: number[] = [];
  if (r > 0) out.push(k - SIZE);
  if (r < SIZE - 1) out.push(k + SIZE);
  if (c > 0) out.push(k - 1);
  if (c < SIZE - 1) out.push(k + 1);
  return out;
});

/** Squares you can step to from `cell` (ignores terrain). */
export const neighbors = (cell: number): readonly number[] => NEIGHBORS[cell];

export const areNeighbors = (a: number, b: number): boolean => manhattan(a, b) === 1;

export type Side = 'top' | 'bottom' | 'left' | 'right';

/** Every square on the outer edge of the park. */
export const EDGE_CELLS: readonly number[] = Array.from({ length: CELLS }, (_, k) => k).filter((k) => {
  const r = rowOf(k);
  const c = colOf(k);
  return r === 0 || r === SIZE - 1 || c === 0 || c === SIZE - 1;
});

const EDGE_SET = new Set(EDGE_CELLS);
export const isEdge = (cell: number): boolean => EDGE_SET.has(cell);

/** Which side an edge square is on. Corners count as top or bottom. */
export function sideOf(cell: number): Side {
  const r = rowOf(cell);
  const c = colOf(cell);
  if (r === 0) return 'top';
  if (r === SIZE - 1) return 'bottom';
  if (c === 0) return 'left';
  return 'right';
}
