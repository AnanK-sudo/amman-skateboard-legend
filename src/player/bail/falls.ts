import * as THREE from 'three';
import type { BailReason } from '../LandingJudge';
import { mirrorPose, type Joint, type JointPose, type Vec3 } from '../anim/mirror';

export type FallId =
  | 'stumble' | 'shoulderRoll' | 'hipDrop' | 'hipSlide' | 'sitBack' | 'backSlide'
  | 'crumple' | 'crumpleRoll' | 'wallBounce';
/** How the rider ends up on the ground; each has its own get-up */
export type Rest = 'knees' | 'side' | 'back';

/** Authored falling to the rider's left (+X), facing travel (+Z). Lengths in leg lengths, heights above the surface */
export interface FallKey {
  /** 0 to 1 through its phase */
  t: number;
  /** Hips: side, height, forward */
  hip: Vec3;
  /** Degrees about the hips: pitch forward, yaw, roll (Euler order YXZ) */
  turn: Vec3;
  /** Spine, neck and head only; the limbs reach for their targets */
  joints: JointPose;
  /** Near is the side the fall goes to */
  hands: [near: Vec3, far: Vec3];
  /** Ankles */
  feet: [near: Vec3, far: Vec3];
}

export interface SampledKey {
  hip: THREE.Vector3;
  turn: THREE.Quaternion;
  joints: JointPose;
  hands: [THREE.Vector3, THREE.Vector3];
  feet: [THREE.Vector3, THREE.Vector3];
}

/** At this speed and over a fall rolls or slides instead of dropping in place */
export const FAST_FALL = 5;
const SLOW = 2, FAST = 12;

const CURL: JointPose = { spine: [20, 0, 0], spine1: [15, 0, 0], neck: [25, 0, 0], head: [15, 0, 0] };
const LOOK_UP: JointPose = { neck: [-15, 0, 0], head: [-25, 0, 0] };
const LIFT_HEAD: JointPose = { neck: [15, 0, 0], head: [15, 0, 0] };
const PROP_UP: JointPose = { spine: [0, 0, 15], neck: [0, 0, 15] };

const key = (t: number, hip: Vec3, turn: Vec3, hands: [Vec3, Vec3], feet: [Vec3, Vec3], joints: JointPose = {}): FallKey =>
  ({ t, hip, turn, hands, feet, joints });

const RESTS: Record<Rest, FallKey> = {
  knees: key(1, [0, 0.48, 0], [80, 0, 0], [[0.22, 0, 0.65], [-0.22, 0, 0.65]], [[0.12, 0.08, -0.5], [-0.12, 0.08, -0.5]], LOOK_UP),
  side: key(1, [0, 0.16, 0], [0, 0, -55], [[0.65, 0, 0.1], [0.35, 0, 0.4]], [[-0.55, 0.08, 0.35], [-0.5, 0.08, 0.1]], PROP_UP),
  back: key(1, [0, 0.16, 0], [-35, 0, 0], [[0.35, 0, -0.4], [-0.35, 0, -0.4]], [[0.15, 0.06, 0.9], [-0.15, 0.06, 0.65]], LIFT_HEAD),
};

