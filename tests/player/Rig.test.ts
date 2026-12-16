import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { Rig } from '@/player/anim/Rig';
import { solveTwoBone } from '@/player/anim/FootIK';
import type { JointPose } from '@/player/anim/mirror';

let buffer: ArrayBuffer;
beforeAll(() => {
  const b = readFileSync('public/models/skater.fbx');
  buffer = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
});

function load(droopDeg = 0): { root: THREE.Group; rig: Rig } {
  const root = new FBXLoader().parse(buffer, '');
  root.scale.setScalar(0.01);
  root.updateMatrixWorld(true);
  if (droopDeg) {
    droop(root, 'mixamorigLeftArm', -droopDeg);
    droop(root, 'mixamorigRightArm', droopDeg);
  }
  return { root, rig: new Rig(root) };
}

/** Turns a T-pose arm down about the character's forward axis, like the PSX A-pose */
function droop(root: THREE.Object3D, name: string, deg: number): void {
  const bone = root.getObjectByName(name)!;
  const world = bone.getWorldQuaternion(new THREE.Quaternion());
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
  const r = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(deg));
  bone.quaternion.copy(parent.invert().multiply(r.multiply(world)));
  root.updateMatrixWorld(true);
}

function worldOf(root: THREE.Object3D, name: string): THREE.Vector3 {
  root.updateMatrixWorld(true);
  return root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
}

describe('Rig', () => {
  it('lowers the front arm for regular (left side)', () => {
    const { root, rig } = load();
    rig.applyPose({ frontArm: [0, 0, -70] });
    expect(worldOf(root, 'mixamorigLeftHand').y).toBeLessThan(worldOf(root, 'mixamorigLeftArm').y - 0.3);
  });

  it('leans the head forward with the spine', () => {
    const { root, rig } = load();
    const restZ = worldOf(root, 'mixamorigHead').z;
    rig.applyPose({ spine: [30, 0, 0] });
    expect(worldOf(root, 'mixamorigHead').z).toBeGreaterThan(restZ + 0.15);
  });

  it('drives the right arm as front for goofy and resets the old side on a stance switch', () => {
    const { root, rig } = load();
    const restY = worldOf(root, 'mixamorigLeftHand').y;
    rig.applyPose({ frontArm: [0, 0, -70] });
    rig.setStance('goofy');
    rig.applyPose({ frontArm: [0, 0, 70] });
    expect(worldOf(root, 'mixamorigRightHand').y).toBeLessThan(restY - 0.3);
    expect(worldOf(root, 'mixamorigLeftHand').y).toBeCloseTo(restY, 3);
  });

  it('drops the hips by the requested height', () => {
    const { root, rig } = load();
    const rest = worldOf(root, 'mixamorigHips').y;
    rig.setHipDrop(0.2);
    expect(worldOf(root, 'mixamorigHips').y).toBeCloseTo(rest - 0.2, 3);
  });

  it('puts the ankle where the IK asks', () => {
    const { root, rig } = load();
    rig.setHipDrop(0.15);
    const { upper, lower } = rig.legLengths();
    const hip = rig.hipWorld('front', new THREE.Vector3());
    const target = hip.clone().add(new THREE.Vector3(0.12, -0.7, 0.1));
    const { knee, ankle } = solveTwoBone(hip, target, new THREE.Vector3(0, 0, 1), upper, lower);
    rig.aimLeg('front', knee, ankle, new THREE.Vector3(0, 0, 1), rig.restFootWorld('front', new THREE.Quaternion()));
    expect(worldOf(root, 'mixamorigLeftFoot').distanceTo(target)).toBeLessThan(0.02);
    expect(worldOf(root, 'mixamorigLeftLeg').distanceTo(knee)).toBeLessThan(0.02);
  });

  it('leaves a T-pose arm at rest when the pose skips it', () => {
    const { root, rig } = load();
    const arm = root.getObjectByName('mixamorigLeftArm')!;
    const rest = arm.quaternion.clone();
    rig.applyPose({ spine: [10, 0, 0] });
    expect(arm.quaternion.angleTo(rest)).toBeLessThan(1e-6);
  });

  it('straightens an A-pose arm so a zero pose matches the T-pose', () => {
    const t = load();
    const a = load(40);
    expect(worldOf(a.root, 'mixamorigLeftHand').y).toBeLessThan(worldOf(t.root, 'mixamorigLeftHand').y - 0.2);
    a.rig.applyPose({});
    t.rig.applyPose({});
    expect(worldOf(a.root, 'mixamorigLeftHand').distanceTo(worldOf(t.root, 'mixamorigLeftHand'))).toBeLessThan(0.01);
    expect(worldOf(a.root, 'mixamorigRightHand').distanceTo(worldOf(t.root, 'mixamorigRightHand'))).toBeLessThan(0.01);
  });

  it('poses an A-pose arm and forearm like the T-pose original', () => {
    const pose: JointPose = { frontArm: [20, 30, -70], frontForeArm: [0, -40, 10], backArm: [-10, 0, 50], backForeArm: [0, 35, 0] };
    for (const stance of ['regular', 'goofy'] as const) {
      const t = load();
      const a = load(40);
      t.rig.setStance(stance);
      a.rig.setStance(stance);
      t.rig.applyPose(pose);
      a.rig.applyPose(pose);
      for (const hand of ['mixamorigLeftHand', 'mixamorigRightHand']) {
        expect(worldOf(a.root, hand).distanceTo(worldOf(t.root, hand))).toBeLessThan(0.01);
      }
    }
  });
});

