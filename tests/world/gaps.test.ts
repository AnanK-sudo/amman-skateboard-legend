import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import type { Zone } from '@/world/ZoneBase';
import { GAPS, GapTracker } from '@/world/gaps';
import { SkatePark } from '@/world/zones/SkatePark';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { OldAmman } from '@/world/zones/OldAmman';
import { Skater, type SkaterInput } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';

const input: SkaterInput = { flipHeld: null, forward: true, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const build = { street: () => new StreetSpot(), skate_park: () => new SkatePark(), old_amman: () => new OldAmman() } as Record<string, () => Zone>;
const worlds = new Map<string, CANNON.World>();
function worldOf(zone: string): CANNON.World {
  let w = worlds.get(zone);
  if (!w) {
    const physics = new PhysicsWorld();
    w = physics.world;
    build[zone]().load(new THREE.Scene(), w);
    physics.refresh();
    worlds.set(zone, w);
  }
  return w;
}

/** Rides in a straight line and pops at that spot; true when the gap counted */
function clears(zone: string, id: string, run: { x: number; z: number; yaw: number }, popAfter: number): boolean {
  const tracker = new GapTracker(GAPS, new Set()), skater = new Skater(worldOf(zone), { x: run.x, y: 0.9, z: run.z });
  skater.reset({ x: run.x, y: 0, z: run.z }, run.yaw);
  let popped = false;
  for (let i = 0; i < 300; i++) {
    const gone = Math.hypot(skater.feet.x - run.x, skater.feet.z - run.z);
    const was = { x: skater.feet.x, z: skater.feet.z, air: skater.isAirborne };
    if (gone > popAfter) popped = true;
    skater.update(1 / 60, { ...input, ollieHeld: !popped });
    if (!was.air && skater.isAirborne) tracker.leave(was.x, was.z);
    const l = skater.consumeLanding();
    if (!l) continue;
    if (!judgeLanding(l.snapshot).clean) return false;
    if (tracker.land(zone, skater.feet.x, skater.feet.z).some((g) => g.gap.id === id)) return true;
    if (popped) return false;
    skater.landClean(l.halfTurns);
  }
  return false;
}

describe('gaps', () => {
  it('have one id each and belong to a zone', () => {
    expect(new Set(GAPS.map((g) => g.id)).size).toBe(GAPS.length);
    for (const g of GAPS) expect(Object.keys(build)).toContain(g.zone);
  });

  it.each(GAPS.map((g) => [g.name, g] as const))('%s can be cleared with a straight run and a pop', (_name, g) => {
    const mid = (a: number, b: number) => (a + b) / 2;
    const from = { x: mid(g.from[0], g.from[1]), z: mid(g.from[2], g.from[3]) }, to = { x: mid(g.to[0], g.to[1]), z: mid(g.to[2], g.to[3]) };
    // Along whichever axis the gap runs
    const alongX = Math.abs(to.x - from.x) > Math.abs(to.z - from.z), sign = Math.sign(alongX ? to.x - from.x : to.z - from.z);
    const yaw = alongX ? sign * Math.PI / 2 : sign > 0 ? 0 : Math.PI;
    for (const back of [9, 12, 7]) for (const side of [0, 0.9]) {
      const run = alongX ? { x: from.x - sign * back, z: from.z + side, yaw } : { x: from.x + side, z: from.z - sign * back, yaw };
      for (let pop = back - 2; pop <= back + 3; pop += 0.75) if (clears(g.zone, g.id, run, pop)) return;
    }
    expect.fail('nothing cleared it');
  });

  it('counts a gap once as new, and forgets the take-off after a fall', () => {
    const found = new Set<string>(), t = new GapTracker(GAPS, found);
    t.leave(0, -3); expect(t.land('street', 0, -10)).toMatchObject([{ first: true }]);
    t.leave(0, -3); expect(t.land('street', 0, -10)).toMatchObject([{ first: false }]);
    t.leave(0, -3); t.forget(); expect(t.land('street', 0, -10)).toEqual([]);
    expect(t.foundIn('street')).toBe(1);
    expect(t.foundIn('skate_park')).toBe(0);
  });
});
