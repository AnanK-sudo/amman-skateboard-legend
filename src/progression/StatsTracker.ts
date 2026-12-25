export interface ZoneBest {
  bestCombo: number;
  /** Best timed run */
  bestRun: number;
}

export interface SessionStats {
  totalTricks: number;
  bestCombo: number;
  totalScore: number;
  timePlayedMs: number;
  bails: number;
}

const BESTS_KEY = 'anan_skate_zone_bests';

/** This session's numbers, and the records for each zone */
export class StatsTracker {
  private session: SessionStats = { totalTricks: 0, bestCombo: 0, totalScore: 0, timePlayedMs: 0, bails: 0 };
  private bests: Record<string, ZoneBest> = {};

  constructor() {
    try { this.bests = JSON.parse(localStorage.getItem(BESTS_KEY) ?? '{}') as Record<string, ZoneBest> | null ?? {}; } catch { /* a broken save starts over */ }
  }

  /** Seconds actually skated; menus do not count */
  play(seconds: number): void { this.session.timePlayedMs += seconds * 1000; }
  onTrickLanded(): void { this.session.totalTricks++; }
  onBail(): void { this.session.bails++; }

  onComboCashed(score: number): void {
    this.session.totalScore += score;
    this.session.bestCombo = Math.max(this.session.bestCombo, score);
  }

  getSession(): SessionStats { return { ...this.session }; }

  best(zone: string): ZoneBest { return { bestCombo: this.bests[zone]?.bestCombo || 0, bestRun: this.bests[zone]?.bestRun || 0 }; }

  /** Records it, and returns the one it beat; null when it is not a record */
  record(zone: string, kind: keyof ZoneBest, score: number): number | null {
    const best = this.best(zone), was = best[kind];
    if (score <= was) return null;
    this.bests[zone] = { ...best, [kind]: score };
    try { localStorage.setItem(BESTS_KEY, JSON.stringify(this.bests)); } catch { /* private windows may refuse */ }
    return was;
  }

  static formatTime(ms: number): string {
    const secs = Math.floor(ms / 1000);
    return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  }
}
