import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { SkaterModel, type SkaterAnimState } from '@/player/SkaterModel';
import { BailBody } from '@/player/bail/BailBody';
import { PLACES, build } from '@/dev/tumbleStrip';

const PARTS = ['Head', 'Hips', ...['Left', 'Right'].flatMap((s) => ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot'].map((b) => s + b))];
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
  mode: 'riding', feet: new THREE.Vector3(), yaw: 0, speed: 5, maxSpeed: 15, isGrounded: true, shock: 0,
  trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0.6 },
  turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
  bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
  board: { position: new THREE.Vector3(2, 0, 3), yaw: 1, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
};

/** Deepest any joint gets into a block over a whole fall, and how far joints jump in a frame */
function fall(on: string, solid: boolean, dt = 1 / 60): { deep: number; inside: number; jump: number; end: number } {
  const { blocks, bail } = PLACES[on], world: CANNON.World = build(blocks), speed = bail.speed!;
  const model = new SkaterModel(new THREE.Scene()), root = rider(), body = new BailBody();
  model.setCharacter(root, true);
  model.solid = solid ? world : null;
  for (let i = -40; i <= 0; i++) model.update(dt, { ...RIDE, speed, feet: new THREE.Vector3(0, 0, i * dt * speed) });
  body.start({ feet: { x: 0, y: 0, z: 0 }, yaw: 0, speed, reason: 'crooked', side: 1, pitch: 0, roll: 0, ...bail });
  const where = (): THREE.Vector3[] => PARTS.map((p) => root.getObjectByName(`mixamorig${p}`)!.getWorldPosition(new THREE.Vector3()));
  let deep = 0, inside = 0, jump = 0, last = where();
  while (!body.done) {
    body.update(dt, world);
    model.update(dt, { ...RIDE, mode: 'bailing', feet: body.position.clone(), yaw: body.yaw, slopePitch: body.pitch, slopeRoll: body.roll, bail: body.view });
    const now = where();
    for (const p of now) {
      expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      if (!blocks.length) deep = Math.max(deep, -p.y);
      for (const { at, size } of blocks) deep = Math.max(deep, Math.min(...[p.x, p.y, p.z].map((c, k) => size[k] / 2 - Math.abs(c - at[k]))));
    }
    if (now.some((p) => blocks.some(({ at, size }) => [p.x, p.y, p.z].every((c, k) => size[k] / 2 - Math.abs(c - at[k]) > 0.02)))) inside += dt;
    jump = Math.max(jump, ...now.map((p, i) => p.distanceTo(last[i])));
    last = now;
  }
  const stand = last;
  model.update(dt, { ...RIDE, mode: 'walking', feet: body.position.clone(), yaw: body.yaw });
  return { deep, inside, jump, end: Math.max(...where().map((p, i) => p.distanceTo(stand[i]))) };
}

describe('Tumble', () => {
  it.each(Object.keys(PLACES))('on %s the body meets what is there and hands over to walking without a jump', (on) => {
    for (const dt of [1 / 60, 1 / 30, 1 / 120]) {
      const { deep, inside, jump, end } = fall(on, true, dt);
      // An elbow may clip the edge of a step for a moment: bones are bent to the points, not the other way round
      expect(deep, 'joint inside a block').toBeLessThan(0.05);
      expect(inside, 'seconds with a joint inside').toBeLessThan(0.1);
      expect(jump / dt, 'fastest joint, m/s').toBeLessThan(20);
      expect(end, 'jump into the walk').toBeLessThan(0.03);
    }
  });

  it('keeps joints out of a bench that the authored fall goes through', () => {
    expect(fall('bench', false).deep).toBeGreaterThan(0.05);
    expect(fall('bench', true).deep).toBeLessThan(0.02);
  });

  it('plays falls as authored for a rider with no surroundings, such as a ghost', () => {
    const at = (solid: boolean): number => fall('stairs', solid).deep;
    expect(at(false)).toBeGreaterThan(0.03);
    expect(at(true)).toBeLessThan(0.02);
  });
});
