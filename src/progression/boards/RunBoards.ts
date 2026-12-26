import type { RunResult } from '@/progression/ScoreRun';
import type { ZoneBest } from '@/progression/StatsTracker';
import { dayOf } from './ammanDate';
import { DailyStreak, dailyPlan, type DailyPlan } from './daily';
import { standing, type MedalStanding } from './medals';
import { Rival } from './rival';
import { TagMemory } from './tag';
import { BOARD_SIZE, RULES, SHIFT_ZONE, type BoardKey, type Entry, type LeaderboardStore, type Mode, type Period } from './types';

/** Widest first: the board a result is announced for */
const PERIODS: Period[] = ['all', 'week', 'day'];
const IMPORTED_KEY = 'anan_skate_boards_imported';

export const boardKey = (zone: string, mode: Mode, period: Period): BoardKey => ({ zone, mode, period, rules: RULES });
const newId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export interface ZoneRecord extends MedalStanding { run: number; combo: number }

export interface RunPlace {
  /** The widest board it made, or null. Below the first ten: the one where it stands best */
  made: { period: Period; rank: number } | null;
  /** The score just above it there */
  ahead: { name: string; mine: boolean; points: number } | null;
  /** What it beat: the player's bests from before the run, 0 for none */
  before: { run: number; combo: number };
}

/** The boards around a run: who to beat while it is on, where it lands after, and the run of the day */
export class RunBoards {
  /** Where the run under way, or the last one, was started; its score counts there wherever it ends */
  zone = '';
  /** Set while that run is a daily one */
  daily: DailyPlan | null = null;
  readonly rival = new Rival();
  readonly tag = new TagMemory();
  private readonly streak = new DailyStreak();
  private startedAt = 0;
  private before: Promise<RunPlace['before']> = Promise.resolve({ run: 0, combo: 0 });
  /** The last run and where it was sent, for a change of tag */
  private last: { entry: Entry; keys: BoardKey[] } | null = null;
  /** One row for each sitting, by zone and day, so an afternoon of combos does not fill a board */
  private readonly combos = new Map<string, Entry>();

  constructor(readonly store: LeaderboardStore, private readonly now: () => Date = () => new Date()) {}

  /** Scores from before there were boards, brought in once */
  async importBests(zones: string[], best: (zone: string) => ZoneBest): Promise<void> {
    try { if (localStorage.getItem(IMPORTED_KEY)) return; } catch { /* nothing kept, nothing to bring */ }
    for (const zone of zones) {
      const { bestRun, bestCombo } = best(zone);
      for (const [mode, score] of [['run', bestRun], ['combo', bestCombo]] as const) {
        if (!(score > 0)) continue;
        await this.store.submit(boardKey(zone, mode, 'all'), { id: `import-${zone}-${mode}`, name: this.tag.value, rider: '', score: Math.round(score), bestCombo: mode === 'combo' ? Math.round(score) : 0, tricks: 0, bails: 0, date: 0 });
      }
    }
    try { localStorage.setItem(IMPORTED_KEY, '1'); } catch { /* tried again next time */ }
  }

  /** A run starts */
  begin(zone: string, daily: DailyPlan | null = null): void {
    this.zone = zone;
    this.daily = daily;
    this.startedAt = daily?.at ?? this.now().getTime();
    this.rival.set([]);
    this.store.start(zone, daily ? 'daily' : 'run');
    const key = daily ? boardKey(zone, 'daily', 'day') : boardKey(zone, 'run', 'all'), started = this.startedAt;
    this.store.top(key, BOARD_SIZE).then((rows) => { if (started === this.startedAt) this.rival.set(rows); }).catch(() => {});
    this.before = Promise.all([this.store.mine(key), this.store.mine(boardKey(zone, 'combo', 'all'))]).then(([run, combo]) => ({ run, combo })).catch(() => ({ run: 0, combo: 0 }));
  }

