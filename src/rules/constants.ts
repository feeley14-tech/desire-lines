/** Board is SIZE x SIZE squares, indexed row-major from the top-left (0 .. CELLS-1). */
export const SIZE = 12;
export const CELLS = SIZE * SIZE;

/** Points added for every step of a route. */
export const STEP_COST = 1;
/** Points added for walking through a flowerbed square. */
export const BED_COST = 4;
/** Terrain value marking a pond square (impassable). */
export const POND = 99;
/** Highest crowd cost a square can have (the busiest square in the park). */
export const MAX_CROWD_COST = 9;
/** Fountain is worth -FOUNTAIN_SWING when nobody goes, 0 at half, +FOUNTAIN_SWING when everyone goes. */
export const FOUNTAIN_SWING = 20;

/** Share of squares that become flowerbeds when a park is generated. */
export const BED_CHANCE = 0.12;
/** Pond is grown by a random walk of this many steps. */
export const POND_WALK = 9;
/** Start and Gate are at least this many steps apart (Manhattan distance). */
export const MIN_DOOR_DISTANCE = 11;
/** Fountain is at most this many extra steps off the shortest Start-Gate walk. */
export const MAX_FOUNTAIN_DETOUR = 8;
/** Fountain is at least this far from Start and from Gate. */
export const MIN_FOUNTAIN_DISTANCE = 4;

/** Players per league. */
export const LEAGUE_SIZE = 12;
/** Days per league week. */
export const WEEK_DAYS = 7;
/** Top N move up a tier and bottom N move down after each week. */
export const MOVERS = 3;
/** A missed day scores the worst score in the league that day plus this. */
export const MISSED_DAY_PENALTY = 10;

export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'] as const;
export type Tier = (typeof TIERS)[number];

/** Every game day closes for everyone at midnight in this time zone. */
export const GAME_TIME_ZONE = 'America/New_York';
