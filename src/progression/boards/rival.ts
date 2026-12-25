import type { Row } from './types';

interface Target { name: string; score: number; mine: boolean }

/** During a run: whose score is the next one up, and how far away it is */
export class Rival {
  /** Lowest first */
  private ladder: Target[] = [];
  private passedCount = 0;

  /** rows: the board, best first. Of the player's own scores only the best is worth chasing */
  set(rows: Row[]): void {
    const own = rows.find((r) => r.mine);
    this.ladder = rows.filter((r) => !r.mine || r === own).map(({ name, score, mine }) => ({ name, score, mine })).reverse();
    this.passedCount = 0;
  }

  /** The line for the HUD; null until a board is there */
  line(score: number): string | null {
    if (!this.ladder.length) return null;
    const next = this.ladder.find((t) => t.score >= score);
    if (!next) return 'Top of the board';
    return `${(next.score - score + 1).toLocaleString('en')} to beat ${next.mine ? 'your best' : next.name}`;
  }

  /** The highest one passed since the last call, or null */
  passed(score: number): string | null {
    const count = this.ladder.filter((t) => t.score < score).length;
    if (count <= this.passedCount) return null;
    this.passedCount = count;
    const last = this.ladder[count - 1];
    return last.mine ? 'your best' : last.name;
  }
}
