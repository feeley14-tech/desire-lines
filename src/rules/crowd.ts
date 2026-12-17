/**
 * The simulated crowd: bots that walk the park with human-like habits.
 * In the real game the crowd is the real players in a tier; this module is used for
 * bots that fill empty league seats, for seeding launch day, and for offline play.
 */
import { CELLS, STEP_COST } from './constants';
import { colOf, rowOf, cellAt } from './grid';
import { bestRoute } from './pathfind';
import { isPond, terrainCost, type Park } from './park';
import { nextFloat, nextInt, type Rng } from './rng';
import { crowdCost, footfall, fountainBonus, fountainShare, scoreRoute } from './scoring';

export const HABITS = ['direct', 'wide', 'naive', 'L0', 'L1', 'L2', 'scout'] as const;
export type Habit = (typeof HABITS)[number];
/** Habits the background crowd can have. `scout` is only used by league bots. */
export const CROWD_HABITS = ['direct', 'wide', 'naive', 'L0', 'L1', 'L2'] as const;
export type CrowdHabit = (typeof CROWD_HABITS)[number];

export const HABIT_LABELS: Record<Habit, string> = {
  direct: 'Walked straight there',
  wide: 'Went the long way round',
  naive: 'Wandered',
  L0: "Took yesterday's quiet squares",
  L1: 'Outguessed that crowd',
  L2: 'Outguessed the outguessers',
  scout: 'Read the scouting report',
};

export type HabitMix = Record<CrowdHabit, number>;
export type HabitCounts = Partial<Record<Habit, number>>;

/** Number of simulated walkers in the background crowd. */
export const CROWD_SIZE = 100;
/** Starting habit weights for a new week's crowd (each is randomly scaled 0.4x-1.6x). */
export const BASE_MIX: HabitMix = { naive: 0.22, direct: 0.15, wide: 0.12, L0: 0.3, L1: 0.15, L2: 0.06 };
/** How fast the crowd shifts toward habits that scored well (per point of advantage). */
const ADAPT_RATE = 0.04;
const MIN_HABIT_WEIGHT = 0.04;

export interface CrowdContext {
  park: Park;
  /** Yesterday's crowd cost per square (the clue every player sees). */
  yesterday: readonly number[];
  /** Share of walkers who visited yesterday's fountain. */
  lastFountainShare: number;
  /** Current crowd habit weights. */
  mix: HabitMix;
  /** How yesterday's crowd split between habits (the scouting report). */
  yesterdayHabits?: HabitCounts;
}

/** What each thinking habit believes the crowd will do today. */
interface Predictions {
  quietFollowers: number[];
  quietFollowersShare: number;
  mixedCrowd: number[];
  mixedCrowdShare: number;
  scouted: number[];
  scoutedShare: number;
}

const noise = (rng: Rng): number[] => Array.from({ length: CELLS }, () => nextFloat(rng));
const routeCost = (route: readonly number[], w: readonly number[]): number =>
  route.slice(1).reduce((s, k) => s + w[k] + STEP_COST, 0);

/** Takes the fountain only if its expected bonus beats the extra walking. */
function decide(park: Park, w: readonly number[], expectedShare: number): number[] {
  const direct = bestRoute(park, w, false);
  const viaFountain = bestRoute(park, w, true);
  if (!viaFountain.length) return direct;
  return routeCost(viaFountain, w) - fountainBonus(expectedShare) < routeCost(direct, w) ? viaFountain : direct;
}

/** An L-shaped walk along the edges of the Start-Gate rectangle, or null if it hits the pond. */
export function lShapedRoute(park: Park, rowFirst: boolean, viaFountain: boolean): number[] | null {
  const leg = (from: number, to: number, vertFirst: boolean): number[] => {
    const out = [from];
    let r = rowOf(from);
    let c = colOf(from);
    const tr = rowOf(to);
    const tc = colOf(to);
    while (r !== tr || c !== tc) {
      if (vertFirst ? r !== tr : c === tc) r += Math.sign(tr - r);
      else c += Math.sign(tc - c);
      out.push(cellAt(r, c));
    }
    return out;
  };
  const route = viaFountain
    ? leg(park.start, park.fountain, rowFirst).concat(leg(park.fountain, park.gate, !rowFirst).slice(1))
    : leg(park.start, park.gate, rowFirst);
  if (route.some((k) => isPond(park, k)) || new Set(route).size !== route.length) return null;
  return route;
}

