import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { SkatePark } from '@/world/zones/SkatePark';
import { Skater, SkaterInput } from '@/player/Skater';
import { rideLine } from './rideZone';

const input: SkaterInput = {
  forward: true, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false,
};

function park(): CANNON.World {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  new SkatePark().load(new THREE.Scene(), world);
  return world;
}

function feetHeightAfterRiding(world: CANNON.World, spawn: { x: number; y: number; z: number }, yaw: number, frames: number): number {
  const skater = new Skater(world, spawn);
  (skater as unknown as { _yaw: number })._yaw = yaw;
  let peak = 0;
  for (let i = 0; i < frames; i++) { skater.update(1 / 60, input); world.step(1 / 60); peak = Math.max(peak, skater.body.position.y - 0.9); }
  return peak;
}

describe('SkatePark banks are solid and face their platforms', () => {
  it('rides from the spawn up the south bank onto the fun box', () => {
    expect(feetHeightAfterRiding(park(), { x: 0, y: 0.9, z: 8 }, Math.PI, 150)).toBeGreaterThan(0.6);
  });

  it('rides up the east bank onto the pyramid heading west', () => {
    expect(feetHeightAfterRiding(park(), { x: -2, y: 0.9, z: -8 }, -Math.PI / 2, 150)).toBeGreaterThan(0.9);
  });

  it('rides up the west bank onto the pyramid heading east', () => {
    expect(feetHeightAfterRiding(park(), { x: -18, y: 0.9, z: -8 }, Math.PI / 2, 150)).toBeGreaterThan(0.9);
  });
});

describe('SkatePark quarter pipes', () => {
  it('sends a rider at full speed east from the spawn lane up the east quarter pipes into the air and back down', () => {
    const world = park();
    const skater = new Skater(world, { x: 10, y: 0.9, z: -5 });
    (skater as unknown as { _yaw: number })._yaw = Math.PI / 2; // +X, east
    (skater as unknown as { _speed: number })._speed = skater.maxSpeed;
    let peak = 0, reversed = false;
    for (let i = 0; i < 300; i++) {
      skater.update(1 / 60, { ...input, forward: !reversed });
      world.step(1 / 60);
      peak = Math.max(peak, skater.body.position.y - 0.9);
      if (Math.sin(skater.yaw) < -0.9) reversed = true;
      // Back on the flat: rolling on would end on the pyramid
      if (reversed && skater.isGrounded && skater.body.position.y - 0.9 < 0.05) break;
    }
    expect(peak).toBeGreaterThan(2.5);
    expect(reversed).toBe(true);
    expect(skater.isGrounded).toBe(true);
    expect(skater.body.position.y - 0.9).toBeLessThan(0.05);
    expect(skater.body.position.x).toBeLessThan(18);
  });
});

describe('the edge of the park', () => {
  // Off the back of the platform, W held: the rider used to come down between the hedge and the fence, with no way out
  it.each([[0, 0.5, Math.PI], [1, 0.5, Math.PI], [-1.5, 0.5, Math.PI]])('keeps a rider from (%f, %f) out of the slot behind the hedge', (x, z, yaw) => {
    let far = 0;
    for (const pop of [undefined, 14, 22, 24]) rideLine('skate_park', { x, z, yaw, pop }, (s) => { far = Math.min(far, s.feet.z); return false; }, 9);
    expect(far).toBeLessThan(-22);
    expect(far).toBeGreaterThan(-25.4);
  });
});
