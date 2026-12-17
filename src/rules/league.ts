import { LEAGUE_SIZE, MISSED_DAY_PENALTY, MOVERS, TIERS } from './constants';
import { shuffle, type Rng } from './rng';

export interface LeagueSeat {
  /** Player id, or a generated bot id. */
  id: string;
  bot: boolean;
}

/**
 * Splits one tier's real players into leagues of LEAGUE_SIZE for the week.
 * Players are shuffled so leagues are new every week, split as evenly as possible,
 * and any league short of LEAGUE_SIZE real players is topped up with bots.
 * Example: 14 players -> two leagues of 7 real players + 5 bots each.
 */
export function formLeagues(rng: Rng, playerIds: readonly string[], botPrefix = 'bot'): LeagueSeat[][] {
  if (!playerIds.length) return [];
  const leagueCount = Math.ceil(playerIds.length / LEAGUE_SIZE);
  const order = shuffle(rng, playerIds);
  const base = Math.floor(order.length / leagueCount);
  const extra = order.length % leagueCount;
  const leagues: LeagueSeat[][] = [];
  let at = 0;
  let botNo = 0;
  for (let i = 0; i < leagueCount; i++) {
    const size = base + (i < extra ? 1 : 0);
    const seats: LeagueSeat[] = order.slice(at, at + size).map((id) => ({ id, bot: false }));
    at += size;
    while (seats.length < LEAGUE_SIZE) seats.push({ id: `${botPrefix}-${++botNo}`, bot: true });
    leagues.push(seats);
  }
  return leagues;
}

/** Score for a missed day: the worst score anyone in the league posted that day plus the penalty. */
export function missedDayScore(scoresThatDay: readonly number[]): number {
  return Math.max(...scoresThatDay) + MISSED_DAY_PENALTY;
}

export interface Standing {
  id: string;
  total: number;
  place: number;
}

/** Lowest total first. Ties keep the order given (pass the player first to favour them on ties in the UI). */
export function rankLeague(totals: readonly { id: string; total: number }[]): Standing[] {
  return totals
    .map((t, i) => ({ ...t, i }))
    .sort((a, b) => a.total - b.total || a.i - b.i)
    .map((t, idx) => ({ id: t.id, total: t.total, place: idx + 1 }));
}

export type Movement = 'up' | 'down' | 'stay';

/**
 * Where a player goes after the week. Top MOVERS move up, bottom MOVERS move down.
 * Nobody drops below Bronze; Diamond's top finishers stay in Diamond.
 */
export function weekMovement(place: number, tier: number, leagueSize = LEAGUE_SIZE): Movement {
  if (place <= MOVERS && tier < TIERS.length - 1) return 'up';
  if (place > leagueSize - MOVERS && tier > 0) return 'down';
  return 'stay';
}

export function nextTier(tier: number, movement: Movement): number {
  if (movement === 'up') return Math.min(TIERS.length - 1, tier + 1);
  if (movement === 'down') return Math.max(0, tier - 1);
  return tier;
}
