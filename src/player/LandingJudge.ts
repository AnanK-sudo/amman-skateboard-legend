import { NEUTRAL, type RiderTuning } from './riderStats';

export type BailReason = 'unfinished' | 'grab' | 'crooked' | 'drop' | 'wall' | 'manual';

export interface LandingSnapshot {
  /** Progress of the flip in the air, or null when none was thrown */
  flipProgress: number | null;
  grabHeld: boolean;
  /** Degrees between the body and the nearest half turn */
  spinResidualDeg: number;
  /**
   * How hard the landing hits, as the drop height that would hit as hard: the speed into the surface.
   * On flat ground it is the height fallen; coming down along a transition it is much less.
   */
  dropHeight: number;
  /** Space held at touchdown */
  crouched: boolean;
}

const FLIP_DONE = 0.85;
const CROOKED_DEG = 30;
/** A full ollie off any kicker is fine standing up */
const DROP_SAFE = 4;
const DROP_CROUCHED = 8;
const WALL_SPEED = 9;
/** The same in the air, where there is no rolling back from it */
const AIR_SPEED = 5.5;
const WALL_KEPT = 0.3;

export function judgeLanding(s: LandingSnapshot, rider: Pick<RiderTuning, 'flipDone' | 'crooked' | 'drop'> = NEUTRAL): { clean: true } | { clean: false; reason: BailReason } {
  if (s.flipProgress !== null && s.flipProgress < FLIP_DONE * rider.flipDone) return { clean: false, reason: 'unfinished' };
  if (s.grabHeld) return { clean: false, reason: 'grab' };
  if (Math.abs(s.spinResidualDeg) > CROOKED_DEG * rider.crooked) return { clean: false, reason: 'crooked' };
  if (s.dropHeight > (s.crouched ? DROP_CROUCHED : DROP_SAFE) * rider.drop) return { clean: false, reason: 'drop' };
  return { clean: true };
}

/** sketchy: nearly a bail. perfect: finished early and square, with something to show for it */
export type LandingQuality = 'perfect' | 'clean' | 'sketchy';

export interface AirShown {
  /** Flips, grabs and K moves thrown */
  tricks: number;
  /** Half turns of spin, K moves included */
  halfTurns: number;
  /** Seconds the rider had the board back underfoot, with nothing left to finish */
  settled: number;
}

const SKETCHY_FLIP = 0.95;
const SKETCHY_DEG = 20;
/** Share of the drop that would have been a bail */
const SKETCHY_DROP = 0.9;
const SQUARE_DEG = 8;
/** A flip off flat ground is over a tenth of a second before the wheels land: more than that takes real air */
const SETTLED = 0.15;
/** A drop worth something by itself; from here it has to be soaked up with Space */
const REAL_DROP = 2;

/** How well a landing that judgeLanding let through was ridden out */
export function landingQuality(s: LandingSnapshot, air: AirShown, rider: Pick<RiderTuning, 'crooked' | 'drop'> = NEUTRAL): LandingQuality {
  const off = Math.abs(s.spinResidualDeg), limit = (s.crouched ? DROP_CROUCHED : DROP_SAFE) * rider.drop, dropped = s.dropHeight >= REAL_DROP;
  if ((s.flipProgress ?? 1) < SKETCHY_FLIP || off > SKETCHY_DEG * rider.crooked || s.dropHeight > limit * SKETCHY_DROP) return 'sketchy';
  if (s.flipProgress !== null || off > SQUARE_DEG || (dropped && !s.crouched)) return 'clean';
  if (air.tricks > 0) return air.settled >= SETTLED ? 'perfect' : 'clean';
  return air.halfTurns !== 0 || dropped ? 'perfect' : 'clean';
}

/** high: well off the ground, with nothing to stand on */
export function judgeWallHit(speedBefore: number, speedAfter: number, rider: Pick<RiderTuning, 'wallHit'> = NEUTRAL, high = false): BailReason | null {
  return speedBefore > (high ? AIR_SPEED : WALL_SPEED) * rider.wallHit && speedAfter < speedBefore * WALL_KEPT ? 'wall' : null;
}
