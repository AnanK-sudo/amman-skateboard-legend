import * as THREE from 'three';
import type { Rig } from '@/player/anim/Rig';
import type { JointPose } from '@/player/anim/mirror';
import { POSES } from '@/player/anim/poses';
import { solveTwoBone } from '@/player/anim/FootIK';
import { WALK, walkBody, walkFoot } from '@/player/anim/walkCycle';

type Vec = readonly [out: number, up: number, ahead: number];
/** A hand from its own shoulder, in arm's lengths, so it fits whoever stands that way, and where the elbow points */
interface Hand { at: Vec; elbow: Vec }

const HANGS: Hand = { at: [0.14, -0.95, 0.1], elbow: [0.4, 0, -1] };
const POCKET: Hand = { at: [0.1, -0.84, 0.14], elbow: [0.5, 0, -1] };
const HIP: Hand = { at: [0.02, -0.7, 0.12], elbow: [1, 0, -0.5] };
const FOLDED: Hand = { at: [-0.38, -0.44, 0.44], elbow: [0.5, -1, 0.1] };
const BEHIND: Hand = { at: [-0.22, -0.82, -0.3], elbow: [1, 0, -0.6] };
const FILMS: Hand = { at: [-0.24, 0.02, 0.66], elbow: [0.5, -1, 0] };

/** Ways to stand about, each a front and a back hand */
export const BEARINGS: readonly (readonly [front: Hand, back: Hand])[] = [
  [HANGS, HANGS], [FOLDED, FOLDED], [POCKET, POCKET], [HIP, HANGS], [BEHIND, BEHIND], [FILMS, FILMS], [HANGS, POCKET], [HIP, HIP],
];

/** Feet when standing: a little apart, toes out */
const APART = 0.12, TOES_OUT = 0.17;
const HIP_WIDTH = 0.1;
/** Under this speed the steps fade into standing */
const FULL_STEPS = 0.7;

export interface Gait {
  /** Metres a second as shown, and where in the stride */
  speed: number;
  phase: number;
  bearing: number;
  /** Seconds, for the small movements of somebody standing */
  time: number;
  /** How much of the arms is taken by something else, a cheer say, 0 to 1 */
  busy: number;
}

const _q = new THREE.Quaternion(), _at = new THREE.Vector3(), _turn = new THREE.Quaternion(), _foot = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const clamp01 = (t: number): number => Math.min(Math.max(t, 0), 1);

/** Weight on one leg, then after a good while on the other: -1 to 1 */
export function weightSide(time: number): number { return Math.tanh(4 * Math.sin(time * 0.21)); }

/** Joints and hips for this moment, before any reaction goes on top */
export function bodyOf({ speed, phase, time }: Gait): { joints: JointPose; hipDrop: number } {
  const w = clamp01(speed / FULL_STEPS), still = 1 - w, side = weightSide(time) * still, breath = Math.sin(time * 1.4) * still;
  const walk = walkBody(phase, speed), joints: JointPose = {};
  const add = (pose: JointPose, by: number) => {
    for (const [joint, [x, y, z]] of Object.entries(pose) as [keyof JointPose, [number, number, number]][]) { const a = joints[joint] ?? [0, 0, 0]; joints[joint] = [a[0] + x * by, a[1] + y * by, a[2] + z * by]; }
  };
  add(POSES.walk.joints, 1);
  add(walk.joints, 1);
  // The hip over the free leg sinks, the shoulders level out, and the head has a look round
  add({ hips: [0, 3 * side, 4 * side], spine: [breath * 0.8 - 2 * still, 0, -5 * side], head: [Math.sin(time * 0.5) * 4 * still, Math.sin(time * 0.3) * 12 * still, 0] }, 1);
  return { joints, hipDrop: POSES.walk.hipDrop * w + walk.hipDrop + still * (0.025 + 0.004 * breath) };
}

/** Feet on the ground and hands where they belong, once the joints are posed. The root stands on the ground, unscaled or not */
export function settle(rig: Rig, root: THREE.Object3D, gait: Gait): void {
  const w = clamp01(gait.speed / FULL_STEPS), still = 1 - w;
  root.getWorldPosition(_at); root.getWorldQuaternion(_q);
  const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(_q), left = new THREE.Vector3(1, 0, 0).applyQuaternion(_q);
  const legs = rig.legLengths(), arms = rig.armLengths(), reach = arms.upper + arms.lower, soles = rig.ankleHeight() - WALK.ANKLE;
  for (const limb of ['front', 'back'] as const) {
    const s = limb === 'front' ? 1 : -1;
    const step = walkFoot(gait.phase + (s > 0 ? 0 : Math.PI), gait.speed);
    const target = _at.clone().addScaledVector(left, s * (HIP_WIDTH + (APART - HIP_WIDTH) * still)).addScaledVector(_up, step.height + soles).addScaledVector(ahead, step.along);
    const pole = ahead.clone().addScaledVector(left, s * TOES_OUT * still).normalize();
    const { knee, ankle } = solveTwoBone(rig.hipWorld(limb, new THREE.Vector3()), target, pole, legs.upper, legs.lower);
    rig.restFootWorld(limb, _foot).premultiply(_turn.setFromAxisAngle(_up, s * TOES_OUT * still)).premultiply(_turn.setFromAxisAngle(left, step.pitch));
    rig.aimLeg(limb, knee, ankle, pole, _foot);
    const weight = still * (1 - gait.busy);
    if (weight < 0.01) continue;
    const { at, elbow } = BEARINGS[gait.bearing % BEARINGS.length][limb === 'front' ? 0 : 1];
    const shoulder = rig.shoulderWorld(limb, new THREE.Vector3()), way = ([out, up, on]: Vec, by: number, from: THREE.Vector3) => from.addScaledVector(left, s * out * by).addScaledVector(_up, up * by).addScaledVector(ahead, on * by);
    const bend = way(elbow, 1, new THREE.Vector3()).normalize();
    const arm = solveTwoBone(shoulder, way(at, reach, shoulder.clone()), bend, arms.upper, arms.lower);
    rig.aimArm(limb, arm.knee, arm.ankle, bend, weight);
  }
}
