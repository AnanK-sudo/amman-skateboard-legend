import * as THREE from 'three';
import { solveTwoBone } from '../anim/FootIK';
import type { Rig } from '../anim/Rig';
import type { Stance } from '../anim/mirror';
import type { BailView } from './BailBody';
import { FALLS, sampleFall, sampleGetup } from './falls';
import { POINTS, Tumble, type Point } from './Tumble';
import type * as CANNON from 'cannon-es';

type Side = 'Left' | 'Right';
type Limb = 'front' | 'back';

export interface FallFrame {
  /** Feet origin on the surface, +Z along travel, tilted with the slope */
  group: THREE.Object3D;
  /** Holds the character; the poser owns its transform during a bail */
  tilt: THREE.Object3D;
  rig: Rig;
  stance: Stance;
  /** Where the ankles stand when walking takes over, in group space */
  standFeet: Record<Limb, THREE.Vector3>;
}

/** What a fall can hit, and how long since the last frame. Without it the fall plays as authored */
export interface Surroundings { world: CANNON.World; dt: number }

/** Bone heights that keep the body around them on the surface rather than in it, metres */
const CLEARANCE: Record<string, number> = { Head: 0.1, Hips: 0.11, LeftArm: 0.09, RightArm: 0.09 };
const JOINT_H = 0.05;
const ANKLE_H = 0.05;
const HAND_H = 0.04;
const FINGER_H = 0.02;
/** How much a knee also points to the head: up when sitting, forward on all fours, nothing when standing */
const KNEE_UP = 0.8;
/** Toes from the ankle in the character's rest pose, in leg lengths */
const TOES = new THREE.Vector3(0, -0.06, 0.18);
const TOE_H = 0.015;

