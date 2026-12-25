export type PushPhase = 'none' | 'reach' | 'contact' | 'return';

const REACH_TIME  = 0.22;
const RETURN_TIME = 0.25;
const STRIDE_SLOW = 0.6;
const STRIDE_FAST = 0.9;
const STRIDE_SPEED = 15;
/** Slow, one stroke follows the next; from here up the rider rides out each one, up to this long */
const GLIDE_FROM = 11;
const GLIDE_FULL = 15;
const GLIDE_TIME = 0.9;

export class PushCycle {
  private _phase: PushPhase = 'none';
  private _phaseT = 0;
  private _contactTravel = 0;
  private _stride = STRIDE_SLOW;
  /** Seconds left of riding out the last stroke */
  private glide = 0;

  get phase(): PushPhase { return this._phase; }
  /** 0 to 1 through reach or return */
  get phaseT(): number { return this._phaseT; }
  /** Metres the board has rolled since the foot was planted; the foot sits this far behind its plant point */
  get contactTravel(): number { return this._contactTravel; }
  get stride(): number { return this._stride; }

  /** Advances the cycle; returns true when the push foot is driving the board this frame */
  update(dt: number, speed: number, wantPush: boolean, atMax: boolean): boolean {
    switch (this._phase) {
      case 'none':
        // Letting go and asking again is asking for a stroke now
        this.glide = wantPush ? this.glide - dt : 0;
        if (wantPush && !atMax && this.glide <= 0) { this._phase = 'reach'; this._phaseT = 0; }
        return false;

      case 'reach':
        this._phaseT += dt / REACH_TIME;
        if (!wantPush) { this._phase = 'return'; this._phaseT = 1 - Math.min(this._phaseT, 1); return false; }
        if (this._phaseT >= 1) {
          this._phase = 'contact';
          this._contactTravel = 0;
          this._stride = STRIDE_SLOW + (STRIDE_FAST - STRIDE_SLOW) * Math.min(speed / STRIDE_SPEED, 1);
          return true;
        }
        return false;

      case 'contact':
        if (!wantPush) { this._phase = 'return'; this._phaseT = 0; return false; }
        this._contactTravel += speed * dt;
        if (this._contactTravel >= this._stride) { this._phase = 'return'; this._phaseT = 0; return false; }
        return true;

      case 'return':
        this._phaseT += dt / RETURN_TIME;
        if (this._phaseT >= 1) {
          this._phase = 'none';
          this._phaseT = 0;
          this.glide = GLIDE_TIME * Math.min(Math.max((speed - GLIDE_FROM) / (GLIDE_FULL - GLIDE_FROM), 0), 1);
        }
        return false;
    }
  }
}
