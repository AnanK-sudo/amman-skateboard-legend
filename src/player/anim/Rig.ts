import * as THREE from 'three';
import { JOINTS, armBoneNames, boneName, legBoneNames, type Joint, type JointPose, type Stance } from './mirror';

import { fitOf, type Fit } from '../gear/fit';

type Limb = 'front' | 'back';

interface DrivenBone {
  bone: THREE.Object3D;
  restLocal: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  /** Rest rotation relative to the FBX root */
  rest: THREE.Quaternion;
  /** Rest position relative to the FBX root, world units */
  restPos: THREE.Vector3;
}

const DEG = Math.PI / 180;
// Poses are authored on a T-pose; arms further than this off level get straightened first
const ARM_TOLERANCE = 5 * DEG;
/** Knees bend forward, elbows backward */
const REST_POLE = new THREE.Vector3(0, 0, 1);
const ARM_REST_POLE = new THREE.Vector3(0, 0, -1);
/** Bones that must stay above ground in a fall */
const BODY_POINTS = ['Head', 'Hips', ...['Left', 'Right'].flatMap((s) => ['Arm', 'ForeArm', 'Hand', 'Leg', 'Foot'].map((b) => s + b))];
/** Hand length from the wrist, in forearm lengths */
const FINGERS = 0.75;
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();

function basis(dir: THREE.Vector3, pole: THREE.Vector3, out: THREE.Matrix4): THREE.Matrix4 {
  const y = dir.clone().normalize();
  const z = pole.clone().addScaledVector(y, -pole.dot(y));
  if (z.lengthSq() < 1e-8) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return out.makeBasis(x, y, z);
}

export class Rig {
  private readonly root: THREE.Object3D;
  private readonly bones = new Map<string, DrivenBone>();
  private readonly hips: DrivenBone;
  /** Per upper arm: the rotation that levels it; its forearm sees poses through the same correction */
  private readonly armFix = new Map<THREE.Object3D, THREE.Quaternion>();
  private readonly foreFix = new Map<THREE.Object3D, THREE.Quaternion>();
  private stance: Stance = 'regular';
  private readonly fits = new Map<THREE.Object3D, Fit>();

  constructor(fbxRoot: THREE.Object3D) {
    this.root = fbxRoot;
    fbxRoot.updateMatrixWorld(true);
    const rootInv = fbxRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
    const names = new Set<string>();
    for (const s of ['regular', 'goofy'] as Stance[]) {
      for (const j of JOINTS) names.add(boneName(j, s));
      for (const limb of ['front', 'back'] as Limb[]) {
        for (const n of [...Object.values(legBoneNames(limb, s)), ...Object.values(armBoneNames(limb, s))]) names.add(n);
      }
    }
    for (const name of names) {
      const bone = fbxRoot.getObjectByName(name);
      if (!bone) throw new Error(`Rig: bone ${name} missing`);
      const rest = rootInv.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
      const restPos = fbxRoot.worldToLocal(bone.getWorldPosition(new THREE.Vector3())).multiplyScalar(fbxRoot.scale.x);
      this.bones.set(name, { bone, restLocal: bone.quaternion.clone(), restLocalPos: bone.position.clone(), rest, restPos });
    }
    this.hips = this.bones.get('mixamorigHips')!;
    for (const side of ['Left', 'Right']) {
      const arm = this.bones.get(`mixamorig${side}Arm`)!, fore = this.bones.get(`mixamorig${side}ForeArm`)!;
      const dir = fore.restPos.clone().sub(arm.restPos).normalize();
      const level = new THREE.Vector3(Math.sign(dir.x), 0, 0);
      if (dir.angleTo(level) <= ARM_TOLERANCE) continue;
      const fix = new THREE.Quaternion().setFromUnitVectors(dir, level);
      this.armFix.set(arm.bone, fix);
      this.foreFix.set(fore.bone, fix);
    }
  }

  setStance(stance: Stance): void {
    if (stance === this.stance) return;
    this.stance = stance;
    for (const b of this.bones.values()) b.bone.quaternion.copy(b.restLocal);
  }