export const FALLS: Record<FallId, { rest: Rest; keys: FallKey[] }> = {
  // Trips forward onto hands and knees
  stumble: { rest: 'knees', keys: [
    key(0.35, [0, 0.7, 0.1], [45, 0, 0], [[0.25, 0.35, 0.75], [-0.25, 0.3, 0.75]], [[0.1, 0.1, -0.1], [-0.1, 0.1, -0.5]], LOOK_UP),
    key(0.6, [0, 0.5, 0.1], [75, 0, -6], [[0.25, 0, 0.75], [-0.25, 0, 0.7]], [[0.12, 0.08, -0.45], [-0.12, 0.08, -0.5]], LOOK_UP),
    RESTS.knees,
  ] },
  // Hands down, over the near shoulder, out onto the seat
  shoulderRoll: { rest: 'back', keys: [
    key(0.2, [0, 0.65, 0.1], [70, 20, 0], [[0.3, 0, 0.7], [-0.2, 0, 0.75]], [[0.1, 0.1, -0.4], [-0.1, 0.2, -0.6]]),
    key(0.35, [0, 0.7, 0.3], [130, 30, -20], [[0.3, 0, 0.6], [-0.2, 0.1, 0.7]], [[0.1, 1.1, -0.1], [-0.1, 1, -0.3]], CURL),
    key(0.5, [0, 0.4, 0.3], [200, 30, -25], [[0.4, 0.1, 0.2], [-0.3, 0.2, 0.3]], [[0.1, 1, 0.5], [-0.1, 0.9, 0.3]], CURL),
    key(0.68, [0, 0.17, 0.2], [285, 15, -10], [[0.4, 0, -0.2], [-0.4, 0, -0.1]], [[0.15, 0.4, 0.8], [-0.15, 0.3, 0.6]], CURL),
    RESTS.back,
  ] },
  // Feet slip out sideways: down onto the near hip
  hipDrop: { rest: 'side', keys: [
    key(0.35, [0.1, 0.6, 0], [-10, 0, -20], [[0.6, 0.5, 0.1], [-0.4, 0.7, 0.3]], [[-0.15, 0.1, 0.2], [-0.3, 0.1, 0]], PROP_UP),
    key(0.65, [0, 0.17, 0], [0, 0, -45], [[0.6, 0, 0.1], [0.1, 0.4, 0.4]], [[-0.5, 0.1, 0.4], [-0.45, 0.15, 0.15]], PROP_UP),
    RESTS.side,
  ] },
  // Slides feet first on hip and forearm
  hipSlide: { rest: 'side', keys: [
    key(0.2, [0.1, 0.6, 0], [-20, 30, -25], [[0.6, 0.4, -0.1], [-0.4, 0.8, 0.2]], [[-0.1, 0.1, 0.5], [-0.3, 0.15, 0.3]], PROP_UP),
    key(0.4, [0, 0.16, 0], [-25, 45, -65], [[0.65, 0, -0.1], [-0.3, 0.6, 0.3]], [[-0.4, 0.1, 0.75], [-0.45, 0.35, 0.5]], PROP_UP),
    key(0.8, [0, 0.16, 0], [-15, 40, -60], [[0.65, 0, 0], [0.1, 0.2, 0.4]], [[-0.45, 0.1, 0.7], [-0.45, 0.2, 0.45]], PROP_UP),
    RESTS.side,
  ] },
  // Board shoots out: sits down backward
  sitBack: { rest: 'back', keys: [
    key(0.4, [0, 0.45, -0.15], [-20, 0, 0], [[0.35, 0.3, -0.4], [-0.35, 0.3, -0.4]], [[0.15, 0.06, 0.4], [-0.15, 0.06, 0.35]], LIFT_HEAD),
    key(0.65, [0, 0.17, -0.2], [-30, 0, 0], [[0.35, 0, -0.55], [-0.35, 0, -0.5]], [[0.15, 0.06, 0.55], [-0.15, 0.06, 0.5]], LIFT_HEAD),
    RESTS.back,
  ] },
  // Falls back, slides on the back with the feet up
  backSlide: { rest: 'back', keys: [
    key(0.2, [0, 0.5, -0.15], [-35, 0, 0], [[0.5, 0.4, -0.4], [-0.5, 0.5, -0.3]], [[0.15, 0.25, 0.6], [-0.15, 0.15, 0.5]], LIFT_HEAD),
    key(0.4, [0, 0.16, 0], [-80, 10, 0], [[0.6, 0, -0.5], [-0.6, 0, -0.45]], [[0.14, 0.34, 0.85], [-0.1, 0.22, 0.75]], LIFT_HEAD),
    key(0.75, [0, 0.16, 0], [-70, 10, 0], [[0.6, 0, -0.3], [-0.55, 0, -0.3]], [[0.14, 0.1, 0.92], [-0.1, 0.1, 0.7]], LIFT_HEAD),
    RESTS.back,
  ] },
  // Legs give way under a big drop, then onto the side
  crumple: { rest: 'side', keys: [
    key(0.2, [0, 0.4, 0], [35, 0, 0], [[0.35, 0.3, 0.5], [-0.3, 0.3, 0.5]], [[0.15, 0.06, 0.05], [-0.15, 0.06, -0.05]]),
    key(0.5, [0.1, 0.25, 0.05], [30, 0, -35], [[0.6, 0, 0.35], [-0.1, 0.2, 0.5]], [[-0.1, 0.06, 0.1], [-0.3, 0.06, -0.1]]),
    RESTS.side,
  ] },
  // Legs give way at speed and the momentum carries over
  crumpleRoll: { rest: 'side', keys: [
    key(0.15, [0, 0.4, 0.1], [45, 0, 0], [[0.35, 0.2, 0.6], [-0.3, 0.2, 0.6]], [[0.15, 0.06, 0], [-0.15, 0.06, -0.1]]),
    key(0.32, [0.2, 0.4, 0.3], [110, 40, -40], [[0.5, 0, 0.5], [-0.1, 0, 0.6]], [[0, 0.7, -0.2], [-0.2, 0.6, -0.4]], CURL),
    key(0.5, [0.1, 0.3, 0.3], [200, 50, -40], [[0.4, 0.1, 0.2], [-0.2, 0.3, 0.3]], [[0, 0.8, 0.5], [-0.2, 0.7, 0.3]], CURL),
    key(0.7, [0, 0.17, 0.1], [290, 30, -35], [[0.6, 0, 0], [0.1, 0.3, 0.3]], [[-0.3, 0.3, 0.7], [-0.4, 0.3, 0.5]], CURL),
    RESTS.side,
  ] },
  // Hands up into the wall, thrown back onto the back
  wallBounce: { rest: 'back', keys: [
    key(0.12, [0, 0.95, -0.05], [8, 0, 0], [[0.3, 1.4, 0.35], [-0.3, 1.3, 0.35]], [[0.12, 0.06, 0.05], [-0.12, 0.06, -0.05]]),
    key(0.35, [0, 0.5, -0.2], [-40, 0, 0], [[0.5, 0.4, -0.5], [-0.5, 0.4, -0.5]], [[0.15, 0.2, 0.5], [-0.15, 0.1, 0.4]], LIFT_HEAD),
    key(0.55, [0, 0.16, -0.2], [-85, 0, 0], [[0.6, 0, -0.5], [-0.6, 0, -0.5]], [[0.14, 0.34, 0.8], [-0.1, 0.22, 0.65]], LIFT_HEAD),
    RESTS.back,
  ] },
};

