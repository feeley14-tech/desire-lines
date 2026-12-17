import { GAME_TIME_ZONE } from './constants';

const dateParts = (date: Date) => {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: GAME_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(date); // en-CA formats as YYYY-MM-DD
};

/**
 * The game day a moment belongs to, as YYYY-MM-DD. Every day closes for everyone
 * at midnight Eastern Time (EST or EDT, whichever is in effect).
 */
export function gameDay(date: Date = new Date()): string {
  return dateParts(date);
}

/** Adds whole days to a YYYY-MM-DD key. */
export function addDays(dayKey: string, days: number): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday that starts the league week containing this day. */
export function weekStart(dayKey: string): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  const monIndex = (d.getUTCDay() + 6) % 7; // Monday = 0 ... Sunday = 6
  return addDays(dayKey, -monIndex);
}

/** 0 = Monday ... 6 = Sunday. */
export function dayOfWeek(dayKey: string): number {
  return (new Date(`${dayKey}T12:00:00Z`).getUTCDay() + 6) % 7;
}
