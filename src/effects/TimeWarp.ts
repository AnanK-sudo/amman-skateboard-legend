/** Not quite zero, so keys, charges and timers still register during a freeze */
const FREEZE_SCALE = 0.02;
const SLOW_SCALE = 0.5;
const SLOW_TIME = 0.4;
/** Seconds easing back to full speed after slow motion */
const SLOW_EASE = 0.15;
/** Real seconds between two slow motions, so they stay special */
const SLOW_GAP = 6;

/** Short freezes on a good catch and slow motion at the top of a big move. All times are real seconds */
export class TimeWarp {
  private freezeLeft = 0;
  private slowLeft = 0;
  private gapLeft = 0;

  get timeScale(): number {
    if (this.freezeLeft > 0) return FREEZE_SCALE;
    return 1 - (1 - SLOW_SCALE) * Math.min(1, this.slowLeft / SLOW_EASE);
  }

  freeze(seconds = 0.05): void { this.freezeLeft = Math.max(this.freezeLeft, seconds); }

  /** False when the last one was too recent */
  slow(): boolean {
    if (this.gapLeft > 0) return false;
    this.slowLeft = SLOW_TIME + SLOW_EASE;
    this.gapLeft = SLOW_GAP;
    return true;
  }

  /** Back to full speed now (a bail, a zone switch) */
  cancel(): void { this.freezeLeft = this.slowLeft = 0; }

  update(dt: number): void {
    this.gapLeft = Math.max(0, this.gapLeft - dt);
    if (this.freezeLeft > 0) this.freezeLeft = Math.max(0, this.freezeLeft - dt);
    else this.slowLeft = Math.max(0, this.slowLeft - dt);
  }
}
