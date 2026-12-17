export interface HintStep { text: string; done: () => boolean }

const KEY = 'anan_skate_hints';

/** First-run prompts, one at a time; each goes once the player has done it, and stays gone */
export class Hints {
  private at: number;
  private wait = 0;

  constructor(private readonly steps: HintStep[]) {
    this.at = Number(localStorage.getItem(KEY) ?? 0) || 0;
  }

  restart(): void { this.at = 0; localStorage.removeItem(KEY); }

  /** The prompt to show now, or null */
  update(dt: number): string | null {
    const step = this.steps[this.at];
    if (!step) return null;
    if (step.done()) {
      this.at++;
      this.wait = 1.5;
      try { localStorage.setItem(KEY, String(this.at)); } catch { /* shown again next time */ }
      return null;
    }
    if ((this.wait -= dt) > 0) return null;
    return step.text;
  }
}