  /** Rotates each joint about character rest axes (see mirror.ts); joints left out return to rest */
  applyPose(joints: JointPose): void {
    for (const j of JOINTS) {
      const b = this.bones.get(boneName(j, this.stance))!;
      const v = joints[j as Joint];
      const armFix = this.armFix.get(b.bone), foreFix = this.foreFix.get(b.bone);
      if (!v && !armFix) { b.bone.quaternion.copy(b.restLocal); continue; }
      if (v) _q.setFromEuler(_e.set(v[0] * DEG, v[1] * DEG, v[2] * DEG));
      else _q.identity();
      // Upper arm: level it, then pose. Forearm: the pose conjugated by the parent's correction,
      // which is what the same pose does to a forearm whose rest was levelled with its arm
      if (armFix) _q.multiply(armFix);
      if (foreFix) _q.premultiply(_q3.copy(foreFix).invert()).multiply(foreFix);
      // restLocal * rest^-1 * R * rest: R expressed in character space, applied at this joint
      b.bone.quaternion.copy(b.restLocal).multiply(_q2.copy(b.rest).invert()).multiply(_q).multiply(b.rest);
    }
    this.straightenHands();
  }

  /** Hands are only bent in falls; every pose starts from straight ones */
  private straightenHands(): void {
    for (const name of ['mixamorigLeftHand', 'mixamorigRightHand']) {
      const b = this.bones.get(name)!;
      b.bone.quaternion.copy(b.restLocal);
    }
  }

  setHipDrop(meters: number): void {
    this.hips.bone.position.copy(this.hips.restLocalPos).y -= meters / this.root.scale.x;
  }

  resetLegs(): void {
    for (const limb of ['front', 'back'] as Limb[]) {
      for (const n of Object.values(legBoneNames(limb, this.stance))) {
        const b = this.bones.get(n)!;
        b.bone.quaternion.copy(b.restLocal);
      }
    }
  }

  legLengths(): { upper: number; lower: number } {
    const n = legBoneNames('front', this.stance);
    const up = this.bones.get(n.upper)!, lo = this.bones.get(n.lower)!, ft = this.bones.get(n.foot)!;
    return { upper: up.restPos.distanceTo(lo.restPos), lower: lo.restPos.distanceTo(ft.restPos) };
  }

  /** Hangs something on a joint, given in metres from it and upright as the rider stands at rest */
  wear(joint: Joint, thing: THREE.Object3D, x: number, y: number, z: number): void {
    const { bone, rest } = this.bones.get(boneName(joint, this.stance))!, size = bone.getWorldScale(new THREE.Vector3()).x / this.root.parent!.getWorldScale(new THREE.Vector3()).x;
    thing.quaternion.copy(rest).invert();
    thing.scale.setScalar(1 / size);
    thing.position.set(x, y, z).applyQuaternion(thing.quaternion).divideScalar(size);
    bone.add(thing);
  }

  /** How big this part of the rider is, to cut a hat or a scarf to */
  fit(joint: Joint): Fit {
    const { bone, rest } = this.bones.get(boneName(joint, this.stance))!;
    let fit = this.fits.get(bone);
    // The bone above it: the head itself is folded away in the rider's own view
    if (!fit) this.fits.set(bone, fit = fitOf(this.root, bone, rest, bone.parent!.getWorldScale(new THREE.Vector3()).x / this.root.parent!.getWorldScale(new THREE.Vector3()).x));
    return fit;
  }

  /** Middle of the head in the world; returns how far the head reaches from it */
  headBall(out: THREE.Vector3): number {
    const { bone, rest } = this.bones.get('mixamorigHead')!, { w, d, z, top, bottom } = this.fit('head');
    bone.updateWorldMatrix(true, false);
    out.set(0, (top + bottom) / 2, z).applyQuaternion(_q.copy(rest).invert()).applyQuaternion(bone.getWorldQuaternion(_q2)).add(_v.setFromMatrixPosition(bone.matrixWorld));
    return Math.max(w, d, (top - bottom) / 2);
  }

  hipWorld(limb: Limb, out: THREE.Vector3): THREE.Vector3 {
    const b = this.bones.get(legBoneNames(limb, this.stance).upper)!;
    b.bone.updateWorldMatrix(true, false);
    return b.bone.getWorldPosition(out);
  }

