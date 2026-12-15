import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { groundBelow, sampleContact } from '@/player/physicsRays';
import { QuarterPipe } from '@/world/objects/QuarterPipe';
import { LaunchRamp } from '@/world/objects/LaunchRamp';

const toDeg = THREE.MathUtils.radToDeg;
/** Off the trimesh triangle diagonals that cross the centre line */
const Z = 0.03;

function world(): CANNON.World {
  const w = new CANNON.World();
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  ground.aabbNeedsUpdate = true;
  w.addBody(ground);
  return w;
}

describe('QuarterPipe', () => {
  it('rises from flat at the foot, steeper and steeper, to near vertical at the coping', () => {
    const w = world();
    const qp = new QuarterPipe({ position: new THREE.Vector3(0, 0, 0), width: 4, height: 2.5 }, w);
    expect(groundBelow(w, qp.footLocalX - 0.1, Z, 5)).toBeCloseTo(0);
    const xs = Array.from({ length: 20 }, (_, i) => qp.footLocalX + 0.05 + i * ((qp.topLocalX - qp.footLocalX - 0.1) / 19));
    const ys = xs.map((x) => groundBelow(w, x, Z, 5)!);
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThan(ys[i - 1]);
    // Slope gets steeper: each rise is larger than the one before
    for (let i = 2; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThan(ys[i - 1] - ys[i - 2] - 1e-6);
    expect(sampleContact(w, qp.footLocalX + 0.6, Z, Math.PI / 2, 5)!.pitch).toBeLessThan(THREE.MathUtils.degToRad(20));
    expect(sampleContact(w, qp.topLocalX - 0.05, Z, Math.PI / 2, 5)!.pitch).toBeGreaterThan(THREE.MathUtils.degToRad(70));
  });

  it('has a flat deck at its height behind the coping, and a solid back', () => {
    const w = world();
    const qp = new QuarterPipe({ position: new THREE.Vector3(0, 0, 0), width: 4, height: 2.5 }, w);
    expect(groundBelow(w, qp.topLocalX + 0.5, Z, 5)).toBeCloseTo(2.5);
    expect(groundBelow(w, qp.topLocalX + 1.1, Z, 5)).toBeCloseTo(2.5);
    expect(groundBelow(w, qp.topLocalX + 1.4, Z, 5)).toBeCloseTo(0);
  });

  it('turns like Ramp: rotation PI/2 climbs toward -Z', () => {
    const w = world();
    const qp = new QuarterPipe({ position: new THREE.Vector3(10, 0, 0), width: 4, height: 1.2, rotation: Math.PI / 2 }, w);
    const mid = (qp.footLocalX + qp.topLocalX) / 2;
    const lowZ = -(qp.footLocalX + 0.3), highZ = -(qp.topLocalX - 0.1);
    expect(groundBelow(w, 10 + Z, highZ, 5)!).toBeGreaterThan(groundBelow(w, 10 + Z, -mid, 5)!);
    expect(groundBelow(w, 10 + Z, -mid, 5)!).toBeGreaterThan(groundBelow(w, 10 + Z, lowZ, 5)!);
  });
});

describe('LaunchRamp', () => {
  it('reaches its height at the lip at the lip angle', () => {
    const w = world();
    const lr = new LaunchRamp({ position: new THREE.Vector3(0, 0, 0), width: 3, height: 1.2 }, w);
    expect(groundBelow(w, lr.topLocalX - 0.02, Z, 5)).toBeCloseTo(1.2, 1);
    expect(toDeg(sampleContact(w, lr.topLocalX - 0.5, Z, Math.PI / 2, 5)!.pitch)).toBeCloseTo(30, 0);
    expect(sampleContact(w, lr.footLocalX + 0.3, Z, Math.PI / 2, 5)!.pitch).toBeLessThan(THREE.MathUtils.degToRad(12));
  });

  it('is open behind the lip', () => {
    const w = world();
    const lr = new LaunchRamp({ position: new THREE.Vector3(0, 0, 0), width: 3, height: 1.2 }, w);
    expect(groundBelow(w, lr.topLocalX + 0.2, Z, 5)).toBeCloseTo(0);
  });

  it('takes a lip angle', () => {
    const w = world();
    const lr = new LaunchRamp({ position: new THREE.Vector3(0, 0, 0), width: 3, height: 0.8, lipAngleDeg: 25 }, w);
    expect(toDeg(sampleContact(w, lr.topLocalX - 0.45, Z, Math.PI / 2, 5)!.pitch)).toBeCloseTo(25, 0);
  });
});
