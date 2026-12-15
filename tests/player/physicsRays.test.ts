import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { sampleContact, TRUCK_OFFSET, firstHit } from '@/player/physicsRays';
import { Ramp } from '@/world/objects/Ramp';
import { QuarterPipe } from '@/world/objects/QuarterPipe';

const toDeg = THREE.MathUtils.radToDeg;

/** A body built with its shape and then rotated keeps a stale AABB until told (OpenWorld does this in the game); raycasts skip bodies by AABB */
function ready(world: CANNON.World): CANNON.World { for (const b of world.bodies) b.aabbNeedsUpdate = true; return world; }

/** Off the wedge's triangle diagonal, which a ray at exactly z = 0 can slip through */
const Z = 0.03;

function flatWorld(): CANNON.World {
  const world = new CANNON.World();
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  world.addBody(ground);
  return ready(world);
}

/** 30 degree wedge climbing +X, x from -1 to 1, z from -2 to 2 */
const WEDGE_H = 2 * Math.tan(Math.PI / 6);
function wedgeWorld(): CANNON.World {
  const world = flatWorld();
  new Ramp({ position: new THREE.Vector3(0, 0, 0), width: 4, height: WEDGE_H, depth: 2, rotation: 0 }, world);
  return ready(world);
}

/** 0.5 m box spanning x -1..1, z -2..2 */
function boxWorld(): CANNON.World {
  const world = flatWorld();
  world.addBody(new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(1, 0.25, 2)), position: new CANNON.Vec3(0, 0.25, 0) }));
  return ready(world);
}

describe('sampleContact', () => {
  it('puts the trucks 0.4 m either side of the centre', () => {
    expect(TRUCK_OFFSET).toBeCloseTo(0.4);
  });

  it('reads flat ground as level', () => {
    const c = sampleContact(flatWorld(), 0, 0, 0, 3)!;
    expect(c.y).toBeCloseTo(0);
    expect(c.pitch).toBeCloseTo(0);
    expect(c.roll).toBeCloseTo(0);
    expect(c.ny).toBeCloseTo(1);
    expect(c.frontOff || c.backOff).toBe(false);
  });

  it('reads a 30 degree face as pitch +30 climbing and -30 descending', () => {
    const w = wedgeWorld();
    expect(toDeg(sampleContact(w, 0, Z, Math.PI / 2, 3)!.pitch)).toBeCloseTo(30, 0);
    expect(toDeg(sampleContact(w, 0, Z, -Math.PI / 2, 3)!.pitch)).toBeCloseTo(-30, 0);
  });

  it('reads riding across the face as roll, not pitch', () => {
    const c = sampleContact(wedgeWorld(), 0, Z, 0, 3)!;
    expect(Math.abs(c.pitch)).toBeLessThan(0.05);
    expect(Math.abs(toDeg(c.roll))).toBeCloseTo(30, 0);
  });

  it('gives a unit normal tilted back against the climb', () => {
    const c = sampleContact(wedgeWorld(), 0, Z, Math.PI / 2, 3)!;
    expect(Math.hypot(c.nx, c.ny, c.nz)).toBeCloseTo(1);
    expect(c.nx).toBeCloseTo(-0.5, 2);
    expect(c.ny).toBeCloseTo(Math.cos(Math.PI / 6), 2);
  });

  it('puts the plane height under the centre, not under a truck', () => {
    expect(sampleContact(wedgeWorld(), 0, Z, Math.PI / 2, 3)!.y).toBeCloseTo(WEDGE_H / 2, 2);
  });

  it('flags the front truck off when it hangs over a box edge', () => {
    const c = sampleContact(boxWorld(), 0.95, 0, Math.PI / 2, 3)!;
    expect(c.frontOff).toBe(true);
    expect(c.backOff).toBe(false);
    expect(c.y).toBeCloseTo(0.5);
    expect(c.pitch).toBeCloseTo(0);
  });

  it('returns null with nothing below', () => {
    expect(sampleContact(new CANNON.World(), 0, 0, 0, 3)).toBeNull();
  });

  it('follows a quarter pipe smoothly from the foot to near vertical, both trucks on', () => {
    const w = flatWorld();
    const qp = new QuarterPipe({ position: new THREE.Vector3(0, 0, 0), width: 4, height: 2.5 }, w);
    let lastY = -1, lastPitch = -1;
    // Up to where the front truck would reach past the coping onto the deck
    for (let x = qp.footLocalX - 0.5; x < qp.topLocalX - 0.25; x += 0.02) {
      const c = sampleContact(w, x, Z, Math.PI / 2, 5)!;
      expect(c.frontOff || c.backOff).toBe(false);
      expect(c.y).toBeGreaterThanOrEqual(lastY - 1e-4);
      expect(c.pitch).toBeGreaterThanOrEqual(lastPitch - 0.02);
      lastY = c.y; lastPitch = c.pitch;
    }
    expect(toDeg(lastPitch)).toBeGreaterThan(60);
  });
});

describe('firstHit', () => {
  it('measures the distance to the first solid surface on the way, or null when clear', () => {
    const w = boxWorld();
    expect(firstHit(w, { x: -3, y: 0.25, z: 0 }, { x: 3, y: 0.25, z: 0 })).toBeCloseTo(2);
    expect(firstHit(w, { x: -3, y: 2, z: 0 }, { x: 3, y: 2, z: 0 })).toBeNull();
  });
});
