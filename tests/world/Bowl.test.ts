import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Bowl } from '@/world/objects/Bowl';
import { QuarterPipe } from '@/world/objects/QuarterPipe';
import { GrindDetector } from '@/player/GrindDetector';
import { Skater, type SkaterInput } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';

const input: SkaterInput = { flipHeld: null, forward: true, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };

function setup(opening = 2) {
  const world = new CANNON.World();
  world.addBody(new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(60, 0.5, 60)), position: new CANNON.Vec3(0, -0.5, 0) }));
  const bowl = new Bowl({ position: new THREE.Vector3(), floorRadius: 5, height: 2.4, opening }, world);
  return { world, bowl };
}
const ray = (w: CANNON.World, a: [number, number, number], b: [number, number, number]) => {
  const r = new CANNON.RaycastResult();
  w.raycastClosest(new CANNON.Vec3(...a), new CANNON.Vec3(...b), { skipBackfaces: true }, r);
  return r;
};

describe('Bowl', () => {
  it('has a wall facing in, a deck facing up and a back facing out, all the way round but for the opening', () => {
    const { world, bowl } = setup();
    for (const deg of [70, 120, 180, 240, 290]) {
      const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
      const wall = ray(world, [0, 1.2, 0], [c * 20, 1.2, s * 20]);
      expect(wall.hasHit).toBe(true);
      expect(wall.hitNormalWorld.x * c + wall.hitNormalWorld.z * s).toBeLessThan(0);
      const mid = (bowl.copingRadius + bowl.outerRadius) / 2, deck = ray(world, [c * mid, 9, s * mid], [c * mid, -5, s * mid]);
      expect(deck.hitPointWorld.y).toBeCloseTo(2.4, 3);
      const back = ray(world, [c * 20, 1.2, s * 20], [0, 1.2, 0]);
      expect(Math.hypot(back.hitPointWorld.x, back.hitPointWorld.z)).toBeCloseTo(bowl.outerRadius, 1);
    }
    expect(ray(world, [0, 1.2, 0], [20, 1.2, 0]).hasHit).toBe(false);
  });

  it('closes its cut ends toward the opening', () => {
    const { world, bowl } = setup();
    const r = bowl.copingRadius + 0.5;
    for (const side of [1, -1]) {
      const hit = ray(world, [r, 1, 0], [Math.cos(1.3) * r, 1, Math.sin(1.3) * r * side]);
      expect(hit.hasHit).toBe(true);
    }
  });

  it.each([0, 25, -40])('throws a rider up the wall and lands them back on it, %d degrees off the middle', (deg) => {
    const { world, bowl } = setup();
    const a = Math.PI + deg * Math.PI / 180, skater = new Skater(world, { x: 12, y: 0.9, z: 0 });
    // Aim through the opening at that part of the far wall
    skater.reset({ x: 12 * Math.cos(0), y: 0, z: 0 }, Math.atan2(Math.cos(a) * 8 - 12, Math.sin(a) * 8));
    let peak = 0, air = 0, landings = 0, clean = 0;
    for (let i = 0; i < 60 * 8; i++) {
      // Crouched up the wall, popped just under the lip
      skater.update(1 / 60, { ...input, ollieHeld: !skater.isAirborne && skater.feet.y < 1.5 });
      peak = Math.max(peak, skater.feet.y);
      if (skater.isAirborne) air++;
      const l = skater.consumeLanding();
      if (!l) continue;
      landings++;
      if (judgeLanding(l.snapshot).clean) clean++;
      skater.landClean(l.halfTurns + l.moveTurns);
      if (landings === 1) expect(Math.hypot(skater.feet.x, skater.feet.z)).toBeLessThan(bowl.copingRadius + 0.1);
    }
    expect(peak).toBeGreaterThan(2.6);
    expect(landings).toBeGreaterThan(0);
    expect(clean).toBe(landings);
  });
});

describe('coping', () => {
  const lines = (o: THREE.Object3D) => { const out: { start: THREE.Vector3; end: THREE.Vector3 }[] = []; o.traverse((c) => { if (c.userData.grindPath) out.push(c.userData.grindPath); }); return out; };

  it('is ground round the bowl in one go, the rider turning with it', () => {
    const { world, bowl } = setup();
    const grinds = new GrindDetector(), skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    for (const grindPath of lines(bowl.mesh)) grinds.register({ grindPath });
    const first = grinds.update(new THREE.Vector3(-bowl.copingRadius, 2.4, 0), true, 1 / 60, { yaw: 0, speed: 6, ready: true })!;
    skater.startGrind('fifty_fifty', first);
    let turned = 0, yaw = first.yaw, steps = 0;
    for (; steps < 600; steps++) {
      const g = grinds.update(skater.feet, true, 1 / 60, { yaw: skater.yaw, speed: 6, ready: true });
      if (!g) break;
      skater.rideRail(g.position, g.yaw);
      expect(Math.hypot(skater.feet.x, skater.feet.z)).toBeCloseTo(bowl.copingRadius, 0);
      turned += Math.abs(Math.atan2(Math.sin(g.yaw - yaw), Math.cos(g.yaw - yaw)));
      yaw = g.yaw;
    }
    // From the back to one side of the opening: a half turn less half the opening
    expect(turned).toBeGreaterThan(Math.PI - 1 - 0.3);
    expect(steps).toBeLessThan(600);
  });

  it('runs along the top edge of a quarter pipe, whichever way it faces', () => {
    for (const rotation of [0, Math.PI / 2, Math.PI, -0.7]) {
      const world = new CANNON.World(), qp = new QuarterPipe({ position: new THREE.Vector3(4, 0, 9), width: 8, height: 2.5, rotation }, world);
      const { start, end } = qp.grindPath, mid = start.clone().lerp(end, 0.5);
      expect(start.distanceTo(end)).toBeCloseTo(8);
      expect(ray(world, [mid.x + Math.cos(rotation) * 0.1, 9, mid.z - Math.sin(rotation) * 0.1], [mid.x + Math.cos(rotation) * 0.1, -1, mid.z - Math.sin(rotation) * 0.1]).hitPointWorld.y).toBeCloseTo(2.5, 2);
      const before = ray(world, [mid.x - Math.cos(rotation) * 0.3, 9, mid.z + Math.sin(rotation) * 0.3], [mid.x - Math.cos(rotation) * 0.3, -1, mid.z + Math.sin(rotation) * 0.3]).hitPointWorld.y;
      expect(before).toBeLessThan(2.3);
    }
  });
});
