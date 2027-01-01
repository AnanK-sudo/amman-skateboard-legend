import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { SkaterModel, type SkaterAnimState } from '@/player/SkaterModel';

const bytes = readFileSync('public/models/skater.fbx');
/** A new one each time: a rig takes its rest pose from the bones as it finds them */
function rider(): THREE.Object3D {
  const root = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
  root.scale.setScalar(0.01);
  root.updateMatrixWorld(true);
  root.position.y -= new THREE.Box3().setFromObject(root).min.y;
  return root;
}

const RIDE: SkaterAnimState = {
  mode: 'riding', feet: new THREE.Vector3(), yaw: 0, speed: 11, maxSpeed: 15, isGrounded: true, shock: 0,
  trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0.6 },
  turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
  bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
  board: { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
};

function at(stance: 'regular' | 'goofy', turn: number, speed: number): { head: THREE.Vector3; foot: THREE.Vector3 } {
  const model = new SkaterModel(new THREE.Scene()), root = rider();
  model.setCharacter(root, true);
  model.setStance(stance);
  for (let i = 0; i < 90; i++) model.update(1 / 60, { ...RIDE, turn, speed });
  const of = (b: string) => root.getObjectByName(`mixamorig${b}`)!.getWorldPosition(new THREE.Vector3());
  return { head: of('Head'), foot: of('LeftFoot').add(of('RightFoot')).multiplyScalar(0.5) };
}

describe('Leaning into a turn', () => {
  it.each(['regular', 'goofy'] as const)('%s leans the way it turns, further when faster, with the feet on the board', (stance) => {
    const straight = at(stance, 0, 11), left = at(stance, 1, 11), right = at(stance, -1, 11), slow = at(stance, 1, 3);
    // Travel is +Z, so left is +X
    expect(left.head.x - straight.head.x).toBeGreaterThan(0.15);
    expect(straight.head.x - right.head.x).toBeGreaterThan(0.15);
    expect(slow.head.x - straight.head.x).toBeLessThan((left.head.x - straight.head.x) * 0.7);
    for (const p of [left, right]) expect(p.foot.distanceTo(straight.foot)).toBeLessThan(0.05);
  });
});