function wideRoute(rng: Rng, park: Park): number[] {
  const width = 1 + nextInt(rng, 3);
  const r0 = Math.min(rowOf(park.start), rowOf(park.gate));
  const r1 = Math.max(rowOf(park.start), rowOf(park.gate));
  const c0 = Math.min(colOf(park.start), colOf(park.gate));
  const c1 = Math.max(colOf(park.start), colOf(park.gate));
  const x = noise(rng);
  const w = x.map((v, i) => {
    const r = rowOf(i);
    const c = colOf(i);
    const outside = Math.max(r0 - r, r - r1, c0 - c, c - c1, 0);
    const inBand = outside < width && i !== park.start && i !== park.gate;
    return v + terrainCost(park, i) + (inBand ? 3 : 0);
  });
  return bestRoute(park, w, nextFloat(rng) < 0.15);
}

function planRoute(rng: Rng, ctx: CrowdContext, preds: Predictions | null, habit: Habit): number[] {
  const { park } = ctx;
  const t = (i: number) => terrainCost(park, i);
  switch (habit) {
    case 'direct': {
      const viaF = nextFloat(rng) < 0.25;
      if (nextFloat(rng) < 0.3) {
        const l =
          lShapedRoute(park, nextFloat(rng) < 0.5, viaF) ?? lShapedRoute(park, true, viaF) ?? lShapedRoute(park, false, viaF);
        if (l) return l;
      }
      return bestRoute(park, noise(rng).map((v, i) => v * 0.3 + t(i)), viaF);
    }
    case 'naive':
      return bestRoute(park, noise(rng).map((v, i) => v * 4 + t(i)), nextFloat(rng) < park.buzz);
    case 'wide':
      return wideRoute(rng, park);
    case 'L0': {
      const x = noise(rng);
      return decide(park, ctx.yesterday.map((y, i) => y + x[i] * 2 + t(i)), ctx.lastFountainShare * (0.5 + nextFloat(rng)));
    }
    case 'L1': {
      if (!preds) throw new Error('L1 needs predictions');
      const x = noise(rng);
      return decide(park, preds.quietFollowers.map((y, i) => y + x[i] * 1.2 + t(i)), preds.quietFollowersShare);
    }
    case 'L2': {
      if (!preds) throw new Error('L2 needs predictions');
      const x = noise(rng);
      return decide(park, preds.mixedCrowd.map((y, i) => y + x[i] * 1.2 + t(i)), preds.mixedCrowdShare);
    }
    case 'scout': {
      if (!preds) throw new Error('scout needs predictions');
      const x = noise(rng);
      return decide(park, preds.scouted.map((y, i) => y + x[i] * 1.5 + t(i)), preds.scoutedShare);
    }
  }
}

/** Imagines 24 walkers of the given habits and returns their crowd cost and fountain share. */
function imagine(rng: Rng, ctx: CrowdContext, preds: Predictions | null, habits: readonly Habit[]) {
  const routes: number[][] = [];
  for (let i = 0; i < 24; i++) routes.push(planRoute(rng, ctx, preds, habits[i % habits.length]));
  return { cost: crowdCost(ctx.park, footfall(routes)), share: fountainShare(ctx.park, routes) };
}

function predict(rng: Rng, ctx: CrowdContext): Predictions {
  const preds = {} as Predictions;
  const q = imagine(rng, ctx, null, ['L0']);
  preds.quietFollowers = q.cost;
  preds.quietFollowersShare = q.share;
  const m = imagine(rng, ctx, preds, ['naive', 'direct', 'L0', 'L0', 'L1']);
  preds.mixedCrowd = m.cost;
  preds.mixedCrowdShare = m.share;
  const report: HabitCounts = ctx.yesterdayHabits ?? ctx.mix;
  const total = Object.values(report).reduce((a, b) => a + (b ?? 0), 0);
  const list: Habit[] = [];
  for (const h of CROWD_HABITS) for (let j = 0; j < Math.round((24 * (report[h] ?? 0)) / (total || 1)); j++) list.push(h);
  const s = imagine(rng, ctx, preds, list.length ? list : ['L0']);
  preds.scouted = s.cost;
  preds.scoutedShare = s.share;
  return preds;
}

function drawHabit(rng: Rng, mix: HabitMix): CrowdHabit {
  const total = CROWD_HABITS.reduce((a, h) => a + mix[h], 0);
  let x = nextFloat(rng) * total;
  for (const h of CROWD_HABITS) {
    x -= mix[h];
    if (x <= 0) return h;
  }
  return 'L0';
}

