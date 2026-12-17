import { describe, expect, it } from 'vitest';
import { BED_COST, CELLS, POND, createRng, isBed, isEdge, isPond, manhattan, neighbors, type Park } from '../src/rules';
import { benchCell, clearLine, nextStroll, pondCells, pondWander, strollable } from '../src/park/ambient';
import { WEAR, wearOf } from '../src/park/ground';

/** Start top-left, Gate bottom-right, a 2x2 pond in the middle, one flowerbed. */
function testPark(): Park {
  const terrain = Array<number>(CELLS).fill(0);
  for (const k of [65, 66, 77, 78]) terrain[k] = POND;
  terrain[30] = BED_COST;
  return { start: 0, gate: CELLS - 1, fountain: 100, terrain, buzz: 0.4 };
}

describe('ground wear', () => {
  it('maps crowd numbers to the five looks in the brief', () => {
    expect([0, 1, 2, 3, 5, 6, 7, 8, 9].map(wearOf)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it('has a key entry for every look', () => {
    expect(WEAR).toHaveLength(5);
    expect(WEAR.map((w) => w.range)).toEqual(['0', '1–2', '3–5', '6–7', '8–9']);
  });
});

describe('ambient life', () => {
  const park = testPark();

  it('walkers never step into the pond or a flowerbed', () => {
    const rng = createRng(1);
    const crowd = Array<number>(CELLS).fill(5);
    let cell = 54;
    let prev = cell;
    for (let i = 0; i < 2000; i++) {
      const next = nextStroll(park, crowd, rng, cell, prev);
      expect(strollable(park, next)).toBe(true);
      expect(neighbors(cell)).toContain(next);
      prev = cell;
      cell = next;
    }
  });

  it('walkers lean toward busier ground', () => {
    const crowd = Array<number>(CELLS).fill(0);
    crowd[13] = 9; // the square below 1
    const rng = createRng(2);
    let busy = 0;
    for (let i = 0; i < 400; i++) if (nextStroll(park, crowd, rng, 1, -1) === 13) busy++;
    expect(busy).toBeGreaterThan(300);
  });

  it('ducks stay in the pond', () => {
    const rng = createRng(3);
    let cell = pondCells(park)[0];
    for (let i = 0; i < 500; i++) {
      cell = pondWander(park, rng, cell);
      expect(isPond(park, cell)).toBe(true);
    }
  });

  it('a throw across the pond is not a clear line', () => {
    expect(clearLine(park, 4.5, 5.5, 7.5, 5.5)).toBe(false);
    expect(clearLine(park, 0.5, 0.5, 3.5, 0.5)).toBe(true);
    expect(clearLine(park, 0.5, 0.5, -1, 0.5)).toBe(false);
  });

  it('the bench sits on open grass at the edge, away from the gates', () => {
    for (let seed = 0; seed < 50; seed++) {
      const k = benchCell(park, seed)!;
      expect(isEdge(k)).toBe(true);
      expect(isBed(park, k) || isPond(park, k)).toBe(false);
      expect(manhattan(k, park.start)).toBeGreaterThanOrEqual(3);
      expect(manhattan(k, park.gate)).toBeGreaterThanOrEqual(3);
    }
  });
});
