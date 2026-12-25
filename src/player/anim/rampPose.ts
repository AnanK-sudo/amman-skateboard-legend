import type { JointPose } from './mirror';

/**
 * What a skater's body does on a transition and in the air above it, as offsets on the usual poses.
 * All of it follows from where the rider is, so it keeps moving and never holds still in the air.
 */
export interface RampPose {
  /** Metres the hips are below standing height: this replaces the base pose's own */
  hipDrop: number;
  joints: JointPose;
}

const clamp01 = (t: number): number => Math.min(Math.max(t, 0), 1);
const smooth = (a: number, b: number, t: number): number => { const u = clamp01((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const DEG = 180 / Math.PI;

/** Below this the ground is as good as flat */
const RAMP_FROM = 8;

/** 0 on the flat, 1 once properly on a ramp */
export const rampWeight = (pitch: number): number => smooth(RAMP_FROM, RAMP_FROM + 14, Math.abs(pitch * DEG));

/**
 * One push of the legs a wall. Going up: low into the bend, standing up through it, knees soft again to meet the lip.
 * Coming down: folded from the landing, out through the bend, folded on the flat.
 */
export function onRamp(pitch: number): RampPose {
  const a = Math.abs(pitch * DEG), up = pitch > 0;
  const tall = up ? smooth(10, 48, a) * (1 - smooth(58, 82, a)) : smooth(10, 26, a) * (1 - smooth(34, 60, a));
  return {
    hipDrop: mix(up ? 0.3 : 0.34, 0.05, tall),
    joints: {
      // The weight goes where the board is going: toward the nose, more so dropping
      hips: [0, 0, up ? -3 : -7], spine: [mix(10, 0, tall), 0, up ? -4 : -10],
      // Arms come up as the legs push
      frontArm: [0, -8 * tall, mix(-4, 26, tall)], backArm: [0, 8 * tall, mix(4, -26, tall)],
      head: [up ? -6 : 8, 0, 0],
    },
  };
}

/**
 * An air off a pipe. t: share of it done. turn: 1 turning round with the chest toward the coping (frontside), -1 with
 * the back to it, 0 not turning. The head goes first, then the shoulders, then the board under them.
 */
export function inVertAir(t: number, turn: number): RampPose {
  const tuck = smooth(0, 0.22, t) * (1 - smooth(0.72, 0.96, t));
  // How far ahead of the board the shoulders are, and the head ahead of them
  const lead = Math.sin(Math.PI * clamp01(t / 0.85)) * smooth(0, 0.12, t);
  const wind = 1 - smooth(0, 0.1, t);
  const reach = smooth(0.74, 0.95, t);
  const open = turn > 0 ? 1 : 0, closed = turn < 0 ? 1 : 0;
  return {
    hipDrop: mix(0.16, 0.4, tuck) - 0.06 * reach,
    joints: {
      // With the back to the coping, folding forward is folding down: that way the chest stays open and up
      hips: [mix(4, 14, tuck) - 24 * closed * lead, turn * 8 * lead, 0],
      spine: [mix(6, 20, tuck) - 44 * closed * lead, turn * (26 * lead - 14 * wind), -6 * reach],
      spine1: [6 * tuck - 16 * closed * lead, turn * 12 * lead, 0],
      neck: [0, turn * 10 * lead, 0],
      // Eyes on the way back in: over the front shoulder one way, under the back arm the other
      head: [mix(4, 20, tuck) - 26 * closed * lead, open * 14 * lead - closed * 62 * lead, 0],
      frontArm: [0, open * -10 * lead - closed * 34 * lead, mix(-10, 22, lead)],
      backArm: [0, open * 30 * lead + closed * 6 * lead, mix(12, -30, lead)],
    },
  };
}
