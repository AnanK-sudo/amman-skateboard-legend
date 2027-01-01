import { TRICKS } from '@/player/tricks/catalog';
import { dayOf } from '../boards/ammanDate';
import { pick, seeded } from '../boards/random';

/** What a goal of the day counts */
export type Deed =
  | { kind: 'trick'; ids: readonly string[] }
  | { kind: 'combo'; score: number; links: number }
  | { kind: 'grind'; metres: number }
  | { kind: 'gap' } | { kind: 'perfect' } | { kind: 'delivery' } | { kind: 'daily_run' };

export interface TodayGoal {
  id: string;
  text: string;
  target: number;
  /** Dinars */
  pays: number;
  /** What a deed adds */
  add(deed: Deed): number;
  /** The best single one counts, not the sum */
  best?: boolean;
}

const family = (name: string) => (d: Deed) => (d.kind === 'trick' ? d.ids.filter((id) => TRICKS[id]?.family === name).length && 1 : 0);
const only = (kind: Deed['kind']) => (d: Deed) => Number(d.kind === kind);

/** One of each row every day: a warm-up, something to play for, something to try for. About ten minutes together */
export const TODAY_POOL: readonly (readonly TodayGoal[])[] = [
  [
    { id: 'flips_8', text: 'Land 8 flips', target: 8, pays: 2, add: family('flip') },
    { id: 'grabs_6', text: 'Land 6 grabs', target: 6, pays: 2, add: family('grab') },
    { id: 'grinds_6', text: 'Do 6 grinds', target: 6, pays: 2, add: family('grind') },
    { id: 'manuals_5', text: 'Do 5 manuals', target: 5, pays: 2, add: family('manual') },
    { id: 'spins_5', text: 'Land 5 spins', target: 5, pays: 2, add: family('spin') },
  ],
  [
    { id: 'metres_60', text: 'Grind 60 metres in all', target: 60, pays: 3, add: (d) => (d.kind === 'grind' ? d.metres : 0) },
    { id: 'perfect_4', text: 'Make 4 perfect landings', target: 4, pays: 3, add: only('perfect') },
    { id: 'gaps_4', text: 'Clear 4 gaps, old or new', target: 4, pays: 3, add: only('gap') },
    { id: 'points_8k', text: 'Bank 8,000 points in all', target: 8000, pays: 3, add: (d) => (d.kind === 'combo' ? d.score : 0) },
    { id: 'coffee_2', text: 'Deliver 2 trays of coffee', target: 2, pays: 3, add: only('delivery') },
  ],
  [
    { id: 'links_5', text: 'Bank a combo of 5 tricks', target: 5, pays: 5, best: true, add: (d) => (d.kind === 'combo' ? d.links : 0) },
    { id: 'combo_3k', text: 'Bank a 3,000 point combo', target: 3000, pays: 5, best: true, add: (d) => (d.kind === 'combo' ? d.score : 0) },
    { id: 'flips_over_2', text: 'Land 2 backflips', target: 2, pays: 5, add: (d) => Number(d.kind === 'trick' && d.ids.includes('backflip')) },
    { id: 'daily_run', text: "Finish today's daily run", target: 1, pays: 5, add: only('daily_run') },
  ],
];

export interface TodaySave { /** The date in Amman */ day: string; /** By id */ done: Record<string, number> }

export function readToday(kept: unknown): TodaySave {
  const k = kept as Partial<TodaySave> | null | undefined, done: Record<string, number> = {};
  if (k && typeof k.day === 'string' && k.done && typeof k.done === 'object') for (const [id, n] of Object.entries(k.done)) if (Number.isFinite(n) && n > 0) done[id] = n;
  return { day: typeof k?.day === 'string' ? k.day : '', done };
}

/** The three of a date, the same for everybody */
export const goalsOf = (day: string): TodayGoal[] => TODAY_POOL.map((row, i) => pick(row, seeded(`today ${i} ${day}`)));

/** Three small goals a day that pay money. They count anywhere in town, and are new at midnight in Amman */
export class TodayGoals {
  private goals: TodayGoal[] = [];
  private shown = '';
  /** The one that moved last */
  lately: string | null = null;

  constructor(private readonly save: TodaySave, private readonly clock: () => number = Date.now) {}

  get list(): { goal: TodayGoal; progress: number; done: boolean }[] {
    this.turn();
    return this.goals.map((goal) => {
      const progress = Math.min(goal.target, this.save.done[goal.id] ?? 0);
      return { goal, progress, done: progress >= goal.target };
    });
  }

  /** Counts a deed, and returns what it finished */
  did(deed: Deed): TodayGoal[] {
    const finished: TodayGoal[] = [];
    for (const { goal, progress, done } of this.list) {
      const more = done ? 0 : goal.add(deed), now = goal.best ? Math.max(progress, more) : progress + more;
      if (now <= progress) continue;
      this.save.done[goal.id] = now;
      this.lately = goal.id;
      if (now >= goal.target) finished.push(goal);
    }
    return finished;
  }

  /** A new day starts from nothing. A clock set back does not pay a day twice */
  private turn(): void {
    const today = dayOf(this.clock()), day = today > this.save.day ? today : this.save.day;
    if (day !== this.save.day) { this.save.day = day; this.save.done = {}; }
    if (this.shown === day) return;
    this.shown = day;
    this.goals = goalsOf(day);
    this.lately = null;
  }
}
