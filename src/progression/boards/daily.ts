import type { Time } from '@/core/TimeOfDay';
import { TRICKS } from '@/player/tricks/catalog';
import type { RunRules } from '@/progression/ScoreRun';
import { addDays, dayOf } from './ammanDate';
import { pick, seeded } from './random';

export interface Twist extends RunRules {
  id: string;
  /** One line, as on the card */
  rule: string;
  /** Scores under it next to a plain run's: the house scores of the day follow it */
  level: number;
}

const family = (id: string) => TRICKS[id]?.family;
const RAILS = new Set(['grind', 'manual']);

export const TWISTS: Twist[] = [
  { id: 'rails', rule: 'Grinds and manuals pay full, the rest half', level: 0.75, pay: (id) => (RAILS.has(family(id)) ? 1 : 0.5) },
  { id: 'grabs', rule: 'Grabs pay double', level: 1.1, pay: (id) => (family(id) === 'grab' ? 2 : 1) },
  { id: 'flips', rule: 'Flips pay double', level: 1.25, pay: (id) => (family(id) === 'flip' ? 2 : 1) },
  { id: 'gaps', rule: 'Named gaps pay triple', level: 1.1, pay: (id) => (id.startsWith('gap_') ? 3 : 1) },
  { id: 'ninety', rule: 'Ninety seconds', level: 0.75, seconds: 90 },
  { id: 'one_line', rule: 'Only your best combo counts', level: 0.35, bestOnly: true },
];

const ZONES = ['skate_park', 'street', 'old_amman'];
/** Opened later: days before that keep the zone they were played in */
const WADI_FROM = Date.parse('2027-01-01') / 86_400_000;
const zonesOn = (day: number) => (day < WADI_FROM ? ZONES : [...ZONES, 'wadi']);
const TIMES: Time[] = ['day', 'sunset', 'night'];

/** Shuffled and dealt out like cards, so all of them come round before any comes back */
function dealt<T>(list: readonly T[], day: number): T {
  const size = list.length, random = seeded(`deal ${size} ${Math.floor(day / size)}`), left = [...list];
  for (let i = day % size; i > 0; i--) left.splice(Math.floor(random() * left.length), 1);
  return left[Math.floor(random() * left.length)];
}

export interface DailyPlan {
  /** The date in Amman */
  day: string;
  /** When it was looked up: the run belongs to that day even if it ends after midnight */
  at: number;
  zone: string;
  time: Time;
  twist: Twist;
}

/** The day's run, the same for everyone on that date in Amman */
export function dailyPlan(at: Date | number): DailyPlan {
  const day = dayOf(at), n = Date.parse(day) / 86_400_000;
  return { day, at: Number(at), zone: dealt(zonesOn(n), n), time: pick(TIMES, seeded(`time ${day}`)), twist: dealt(TWISTS, n) };
}

const KEY = 'anan_skate_daily';
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Days in a row with a daily run finished */
export class DailyStreak {
  private last = '';
  private days = 0;

  constructor() {
    try {
      const { last, days } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { last?: unknown; days?: unknown };
      if (typeof last === 'string' && DAY.test(last) && !Number.isNaN(Date.parse(last)) && Number.isInteger(days) && (days as number) > 0) [this.last, this.days] = [last, days as number];
    } catch { /* starts over */ }
  }

  /** Still alive the day after the last one, because today can be played yet */
  on(day: string): number { return this.last === day || this.last === addDays(day, -1) ? this.days : 0; }

  /** A daily run of that day was finished */
  play(day: string): void {
    // An earlier day is a clock set back
    if (day <= this.last) return;
    this.days = this.on(day) + 1;
    this.last = day;
    try { localStorage.setItem(KEY, JSON.stringify({ last: this.last, days: this.days })); } catch { /* it lasts until the page closes */ }
  }
}
