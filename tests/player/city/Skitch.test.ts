import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Skitch, type TowKeys, type TowStep } from '@/player/city/Skitch';
import type { Traffic, VehicleState } from '@/world/traffic/Traffic';
import { toLocal } from '@/world/traffic/Traffic';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { STREET_SPOT_LAYOUT } from '@/world/zones/layouts/streetSpot';
import { footprint } from '@/world/assets/place';
import { kindOf } from '@/world/assets/kinds';
import { DT, at, makeTraffic, roomTo, untilFast } from './street';

const none: TowKeys = { hold: false, pop: false, left: false, right: false }, hold = { ...none, hold: true };
/** Somebody who keeps the needle in the middle */
const steady = (s: Skitch): TowKeys => ({ ...hold, left: (s.needle ?? 0) > 0.05, right: (s.needle ?? 0) < -0.05 });

class Rider {
  x = 0; z = 0; yaw = 0; speed = 0; ready = true; feetY = 0;
  readonly skitch = new Skitch(() => 0.5);
  constructor(readonly traffic: Traffic) {}
  put(v: VehicleState, across: number, along: number, speed = v.speed): this { Object.assign(this, at(v, across, along), { yaw: v.yaw, speed }); return this; }
  step(keys: TowKeys): TowStep {
    const s = this.skitch.update(DT, this, keys, this.traffic);
    if (s.state === 'towed') Object.assign(this, s.at);
    this.traffic.update(DT, [{ x: this.x, y: 0, z: this.z }]);
    return s;
  }
}

describe('grabbing a bumper', () => {
  const tries = (across: number, along: (v: VehicleState) => number, over: Partial<Rider> = {}, keys = hold) => {
    const traffic = makeTraffic(), bus = untilFast(traffic), r = new Rider(traffic).put(bus, across, along(bus));
    Object.assign(r, over);
    return r.step(keys).state;
  };

  it('works from behind and from beside the back, with F held', () => {
    expect(tries(0, (v) => v.back - 1)).toBe('towed');
    expect(tries(1.9, (v) => v.back + 0.5)).toBe('towed');
    expect(tries(0, (v) => v.back - 1, {}, none)).toBe('free');
  });

  it('does not reach from far off, from the front, against the traffic or off the ground', () => {
    expect(tries(0, (v) => v.back - 4)).toBe('free');
    expect(tries(1.9, (v) => v.front - 1)).toBe('free');
    expect(tries(0, (v) => v.back - 1, { yaw: Math.PI / 2 + untilFast(makeTraffic()).yaw + Math.PI / 2 })).toBe('free');
    expect(tries(0, (v) => v.back - 1, { ready: false })).toBe('free');
    expect(tries(0, (v) => v.back - 1, { feetY: 3 })).toBe('free');
  });

  it('says so before it is close enough', () => {
    const traffic = makeTraffic(), bus = untilFast(traffic), r = new Rider(traffic).put(bus, 0, bus.back - 5);
    r.step(none);
    expect(r.skitch.inReach).toBe(true);
    r.put(bus, 0, bus.back - 12).step(none);
    expect(r.skitch.inReach).toBe(false);
  });
});