  /** The run is over: onto the boards with it. A score of 0 goes on none */
  async finish(r: RunResult, rider: string): Promise<RunPlace> {
    const { zone, daily } = this, before = await this.before;
    if (daily) this.streak.play(daily.day);
    this.last = null;
    if (r.score <= 0) return { made: null, ahead: null, before };
    const entry: Entry = { id: newId(), name: this.tag.value, rider, score: Math.round(r.score), bestCombo: Math.round(r.bestCombo), tricks: r.tricks, bails: r.bails, date: this.startedAt };
    const keys = daily ? [boardKey(zone, 'daily', 'day')] : PERIODS.map((p) => boardKey(zone, 'run', p));
    this.last = { entry, keys };
    const placed = await Promise.all(keys.map((k) => this.store.submit(k, entry)));
    let at = placed.findIndex((p) => p.rank > 0 && p.rank <= BOARD_SIZE);
    // Further down on a board that keeps everyone: the day's, or else the week's, is where it stands best
    if (at < 0) for (let i = placed.length - 1; i >= 0 && at < 0; i--) if (placed[i].kept) at = i;
    if (at < 0) return { made: null, ahead: null, before };
    const rows = await this.store.around(keys[at], entry.id, 3), above = rows.find((x) => x.rank === placed[at].rank - 1);
    return {
      made: { period: keys[at].period, rank: placed[at].rank },
      ahead: above ? { name: above.name, mine: above.mine, points: above.score - entry.score } : null,
      before,
    };
  }

  /** Changes the tag, on the run just finished too. Returns the tag as kept */
  async rename(text: string): Promise<string> {
    const name = this.tag.set(text);
    if (this.last && this.last.entry.name !== name) {
      const { keys } = this.last, entry = { ...this.last.entry, name };
      this.last = { entry, keys };
      await Promise.all(keys.map((k) => this.store.submit(k, entry)));
    }
    return name;
  }

  /** A combo was banked, in a run or not */
  async combo(zone: string, score: number, tricks: number, rider: string): Promise<void> {
    const date = this.now().getTime(), sitting = `${zone} ${dayOf(date)}`, was = this.combos.get(sitting);
    if (score <= (was?.score ?? 0)) return;
    const entry: Entry = { id: was?.id ?? newId(), name: this.tag.value, rider, score, bestCombo: score, tricks, bails: 0, date };
    this.combos.set(sitting, entry);
    await Promise.all(PERIODS.map((p) => this.store.submit(boardKey(zone, 'combo', p), entry)));
  }

  /** A coffee shift begins */
  startShift(): void { this.store.start(SHIFT_ZONE, 'shift'); }

  /** A coffee shift is over. dinars: what it earned. date 0: from before there was a board for it */
  async shift(dinars: number, deliveries: number, spilled: number, rider: string, date = this.now().getTime()): Promise<void> {
    if (dinars <= 0) return;
    const entry: Entry = { id: newId(), name: this.tag.value, rider, score: Math.round(dinars * 100), bestCombo: 0, tricks: deliveries, bails: spilled, date };
    await Promise.all((date ? PERIODS : ['all' as const]).map((p) => this.store.submit(boardKey(SHIFT_ZONE, 'shift', p), entry)));
  }

  /** The best shift from before there was a board for it, once */
  async importShift(best: number, deliveries: number): Promise<void> {
    if (best > 0 && (await this.ownBest(boardKey(SHIFT_ZONE, 'shift', 'all'))) === 0) await this.shift(best, deliveries, 0, '', 0);
  }

  async record(zone: string): Promise<ZoneRecord> {
    const [run, combo] = await Promise.all([this.ownBest(boardKey(zone, 'run', 'all')), this.ownBest(boardKey(zone, 'combo', 'all'))]);
    return { run, combo, ...standing(zone, run) };
  }

  /** The run of the day, as it is right now */
  today(): DailyPlan { return dailyPlan(this.now()); }

  async todayRecord(): Promise<{ plan: DailyPlan; best: number; streak: number }> {
    const plan = this.today();
    return { plan, best: await this.ownBest(boardKey(plan.zone, 'daily', 'day')), streak: this.streak.on(plan.day) };
  }

  private ownBest(key: BoardKey): Promise<number> { return this.store.mine(key); }
}