/** A fresh, randomly varied habit mix for the start of a week. */
export function newHabitMix(rng: Rng): HabitMix {
  const mix = {} as HabitMix;
  for (const h of CROWD_HABITS) mix[h] = BASE_MIX[h] * (0.4 + nextFloat(rng) * 1.2);
  return mix;
}

export interface DayResult {
  /** Today's crowd cost per square. */
  cost: number[];
  fountainShare: number;
  fountainBonus: number;
  /** Routes walked by each league bot, in the order given. */
  botRoutes: number[][];
  botScores: number[];
  /** How the background crowd split between habits today. */
  crowdHabits: HabitCounts;
  /** Tomorrow's habit mix: habits that scored better than average gain followers. */
  nextMix: HabitMix;
}

/**
 * Runs one day: the background crowd and league bots walk, `playerRoutes` (real players) are added,
 * and the crowd cost of every square is worked out from everyone together.
 */
export function simulateDay(
  rng: Rng,
  ctx: CrowdContext,
  botHabits: readonly Habit[],
  playerRoutes: readonly (readonly number[])[] = [],
): DayResult {
  const preds = predict(rng, ctx);
  const crowdHabitList = Array.from({ length: CROWD_SIZE }, () => drawHabit(rng, ctx.mix));
  const crowd = crowdHabitList.map((h) => planRoute(rng, ctx, preds, h));
  const botRoutes = botHabits.map((h) => planRoute(rng, ctx, preds, h));
  const everyone = [...crowd, ...botRoutes, ...playerRoutes];

  const cost = crowdCost(ctx.park, footfall(everyone));
  const share = fountainShare(ctx.park, everyone);
  const bonus = fountainBonus(share);

  const crowdHabits: HabitCounts = {};
  const totals: HabitCounts = {};
  const crowdScores = crowd.map((r) => scoreRoute(ctx.park, r, cost, bonus));
  crowdHabitList.forEach((h, i) => {
    crowdHabits[h] = (crowdHabits[h] ?? 0) + 1;
    totals[h] = (totals[h] ?? 0) + crowdScores[i];
  });
  const mean = crowdScores.reduce((a, b) => a + b, 0) / crowdScores.length;
  const nextMix = { ...ctx.mix };
  for (const h of CROWD_HABITS) {
    const n = crowdHabits[h];
    if (n) nextMix[h] *= Math.exp(-ADAPT_RATE * (totals[h]! / n - mean));
  }
  const z = CROWD_HABITS.reduce((a, h) => a + nextMix[h], 0);
  for (const h of CROWD_HABITS) nextMix[h] = Math.max(MIN_HABIT_WEIGHT, nextMix[h] / z);

  return {
    cost,
    fountainShare: share,
    fountainBonus: bonus,
    botRoutes,
    botScores: botRoutes.map((r) => scoreRoute(ctx.park, r, cost, bonus)),
    crowdHabits,
    nextMix,
  };
}

/** Bot habit odds per tier (Bronze..Diamond): higher tiers get more scouts and outguessers. */
const TIER_BOT_ODDS: Record<number, Partial<Record<Habit, number>>> = {
  0: { naive: 0.3, direct: 0.15, L0: 0.25, L1: 0.15, L2: 0.05, wide: 0.1 },
  1: { naive: 0.2, direct: 0.15, L0: 0.25, L1: 0.2, L2: 0.05, scout: 0.05, wide: 0.1 },
  2: { naive: 0.1, direct: 0.1, L0: 0.2, L1: 0.2, L2: 0.1, scout: 0.2, wide: 0.1 },
  3: { naive: 0.05, direct: 0.1, L0: 0.15, L1: 0.2, L2: 0.15, scout: 0.25, wide: 0.1 },
  4: { naive: 0.05, direct: 0.05, L0: 0.1, L1: 0.2, L2: 0.15, scout: 0.35, wide: 0.1 },
};

/** Picks a habit for a league bot in the given tier index (0 = Bronze). */
export function botHabitForTier(rng: Rng, tier: number): Habit {
  const odds = TIER_BOT_ODDS[Math.max(0, Math.min(4, tier))];
  let x = nextFloat(rng);
  for (const h of HABITS) {
    x -= odds[h] ?? 0;
    if (x <= 0) return h;
  }
  return 'L0';
}