  /** The foot's world rotation if it kept its rest orientation relative to the character */
  /** How high the ankle is above the soles on this character */
  ankleHeight(): number { return THREE.MathUtils.clamp(this.bones.get(legBoneNames('front', this.stance).foot)!.restPos.y, 0.05, 0.16); }

  restFootWorld(limb: Limb, out: THREE.Quaternion): THREE.Quaternion {
    const b = this.bones.get(legBoneNames(limb, this.stance).foot)!;
    return this.root.getWorldQuaternion(out).multiply(b.rest);
  }

  /** Orients thigh and shin through the knee to the ankle, then sets the foot's world rotation */
  aimLeg(limb: Limb, knee: THREE.Vector3, ankle: THREE.Vector3, pole: THREE.Vector3, footWorld: THREE.Quaternion): void {
    const n = legBoneNames(limb, this.stance);
    const up = this.bones.get(n.upper)!, lo = this.bones.get(n.lower)!, ft = this.bones.get(n.foot)!;
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    const rootInv = rootQ.clone().invert();
    const poleRoot = pole.clone().applyQuaternion(rootInv);

    const hip = this.hipWorld(limb, new THREE.Vector3());
    this.aimSegment(up, knee.clone().sub(hip).applyQuaternion(rootInv), lo.restPos.clone().sub(up.restPos), poleRoot, rootInv, REST_POLE);
    lo.bone.updateWorldMatrix(true, false);
    const kneeNow = lo.bone.getWorldPosition(new THREE.Vector3());
    this.aimSegment(lo, ankle.clone().sub(kneeNow).applyQuaternion(rootInv), ft.restPos.clone().sub(lo.restPos), poleRoot, rootInv, REST_POLE);

    ft.bone.updateWorldMatrix(true, false);
    this.setBoneWorld(ft, rootInv.clone().multiply(footWorld), rootInv);
  }

  armLengths(): { upper: number; lower: number } {
    const n = armBoneNames('front', this.stance);
    const up = this.bones.get(n.upper)!, lo = this.bones.get(n.lower)!, hand = this.bones.get(n.hand)!;
    return { upper: up.restPos.distanceTo(lo.restPos), lower: lo.restPos.distanceTo(hand.restPos) };
  }

  shoulderWorld(limb: Limb, out: THREE.Vector3): THREE.Vector3 {
    return this.worldOf(armBoneNames(limb, this.stance).upper, out);
  }

  handWorld(limb: Limb, out: THREE.Vector3): THREE.Vector3 {
    return this.worldOf(armBoneNames(limb, this.stance).hand, out);
  }

  /** Points the upper arm and forearm through the elbow to the hand, over the posed arm by weight; the hand follows */
  aimArm(limb: Limb, elbow: THREE.Vector3, hand: THREE.Vector3, pole: THREE.Vector3, weight = 1): void {
    const n = armBoneNames(limb, this.stance);
    const up = this.bones.get(n.upper)!, lo = this.bones.get(n.lower)!, ha = this.bones.get(n.hand)!;
    const rootInv = this.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    const poleRoot = pole.clone().applyQuaternion(rootInv);
    const posedUp = up.bone.quaternion.clone(), posedLo = lo.bone.quaternion.clone();

    const shoulder = this.shoulderWorld(limb, new THREE.Vector3());
    this.aimSegment(up, elbow.clone().sub(shoulder).applyQuaternion(rootInv), lo.restPos.clone().sub(up.restPos), poleRoot, rootInv, ARM_REST_POLE);
    const elbowNow = this.worldOf(n.lower, new THREE.Vector3());
    this.aimSegment(lo, hand.clone().sub(elbowNow).applyQuaternion(rootInv), ha.restPos.clone().sub(lo.restPos), poleRoot, rootInv, ARM_REST_POLE);

    if (weight >= 1) return;
    up.bone.quaternion.copy(posedUp.slerp(up.bone.quaternion, weight));
    lo.bone.quaternion.copy(posedLo.slerp(lo.bone.quaternion, weight));
  }

