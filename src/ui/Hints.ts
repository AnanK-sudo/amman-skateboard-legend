export interface HintStep { text: string; done: () => boolean }

const KEY = 'anan_skate_hints';
/** With `brief`: seconds a prompt stays, and until it comes back */
const SHOWN = 6, AWAY = 9;
/** With `brief`: times a prompt comes back before the next one gets its turn */
const TIMES = 4;

/** First-run prompts, one at a time; each goes once the player has done it, and stays gone */
export class Hints {
  private at = 0;
  private wait = 0;

  private shownFor = 0;
  private times = 0;

  /** brief: a prompt comes and goes until it is done, so it does not sit on a small picture. key: where the progress is kept */
  constructor(private readonly steps: HintStep[], private readonly brief = false, private readonly key = KEY) {
    try { this.at = Number(localStorage.getItem(this.key) ?? 0) || 0; } catch { /* nothing kept: from the top */ }
  }

  /** The first few are not done yet */
  get early(): boolean { return this.at < 4; }

  /** Some were done in an earlier visit, or now */
  get started(): boolean { return this.at > 0; }

  restart(): void {
    this.at = 0;
    try { localStorage.removeItem(this.key); } catch { /* nothing kept */ }
  }

  /** The prompt to show now, or null */
  update(dt: number): string | null {
    const step = this.steps[this.at];
    if (!step) return null;
    if (step.done()) {
      this.next();
      return null;
    }
    if ((this.wait -= dt) > 0) return null;
    if (this.brief && (this.shownFor += dt) > SHOWN) {
      this.shownFor = 0;
      this.wait = AWAY;
      if (++this.times >= TIMES) this.next();
      return null;
    }
    return step.text;
  }

  private next(): void {
    this.at++;
    this.wait = 1.5;
    this.shownFor = this.times = 0;
    try { localStorage.setItem(this.key, String(this.at)); } catch { /* shown again next time */ }
  }
}
