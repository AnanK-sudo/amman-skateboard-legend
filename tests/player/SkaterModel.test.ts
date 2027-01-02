import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { SkaterModel, SkaterAnimState } from '@/player/SkaterModel';

const fbxBytes = readFileSync('public/models/skater.fbx');
function rider(): THREE.Group {
  const root = new FBXLoader().parse(fbxBytes.buffer.slice(fbxBytes.byteOffset, fbxBytes.byteOffset + fbxBytes.byteLength) as ArrayBuffer, '');
  root.scale.setScalar(0.01);
  return root;
}
const colorOf = (root: THREE.Object3D): number => {
  let hex = -1;
  root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (hex < 0 && m?.color) hex = m.color.getHex(); });
  return hex;
};

const state: SkaterAnimState = {
  mode: 'riding', feet: new THREE.Vector3(0, 0, 0), yaw: 0, speed: 5, maxSpeed: 15, isGrounded: false, shock: 0,
  trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0.6 },
  turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
  bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
  board: { position: new THREE.Vector3(2, 0, 3), yaw: 1, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
};

let scene = new THREE.Scene();
function make(): SkaterModel {
  scene = new THREE.Scene();
  return new SkaterModel(scene);
}

describe('SkaterModel tricks (the visible character)', () => {
  it('keeps the feet well below the hips in a flip, however high the knees come', async () => {
    const model = make();
    model.setCharacter(rider(), false);
    for (let t = 0; t <= 1; t += 0.05) {
      model.update(1 / 60, { ...state, trick: 'kickflip', trickProgress: t, airTuck: 1 });
      scene.updateMatrixWorld(true);
      const y = (name: RegExp) => { let at = NaN; scene.traverse((o) => { if (name.test(o.name)) at = o.getWorldPosition(new THREE.Vector3()).y; }); return at; };
      const hips = y(/Hips$/);
      for (const foot of [/LeftFoot$/, /RightFoot$/]) expect(hips - y(foot), `${foot} at ${t.toFixed(2)}`).toBeGreaterThan(0.25);
    }
  });
  it('flips the visible board around its long axis during a kickflip', () => {
    const model = make();
    model.update(1 / 60, { ...state, trick: 'kickflip', trickProgress: 0.5 });
    // Fast out of the pop, easing into the catch: well past halfway at half progress
    const x = scene.getObjectByName('boardFlip')!.rotation.x;
    expect(x).toBeGreaterThan(Math.PI);
    expect(x).toBeLessThan(Math.PI * 2);
  });

  it('flips the other way for a heelflip', () => {
    const model = make();
    model.update(1 / 60, { ...state, trick: 'heelflip', trickProgress: 0.5 });
    expect(scene.getObjectByName('boardFlip')!.rotation.x).toBeLessThan(-1);
  });

  it('spins the visible skater by the spin angle', () => {
    const model = make();
    model.update(1 / 60, { ...state, spinAngle: 2 });
    expect(scene.getObjectByName('trickPivot')!.rotation.y).toBeCloseTo(2);
  });

  it('rides fakie looking like the opposite stance', () => {
    const model = make();
    model.update(1 / 60, { ...state, isGrounded: true, fakie: true });
    expect(model.chestSide).toBe(-1);
  });

  it('settles back to neutral when no trick is playing', () => {
    const model = make();
    model.update(1 / 60, { ...state, trick: 'kickflip', trickProgress: 0.5 });
    model.update(1 / 60, state);
    expect(scene.getObjectByName('boardFlip')!.rotation.x).toBe(0);
    expect(scene.getObjectByName('trickPivot')!.rotation.y).toBeCloseTo(0);
  });
});

