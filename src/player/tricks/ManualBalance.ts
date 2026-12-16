const TIPPING = 0.9;     // how fast an off-centre needle falls further, per unit off centre
const AGEING = 0.15;     // instability added per second held
const LEAN_RATE = 1.2;   // how fast W/S move the needle back
const NOISE = 0.8;
const LEVEL_AGE = 2;     // each earlier manual in the combo counts as this many seconds already held
const SETTLE = 0.5;      // seconds before the needle tips at full strength

/** Balance needle in [-1, 1], for manuals (back to front) and grinds (left to right); past either end the rider falls */
export class ManualBalance {
  private _value = 0;
  private held = 0;
  private aged = 0;

  constructor(private readonly random: () => number = Math.random) {}

  get value(): number { return this._value; }

  /** level: manuals already done in this combo, each making it a little harder */
  start(level = 0): void { this._value = (this.random() - 0.5) * 0.1; this.held = 0; this.aged = level * LEVEL_AGE; }
  reset(value: number): void { this._value = value; }
  nudge(amount: number): void { this._value += amount; }

  /** lean: -1 (S or A) to 1 (W or D), same axis as the needle. Returns true when the balance is lost */
  update(dt: number, lean: number): boolean {
    this.held += dt;
    const drift = Math.min(1, this.held / SETTLE) * (TIPPING * (1 + (this.held + this.aged) * AGEING) * this._value + (this.random() - 0.5) * NOISE);
    this._value += (drift + lean * LEAN_RATE) * dt;
    return Math.abs(this._value) > 1;
  }
}
