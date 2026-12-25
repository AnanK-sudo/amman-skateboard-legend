import type { GoalsSave } from './goalsSave';
import { tierOf } from './tiers';

export const WORD = ['A', 'M', 'M', 'A', 'N'] as const;
/** Paid into the run for the whole word */
export const WORD_POINTS = 5000;

export type Found =
  | { kind: 'letter'; index: number; /** That was the fifth */ word: boolean; /** And the first time in this zone */ first: boolean }
  | { kind: 'tape' };

/** The five letters and the lost tape of one two-minute run. The letters last as long as the run does, the tape is kept */
export class LetterHunt {
  private zone: string | null = null;
  private got: boolean[] = [];

  constructor(private readonly save: GoalsSave) {}

  get zoneId(): string | null { return this.zone; }
  /** Which of the five are in, or null outside a run */
  get slots(): readonly boolean[] | null { return this.zone === null ? null : this.got; }

  start(zone: string): void {
    this.zone = zone;
    this.got = WORD.map(() => false);
  }

  end(): void { this.zone = null; }

  /** The tape of this zone is still out there */
  tapeLost(zone: string): boolean { return !this.save.tapes.includes(zone); }

  letter(index: number): Found | null {
    if (this.zone === null || this.got[index] !== false) return null;
    this.got[index] = true;
    const word = this.got.every(Boolean), first = word && !this.save.letters.includes(this.zone);
    if (first) this.save.letters.push(this.zone);
    return { kind: 'letter', index, word, first };
  }

  tape(): Found | null {
    if (this.zone === null || !this.tapeLost(this.zone)) return null;
    this.save.tapes.push(this.zone);
    return { kind: 'tape' };
  }

  /** A run went the full two minutes; true when it reached more tiers than any before it */
  finished(zone: string, score: number): boolean {
    const tier = tierOf(zone, score);
    if (tier <= (this.save.tiers[zone] ?? 0)) return false;
    this.save.tiers[zone] = tier;
    return true;
  }
}
