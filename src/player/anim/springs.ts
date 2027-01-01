import { JOINTS, type Joint, type Vec3 } from './mirror';

/** How much a joint swings past its pose: 1 stops dead on it, lower swings more */
const LOOSE: Record<Joint, number> = {
  hips: 0.8, spine: 0.6, spine1: 0.6, spine2: 0.6, neck: 0.8, head: 0.85,
  frontArm: 0.4, backArm: 0.4, frontForeArm: 0.35, backForeArm: 0.35,
};
/** In a trick the hands have a board to find, so nothing swings more than this */
const TRICK_LOOSE = 0.7;
/** Share of a change in the body's turning that each joint is left behind by */
const TRAIL: Partial<Record<Joint, number>> = { spine1: 0.15, spine2: 0.2, frontArm: 0.8, backArm: 0.8, frontForeArm: 0.5, backForeArm: 0.5 };
/** Degrees a second a full landing throws into a joint: the chest folds, the arms drop. A pop throws less */
const JOLT: Partial<Record<Joint, Vec3>> = {
  spine: [170, 0, 0], spine1: [130, 0, 0], head: [120, 0, 0],
  frontArm: [0, 0, -800], backArm: [0, 0, 800], frontForeArm: [0, 0, -500], backForeArm: [0, 0, 500],
};
/** A joint is never further past its pose than this, degrees */
const FURTHEST = 42;

/**
 * One step of a damped spring, solved exactly, so 30 and 120 frames a second move alike.
 * `rate` is how closely it follows, on the scale of 1 - exp(-rate * dt): a moving target is trailed by 1 / rate seconds
 * however loose the spring is. Returns the new value and speed.
 */
export function spring(x: number, v: number, target: number, rate: number, loose: number, dt: number): [number, number] {
  const w = 2 * loose * rate, decay = loose * w, off = x - target;
  const fade = Math.exp(-decay * dt);
  if (loose > 0.999) {
    const k = v + w * off;
    return [target + (off + k * dt) * fade, (v - w * k * dt) * fade];
  }
  const turn = w * Math.sqrt(1 - loose * loose), c = Math.cos(turn * dt), s = Math.sin(turn * dt);
  const b = (v + decay * off) / turn;
  return [target + (off * c + b * s) * fade, (v * c - (decay * b + turn * off) * s) * fade];
}

/** Gives the rider's joints weight: they swing past a pose and settle, and lag when the body jolts or turns */
export class BodySprings {
  private readonly speeds = Object.fromEntries(JOINTS.map((j) => [j, [0, 0, 0]])) as Record<Joint, Vec3>;
  private hipSpeed = 0;

  /** Something else moves the body now: start again from rest */
  still(): void {
    for (const j of JOINTS) this.speeds[j].fill(0);
    this.hipSpeed = 0;
  }

  /** A hit from below, 0 to 1 */
  jolt(strength: number): void {
    for (const j of Object.keys(JOLT) as Joint[]) JOLT[j]!.forEach((d, i) => { this.speeds[j][i] += d * strength; });
  }

  /** The body started or stopped turning, degrees a second, positive to the rider's left in regular stance */
  turned(change: number): void {
    for (const j of Object.keys(TRAIL) as Joint[]) this.speeds[j][1] -= change * TRAIL[j]!;
  }

  follow(joints: Record<Joint, Vec3>, target: Record<Joint, Vec3>, rate: number, trick: boolean, dt: number): void {
    for (const j of JOINTS) {
      const loose = trick ? Math.max(LOOSE[j], TRICK_LOOSE) : LOOSE[j], speed = this.speeds[j];
      const next: Vec3 = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        const was = joints[j][i], to = target[j][i];
        const [x, v] = spring(was, speed[i], to, rate, loose, dt);
        // Only a swing away from the pose is held back: on the way to a far one it may be any distance off
        const past = Math.abs(x - to) > FURTHEST && Math.abs(x - to) > Math.abs(was - to);
        next[i] = past ? was : x;
        speed[i] = past ? 0 : v;
      }
      joints[j] = next;
    }
  }

  /** The knees: how far the hips are down */
  sink(hipDrop: number, target: number, rate: number, dt: number): number {
    const [x, v] = spring(hipDrop, this.hipSpeed, target, rate, 0.6, dt);
    this.hipSpeed = v;
    return x;
  }
}
