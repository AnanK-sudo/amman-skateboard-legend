/**
 * How far the camera turns to the rider's chest side to show a trick: 0 behind, 1 fully at the side.
 * The rider says what is happening (the cue); this sets the pace, so the swing is calm and finished
 * before the trick, not chasing it.
 */
export type FramingCue = 'charge' | 'popped' | 'air' | 'grind' | 'none' | 'off';

/** Seconds from 0 to fully at the side, for each cue that swings in */
const SWING_IN: Record<'charge' | 'popped' | 'air' | 'grind', number> = {
  charge: 0.4,  // matches a full ollie charge, so the camera is there when the board pops
  popped: 0.3,  // finishes a short charge
  air: 0.5,     // a trick pressed in the air: gentler
  grind: 0.35,
};

// Swing back: proportional while far out, then a steady glide in the last third, so it settles
// without a long tail. From 1 it is back within 0.6 s.
const RETURN_RATE = 3.6;
const RETURN_FLOOR = 0.35;

export class TrickFraming {
  private _value = 0;

  get value(): number { return this._value; }

  update(delta: number, cue: FramingCue): number {
    if (cue === 'off') {
      this._value = 0;
    } else if (cue === 'none') {
      this._value = Math.max(0, this._value - delta * RETURN_RATE * Math.max(RETURN_FLOOR, this._value));
    } else {
      this._value = Math.min(1, this._value + delta / SWING_IN[cue]);
    }
    return this._value;
  }
}
