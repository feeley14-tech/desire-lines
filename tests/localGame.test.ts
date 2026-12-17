import { describe, expect, it } from 'vitest';
import { closeDay, newWeek, nextDay, standings, weekVerdict } from '../src/game/localGame';
import { bestRoute, terrainCost } from '../src/rules';

describe('offline week', () => {
  it('plays seven days and produces a final table', () => {
    const s = newWeek(2, 0, 1234);
    for (let d = 0; d < 7; d++) {
      const w = s.yesterday.map((y, i) => y + terrainCost(s.park, i));
      s.route = bestRoute(s.park, w, false);
      const out = closeDay(s, d === 3); // miss Thursday
      expect(out.bestScore).toBeLessThanOrEqual(out.myScore);
      const more = nextDay(s);
      expect(more).toBe(d < 6);
    }
    expect(s.myScores).toHaveLength(7);
    const table = standings(s);
    expect(table).toHaveLength(12);
    expect(table.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    // The missed day scored the worst bot score + 10.
    const thursdayBots = s.bots.map((b) => b.scores[3]);
    expect(s.myScores[3]).toBe(Math.max(...thursdayBots) + 10);
    expect(['up', 'down', 'stay']).toContain(weekVerdict(s).movement);
  });
  it('refuses an unfinished route', () => {
    const s = newWeek(0, 0, 5);
    expect(() => closeDay(s)).toThrow();
  });
});
