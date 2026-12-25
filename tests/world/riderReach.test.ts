import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import { SkatePark } from '@/world/zones/SkatePark';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { QuarterPipe } from '@/world/objects/QuarterPipe';
import { groundHit } from '@/player/physicsRays';
import { Skater, type SkaterInput } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';
import { RIDERS, tune, tuningOf, type RiderTuning } from '@/player/riderStats';

const IDLE: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
/** Past anything a rider may have: all the lowest, and all the highest with the lightest air */
const WORST = tune({ speed: 1, pop: 1, spin: 1, balance: 1, flow: 1 });
const MOST = tune({ speed: 10, pop: 10, spin: 10, balance: 10, flow: 10 }, RIDERS.alien.trait.rule);
const everybody = [...Object.keys(RIDERS).map((id) => [id, tuningOf(id)] as const), ['the worst of everything', WORST] as const, ['the most of everything', MOST] as const];

const loaded = (load: (world: CANNON.World) => void) => { const p = new PhysicsWorld(); load(p.world); p.refresh(); return p.world; };
const park = loaded((w) => new SkatePark().load(new THREE.Scene(), w));
const street = loaded((w) => new StreetSpot().load(new THREE.Scene(), w));
const pipe = loaded((w) => { new QuarterPipe({ position: new THREE.Vector3(0, 0, -8), width: 6, height: 2.5, rotation: Math.PI / 2 }, w); });

/** Pushes at a pipe, with a pop near the lip or none, and comes back down */
function upThePipe(world: CANNON.World, rider: RiderTuning, from: { x: number; z: number; yaw: number }, pop: boolean, dt = 1 / 60) {
  const s = new Skater(world, { x: from.x, y: 0.9, z: from.z });
  s.reset({ x: from.x, y: 0, z: from.z }, from.yaw);
  s.rider = rider;
  let peak = 0, under = 0, clean: boolean | null = null;
  for (let i = 0; i < 12 / dt && clean === null; i++) {
    const y = s.feet.y;
    s.update(dt, { ...IDLE, forward: true, ollieHeld: pop && !s.isAirborne && y > 0.2 && y < 1.9 });
    peak = Math.max(peak, s.feet.y);
    const floor = groundHit(world, s.feet.x, s.feet.z, 30)?.y ?? 0;
    if (!s.isAirborne) under = Math.max(under, floor - s.feet.y);
    const l = s.consumeLanding();
    if (l && peak > 1.5) { clean = judgeLanding(l.snapshot, rider).clean; }
  }
  return { peak, under, clean, onRamp: s.onRamp };
}

describe.each(everybody)('%s', (_name, rider) => {
  // With a pop the short run-up is enough; without one the even rider needs the long one too
  it.each([[10, true], [16, true], [16, false], [20, false], [28, false]])('reaches the coping from a %i m run-up, popping: %s, and lands back on the face', (runUp, pop) => {
    // From one exact spot the last push can fall so that the rider only just crests and rolls out on the deck
    const runs = [-0.5, 0, 0.5].map((d) => upThePipe(pipe, rider, { x: 0.03, z: -6 + runUp + d, yaw: Math.PI }, pop));
    for (const r of runs) {
      expect(r.peak).toBeGreaterThan(2.49);
      expect(r.clean).toBe(true);
      expect(r.under).toBeLessThan(0.05);
    }
    const flown = runs.filter((r) => r.peak > 2.5);
    expect(flown.length).toBeGreaterThan(1);
    for (const r of flown) expect(r.onRamp).toBe(true);
  });

  // Where the last push falls decides whether a run-up only just crests, for the even rider as well: so several starts
  it('goes up the pipes of the park and downtown, into the air and back down the face', () => {
    for (const [world, start, height] of [[park, (i: number) => ({ x: -5 - i * 0.4, z: -4, yaw: Math.PI / 2 }), 2.5], [street, (i: number) => ({ x: 25, z: 9 + i * 0.4, yaw: Math.PI }), 2.3]] as const) {
      const runs = [0, 1, 2, 3, 4].map((i) => upThePipe(world, rider, start(i), false));
      for (const r of runs) expect(r.peak).toBeGreaterThan(height - 0.01);
      const flown = runs.filter((r) => r.peak > height + 0.05);
      expect(flown.length).toBeGreaterThan(1);
      for (const r of flown) expect([r.clean, r.onRamp]).toEqual([true, true]);
    }
  });

  it('does not tunnel into a pipe at 10 frames per second', () => {
    const r = upThePipe(pipe, rider, { x: 0.03, z: 20, yaw: Math.PI }, false, 0.1);
    expect(r.under).toBeLessThan(0.05);
  });
});
