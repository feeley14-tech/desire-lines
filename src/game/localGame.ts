/**
 * Offline play against a simulated league: one real player + 11 bots and a background crowd.
 * This stands in for the server until milestone 5 (real players).
 */
import {
  CELLS,
  LEAGUE_SIZE,
  WEEK_DAYS,
  bestRoute,
  botHabitForTier,
  createRng,
  generatePark,
  missedDayScore,
  newHabitMix,
  nextFloat,
  nextTier,
  rankLeague,
  scoreRoute,
  shuffle,
  simulateDay,
  terrainCost,
  validateRoute,
  weekMovement,
  type Habit,
  type HabitCounts,
  type HabitMix,
  type Movement,
  type Park,
  type Rng,
} from '../rules';

const BOT_NAMES = [
  'parkranger', 'mossy_mo', 'LateForBus', 'shortcut_sue', 'trailmix', 'Dandelion', 'benchwarmer',
  'geese_fan', 'Pip', 'oak_and_ash', 'fernando', 'cloverleaf', 'Rambler', 'duckpond', 'sundial',
  'ivy_league', 'lostmitten', 'StrollKing', 'wren', 'picnic_pat', 'ziggy', 'hedgehog', 'marigold', 'Boots',
];

export interface Bot {
  name: string;
  habit: Habit;
  scores: number[];
}

export interface DayOutcome {
  cost: number[];
  fountainBonus: number;
  fountainShare: number;
  myScore: number;
  bestRoute: number[];
  bestScore: number;
  botRoutes: number[][];
  crowdHabits: HabitCounts;
  missed: boolean;
}

export interface WeekState {
  version: 1;
  rng: Rng;
  tier: number;
  week: number;
  day: number; // 0 = Monday
  bots: Bot[];
  mix: HabitMix;
  park: Park;
  yesterday: number[];
  yesterdayHabits?: HabitCounts;
  yesterdayBotRoutes?: number[][];
  lastFountainShare: number;
  myScores: number[];
  route: number[];
  /** Set once today's results are in; cleared by nextDay(). */
  outcome: DayOutcome | null;
}

/** Starts a new week in `tier` with 11 fresh bots and a simulated "yesterday". */
export function newWeek(tier: number, week = 0, seed = (Math.random() * 2 ** 31) | 0): WeekState {
  const rng = createRng(seed);
  const names = shuffle(rng, BOT_NAMES).slice(0, LEAGUE_SIZE - 1);
  const bots = names.map((name) => ({ name, habit: botHabitForTier(rng, tier), scores: [] as number[] }));
  const mix = newHabitMix(rng);

  // Simulate Sunday so Monday has a real-looking clue.
  const sunday = generatePark(rng);
  const randomClue = Array.from({ length: CELLS }, () => Math.floor(nextFloat(rng) * 6));
  const sim = simulateDay(rng, { park: sunday, yesterday: randomClue, lastFountainShare: 0.3, mix }, bots.map((b) => b.habit));
  const park = generatePark(rng);
  return {
    version: 1,
    rng,
    tier,
    week,
    day: 0,
    bots,
    mix: sim.nextMix,
    park,
    yesterday: sim.cost,
    yesterdayHabits: sim.crowdHabits,
    yesterdayBotRoutes: sim.botRoutes,
    lastFountainShare: sim.fountainShare,
    myScores: [],
    route: [park.start],
    outcome: null,
  };
}

/** Closes today: everyone walks, and your route (or a missed day) is scored. */
export function closeDay(s: WeekState, skip = false): DayOutcome {
  if (s.outcome) return s.outcome;
  const mine = skip ? null : s.route.slice();
  if (mine && validateRoute(s.park, mine)) throw new Error('Route is not finished');
  const res = simulateDay(
    s.rng,
    { park: s.park, yesterday: s.yesterday, lastFountainShare: s.lastFountainShare, mix: s.mix, yesterdayHabits: s.yesterdayHabits },
    s.bots.map((b) => b.habit),
    mine ? [mine] : [],
  );
  const myScore = mine ? scoreRoute(s.park, mine, res.cost, res.fountainBonus) : missedDayScore(res.botScores);
  const w = res.cost.map((c, i) => c + terrainCost(s.park, i));
  const candidates = [bestRoute(s.park, w, false), bestRoute(s.park, w, true)].filter((r) => r.length);
  const scored = candidates.map((r) => ({ r, v: scoreRoute(s.park, r, res.cost, res.fountainBonus) }));
  scored.sort((a, b) => a.v - b.v);

  s.bots.forEach((b, i) => b.scores.push(res.botScores[i]));
  s.myScores.push(myScore);
  s.mix = res.nextMix;
  s.outcome = {
    cost: res.cost,
    fountainBonus: res.fountainBonus,
    fountainShare: res.fountainShare,
    myScore,
    bestRoute: scored[0].r,
    bestScore: scored[0].v,
    botRoutes: res.botRoutes,
    crowdHabits: res.crowdHabits,
    missed: !mine,
  };
  return s.outcome;
}

/** Moves to the next day (after closeDay). Returns false when the week is over. */
export function nextDay(s: WeekState): boolean {
  if (!s.outcome) throw new Error('Close the day first');
  if (s.day >= WEEK_DAYS - 1) return false;
  s.yesterday = s.outcome.cost;
  s.yesterdayHabits = s.outcome.crowdHabits;
  s.yesterdayBotRoutes = s.outcome.botRoutes;
  s.lastFountainShare = s.outcome.fountainShare;
  s.day++;
  s.park = generatePark(s.rng);
  s.route = [s.park.start];
  s.outcome = null;
  return true;
}

export interface StandingRow {
  name: string;
  me: boolean;
  today?: number;
  total: number;
  place: number;
}

/** League table through the days that have results. */
export function standings(s: WeekState): StandingRow[] {
  const days = s.myScores.length;
  const sum = (xs: number[]) => xs.slice(0, days).reduce((a, b) => a + b, 0);
  const rows = [{ id: 'You', total: sum(s.myScores) }, ...s.bots.map((b) => ({ id: b.name, total: sum(b.scores) }))];
  const ranked = rankLeague(rows);
  return ranked.map((r) => {
    const me = r.id === 'You';
    const bot = s.bots.find((b) => b.name === r.id);
    return { name: r.id, me, total: r.total, place: r.place, today: days ? (me ? s.myScores[days - 1] : bot!.scores[days - 1]) : undefined };
  });
}

export function weekVerdict(s: WeekState): { place: number; movement: Movement; nextTier: number } {
  const place = standings(s).find((r) => r.me)!.place;
  const movement = weekMovement(place, s.tier);
  return { place, movement, nextTier: nextTier(s.tier, movement) };
}
