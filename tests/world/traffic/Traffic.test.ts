import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import { firstHit } from '@/player/physicsRays';
import { footprint } from '@/world/assets/place';
import { kindOf } from '@/world/assets/kinds';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { STREET_SPOT_LAYOUT, STREET_SPOT_TRAFFIC } from '@/world/zones/layouts/streetSpot';
import { createDowntownTraffic } from '@/world/traffic/downtown';
import { StreetLoop } from '@/world/traffic/StreetLoop';
import type { Point, Traffic } from '@/world/traffic/Traffic';

const DT = 1 / 60;
const make = (world = new CANNON.World()) => createDowntownTraffic(world);
const run = (t: Traffic, seconds: number, people: Point[] = [], each?: () => void) => { for (let i = 0; i < seconds / DT; i++) { t.update(DT, people); each?.(); } };
type Car = Traffic['vehicles'][number];
/** Points round the edge of a vehicle, grown a little */
const outline = (c: Car, grow = 0): [number, number][] => {
  const pts: [number, number][] = [], w = c.half + grow;
  for (let z = c.back - grow; z <= c.front + grow; z += 0.4) pts.push([-w, z], [w, z]);
  for (let x = -w; x <= w; x += 0.4) pts.push([x, c.back - grow], [x, c.front + grow]);
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
  return pts.map(([x, z]) => [c.x + x * cos + z * sin, c.z - x * sin + z * cos]);
};
const inside = (c: Car, x: number, z: number) => {
  const dx = x - c.x, dz = z - c.z, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
  const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
  return Math.abs(across) < c.half && along > c.back && along < c.front;
};

describe('downtown traffic', () => {
  it('goes round without touching anything solid or each other', () => {
    const world = new CANNON.World();
    new StreetSpot().load(new THREE.Scene(), world);
    const solid = world.bodies.filter((b) => !(b.shapes[0] instanceof CANNON.Plane)).map((b) => { b.updateAABB(); const { lowerBound: l, upperBound: u } = b.aabb; return { name: 'zone body', x0: l.x, x1: u.x, z0: l.z, z1: u.z }; });
    for (const p of STREET_SPOT_LAYOUT.placements) {
      if (kindOf(p.id).collider === 'none' || p.id.startsWith('urban-roads/')) continue;
      const f = footprint(p);
      solid.push({ name: `${p.id} at ${p.x}, ${p.z}`, x0: f.x - f.w / 2, x1: f.x + f.w / 2, z0: f.z - f.d / 2, z1: f.z + f.d / 2 });
    }
    const { traffic } = make(), hits = new Set<string>(), laps = traffic.vehicles.map(() => 0), last = traffic.vehicles.map((v) => v.s);
    let n = 0;
    run(traffic, 300, [], () => {
      traffic.vehicles.forEach((v, i) => { if (v.s < last[i] - 50) laps[i]++; last[i] = v.s; });
      if (n++ % 6) return;
      for (const v of traffic.vehicles) for (const [x, z] of outline(v, 0.1)) {
        for (const s of solid) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) hits.add(s.name);
        for (const o of traffic.vehicles) if (o !== v && inside(o, x, z)) hits.add('another vehicle');
      }
    });
    expect([...hits]).toEqual([]);
    for (const l of laps) expect(l).toBeGreaterThan(2);
  }, 30_000);

  it('pulls up at every stop', () => {
    const { traffic } = make(), { loop: shape, busStops, truckStops } = STREET_SPOT_TRAFFIC, loop = new StreetLoop(shape);
    const stood = traffic.vehicles.map(() => new Set<number>());
    run(traffic, 150, [], () => traffic.vehicles.forEach((v, i) => { if (v.speed === 0) (i ? busStops : truckStops).forEach((s, k) => { if (Math.abs(loop.along(s.side, s.x) - v.s) < 0.3) stood[i].add(k); }); }));
    for (const s of stood) expect(s.size).toBe(2);
  });

  it('stops for somebody in the road, honks, and drives on when they leave', () => {
    const { traffic } = make(), rider = { x: -10, y: 0, z: -32.5 };
    let touched = false, honks = 0;
    // The last one takes over a minute to join the queue
    run(traffic, 90, [rider], () => { honks += traffic.consumeHonks().length; for (const v of traffic.vehicles) touched ||= inside(v, rider.x, rider.z); });
    expect(touched).toBe(false);
    expect(traffic.vehicles.every((v) => v.speed === 0)).toBe(true);
    expect(honks).toBeGreaterThan(0);
    expect(honks).toBeLessThanOrEqual(3 * traffic.vehicles.length);
    run(traffic, 25);
    expect(traffic.vehicles.some((v) => v.speed > 3)).toBe(true);
  });

  it('cannot stop on the spot for somebody who steps out under its nose', () => {
    const { traffic } = make(), bus = traffic.vehicles[1];
    for (let i = 0; i < 6000 && bus.speed < 6; i++) traffic.update(DT, []);
    const speed = bus.speed, rider = { x: bus.x + Math.sin(bus.yaw) * (bus.front + 0.5), y: 0, z: bus.z + Math.cos(bus.yaw) * (bus.front + 0.5) };
    expect(speed).toBeGreaterThan(5.9);
    traffic.update(DT, [rider]);
    expect(bus.speed).toBeGreaterThan(speed - 0.2);
    let knock = null;
    run(traffic, 1, [rider], () => { knock ??= traffic.push(rider, 0, 0.3); });
    expect(knock).toMatchObject({ nose: true });
    expect(bus.speed).toBe(0);
  });

  it('pays no attention to somebody on the pavement', () => {
    const { traffic } = make(), free = make().traffic;
    run(traffic, 40, [{ x: -10, y: 0, z: -35.5 }]);
    run(free, 40);
    expect(traffic.vehicles.map((v) => v.s)).toEqual(free.vehicles.map((v) => v.s));
  });

  it('pushes a rider out of a vehicle, and knows the nose from the side', () => {
    const { traffic } = make(), bus = traffic.vehicles[1], sin = Math.sin(bus.yaw), cos = Math.cos(bus.yaw);
    const put = (across: number, along: number) => ({ x: bus.x + across * cos + along * sin, z: bus.z - across * sin + along * cos });
    const side = put(1, 0), nose = put(0, bus.front - 0.1), roof = put(0, 0), clear = put(3, 0);
    expect(traffic.push(side, 0, 0.3)?.nose).toBe(false);
    expect(traffic.push(nose, 0, 0.3)?.nose).toBe(true);
    for (const p of [side, nose]) expect(inside(bus, p.x, p.z)).toBe(false);
    expect(traffic.push(roof, 3, 0.3)).toBeNull();
    expect(traffic.push(clear, 0, 0.3)).toBeNull();
  });

  it('is solid where it is now, not where it was', () => {
    const physics = new PhysicsWorld(), { traffic } = make(physics.world), bus = traffic.vehicles[1];
    const across = (x: number, z: number, yaw: number) => firstHit(physics.world, { x: x + 4 * Math.cos(yaw), y: 0.9, z: z - 4 * Math.sin(yaw) }, { x: x - 4 * Math.cos(yaw), y: 0.9, z: z + 4 * Math.sin(yaw) });
    const was = { x: bus.x, z: bus.z, yaw: bus.yaw };
    expect(across(was.x, was.z, was.yaw)).not.toBeNull();
    run(traffic, 4);
    expect(Math.hypot(bus.x - was.x, bus.z - was.z)).toBeGreaterThan(8);
    expect(across(bus.x, bus.z, bus.yaw)).not.toBeNull();
    expect(across(was.x, was.z, was.yaw)).toBeNull();
  });
});
