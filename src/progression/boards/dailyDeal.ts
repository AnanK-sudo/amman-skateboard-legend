import { dayOf } from './ammanDate.js';
import { seeded } from './random.js';

const ZONES = ['skate_park', 'street', 'old_amman'];
/** Opened later: days before that keep the zone they were played in */
const WADI_FROM = Date.parse('2027-01-01') / 86_400_000;
const zonesOn = (day: number) => (day < WADI_FROM ? ZONES : [...ZONES, 'wadi']);

/** Shuffled and dealt out like cards, so all of them come round before any comes back */
export function dealt<T>(list: readonly T[], day: number): T {
  const size = list.length, random = seeded(`deal ${size} ${Math.floor(day / size)}`), left = [...list];
  for (let i = day % size; i > 0; i--) left.splice(Math.floor(random() * left.length), 1);
  return left[Math.floor(random() * left.length)];
}

export const dayNumber = (at: Date | number): number => Date.parse(dayOf(at)) / 86_400_000;

/** Where the day's run is. Apart from the rest of the plan because the score server asks for it too */
export function dailyZone(at: Date | number): string {
  const n = dayNumber(at);
  return dealt(zonesOn(n), n);
}
