export interface RunResult { score: number; bestCombo: number; tricks: number; bails: number }

/** Seconds in a timed run */
export const RUN_TIME = 120;

/** A two-minute score attack. The clock stopping does not cut a combo short: what is open still counts */
export class ScoreRun {
  private left = 0;
  private _active = false;
  private result: RunResult = { score: 0, bestCombo: 0, tricks: 0, bails: 0 };

  get active(): boolean { return this._active; }
  get timeLeft(): number { return Math.max(0, this.left); }
  /** Time is up and only the open combo is keeping the run going */
  get overtime(): boolean { return this._active && this.left <= 0; }
  get current(): Readonly<RunResult> { return this.result; }

  start(): void {
    this._active = true;
    this.left = RUN_TIME;
    this.result = { score: 0, bestCombo: 0, tricks: 0, bails: 0 };
  }

  cancel(): void { this._active = false; }

  onCombo(score: number, tricks: number): void {
    if (!this._active) return;
    this.result.score += score;
    this.result.bestCombo = Math.max(this.result.bestCombo, score);
    this.result.tricks += tricks;
  }

  /** Points that no combo made; the best combo stays what it was */
  bonus(points: number): void { if (this._active) this.result.score += points; }

  onBail(): void { if (this._active) this.result.bails++; }

  tick(delta: number): void { if (this._active) this.left -= delta; }

  /** Ends it and returns the result; null unless one is under way */
  finish(): RunResult | null {
    if (!this._active) return null;
    this._active = false;
    return { ...this.result };
  }
}
