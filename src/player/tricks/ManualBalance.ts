import { NEUTRAL, type RiderTuning } from '../riderStats';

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
  private calm = 0;

  /** tiresFor: seconds after which it gets no harder */
  constructor(private readonly random: () => number = Math.random, private readonly tiresFor = Infinity) {}

  get value(): number { return this._value; }

  /** level: manuals already done in this combo, each making it a little harder. calm: seconds before it tips at all */
  start(level = 0, calm = 0): void { this._value = (this.random() - 0.5) * 0.1; this.held = 0; this.aged = level * LEVEL_AGE; this.calm = calm; }
  reset(value: number): void { this._value = value; }
  nudge(amount: number): void { this._value += amount; }

  /** lean: -1 (S or A) to 1 (W or D), same axis as the needle. Returns true when the balance is lost */
  update(dt: number, lean: number, rider: Pick<RiderTuning, 'balance' | 'tiring'> = NEUTRAL): boolean {
    this.held += dt;
    const loose = Math.min(1, Math.max(0, this.held - this.calm) / SETTLE);
    const drift = loose * (TIPPING * (1 + Math.min(this.tiresFor, this.held + this.aged) * AGEING * rider.tiring) * this._value + (this.random() - 0.5) * NOISE);
    this._value += (drift / rider.balance + lean * LEAN_RATE) * dt;
    return Math.abs(this._value) > 1;
  }
}
