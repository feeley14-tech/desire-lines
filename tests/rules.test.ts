import { describe, expect, it } from 'vitest';
import {
  CELLS,
  LEAGUE_SIZE,
  MAX_FOUNTAIN_DETOUR,
  MIN_DOOR_DISTANCE,
  POND,
  addDays,
  bestRoute,
  botHabitForTier,
  createRng,
  crowdCost,
  dayOfWeek,
  footfall,
  formLeagues,
  fountainBonus,
  gameDay,
  generatePark,
  isEdge,
  isPond,
  lShapedRoute,
  manhattan,
  missedDayScore,
  newHabitMix,
  nextFloat,
  nextTier,
  rankLeague,
  scoreRoute,
  seedFromString,
  shortestSteps,
  sideOf,
  simulateDay,
  validateRoute,
  weekMovement,
  weekStart,
  yesterdaysPrice,
  type Park,
} from '../src/rules';

/** A hand-built 12x12 park: Start top-left, Gate bottom-right, no terrain. */
function openPark(overrides: Partial<Park> = {}): Park {
  return { start: 0, gate: CELLS - 1, fountain: 5 * 12 + 5, terrain: Array(CELLS).fill(0), buzz: 0.5, ...overrides };
}

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const xs = Array.from({ length: 5 }, () => nextFloat(a));
    expect(Array.from({ length: 5 }, () => nextFloat(b))).toEqual(xs);
    xs.forEach((x) => expect(x).toBeGreaterThanOrEqual(0));
    xs.forEach((x) => expect(x).toBeLessThan(1));
  });
  it('turns strings into stable seeds', () => {
    expect(seedFromString('2026-12-17:gold')).toBe(seedFromString('2026-12-17:gold'));
    expect(seedFromString('2026-12-17:gold')).not.toBe(seedFromString('2026-12-18:gold'));
  });
});

describe('park generation', () => {
  it('always follows the layout rules', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const p = generatePark(createRng(seed));
      expect(isEdge(p.start) && isEdge(p.gate)).toBe(true);
      expect(sideOf(p.start)).not.toBe(sideOf(p.gate));
      expect(manhattan(p.start, p.gate)).toBeGreaterThanOrEqual(MIN_DOOR_DISTANCE);
      expect(isEdge(p.fountain)).toBe(false);
      expect(p.terrain[p.fountain]).toBe(0);
      expect(manhattan(p.start, p.fountain) + manhattan(p.fountain, p.gate)).toBeLessThanOrEqual(
        manhattan(p.start, p.gate) + MAX_FOUNTAIN_DETOUR,
      );
      expect(p.terrain.filter((t) => t === POND).length).toBeGreaterThan(0);
      p.terrain.forEach((t, i) => {
        if (t === POND) expect(isEdge(i)).toBe(false);
      });
      // The gate and the fountain are always reachable.
      expect(shortestSteps(p)).toBeGreaterThan(0);
      expect(bestRoute(p, Array(CELLS).fill(0), true).length).toBeGreaterThan(0);
    }
  });
});

describe('pathfinding', () => {
  it('finds a shortest walk on open ground', () => {
    const p = openPark();
    expect(shortestSteps(p)).toBe(22);
    const r = bestRoute(p, Array(CELLS).fill(0), false);
    expect(r[0]).toBe(p.start);
    expect(r.at(-1)).toBe(p.gate);
    expect(validateRoute(p, r)).toBeNull();
  });
  it('walks around the pond', () => {
    const terrain = Array(CELLS).fill(0);
    for (let r = 0; r < 11; r++) terrain[r * 12 + 6] = POND; // wall down column 6, gap at the bottom row
    const p = openPark({ terrain, start: 0, gate: 11 });
    const route = bestRoute(p, Array(CELLS).fill(0), false);
    expect(route.some((k) => isPond(p, k))).toBe(false);
    expect(validateRoute(p, route)).toBeNull();
    expect(route.length - 1).toBe(11 + 11 + 11);
  });
  it('routes through the fountain without revisiting squares', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const p = generatePark(createRng(seed));
      const r = bestRoute(p, Array(CELLS).fill(0), true);
      expect(r).toContain(p.fountain);
      expect(validateRoute(p, r)).toBeNull();
    }
  });
});

describe('scoring', () => {
  it('fountain bonus swings from -20 to +20 with turnout', () => {
    expect(fountainBonus(0)).toBe(20);
    expect(fountainBonus(0.5)).toBe(0);
    expect(fountainBonus(1)).toBe(-20);
    expect(fountainBonus(0.38)).toBe(5);
  });
  it('crowd cost is relative to the busiest square, and the doors are free', () => {
    const p = openPark();
    const counts = Array(CELLS).fill(0);
    counts[1] = 100;
    counts[2] = 25;
    counts[p.start] = 500;
    const cost = crowdCost(p, counts);
    expect(cost[1]).toBe(9);
    expect(cost[2]).toBe(5); // round(9 * sqrt(0.25)) = 4.5 -> 5
    expect(cost[3]).toBe(0);
    expect(cost[p.start]).toBe(0);
  });
  it('footfall counts each route once per square', () => {
    expect(footfall([[0, 1, 2], [0, 1]])[1]).toBe(2);
  });
  it('scores steps, crowd, flowerbeds and the fountain', () => {
    const terrain = Array(CELLS).fill(0);
    terrain[2] = 4;
    const p = openPark({ terrain, fountain: 1 });
    const cost = Array(CELLS).fill(0);
    cost[1] = 3;
    const route = [0, 1, 2];
    // square 1: crowd 3 + step 1; square 2: bed 4 + step 1 = 9, minus fountain bonus 6
    expect(scoreRoute(p, route, cost, 6)).toBe(3);
    expect(scoreRoute(p, route, cost, -6)).toBe(15);
    expect(yesterdaysPrice(p, route, cost)).toBe(9);
  });
  it('rejects illegal routes', () => {
    const terrain = Array(CELLS).fill(0);
    terrain[13] = POND;
    const p = openPark({ terrain });
    expect(validateRoute(p, [])).toBe('empty');
    expect(validateRoute(p, [1, 2])).toBe('wrong-start');
    expect(validateRoute(p, [0, 1])).toBe('wrong-end');
    expect(validateRoute(p, [0, 2, CELLS - 1])).toBe('not-adjacent');
    expect(validateRoute(p, [0, 1, 0, CELLS - 1])).toBe('revisits-square');
    expect(validateRoute(p, [0, 1, 13, CELLS - 1])).toBe('enters-pond');
    expect(validateRoute(p, [0, 999])).toBe('off-board');
  });
});

