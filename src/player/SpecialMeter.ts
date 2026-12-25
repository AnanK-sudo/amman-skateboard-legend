import { TRICKS } from './tricks/catalog';

/** Trick points that fill the meter from empty: about three good combos */
const FULL_AT = 3600;
/** One combo never fills more than this, so it takes at least two */
const MOST_PER_COMBO = 0.5;
/** Lost each second while no combo is open */
const DRAIN = 0.01;
const SIGNATURE_COST = 0.5;
/** What a perfect landing adds */
const PERFECT = 0.04;

/** Filled by varied combos, spent on signature moves, lost in a bail */
export class SpecialMeter {
  private _value = 0;
  private _ready = false;
  /** The signature word is whole: ready whatever the meter says, and moves cost nothing */
  held = false;

  /** 0 to 1 */
  get value(): number { return this.held ? 1 : this._value; }
  /** A signature move is available: from full until one is used, or the meter has drained by half */
  get ready(): boolean { return this.held || this._ready; }

  /** A combo was banked; repeats of a trick count once. flow: the rider's, how fast it fills */
  bank(trickIds: readonly string[], flow = 1): void {
    const points = [...new Set(trickIds)].reduce((sum, id) => sum + (TRICKS[id]?.score ?? 0), 0);
    this.add(Math.min(MOST_PER_COMBO, points * flow / FULL_AT));
  }

  perfect(): void { this.add(PERFECT); }

  private add(share: number): void {
    this._value = Math.min(1, this._value + share);
    if (this._value >= 1) this._ready = true;
  }

  spend(): void {
    if (this.held) return;
    this._value = Math.max(0, this._value - SIGNATURE_COST);
    this._ready = false;
  }

  /** kept: the share that survives the fall */
  bail(kept = 0): void { this._value *= kept; this._ready = false; }

  update(delta: number, comboOpen: boolean): void {
    if (comboOpen) return;
    this._value = Math.max(0, this._value - DRAIN * delta);
    if (this._value < SIGNATURE_COST) this._ready = false;
  }
}