describe('SkaterModel stance', () => {
  it('turns the body sideways: regular faces the right of travel, goofy the left', () => {
    const model = make();
    const root = scene.getObjectByName('stanceRoot')!;
    model.update(1 / 60, { ...state, isGrounded: true });
    expect(root.rotation.y).toBeCloseTo(-Math.PI / 2);
    model.setStance('goofy');
    model.update(1 / 60, { ...state, isGrounded: true });
    expect(root.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(model.chestSide).toBe(-1);
  });

  it('mirrors board flips for goofy', () => {
    const model = make();
    model.setStance('goofy');
    model.update(1 / 60, { ...state, trick: 'kickflip', trickProgress: 0.5 });
    expect(scene.getObjectByName('boardFlip')!.rotation.x).toBeLessThan(-Math.PI);
  });

  it('runs before the character model has loaded and reports big moves to the camera', () => {
    const model = make();
    expect(model.loaded).toBe(false);
    model.update(1 / 60, { ...state, trick: 'kickflip', trickProgress: 0.2 });
    expect(model.cameraMoment).toBe(true);
    model.update(1 / 60, { ...state, isGrounded: true, speed: 8 });
    expect(model.cameraMoment).toBe(false);
  });
});

describe('SkaterModel riders', () => {
  it('wears the character it is given and swaps it out cleanly', () => {
    const model = make();
    expect(model.loaded).toBe(false);
    const a = rider(), b = rider();
    model.setCharacter(a, true);
    expect(model.loaded).toBe(true);
    expect(model.group.getObjectById(a.id)).toBe(a);
    model.setCharacter(b, false);
    expect(a.parent).toBeNull();
    expect(model.group.getObjectById(b.id)).toBe(b);
  });

  // three.js keeps the size of a skinned mesh from its first pose, and culled a rider who had moved out of it
  it('never leaves a rider out of the picture', () => {
    const model = make(), a = rider();
    model.setCharacter(a, true);
    a.traverse((o) => { if ((o as THREE.Mesh).isMesh) expect(o.frustumCulled).toBe(false); });
  });

  it('tints only a tintable rider, and re-tints the original when it comes back', () => {
    const model = make();
    const original = rider(), textured = rider();
    const texturedColor = colorOf(textured);
    model.setCharacter(textured, false);
    model.setBodyColor(0xff0000);
    expect(colorOf(textured)).toBe(texturedColor);
    model.setCharacter(original, true);
    expect(colorOf(original)).toBe(0xff0000);
  });

  it('keeps a returning rider on its own rest pose', () => {
    const model = make(), control = make();
    const a = rider(), b = rider(), fresh = rider();
    model.setCharacter(a, true);
    control.setCharacter(fresh, true);
    model.update(1 / 60, { ...state, trick: 'kickflip', trickProgress: 0.5 });
    control.update(1 / 60, { ...state, trick: 'kickflip', trickProgress: 0.5 });
    model.setCharacter(b, true);
    model.setCharacter(a, true);
    for (let i = 0; i < 3; i++) {
      model.update(1 / 60, { ...state, isGrounded: true });
      control.update(1 / 60, { ...state, isGrounded: true });
    }
    const arm = (r: THREE.Object3D) => r.getObjectByName('mixamorigLeftArm')!.quaternion;
    expect(arm(a).angleTo(arm(fresh))).toBeLessThan(1e-4);
  });

  it('keeps the current rider when a new one has no usable skeleton', () => {
    const model = make();
    const a = rider();
    model.setCharacter(a, true);
    expect(() => model.setCharacter(new THREE.Group(), false)).toThrow(/bone/);
    expect(model.group.getObjectById(a.id)).toBe(a);
    model.update(1 / 60, { ...state, isGrounded: true });
  });
});

describe('SkaterModel on slopes', () => {
  /** World height of a point a metre ahead (+1) or behind (-1) the rider, or to its right (side) */
  const heightAt = (m: SkaterModel, along: number, right = 0) => {
    m.group.updateMatrixWorld(true);
    // Forward is local +Z; right of forward (0, 1) is (-1, 0) in x, z, as in Walker
    return m.group.localToWorld(new THREE.Vector3(-right, 0, along)).y;
  };

  it('tilts the rider with the slope: nose higher than the tail when climbing', () => {
    const m = make();
    m.update(1 / 60, { ...state, isGrounded: true, slopePitch: THREE.MathUtils.degToRad(30), slopeRoll: 0 });
    expect(heightAt(m, 1) - heightAt(m, -1)).toBeCloseTo(2 * Math.sin(THREE.MathUtils.degToRad(30)), 2);
  });

  it('keeps the tilt along the travel direction whatever the heading', () => {
    const m = make();
    m.update(1 / 60, { ...state, isGrounded: true, yaw: 2.1, slopePitch: 0.4, slopeRoll: 0 });
    expect(heightAt(m, 1) - heightAt(m, -1)).toBeCloseTo(2 * Math.sin(0.4), 2);
  });

  it('rolls the rider across a face: right side lower for a positive roll', () => {
    const m = make();
    m.update(1 / 60, { ...state, isGrounded: true, slopePitch: 0, slopeRoll: 0.3 });
    expect(heightAt(m, 0, 1) - heightAt(m, 0, -1)).toBeCloseTo(-2 * Math.sin(0.3), 2);
  });

  it('stays level on flat ground', () => {
    const m = make();
    m.update(1 / 60, { ...state, isGrounded: true, slopePitch: 0, slopeRoll: 0 });
    expect(Math.abs(heightAt(m, 1) - heightAt(m, -1))).toBeLessThan(1e-6);
  });
});

describe('SkaterModel loose board', () => {
  it.each([0, 1, 2.5])('lies along the surface at heading %f, either way up', (yaw) => {
    for (const wheelsUp of [false, true]) {
      const m = make();
      m.update(1 / 60, { ...state, mode: 'walking', board: { ...state.board, yaw, pitch: 0.4, roll: 0, wheelsUp } });
      const board = scene.getObjectByName('boardRoot')!;
      board.updateMatrixWorld(true);
      // The nose is local +Z, whichever way up
      const nose = board.localToWorld(new THREE.Vector3(0, 0, 1)), tail = board.localToWorld(new THREE.Vector3(0, 0, -1));
      expect(nose.y - tail.y).toBeCloseTo(2 * Math.sin(0.4), 2);
      expect(Math.atan2(nose.x - tail.x, nose.z - tail.z)).toBeCloseTo(yaw, 2);
    }
  });
});

describe('SkaterModel beside a wall', () => {
  /** Furthest any part of the head gets towards +X, crouched and riding along with the chest that way */
  function headReach(wallAt: number | null, frames = 30): number {
    const model = make(), root = rider();
    model.setCharacter(root, false);
    model.setStance('goofy');
    const world = new CANNON.World();
    if (wallAt !== null) world.addBody(new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(1, 4, 50)), position: new CANNON.Vec3(wallAt + 1, 4, 0) }));
    for (const b of world.bodies) b.updateAABB();
    model.solid = world;
    for (let i = 0; i < frames; i++) model.update(1 / 60, { ...state, isGrounded: true, crouch: 1 });
    scene.updateMatrixWorld(true);
    let most = -Infinity;
    const v = new THREE.Vector3();
    root.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.skeleton.update();
      const head = mesh.skeleton.bones.findIndex((b) => b.name === 'mixamorigHead'), { skinIndex, skinWeight } = mesh.geometry.attributes;
      for (let i = 0; i < skinIndex.count; i++) if (skinIndex.getX(i) === head && skinWeight.getX(i) > 0.9) most = Math.max(most, mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).x);
    });
    return most;
  }

  it('keeps the head out of a wall as near as the ride allows', () => {
    expect(headReach(null)).toBeGreaterThan(0.4);
    expect(headReach(0.31)).toBeLessThan(0.31);
  });

  it('rides as ever with the wall out of reach', () => {
    expect(headReach(2)).toBeCloseTo(headReach(null), 5);
  });
});
