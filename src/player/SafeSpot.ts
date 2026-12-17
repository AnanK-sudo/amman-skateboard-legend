import type { Skater } from './Skater';

export interface Spot { x: number; y: number; z: number; yaw: number }

const EVERY = 0.5;
/** Spots kept; a retry goes back to the oldest, about two seconds before the trouble */
const KEEP = 5;

/** Remembers where the rider was last rolling on flat ground */
export class SafeSpot {
  private spots: Spot[] = [];
  private left = 0;

  constructor(private home: Spot) {}

  /** A new start (a zone switch): the old spots are elsewhere */
  set(home: Spot): void { this.home = home; this.spots = []; }

  update(dt: number, skater: Skater): void {
    if ((this.left -= dt) > 0) return;
    if (!skater.isGrounded || skater.onRamp || skater.grindType !== null || Math.abs(skater.slopePitch) > 0.05) return;
    this.left = EVERY;
    const f = skater.feet, last = this.spots[this.spots.length - 1];
    if (last && Math.hypot(last.x - f.x, last.z - f.z) < 1) return;
    this.spots.push({ x: f.x, y: f.y, z: f.z, yaw: skater.yaw });
    if (this.spots.length > KEEP) this.spots.shift();
  }

  get spot(): Spot { return this.spots[0] ?? this.home; }
}