describe('simulated crowd', () => {
  it('produces legal routes for every bot habit', () => {
    const rng = createRng(7);
    const park = generatePark(rng);
    const ctx = { park, yesterday: Array(CELLS).fill(2), lastFountainShare: 0.3, mix: newHabitMix(rng) };
    const habits = ['direct', 'wide', 'naive', 'L0', 'L1', 'L2', 'scout'] as const;
    const res = simulateDay(rng, ctx, habits);
    res.botRoutes.forEach((r) => expect(validateRoute(park, r)).toBeNull());
    expect(res.cost.length).toBe(CELLS);
    expect(Math.max(...res.cost)).toBe(9);
    expect(res.fountainBonus).toBe(fountainBonus(res.fountainShare));
    const mixTotal = Object.values(res.nextMix).reduce((a, b) => a + b, 0);
    expect(mixTotal).toBeGreaterThan(0.9);
  });
  it('replays exactly from the same seed', () => {
    const run = () => {
      const rng = createRng(99);
      const park = generatePark(rng);
      const ctx = { park, yesterday: Array(CELLS).fill(1), lastFountainShare: 0.4, mix: newHabitMix(rng) };
      return simulateDay(rng, ctx, ['L1', 'scout']).cost;
    };
    expect(run()).toEqual(run());
  });
  it('L-shaped routes avoid the pond', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const p = generatePark(createRng(seed));
      for (const rowFirst of [true, false]) {
        const l = lShapedRoute(p, rowFirst, false);
        if (l) expect(validateRoute(p, l)).toBeNull();
      }
    }
  });
  it('gives higher tiers more scouts', () => {
    const count = (tier: number) => {
      const rng = createRng(3);
      return Array.from({ length: 2000 }, () => botHabitForTier(rng, tier)).filter((h) => h === 'scout').length;
    };
    expect(count(0)).toBe(0);
    expect(count(4)).toBeGreaterThan(count(2));
  });
});

describe('leagues', () => {
  it('splits 14 players into two leagues of 7 plus 5 bots', () => {
    const ids = Array.from({ length: 14 }, (_, i) => `p${i}`);
    const leagues = formLeagues(createRng(1), ids);
    expect(leagues).toHaveLength(2);
    for (const l of leagues) {
      expect(l).toHaveLength(LEAGUE_SIZE);
      expect(l.filter((s) => !s.bot)).toHaveLength(7);
    }
    const everyone = leagues.flat().filter((s) => !s.bot).map((s) => s.id).sort();
    expect(everyone).toEqual([...ids].sort());
  });
  it('uses full leagues when there are enough players, and reshuffles weekly', () => {
    const ids = Array.from({ length: 36 }, (_, i) => `p${i}`);
    const a = formLeagues(createRng(1), ids);
    const b = formLeagues(createRng(2), ids);
    expect(a).toHaveLength(3);
    a.forEach((l) => expect(l.every((s) => !s.bot)).toBe(true));
    expect(a[0].map((s) => s.id)).not.toEqual(b[0].map((s) => s.id));
  });
  it('a lone player gets 11 bots', () => {
    const l = formLeagues(createRng(1), ['solo']);
    expect(l[0].filter((s) => s.bot)).toHaveLength(11);
  });
  it('ranks, promotes and relegates', () => {
    const st = rankLeague([
      { id: 'a', total: 300 },
      { id: 'b', total: 200 },
      { id: 'c', total: 200 },
    ]);
    expect(st.map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(weekMovement(1, 2)).toBe('up');
    expect(weekMovement(3, 2)).toBe('up');
    expect(weekMovement(4, 2)).toBe('stay');
    expect(weekMovement(10, 2)).toBe('down');
    expect(weekMovement(12, 0)).toBe('stay'); // nobody drops below Bronze
    expect(weekMovement(1, 4)).toBe('stay'); // Diamond champions stay
    expect(nextTier(2, 'up')).toBe(3);
    expect(missedDayScore([80, 120, 95])).toBe(130);
  });
});

describe('game clock (midnight Eastern)', () => {
  it('rolls the day over at midnight ET, not UTC', () => {
    // 2026-12-17 23:30 ET (EST, UTC-5) is 04:30 UTC on the 18th
    expect(gameDay(new Date('2026-12-18T04:30:00Z'))).toBe('2026-12-17');
    expect(gameDay(new Date('2026-12-18T05:00:00Z'))).toBe('2026-12-18');
    // Summer (EDT, UTC-4)
    expect(gameDay(new Date('2026-07-01T03:59:00Z'))).toBe('2026-06-30');
    expect(gameDay(new Date('2026-07-01T04:00:00Z'))).toBe('2026-07-01');
  });
  it('finds the Monday of the week', () => {
    expect(weekStart('2026-12-17')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(dayOfWeek('2026-12-17')).toBe(3);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
