/**
 * How far the camera turns to the rider's chest side to show a trick: 0 behind, 1 fully at the side.
 * The rider says what is happening (the cue); this sets the pace, so the swing is calm and finished
 * before the trick, not chasing it.
 */
export type FramingCue = 'charge' | 'popped' | 'air' | 'grind' | 'none' | 'off';

/** Seconds from 0 to fully at the side, for each cue that swings in */
const SWING_IN: Record<'charge' | 'popped' | 'air' | 'grind', number> = {
  charge: 0.33, // 90% in after a 0.3 s charge, so the camera is there when the board pops
  popped: 0.3,  // finishes a short charge
  air: 0.5,     // a trick pressed in the air: gentler
  grind: 0.35,
};

// Swing back: proportional while far out, then a steady glide in the last third, so it settles
// without a long tail. From 1 it is back within 0.6 s.
const RETURN_RATE = 3.6;
const RETURN_FLOOR = 0.35;

/** On a rail the camera looks along it, so it stays further behind: about 25 of the 40 degrees */
const GRIND_SIDE = 0.62;
/** Between two tricks of a combo it waits this far round, rather than going back behind for each */
const LINK_SIDE = 0.5;

export class TrickFraming {
  private _value = 0;

  /** Off: the camera never swings to the side for a trick */
  on = true;

  get value(): number { return this._value; }

  /** linking: a combo is open and the rider is not turning away, so the next trick is likely near */
  update(delta: number, cue: FramingCue, linking = false): number {
    if (cue === 'off' || !this.on) {
      this._value = 0;
    } else if (cue === 'none') {
      this.ease(delta, linking ? LINK_SIDE : 0);
    } else if (cue === 'grind' && this._value > GRIND_SIDE) {
      this.ease(delta, GRIND_SIDE);
    } else if (cue === 'grind') {
      this._value = Math.min(GRIND_SIDE, this._value + delta / SWING_IN.grind);
    } else {
      this._value = Math.min(1, this._value + delta / SWING_IN[cue]);
    }
    return this._value;
  }

  /** Back towards 'to', never out to it */
  private ease(delta: number, to: number): void {
    const over = this._value - to;
    if (over > 0) this._value = to + Math.max(0, over - delta * RETURN_RATE * Math.max(RETURN_FLOOR, over));
  }
}
