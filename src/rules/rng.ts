/**
 * Small seeded random number generator (mulberry32).
 * Every random choice in the rules goes through an Rng so a day can be replayed exactly
 * on the server and in the browser from the same seed.
 */
export interface Rng {
  state: number;
}

export function createRng(seed: number): Rng {
  return { state: seed | 0 };
}

/** Returns a float in [0, 1) and advances the generator. */
export function nextFloat(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) | 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Integer in [0, max). */
export function nextInt(rng: Rng, max: number): number {
  return Math.floor(nextFloat(rng) * max);
}

/** Picks one item from a non-empty array. */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick() needs at least one item');
  return items[nextInt(rng, items.length)];
}

/** Fisher-Yates shuffle into a new array. */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Turns any string (for example a day key plus a tier) into a 32-bit seed. */
export function seedFromString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}