const SIDES: Side[] = ['Left', 'Right'];
const IDENTITY = new THREE.Quaternion();
const smooth = (t: number): number => { const u = THREE.MathUtils.clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const limbOf = (s: Side, stance: Stance): Limb => ((s === 'Left') === (stance === 'regular') ? 'front' : 'back');

/** Puts a fall on the rider: the body turns about the hips, hands and feet reach for the ground */
export class FallPoser {
  /** The riding pose, in world space until the first apply puts it in the fallen group's */
  private pending = false;
  private readonly fromAt = new THREE.Vector3();
  private readonly fromHip = new THREE.Vector3();
  private readonly fromTurn = new THREE.Quaternion();
  private readonly fromFeet: Record<Side, THREE.Vector3> = { Left: new THREE.Vector3(), Right: new THREE.Vector3() };

  private readonly tumble = new Tumble();
  private tumbling = false;

  /**
   * Call on the first bailing frame before anything moves or changes stance: remembers the riding pose to fall out of.
   * With the speed the rider had, the body carries on with it
   */
  begin({ group, tilt, rig }: FallFrame, velocity: THREE.Vector3 | null = null): void {
    group.updateMatrixWorld(true);
    const at = new Map(rig.bodyPoints().map((p) => [p.name, p.at]));
    this.fromHip.copy(at.get('Hips')!);
    for (const s of SIDES) this.fromFeet[s].copy(at.get(`${s}Foot`)!);
    tilt.getWorldQuaternion(this.fromTurn);
    group.getWorldPosition(this.fromAt);
    this.pending = true;
    this.tumbling = velocity !== null;
    if (velocity) this.tumble.start(pointsOf(rig), velocity);
  }

  /** The bail frame can turn the heading round, tilt onto a face or change height; only the travel along carries the pose */
  private settle(group: THREE.Object3D): void {
    this.pending = false;
    const moved = group.getWorldPosition(new THREE.Vector3()).sub(this.fromAt).setY(0);
    for (const p of [this.fromHip, this.fromFeet.Left, this.fromFeet.Right]) group.worldToLocal(p.add(moved));
    this.fromTurn.premultiply(group.getWorldQuaternion(new THREE.Quaternion()).invert());
  }

  /** After the group is placed and the rig has its joint pose and hip drop for this frame */
  apply(view: BailView, frame: FallFrame, around: Surroundings | null = null): void {
    this.pose(view, frame);
    if (around && this.tumbling) this.react(view, frame, around);
  }

  /** Lets the authored fall just posed meet the real surroundings, then bends the rider to what came of it */
  private react(view: BailView, { group, tilt, rig, stance }: FallFrame, { world, dt }: Surroundings): void {
    const meant = pointsOf(rig);
    const up = view.getupT ?? 0;
    this.tumble.update(dt, meant, smooth(up * 2), world);
    // Done a little before the walk takes over, which starts from the authored stand
    const real = smooth((0.9 - up) * 2.2);
    if (real <= 0) return;
    const got = this.tumble.points.map((p, i) => meant[i].clone().lerp(p, real));
    const of = (n: string): THREE.Vector3 => got[POINTS.indexOf(n as Point)];

    const turned = trunk(got).multiply(trunk(meant).invert());
    const bodyQ = turned.clone().multiply(tilt.getWorldQuaternion(new THREE.Quaternion()));
    const parentInv = tilt.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
    tilt.quaternion.copy(parentInv).multiply(bodyQ);
    tilt.updateWorldMatrix(true, true);
    const middle = rig.point('LeftUpLeg', new THREE.Vector3()).add(rig.point('RightUpLeg', new THREE.Vector3())).multiplyScalar(0.5);
    const shift = of('LeftUpLeg').clone().add(of('RightUpLeg')).multiplyScalar(0.5).sub(middle);
    tilt.position.add(shift.applyQuaternion(parentInv));
    tilt.updateWorldMatrix(false, true);

    const legs = rig.legLengths(), arms = rig.armLengths();
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(bodyQ), behind = ahead.clone().negate();
    const floor = new THREE.Vector3(0, 1, 0).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));
    const floorAt = floor.dot(group.getWorldPosition(new THREE.Vector3()));
    for (const side of SIDES) {
      const limb = limbOf(side, stance);
      const hip = rig.hipWorld(limb, new THREE.Vector3());
      const kneeway = bendWay(hip, of(`${side}Leg`), of(`${side}Foot`), ahead);
      const leg = solveTwoBone(hip, of(`${side}Foot`), kneeway, legs.upper, legs.lower);
      const under = this.tumble.touch[POINTS.indexOf(`${side}Foot`)];
      const sole = liftToes(bodyQ, leg.ankle, legs.upper + legs.lower, under?.normal ?? floor, (under?.height ?? floorAt) + TOE_H);
      rig.aimLeg(limb, leg.knee, leg.ankle, kneeway, sole.multiply(bodyQ.clone().invert()).multiply(rig.restFootWorld(limb, new THREE.Quaternion())));

      const shoulder = rig.shoulderWorld(limb, new THREE.Vector3());
      const elbowway = bendWay(shoulder, of(`${side}ForeArm`), of(`${side}Hand`), behind);
      const arm = solveTwoBone(shoulder, of(`${side}Hand`), elbowway, arms.upper, arms.lower);
      rig.aimArm(limb, arm.knee, arm.ankle, elbowway);
      const on = this.tumble.touch[POINTS.indexOf(`${side}Hand`)];
      if (on) rig.layHand(limb, on.normal, on.height + FINGER_H, real);
    }
  }

  private pose(view: BailView, { group, tilt, rig, stance, standFeet }: FallFrame): void {
    if (this.pending) this.settle(group);
    const legs = rig.legLengths(), arms = rig.armLengths();
    const scale = legs.upper + legs.lower;
    const up = view.getupT === null ? null : sampleGetup(view.fall, view.getupT, view.side);
    const key = up ?? sampleFall(view.fall, view.fallT, view.side);
    const stand = up?.standWeight ?? 0;
    const enter = up ? 1 : smooth(view.fallT / FALLS[view.fall].keys[0].t);

    tilt.position.set(0, 0, 0);
    tilt.quaternion.identity();
    tilt.updateWorldMatrix(true, true);
    // With the tilt at rest the hips stand where the walk pose has them
    const hipsLocal = tilt.worldToLocal(rig.bodyPoints().find((p) => p.name === 'Hips')!.at);

    const hip = key.hip.multiplyScalar(scale).lerp(hipsLocal, stand);
    const turn = key.turn.slerp(IDENTITY, stand);
    if (enter < 1) {
      hip.lerpVectors(this.fromHip, hip, enter);
      turn.copy(this.fromTurn.clone().slerp(turn, enter));
    }
    tilt.quaternion.copy(turn);
    tilt.position.copy(hip).sub(hipsLocal.applyQuaternion(turn));
    tilt.updateWorldMatrix(false, true);

    // Riders differ in build: lift whoever would lie in the ground
    let lift = 0;
    for (const p of rig.bodyPoints()) {
      const clear = CLEARANCE[p.name];
      if (clear !== undefined) lift = Math.max(lift, clear - group.worldToLocal(p.at).y);
    }
    tilt.position.y += lift * (1 - stand);
    tilt.updateWorldMatrix(false, true);

    const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));
    const ground = normal.dot(group.getWorldPosition(new THREE.Vector3()));
    const bodyQ = tilt.getWorldQuaternion(new THREE.Quaternion());
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(bodyQ);
    const behind = ahead.clone().negate();
    const kneeway = new THREE.Vector3(0, 1, 0).applyQuaternion(bodyQ).multiplyScalar(KNEE_UP * enter * (1 - stand)).add(ahead).normalize();

    for (const side of SIDES) {
      const near = (side === 'Left') === (view.side === 1) ? 0 : 1;
      const limb = limbOf(side, stance);

      const foot = key.feet[near].multiplyScalar(scale).lerp(standFeet[limb], stand);
      if (enter < 1) foot.lerpVectors(this.fromFeet[side], foot, enter);
      foot.y = Math.max(foot.y, ANKLE_H);
      const hipAt = rig.hipWorld(limb, new THREE.Vector3());
      const leg = solveTwoBone(hipAt, group.localToWorld(foot), kneeway, legs.upper, legs.lower);
      const knee = liftJoint(hipAt, leg.knee, leg.ankle, normal, ground + JOINT_H);
      const footQ = liftToes(bodyQ, leg.ankle, scale, normal, ground + TOE_H).multiply(
        bodyQ.clone().invert().multiply(rig.restFootWorld(limb, new THREE.Quaternion())));
      rig.aimLeg(limb, knee, leg.ankle, kneeway, footQ);

      const hand = key.hands[near].multiplyScalar(scale);
      hand.y = Math.max(hand.y, HAND_H);
      const shoulder = rig.shoulderWorld(limb, new THREE.Vector3());
      const arm = solveTwoBone(shoulder, group.localToWorld(hand), behind, arms.upper, arms.lower);
      const elbow = liftJoint(shoulder, arm.knee, arm.ankle, normal, ground + JOINT_H);
      const reach = enter * (1 - stand);
      rig.aimArm(limb, elbow, arm.ankle, behind, reach);
      rig.layHand(limb, normal, ground + FINGER_H, reach);
    }
  }
}

