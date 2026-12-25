import type { Period } from './types';

const DAY_MS = 86_400_000;
const FORMAT = new Intl.DateTimeFormat('en', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Amman' });

/** The date in Amman, YYYY-MM-DD, wherever the player is */
export function dayOf(at: Date | number): string {
  const p = Object.fromEntries(FORMAT.formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Plain calendar arithmetic, so clock changes cannot skew it */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** The Sunday it began on: the week in Jordan ends with the weekend, Friday and Saturday */
export function weekOf(at: Date | number): string {
  const day = dayOf(at);
  return addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay());
}

/** Names one day, one week or all time */
export function stampOf(period: Period, at: Date | number): string {
  return period === 'day' ? dayOf(at) : period === 'week' ? weekOf(at) : 'all';
}
