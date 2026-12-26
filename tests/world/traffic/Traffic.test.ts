import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import { firstHit } from '@/player/physicsRays';
import { footprint } from '@/world/assets/place';
import { kindOf } from '@/world/assets/kinds';
import { buildOpenWorld } from '@/world/worldLayout';
import { BUS_STOPS, TRUCK_STOPS } from '@/world/traffic/circuit';
import { createDowntownTraffic } from '@/world/traffic/downtown';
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

describe('town traffic', () => {
  it('goes round without touching anything solid or each other', () => {
    const world = new CANNON.World(), town = buildOpenWorld(new THREE.Scene(), world), { path } = make();
    const solid = world.bodies.filter((b) => !(b.shapes[0] instanceof CANNON.Plane)).map((b) => { b.updateAABB(); const { lowerBound: l, upperBound: u } = b.aabb; return { name: `body at ${b.position.x}, ${b.position.z}`, x0: l.x, x1: u.x, z0: l.z, z1: u.z }; });
    for (const { zone, offset } of town.regions) for (const p of zone.layout?.placements ?? []) {
      if (kindOf(p.id).collider === 'none' || p.id.startsWith('urban-roads/')) continue;
      const f = footprint(p), x = f.x + offset.x, z = f.z + offset.z;
      solid.push({ name: `${p.id} at ${x}, ${z}`, x0: x - f.w / 2, x1: x + f.w / 2, z0: z - f.d / 2, z1: z + f.d / 2 });
    }
    // Only what stands anywhere near the road
    const line = Array.from({ length: Math.ceil(path.length) }, (_, s) => path.at(s));
    const near = solid.filter((s) => line.some((p) => p.x > s.x0 - 6 && p.x < s.x1 + 6 && p.z > s.z0 - 6 && p.z < s.z1 + 6));
    const { traffic } = make(), hits = new Set<string>(), laps = traffic.vehicles.map(() => 0), last = traffic.vehicles.map((v) => v.s);
    let n = 0;
    run(traffic, 300, [], () => {
      traffic.vehicles.forEach((v, i) => { if (v.s < last[i] - 50) laps[i]++; last[i] = v.s; });
      if (n++ % 6) return;
      for (const v of traffic.vehicles) for (const [x, z] of outline(v, 0.1)) {
        for (const s of near) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) hits.add(s.name);
        for (const o of traffic.vehicles) if (o !== v && inside(o, x, z)) hits.add('another vehicle');
      }
    });
    expect([...hits]).toEqual([]);
    for (const l of laps) expect(l).toBeGreaterThan(0);
  }, 30_000);

  it('pulls up at every stop', () => {
    const { traffic, path } = make();
    const stood = traffic.vehicles.map(() => new Set<number>());
    const at = [TRUCK_STOPS, BUS_STOPS].map((list) => list.map((s) => path.near(s.x, s.z, s.way)));
    run(traffic, 300, [], () => traffic.vehicles.forEach((v, i) => { if (v.speed === 0) at[i ? 1 : 0].forEach((s, k) => { if (Math.abs(s - v.s) < 0.3) stood[i].add(k); }); }));
    // The gas truck, the bus and the Coasters: the cars have nowhere to stop, and taxis stop where they like
    expect(stood.slice(0, 6).map((s) => s.size)).toEqual([TRUCK_STOPS.length, ...Array(5).fill(BUS_STOPS.length)]);
  });

  it('stops for somebody in the road, honks, and drives on when they leave', () => {
    const { traffic } = make(), rider = { x: -10, y: 0, z: -32.5 };
    let touched = false, honks = 0;
    // The last one takes over a minute to join the queue
    run(traffic, 90, [rider], () => { honks += traffic.consumeHonks().length; for (const v of traffic.vehicles) touched ||= inside(v, rider.x, rider.z); });
    expect(touched).toBe(false);
    // All but the few who were already in the second lane
    expect(traffic.vehicles.filter((v) => v.speed === 0).length).toBeGreaterThanOrEqual(6);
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
    // Until whoever came behind it is past as well
    for (let i = 0; i < 1200 && traffic.vehicles.some((v) => Math.hypot(v.x - was.x, v.z - was.z) < 9); i++) traffic.update(DT, []);
    expect(Math.hypot(bus.x - was.x, bus.z - was.z)).toBeGreaterThan(8);
    expect(across(bus.x, bus.z, bus.yaw)).not.toBeNull();
    expect(across(was.x, was.z, was.yaw)).toBeNull();
  });

  it('is driven by people: no two alike, no jolts, round whoever stands at the kerb, and a tap on the horn when there is no way', () => {
    const { traffic } = make(), far = traffic.vehicles.map(() => 0), still = traffic.vehicles.map(() => 0), went = new Set<string>();
    let was = traffic.vehicles.map((v) => v.speed), hardest = 0, kerb = 0, road = 0;
    run(traffic, 300, [], () => {
      for (const h of traffic.consumeHonks()) h.why === 'kerb' ? kerb++ : road++;
      traffic.vehicles.forEach((v, i) => {
        hardest = Math.max(hardest, (was[i] - v.speed) / DT);
        far[i] += v.speed * DT;
        still[i] = v.speed === 0 ? still[i] + DT : 0;
        // Nobody is left standing for good
        expect(still[i]).toBeLessThan(45);
        for (const o of traffic.vehicles) if (o !== v && o.speed === 0 && v.speed > 2 && Math.abs(v.z) > 25 && Math.abs(o.z) > 25 && Math.hypot(v.x - o.x, v.z - o.z) < 3.6) went.add(`${i} ${o.vehicle.mesh.name}`);
      });
      was = traffic.vehicles.map((v) => v.speed);
    });
    expect(went.size).toBeGreaterThan(1);
    expect(kerb).toBeGreaterThan(0);
    expect(road).toBe(0);
    expect(hardest).toBeLessThan(9.1);
    expect(new Set(far.map((d) => d.toFixed(2))).size).toBe(far.length);
  }, 30_000);

  it('waits at a red light, short of the crossing, and goes when it turns green', () => {
    const { traffic, path, signals } = make(), over: string[] = [];
    let waited = 0, longest = 0;
    const was = traffic.vehicles.map((v) => v.s);
    run(traffic, 240, [], () => {
      let queue = 0;
      traffic.vehicles.forEach((v, i) => {
        for (const { lines, showing } of signals) for (const { s } of lines) {
          const before = path.wrap(s - was[i] - v.front), left = path.wrap(s - v.s - v.front);
          if (showing === 'red' && before < 1 && left > path.length - 1) over.push(`${v.vehicle.mesh.name} at ${v.speed.toFixed(1)}`);
          if (showing === 'red' && v.speed === 0 && left < 25) { waited += DT; queue++; }
        }
        was[i] = v.s;
      });
      longest = Math.max(longest, queue);
    });
    expect(over).toEqual([]);
    expect(waited).toBeGreaterThan(20);
    expect(longest).toBeGreaterThan(1);
  }, 30_000);

  it.each([30, 24])('nobody drives on over a red line at %i frames a second either', (fps) => {
    const { traffic, path, signals } = make(), over: string[] = [], was = traffic.vehicles.map((v) => v.s);
    for (let n = 0; n < 300 * fps; n++) {
      traffic.update(1 / fps, []);
      traffic.vehicles.forEach((v, i) => {
        for (const { lines, showing } of signals) for (const { s } of lines) {
          // Half a metre past it: rolling on, not stopping with the nose on the paint
          const before = path.wrap(s + 0.5 - was[i] - v.front), left = path.wrap(s + 0.5 - v.s - v.front);
          if (showing === 'red' && before < 1 && left > path.length - 1) over.push(`${v.vehicle.mesh.name} at ${v.speed.toFixed(1)}`);
        }
        was[i] = v.s;
      });
    }
    expect(over).toEqual([]);
  }, 30_000);

  it('nobody waits for ever: not to be let in after passing someone, nor to let them in', () => {
    const { traffic } = make(), still = traffic.vehicles.map(() => 0);
    let longest = 0;
    run(traffic, 900, [], () => traffic.vehicles.forEach((v, i) => { still[i] = v.speed < 0.2 ? still[i] + DT : 0; longest = Math.max(longest, still[i]); }));
    expect(longest).toBeLessThan(45);
  }, 60_000);

  it('dips on the brakes and sits level again once it stands', () => {
    const { traffic } = make(), bus = traffic.vehicles[1];
    let dip = 0;
    run(traffic, 60, [], () => { dip = Math.max(dip, bus.vehicle.sprung!.rotation.x); });
    expect(dip).toBeGreaterThan(0.002);
    expect(dip).toBeLessThan(0.06);
    for (let i = 0, stood = 0; i < 6000 && stood < 3; i++) { traffic.update(DT, []); stood = bus.speed > 0 ? 0 : stood + DT; }
    expect(Math.abs(bus.vehicle.sprung!.rotation.x)).toBeLessThan(0.002);
  });
});