const pointsOf = (rig: Rig): THREE.Vector3[] => POINTS.map((n) => rig.point(n, new THREE.Vector3()));

/** Which way the trunk faces, from the shoulders and hips */
function trunk(p: THREE.Vector3[]): THREE.Quaternion {
  const of = (n: Point): THREE.Vector3 => p[POINTS.indexOf(n)];
  const y = of('LeftArm').clone().add(of('RightArm')).sub(of('LeftUpLeg')).sub(of('RightUpLeg')).normalize();
  const x = of('LeftArm').clone().sub(of('RightArm')).add(of('LeftUpLeg')).sub(of('RightUpLeg'));
  x.addScaledVector(y, -x.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}

/** The side a knee or an elbow went to, but never the way it cannot bend */
function bendWay(root: THREE.Vector3, joint: THREE.Vector3, end: THREE.Vector3, natural: THREE.Vector3): THREE.Vector3 {
  const line = end.clone().sub(root).normalize();
  const out = joint.clone().sub(root);
  out.addScaledVector(line, -out.dot(line));
  out.addScaledVector(natural, Math.max(0, -out.dot(natural)));
  // Nearly straight limbs say little: lean on the natural way
  return out.addScaledVector(natural, 0.06).normalize();
}

/** Swings a knee or elbow about its limb's line, as little as it takes to clear the surface */
function liftJoint(root: THREE.Vector3, joint: THREE.Vector3, end: THREE.Vector3, normal: THREE.Vector3, min: number): THREE.Vector3 {
  if (joint.dot(normal) >= min) return joint;
  const axis = end.clone().sub(root).normalize();
  const centre = root.clone().addScaledVector(axis, joint.clone().sub(root).dot(axis));
  const out = joint.clone().sub(centre);
  // Height round the circle is base + a cos(angle) + b sin(angle), highest at `top`
  const a = out.dot(normal), b = new THREE.Vector3().crossVectors(axis, out).dot(normal);
  const reach = Math.hypot(a, b);
  if (reach < 1e-6) return joint;
  const top = Math.atan2(b, a);
  const spare = Math.acos(THREE.MathUtils.clamp((min - centre.dot(normal)) / reach, -1, 1));
  return centre.add(out.applyAxisAngle(axis, top - Math.sign(top || 1) * spare));
}

/** The body's turn, pitched back at the foot as far as it takes to keep the toes out of the surface */
function liftToes(body: THREE.Quaternion, ankle: THREE.Vector3, scale: number, normal: THREE.Vector3, min: number): THREE.Quaternion {
  const toes = TOES.clone().multiplyScalar(scale).applyQuaternion(body);
  const rise = min - ankle.dot(normal);
  const length = toes.length();
  if (toes.dot(normal) >= rise) return body.clone();
  const axis = new THREE.Vector3().crossVectors(toes, normal);
  if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0).applyQuaternion(body);
  const now = Math.asin(THREE.MathUtils.clamp(toes.dot(normal) / length, -1, 1));
  const want = Math.asin(THREE.MathUtils.clamp(rise / length, -1, 1));
  return new THREE.Quaternion().setFromAxisAngle(axis.normalize(), want - now).multiply(body);
}