/** Between the rest and standing; standing itself belongs to the walk pose */
export const GETUPS: Record<Rest, FallKey[]> = {
  knees: [
    key(0.4, [0, 0.55, 0], [45, 0, 0], [[0.2, 0.45, 0.35], [-0.2, 0, 0.6]], [[0.12, 0.06, 0.25], [-0.12, 0.08, -0.45]], LOOK_UP),
  ],
  side: [
    key(0.35, [0, 0.18, 0], [-10, 0, -15], [[0.4, 0, -0.15], [-0.2, 0.3, 0.4]], [[0.12, 0.06, 0.45], [-0.12, 0.06, 0.35]]),
    key(0.65, [0, 0.5, 0.05], [50, 0, 0], [[0.25, 0.05, 0.55], [-0.2, 0.3, 0.45]], [[0.12, 0.06, 0.2], [-0.12, 0.06, 0]], LOOK_UP),
  ],
  back: [
    key(0.35, [0, 0.18, 0.05], [15, 0, 0], [[0.35, 0, -0.2], [-0.35, 0, -0.2]], [[0.12, 0.06, 0.4], [-0.12, 0.06, 0.35]]),
    key(0.65, [0, 0.5, 0.1], [45, 0, 0], [[0.25, 0.2, 0.5], [-0.25, 0.2, 0.5]], [[0.12, 0.06, 0.15], [-0.12, 0.06, 0.05]], LOOK_UP),
  ],
};