  /** Bends the wrist so the fingers lie along the surface (unit normal, height along it) instead of going into it */
  layHand(limb: Limb, normal: THREE.Vector3, height: number, weight = 1): void {
    const n = armBoneNames(limb, this.stance);
    const lo = this.bones.get(n.lower)!, ha = this.bones.get(n.hand)!;
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    const rootInv = rootQ.clone().invert();
    const wrist = this.worldOf(n.hand, new THREE.Vector3());
    const handQ = ha.bone.getWorldQuaternion(new THREE.Quaternion());
    // Straight fingers carry on along the forearm
    const along = ha.restPos.clone().sub(lo.restPos).normalize();
    const fingers = along.applyQuaternion(rootInv.clone().multiply(handQ).multiply(ha.rest.clone().invert())).applyQuaternion(rootQ);
    const length = FINGERS * this.armLengths().lower;
    const want = Math.asin(THREE.MathUtils.clamp((height - wrist.dot(normal)) / length, -1, 1));
    const now = Math.asin(THREE.MathUtils.clamp(fingers.dot(normal), -1, 1));
    if (now >= want) return;
    const axis = new THREE.Vector3().crossVectors(fingers, normal);
    // Straight down has no preferred way to bend: the fingers go ahead of the body
    if (axis.lengthSq() < 1e-6) axis.set(-1, 0, 0).applyQuaternion(rootQ);
    const bend = new THREE.Quaternion().setFromAxisAngle(axis.normalize(), (want - now) * weight);
    this.setBoneWorld(ha, rootInv.multiply(bend.multiply(handQ)), rootQ.clone().invert());
  }

  /** Turns the wrist so the fingers point this way in the world, over the posed hand by weight */
  pointHand(limb: Limb, way: THREE.Vector3, weight = 1): void {
    const n = armBoneNames(limb, this.stance), lo = this.bones.get(n.lower)!, ha = this.bones.get(n.hand)!;
    ha.bone.updateWorldMatrix(true, false);
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion()), rootInv = rootQ.clone().invert();
    const handQ = ha.bone.getWorldQuaternion(new THREE.Quaternion());
    const fingers = ha.restPos.clone().sub(lo.restPos).normalize().applyQuaternion(rootInv.clone().multiply(handQ).multiply(ha.rest.clone().invert())).applyQuaternion(rootQ);
    const bend = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(fingers, way), weight);
    this.setBoneWorld(ha, rootInv.clone().multiply(bend.multiply(handQ)), rootInv);
  }

  /** World positions of the bones that must stay above ground */
  bodyPoints(): { name: string; at: THREE.Vector3 }[] {
    return BODY_POINTS.map((name) => ({ name, at: this.worldOf(`mixamorig${name}`, new THREE.Vector3()) }));
  }

  /** World position of any driven bone, by its name without the prefix */
  point(name: string, out: THREE.Vector3): THREE.Vector3 { return this.worldOf(`mixamorig${name}`, out); }

  private worldOf(name: string, out: THREE.Vector3): THREE.Vector3 {
    const { bone } = this.bones.get(name)!;
    bone.updateWorldMatrix(true, false);
    return bone.getWorldPosition(out);
  }

  private aimSegment(
    b: DrivenBone, dir: THREE.Vector3, restDir: THREE.Vector3, pole: THREE.Vector3, rootInv: THREE.Quaternion, restPole: THREE.Vector3,
  ): void {
    basis(restDir, restPole, _m1);
    basis(dir, pole, _m2);
    _q.setFromRotationMatrix(_m2.multiply(_m1.transpose()));
    this.setBoneWorld(b, _q.multiply(b.rest), rootInv);
  }

  /** Sets the bone's local rotation so it ends up with `desired` rotation relative to the FBX root */
  private setBoneWorld(b: DrivenBone, desired: THREE.Quaternion, rootInv: THREE.Quaternion): void {
    const parent = b.bone.parent!;
    parent.updateWorldMatrix(true, false);
    const parentRel = _q2.copy(rootInv).multiply(parent.getWorldQuaternion(new THREE.Quaternion()));
    b.bone.quaternion.copy(parentRel.invert().multiply(desired));
  }
}
