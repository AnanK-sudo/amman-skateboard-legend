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
const WALL_KEPT = 0.3;

export function judgeLanding(s: LandingSnapshot, rider: Pick<RiderTuning, 'flipDone' | 'crooked' | 'drop'> = NEUTRAL): { clean: true } | { clean: false; reason: BailReason } {
  if (s.flipProgress !== null && s.flipProgress < FLIP_DONE * rider.flipDone) return { clean: false, reason: 'unfinished' };
  if (s.grabHeld) return { clean: false, reason: 'grab' };
  if (Math.abs(s.spinResidualDeg) > CROOKED_DEG * rider.crooked) return { clean: false, reason: 'crooked' };
  if (s.dropHeight > (s.crouched ? DROP_CROUCHED : DROP_SAFE) * rider.drop) return { clean: false, reason: 'drop' };
  return { clean: true };
}

export function judgeWallHit(speedBefore: number, speedAfter: number, rider: Pick<RiderTuning, 'wallHit'> = NEUTRAL): BailReason | null {
  return speedBefore > WALL_SPEED * rider.wallHit && speedAfter < speedBefore * WALL_KEPT ? 'wall' : null;
}