describe('being towed', () => {
  it('goes round the whole block behind every vehicle, corners, stops and queues, touching nothing', () => {
    const world = new CANNON.World();
    new StreetSpot().load(new THREE.Scene(), world);
    const solid = world.bodies.filter((b) => !(b.shapes[0] instanceof CANNON.Plane)).map((b) => { b.updateAABB(); const { lowerBound: l, upperBound: u } = b.aabb; return [l.x, u.x, l.z, u.z]; });
    for (const p of STREET_SPOT_LAYOUT.placements) {
      if (kindOf(p.id).collider === 'none' || p.id.startsWith('urban-roads/')) continue;
      const f = footprint(p);
      solid.push([f.x - f.w / 2, f.x + f.w / 2, f.z - f.d / 2, f.z + f.d / 2]);
    }
    for (let i = 0; i < 5; i++) {
      const traffic = makeTraffic(), v = untilFast(traffic, i, 5), r = new Rider(traffic).put(v, 0, v.back - 1);
      let nearest = Infinity, jump = 0, honks = 0, others = Infinity, first = 0, again = 0, corners = 0, far = 0;
      const hits = new Set<string>();
      let distance = 0;
      for (let n = 0; n < 120 / DT; n++) {
        const was = { x: r.x, z: r.z }, s = r.step(steady(r.skitch));
        if (s.state !== 'towed') throw new Error(`${s.state} after ${n * DT} s`);
        first += +(s.started === 'first'); again += +(s.started === 'again'); corners += +s.corner;
        distance += v.speed * DT;
        honks += traffic.consumeHonks().filter((h) => h.why === 'road').length;
        if (n > 30) {
          nearest = Math.min(nearest, roomTo(v, r));
          far = Math.max(far, roomTo(v, r));
          jump = Math.max(jump, Math.hypot(r.x - was.x, r.z - was.z));
        }
        for (const o of traffic.vehicles) if (o !== v) others = Math.min(others, roomTo(o, r));
        for (const [x0, x1, z0, z1] of solid) if (r.x > x0 - 0.2 && r.x < x1 + 0.2 && r.z > z0 - 0.2 && r.z < z1 + 0.2) hits.add(`${x0} ${z0}`);
      }
      expect(distance).toBeGreaterThan(280);
      expect(nearest).toBeGreaterThan(0.4);
      expect(far).toBeLessThan(1.2);
      // No faster than the tail of a long bus swings
      expect(jump).toBeLessThan(0.2);
      expect(others).toBeGreaterThan(0.5);
      expect(honks).toBe(0);
      expect([...hits]).toEqual([]);
      expect(first).toBe(1);
      expect(again).toBeGreaterThan(0);
      expect(corners).toBeGreaterThanOrEqual(3);
    }
  }, 30000);

  it('is where the vehicle will be when it is drawn', () => {
    const traffic = makeTraffic(), bus = untilFast(traffic), r = new Rider(traffic).put(bus, 0, bus.back - 0.62);
    for (let i = 0; i < 60; i++) {
      r.step(steady(r.skitch));
      expect(toLocal(bus, r).along - bus.back).toBeCloseTo(-0.62, 2);
    }
  });

  it('does not slow the vehicle, which would honk at somebody it cannot shake off', () => {
    const towed = makeTraffic(), free = makeTraffic(), bus = untilFast(towed);
    untilFast(free);
    const r = new Rider(towed).put(bus, 0, bus.back - 1);
    for (let i = 0; i < 300; i++) { r.step(steady(r.skitch)); free.update(DT, []); }
    expect(bus.s).toBe(free.vehicles[1].s);
    const p = { x: r.x + Math.sin(bus.yaw) * 0.5, z: r.z + Math.cos(bus.yaw) * 0.5 };
    expect(towed.push(p, 0, 0.32)).toBeNull();
    towed.hold(null);
    expect(towed.push(p, 0, 0.32)).not.toBeNull();
  });

  it('comes round the corner of the vehicle from beside it, not through it', () => {
    const traffic = makeTraffic(), bus = untilFast(traffic), r = new Rider(traffic).put(bus, bus.half + 0.9, bus.back + 1);
    for (let i = 0; i < 90; i++) { r.step(steady(r.skitch)); expect(roomTo(bus, r)).toBeGreaterThan(0.35); }
    expect(Math.abs(toLocal(bus, r).across)).toBeLessThan(0.5);
  });

  it('earns by the metre: nothing while the vehicle stands', () => {
    const traffic = makeTraffic(), bus = untilFast(traffic), r = new Rider(traffic).put(bus, 0, bus.back - 1);
    let still = 0, moving = 0, stood = 0;
    for (let i = 0; i < 60 / DT; i++) {
      const s = r.step(steady(r.skitch));
      if (s.state !== 'towed') throw new Error(s.state);
      if (bus.speed === 0) { still += s.earned; stood++; expect(r.skitch.linking).toBe(false); } else moving += s.earned;
    }
    expect(stood).toBeGreaterThan(60);
    expect(still).toBeLessThan(1);
    expect(moving).toBeGreaterThan(1000);
  });

  it('is lost without balancing', () => {
    const traffic = makeTraffic(), bus = untilFast(traffic), r = new Rider(traffic).put(bus, 0, bus.back - 1);
    let end: string = 'towed', n = 0;
    for (; n < 60 / DT && end === 'towed'; n++) end = r.step({ ...hold, right: n > 60 }).state;
    expect(end).toBe('lost');
    expect(r.skitch.active).toBe(false);
  });
});

describe('letting go', () => {
  const grabbed = (seconds: number) => {
    const traffic = makeTraffic(), bus = untilFast(traffic), r = new Rider(traffic).put(bus, 0, bus.back - 1);
    for (let i = 0; i < seconds / DT; i++) r.step(steady(r.skitch));
    return { traffic, bus, r };
  };

  it('of F just rolls on, and F held on does not grab again by itself', () => {
    const { r } = grabbed(0.5);
    expect(r.step(none)).toEqual({ state: 'released', boost: 0 });
    r.step(hold);
    expect(r.skitch.active).toBe(true);
    r.skitch.letGo(r.traffic);
    expect(r.step(hold).state).toBe('free');
  });

  it('with Space swings clear of the vehicle first, then slings harder the longer it was held', () => {
    const sling = (seconds: number, side: Partial<TowKeys>) => {
      const { bus, r } = grabbed(seconds);
      for (let i = 0; i < 40; i++) expect(r.step({ ...hold, ...side, pop: true }).state).toBe('towed');
      const across = toLocal(bus, r).across, s = r.step({ ...hold, ...side });
      if (s.state !== 'released') throw new Error(s.state);
      expect(Math.abs(across)).toBeGreaterThan(bus.half + 0.4);
      return { across, boost: s.boost };
    };
    expect(sling(0.2, { left: true }).across).toBeGreaterThan(0);
    expect(sling(0.2, { right: true }).across).toBeLessThan(0);
    expect(sling(3, {}).boost).toBeGreaterThan(sling(0.2, {}).boost);
  });

  it('swings to the other side when something stands there', () => {
    const { bus, r, traffic } = grabbed(1);
    const blocked = (from: { x: number; z: number }, to: { x: number; z: number }) => toLocal(bus, to).across < toLocal(bus, from).across;
    for (let i = 0; i < 40; i++) {
      const s = r.skitch.update(DT, r, { ...hold, pop: true }, traffic, blocked);
      if (s.state === 'towed') Object.assign(r, s.at);
      traffic.update(DT, []);
    }
    expect(toLocal(bus, r).across).toBeLessThan(0);
  });
});
