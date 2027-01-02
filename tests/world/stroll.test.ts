import { describe, it, expect } from 'vitest';
import { WalkMap, Stroller, type Flat, type Ground } from '@/world/people/stroll';
import type { PeopleLayout } from '@/world/people/walk';
import { groundHit } from '@/player/physicsRays';
import { OLD_AMMAN_PEOPLE } from '@/world/zones/layouts/oldAmman.people';
import { STREET_SPOT_PEOPLE } from '@/world/zones/layouts/streetSpot.people';
import { SKATE_PARK_PEOPLE } from '@/world/zones/layouts/skatePark.people';
import { THE_WADI_PEOPLE } from '@/world/zones/layouts/theWadi.people';
import { builtZone } from './rideZone';

const DT = 1 / 60;
const area = { x0: 0, x1: 20, z0: 0, z1: 10, y: 0 };
/** A parked car's worth of wall across the middle, with a way round one end */
const walled: Ground = (x, z) => ({ y: Math.abs(x - 10) < 0.6 && z < 7 ? 1.4 : 0 });
const mapped = (ground: Ground, taken: Flat[] = []) => { const m = new WalkMap(area, ground, taken); while (!m.ready) m.look(); return m; };

describe('WalkMap', () => {
  it('looks at a few squares at a time', () => {
    let rays = 0;
    const m = new WalkMap(area, () => { rays++; return { y: 0 }; });
    m.look();
    expect(rays).toBeLessThan(61);
    expect(m.ready).toBe(false);
  });
  it('goes round what is in the way, and straight when nothing is', () => {
    const m = mapped(walled), way = m.way({ x: 3, z: 2 }, { x: 17, z: 2 })!;
    expect(Math.max(...way.map((p) => p.z))).toBeGreaterThan(7);
    for (const p of way) expect(m.free(p.x, p.z)).toBe(true);
    expect(mapped(() => ({ y: 0 })).way({ x: 3, z: 2 }, { x: 17, z: 8 })).toHaveLength(1);
  });
  it('has no way onto a road below the kerb, or to where there is no ground', () => {
    const m = mapped((x) => (x > 15 ? null : { y: x > 10 ? -0.25 : 0 }));
    expect(m.way({ x: 3, z: 2 }, { x: 12, z: 2 })).toBeNull();
    expect(m.way({ x: 3, z: 2 }, { x: 18, z: 2 })).toBeNull();
  });
});

describe('Stroller', () => {
  it('two who meet head on pass each other, and somebody standing still is walked round', () => {
    const m = mapped(() => ({ y: 0 })), a = { x: 2, z: 5 }, b = { x: 18, z: 5 }, still = { x: 6, z: 5 };
    const one = new Stroller(m, 1.3, 1), two = new Stroller(m, 1.1, 2);
    Object.assign(one, { path: [{ x: 18, z: 5 }] }); Object.assign(two, { path: [{ x: 2, z: 5 }] });
    let nearest = Infinity, passed = false;
    for (let i = 0; i < 60 * 12; i++) {
      one.update(DT, a, [b, still]); two.update(DT, b, [a, still]);
      nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(a.x - still.x, a.z - still.z), Math.hypot(b.x - still.x, b.z - still.z));
      passed ||= a.x > b.x;
    }
    expect(passed).toBe(true);
    expect(nearest).toBeGreaterThan(0.45);
  });
  it('gives up on a place it cannot reach', () => {
    const m = mapped(walled), at = { x: 3, z: 2 }, s = new Stroller(m, 1.3, 3);
    Object.assign(s, { path: [{ x: 17, z: 2 }] });
    for (let i = 0; i < 60 * 12; i++) s.update(DT, at, []);
    expect((s as unknown as { path: Flat[] }).path).not.toContainEqual({ x: 17, z: 2 });
  });
});

describe.each<[string, PeopleLayout]>([['old_amman', OLD_AMMAN_PEOPLE], ['street', STREET_SPOT_PEOPLE], ['skate_park', SKATE_PARK_PEOPLE], ['wadi', THE_WADI_PEOPLE]])('People about town: %s', (id, layout) => {
  it('everybody gets about, on the pavement, not into things or each other', () => {
    const { world } = builtZone(id), ground: Ground = (x, z, y) => groundHit(world, x, z, y);
    const maps = new Map(layout.walkers.filter((w) => w.roam).map((w) => [w.roam!, new WalkMap(w.roam!, ground, layout.idlers)]));
    for (const m of maps.values()) while (!m.ready) m.look();
    const folk = layout.walkers.filter((w) => w.roam).map((w, i) => ({ at: { x: w.route.points[0][0], z: w.route.points[0][2] }, y: w.roam!.y, s: new Stroller(maps.get(w.roam!)!, w.route.speed, i + 1), went: 0, name: w.character }));
    let close = 0, steps = 0;
    for (let i = 0; i < 60 * 90; i++) for (const p of folk) {
      const { x, z } = p.at;
      p.s.update(DT, p.at, [...folk.filter((o) => o !== p).map((o) => o.at), ...layout.idlers]);
      p.went += Math.hypot(p.at.x - x, p.at.z - z);
      steps++;
      if (folk.some((o) => o !== p && Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z) < 0.35)) close++;
      if (i % 30 === 0 && i > 300) expect(Math.abs((ground(p.at.x, p.at.z, p.y + 2)?.y ?? 9) - p.y), `${p.name} at ${p.at.x.toFixed(1)}, ${p.at.z.toFixed(1)}`).toBeLessThan(0.15);
    }
    for (const p of folk) expect(p.went, p.name).toBeGreaterThan(35);
    expect(close / steps).toBeLessThan(0.01);
  });
});