describe('Rig arm IK', () => {
  const cases = [['T-pose', 0], ['A-pose', 40]] as const;
  const SIDE = { regular: { front: 'Left', back: 'Right' }, goofy: { front: 'Right', back: 'Left' } } as const;
  /** Reaches for a spot ahead of and below the shoulder, elbow back */
  function reach(rig: Rig, limb: 'front' | 'back', weight?: number) {
    const shoulder = rig.shoulderWorld(limb, new THREE.Vector3());
    const pole = new THREE.Vector3(0, 0, -1);
    const target = shoulder.clone().add(new THREE.Vector3(Math.sign(shoulder.x) * 0.1, -0.3, 0.2));
    const { upper, lower } = rig.armLengths();
    const { knee: elbow, ankle: hand } = solveTwoBone(shoulder, target, pole, upper, lower);
    rig.aimArm(limb, elbow, hand, pole, weight);
    return { shoulder, target, elbow };
  }

  it.each(cases)('puts the hand on the target with the elbow back, %s', (_, droopDeg) => {
    for (const stance of ['regular', 'goofy'] as const) for (const limb of ['front', 'back'] as const) {
      const { root, rig } = load(droopDeg);
      rig.setStance(stance);
      rig.applyPose({});
      const { shoulder, target, elbow } = reach(rig, limb);
      const side = SIDE[stance][limb];
      const hand = worldOf(root, `mixamorig${side}Hand`), elbowNow = worldOf(root, `mixamorig${side}ForeArm`);
      expect(hand.distanceTo(target)).toBeLessThan(0.01);
      expect(rig.handWorld(limb, new THREE.Vector3()).distanceTo(hand)).toBeLessThan(1e-6);
      expect(elbowNow.distanceTo(elbow)).toBeLessThan(0.01);
      expect(elbowNow.z).toBeLessThan((shoulder.z + target.z) / 2 - 0.05);
      const { upper, lower } = rig.armLengths();
      expect(Math.abs(elbowNow.distanceTo(shoulder) - upper)).toBeLessThan(1e-3);
      expect(Math.abs(hand.distanceTo(elbowNow) - lower)).toBeLessThan(1e-3);
    }
  });

  it.each(cases)('leaves the posed arm alone at weight 0, and nothing sticks, %s', (_, droopDeg) => {
    const { root, rig } = load(droopDeg);
    const pose: JointPose = { frontArm: [0, -14, -60], frontForeArm: [0, -20, 0] };
    const arm = root.getObjectByName('mixamorigLeftArm')!, fore = root.getObjectByName('mixamorigLeftForeArm')!;
    rig.applyPose(pose);
    const a = arm.quaternion.clone(), b = fore.quaternion.clone();
    reach(rig, 'front', 0);
    expect(arm.quaternion.angleTo(a)).toBeLessThan(1e-4);
    reach(rig, 'front');
    expect(arm.quaternion.angleTo(a)).toBeGreaterThan(0.1);
    rig.applyPose(pose);
    expect(arm.quaternion.angleTo(a)).toBeLessThan(1e-4);
    expect(fore.quaternion.angleTo(b)).toBeLessThan(1e-4);
  });

  it('lists the bones that must stay above ground', () => {
    const { root, rig } = load();
    const points = rig.bodyPoints();
    expect(points.map((p) => p.name).sort()).toEqual([
      'Head', 'Hips', 'LeftArm', 'LeftFoot', 'LeftForeArm', 'LeftHand', 'LeftLeg',
      'RightArm', 'RightFoot', 'RightForeArm', 'RightHand', 'RightLeg',
    ]);
    for (const p of points) expect(p.at.distanceTo(worldOf(root, `mixamorig${p.name}`))).toBeLessThan(1e-6);
  });
});
