export const WORD = 'SHABAB';
/** Seconds the special stays ready after the word, outside a timed run */
export const FREE_TIME = 30;

/** Each signature move landed lights a letter. The whole word keeps the special ready */
export class SignatureWord {
  private _lit = 0;
  private last = '';
  private left = 0;

  /** Letters lit so far */
  get lit(): number { return this._lit; }
  /** The word is whole and the special is free */
  get held(): boolean { return this.left > 0; }

  /** Returns whether it lit a letter. The same move twice in a row does not; in a timed run the word lasts to the end */
  land(id: string, inRun: boolean): boolean {
    if (this.held || id === this.last) return false;
    this.last = id;
    if (++this._lit === WORD.length) this.left = inRun ? Infinity : FREE_TIME;
    return true;
  }

  update(delta: number): void {
    if (!this.held) return;
    this.left -= delta;
    if (this.left <= 0) this.reset();
  }

  reset(): void {
    this._lit = 0;
    this.last = '';
    this.left = 0;
  }
}
