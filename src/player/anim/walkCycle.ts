import type { JointPose } from './mirror';

const TAU = Math.PI * 2;
const WALK_SPEED = 1.6;
const JOG_SPEED = 3;
/** Below this speed the steps fade into standing */
const FULL_STEPS = 0.7;

/** Foot measurements in metres: ankle above the sole, and the ball and heel either side of it */
export const WALK = { ANKLE: 0.085, BALL: 0.12, HEEL: 0.05 };

export interface FootStep {
  /** Ankle ahead of the hips, metres */
  along: number;
  /** Ankle above the ground, metres */
  height: number;
  /** Radians, heel up */
  pitch: number;
  planted: boolean;
}

const clamp01 = (t: number): number => Math.min(Math.max(t, 0), 1);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const jog = (speed: number): number => clamp01((speed - WALK_SPEED) / (JOG_SPEED - WALK_SPEED));

/** Metres per step; faster steps are longer, not just quicker */
export function stepLength(speed: number): number { return 0.28 + 0.2 * speed; }

/** Curve through a to b with slopes da and db, t from 0 to 1 */
function hermite(a: number, da: number, b: number, db: number, t: number): number {
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * da + (-2 * t3 + 3 * t2) * b + (t3 - t2) * db;
}

/**
 * One foot through the cycle; phase 0 is its heel strike, one turn is two steps.
 * Planted, it goes back exactly as fast as the body goes forward, so it stays put on the ground.
 */
export function walkFoot(phase: number, speed: number): FootStep {
  if (speed < 0.01) return { along: 0, height: WALK.ANKLE, pitch: 0, planted: true };
  const j = jog(speed);
  const cycle = 2 * stepLength(speed);
  const stance = mix(0.62, 0.42, j);
  const strikeEnd = mix(0.1, 0.06, j), heelOff = mix(0.38, 0.22, j);
  const strike = mix(0.3, 0.12, j), toeOff = mix(0.7, 0.8, j);
  const u = (((phase % TAU) + TAU) % TAU) / TAU;

  const planted = (t: number): FootStep => {
    const flat = cycle * (stance / 2 - t);
    if (t < strikeEnd) {
      // Rolls down around the heel
      const p = -strike * (1 - t / strikeEnd) ** 2;
      const heel = flat - WALK.HEEL;
      return { along: heel + WALK.HEEL * Math.cos(p) + WALK.ANKLE * Math.sin(p), height: WALK.ANKLE * Math.cos(p) - WALK.HEEL * Math.sin(p), pitch: p, planted: true };
    }
    if (t > heelOff) {
      // Peels up around the ball
      const p = toeOff * ((t - heelOff) / (stance - heelOff)) ** 2;
      const ball = flat + WALK.BALL;
      return { along: ball - WALK.BALL * Math.cos(p) + WALK.ANKLE * Math.sin(p), height: WALK.ANKLE * Math.cos(p) + WALK.BALL * Math.sin(p), pitch: p, planted: true };
    }
    return { along: flat, height: WALK.ANKLE, pitch: 0, planted: true };
  };

  let step: FootStep;
  if (u < stance) step = planted(u);
  else {
    // The swing leaves and arrives at the speed the planted foot has there
    const e = 1e-4, air = 1 - stance, t = (u - stance) / air;
    const a = planted(stance), a0 = planted(stance - e), b = planted(0), b1 = planted(e);
    step = {
      along: hermite(a.along, ((a.along - a0.along) / e) * air, b.along, ((b1.along - b.along) / e) * air, t),
      height: hermite(a.height, ((a.height - a0.height) / e) * air * 0.5, b.height, 0, t) + mix(0.02, 0.1, j) * Math.sin(Math.PI * t) ** 2,
      pitch: hermite(a.pitch, 0, b.pitch, 0, t),
      planted: false,
    };
  }

  const w = clamp01(speed / FULL_STEPS);
  return { along: step.along * w, height: mix(WALK.ANKLE, step.height, w), pitch: step.pitch * w, planted: step.planted };
}

/** Hips, spine and arms over the same cycle, added on top of the walk pose; phase 0 is the front foot's heel strike */
export function walkBody(phase: number, speed: number): { joints: JointPose; hipDrop: number } {
  const w = clamp01(speed / FULL_STEPS), j = jog(speed);
  const c = Math.cos(phase) * w, s = Math.sin(phase) * w;
  const swing = mix(20, 32, j), elbow = mix(8, 62, j) * w, twist = mix(6, 9, j);
  return {
    // Walking is lowest with both feet down, jogging lowest over the planted foot
    hipDrop: (mix(0.012, 0.05, j) + mix(0.018, -0.028, j) * Math.cos(2 * phase)) * w,
    joints: {
      // The hip goes forward with its leg and drops on the lifted side; the shoulders turn the other way
      hips: [0, -twist * c, 3 * s],
      spine: [mix(0, 8, j) * w, twist * 1.6 * c, -3 * s],
      head: [-mix(0, 5, j) * w, -twist * 0.6 * c, 0],
      frontArm: [swing * c, 0, 0],
      backArm: [-swing * c, 0, 0],
      frontForeArm: [0, -elbow + 8 * c, 0],
      backForeArm: [0, elbow + 8 * c, 0],
    },
  };
}
