import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Skater, type SkaterInput } from '@/player/Skater';
import { Rail } from '@/world/objects/Rail';
import { Platform } from '@/world/objects/Platform';
import { judgeWallHit } from '@/player/LandingJudge';
import { builtZone, rideLine } from '../world/rideZone';

const W: SkaterInput = { forward: true, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };

/** Flat ground with one thing across the way north, 10 m off */
function towards(put: (w: CANNON.World) => void, yaw = Math.PI): Skater {
  const w = new CANNON.World();
  const g = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  g.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  w.addBody(g);
  put(w);
  w.step(1 / 60);
  const s = new Skater(w, { x: 0, y: 0.9, z: 0 });
  s.reset({ x: 0, y: 0, z: 0 }, yaw);
  return s;
}
const THINGS: [string, (w: CANNON.World) => void][] = [
  ['a flat rail', (w) => { new Rail({ position: new THREE.Vector3(0, 0, -10), length: 8, height: 0.35 }, w); }],
  ['a wall', (w) => { new Platform({ position: new THREE.Vector3(0, 0, -11), width: 14, height: 3, depth: 2 }, w); }],
];

describe.each(THINGS)('riding into %s', (_name, put) => {
  it('bounces the rider back off it, instead of leaving them stuck in it', () => {
    const s = towards(put);
    let nearest = 0, back = 0, shock = 0;
    for (let i = 0; i < 60 * 5; i++) {
      s.update(1 / 60, W);
      if (s.feet.z < nearest) { nearest = s.feet.z; back = 0; } else back = Math.max(back, s.feet.z - nearest);
      shock = Math.max(shock, s.shock);
      if (back > 0.25) break;
    }
    expect(back).toBeGreaterThan(0.25);
    expect(shock).toBeGreaterThan(0.3);
  });

  it.each([Math.PI, Math.PI + 0.5, Math.PI - 0.5])('turns them along it while they keep pushing, coming in at %f', (yaw) => {
    const s = towards(put, yaw);
    for (let i = 0; i < 60 * 7; i++) s.update(1 / 60, W);
    expect(s.speed).toBeGreaterThan(2);
  });
});

describe('the loading dock downtown', () => {
  it('is in reach off the ramp in front of it, just by pushing', () => {
    let top = 0;
    rideLine('street', { x: -15, z: 3, yaw: Math.PI }, (s) => { if (s.feet.z < -13.3 && !s.isAirborne) top = Math.max(top, s.feet.y); return top > 0; }, 6);
    expect(top).toBeCloseTo(1.2, 1);
  });
  it('takes a rider who flips at the foot of the ramp and comes up short: its front is a slope, not an edge', () => {
    const { world } = builtZone('street');
    const hits: string[] = [];
    for (const speed of [6, 7, 8, 9]) for (let wait = 0; wait < 24; wait += 2) {
      const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
      s.reset({ x: -15, y: 0, z: -7.2 }, Math.PI, speed);
      for (let i = 0; i < 100; i++) {
        s.update(1 / 60, { ...W, forward: false, flipHeld: i >= wait && i < wait + 4 ? 'kickflip' : null });
        const w = s.consumeWallHit();
        if (s.feet.z < -11 && s.feet.z > -13.4 && w && judgeWallHit(w.before, w.after, s.rider, s.isAirborne)) hits.push(`${speed} ${wait}`);
        const l = s.consumeLanding();
        if (l) s.landClean(l.halfTurns);
      }
    }
    expect(hits).toEqual([]);
  });
});
