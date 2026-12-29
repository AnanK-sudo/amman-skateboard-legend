import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import { Citadel } from '@/world/zones/Citadel';
import { COURSE, LIP, START, WALL_FOOT, centreAt, heightAt } from '@/world/zones/layouts/citadel';
import { Skater } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';

const STEP = 1 / 60;
const physics = new PhysicsWorld();

beforeAll(() => {
  new Citadel().load(new THREE.Scene(), physics.world);
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  physics.world.addBody(ground);
  physics.refresh();
});

interface Air { from: number; to: number; seconds: number; clean: boolean }

/** Down the whole course, steering for the middle of the road, until the rider has been up the wall */
function ride({ push, pop }: { push: boolean; pop: boolean }): { airs: Air[]; hits: number; top: number; far: number } {
  const s = new Skater(physics.world, { x: START.x + 4, y: START.y + 1, z: 0 });
  s.reset({ x: START.x + 4, y: START.y, z: 0 }, Math.PI / 2);
  const airs: Air[] = [];
  let hits = 0, top = 0, far = 0, from = 0, since = 0, up = false;
  for (let i = 0; i < 40 / STEP; i++) {
    const at = s.feet, look = Math.max(4, s.speed * 0.5), want = Math.atan2(look, centreAt(at.x + look) - at.z), off = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw));
    s.update(STEP, {
      forward: push || i < 60, backward: false, left: off > 0.03 && !s.isAirborne, right: off < -0.03 && !s.isAirborne,
      ollieHeld: pop && at.x > LIP.x - 14 && at.x < LIP.x - 0.6, flipHeld: null, spinLeft: false, spinRight: false,
    });
    top = Math.max(top, s.speed);
    far = Math.max(far, s.feet.x);
    if (s.isAirborne && !up) { from = s.feet.x; since = i; }
    up = s.isAirborne;
    if ((s.consumeWallHit()?.before ?? 0) > 3) hits++;
    const landing = s.consumeLanding();
    if (landing) {
      airs.push({ from, to: s.feet.x, seconds: (i - since) * STEP, clean: judgeLanding(landing.snapshot).clean });
      s.landClean(landing.halfTurns);
      if (s.feet.x > WALL_FOOT) break;
    }
  }
  return { airs, hits, top, far };
}

describe('The ride down from the Citadel', () => {
  it.each([['pushing all the way', { push: true, pop: false }], ['with one push at the top', { push: false, pop: false }], ['popping at the big lip', { push: true, pop: true }]])('%s, every landing holds and nothing is hit', (_, how) => {
    const { airs, hits, top, far } = ride(how);
    expect(hits).toBe(0);
    expect(airs.filter((a) => !a.clean)).toEqual([]);
    expect(top).toBeLessThan(32);
    // On to the wall at the end
    expect(far).toBeGreaterThan(WALL_FOOT);
  }, 20000);

  it('gives time for three tricks over the road when popped', () => {
    const mega = ride({ push: true, pop: true }).airs.find((a) => Math.abs(a.from - LIP.x) < 2)!;
    expect(mega.seconds).toBeGreaterThan(2.4);
  }, 20000);

  it('has a surface under every metre of the road', () => {
    for (const piece of COURSE) {
      const last = piece.points[piece.points.length - 1].x;
      for (let x = piece.points[0].x + 0.3; x < last - 0.3; x += 0.9) for (const side of [-0.8, 0.3, 0.8]) {
        const z = centreAt(x) + side * piece.half, y = heightAt(x)!, hit = new CANNON.RaycastResult();
        physics.world.raycastClosest(new CANNON.Vec3(x, y + 2, z), new CANNON.Vec3(x, y - 5, z), { skipBackfaces: true }, hit);
        expect(hit.hasHit, `${piece.name} at ${x.toFixed(1)}`).toBe(true);
        expect(Math.abs(hit.hitPointWorld.y - y), `${piece.name} at ${x.toFixed(1)}`).toBeLessThan(0.35);
      }
    }
  });
});