export function pickFall(reason: BailReason, speed: number): FallId {
  const fast = speed >= FAST_FALL;
  switch (reason) {
    case 'unfinished':
    case 'grab': return fast ? 'shoulderRoll' : 'stumble';
    case 'crooked': return fast ? 'hipSlide' : 'hipDrop';
    case 'manual': return fast ? 'backSlide' : 'sitBack';
    case 'drop': return fast ? 'crumpleRoll' : 'crumple';
    case 'wall': return 'wallBounce';
  }
}

const speedRatio = (speed: number): number => THREE.MathUtils.clamp((speed - SLOW) / (FAST - SLOW), 0, 1);

/** Seconds from the bail to walking, on ground that lets the body stop in time */
export function bailDuration(reason: BailReason, speed: number): number {
  const t = 1.2 + speedRatio(speed);
  return reason === 'drop' ? Math.max(t, 1.6) : t;
}

export function getupDuration(speed: number): number {
  return 0.6 + 0.2 * speedRatio(speed);
}

const smooth = (t: number): number => { const u = THREE.MathUtils.clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const vec = (v: Vec3): THREE.Vector3 => new THREE.Vector3(...v);
const lerpVec = (a: Vec3, b: Vec3, u: number): THREE.Vector3 => vec(a).lerp(vec(b), u);
const turnQuat = (v: Vec3): THREE.Quaternion => new THREE.Quaternion().setFromEuler(
  new THREE.Euler(v[0] * THREE.MathUtils.DEG2RAD, v[1] * THREE.MathUtils.DEG2RAD, v[2] * THREE.MathUtils.DEG2RAD, 'YXZ'));

function lerpJoints(a: JointPose, b: JointPose, u: number): JointPose {
  const out: JointPose = {};
  for (const j of new Set([...Object.keys(a), ...Object.keys(b)] as Joint[])) {
    const p = a[j] ?? [0, 0, 0], q = b[j] ?? [0, 0, 0];
    out[j] = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
  }
  return out;
}

function sample(keys: FallKey[], t: number, side: 1 | -1): SampledKey {
  let i = keys.findIndex((k) => k.t > t);
  if (i < 0) i = keys.length;
  const a = keys[Math.max(0, i - 1)], b = keys[Math.min(i, keys.length - 1)];
  const u = a === b ? 0 : smooth((t - a.t) / (b.t - a.t));
  const s: SampledKey = {
    hip: lerpVec(a.hip, b.hip, u),
    turn: turnQuat(a.turn).slerp(turnQuat(b.turn), u),
    joints: lerpJoints(a.joints, b.joints, u),
    hands: [lerpVec(a.hands[0], b.hands[0], u), lerpVec(a.hands[1], b.hands[1], u)],
    feet: [lerpVec(a.feet[0], b.feet[0], u), lerpVec(a.feet[1], b.feet[1], u)],
  };
  if (side === 1) return s;
  for (const v of [s.hip, ...s.hands, ...s.feet]) v.x = -v.x;
  // Reflected across the body's middle plane: pitch stays, yaw and roll turn the other way
  s.turn.set(s.turn.x, -s.turn.y, -s.turn.z, s.turn.w);
  s.joints = mirrorPose(s.joints);
  return s;
}

/** The fall at t, 0 to 1. Until the first key the first key holds; the poser eases into it from riding */
export function sampleFall(id: FallId, t: number, side: 1 | -1): SampledKey {
  return sample(FALLS[id].keys, t, side);
}

/** Starts at the fall's last key. standWeight rises 0 to 1 after the last get-up key, where the walk pose takes over */
export function sampleGetup(id: FallId, t: number, side: 1 | -1): SampledKey & { standWeight: number } {
  const { rest, keys } = FALLS[id];
  const track = [{ ...keys[keys.length - 1], t: 0 }, ...GETUPS[rest]];
  const last = track[track.length - 1].t;
  return { ...sample(track, t, side), standWeight: smooth((t - last) / (1 - last)) };
}
