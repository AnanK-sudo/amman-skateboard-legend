import { describe, it, expect } from 'vitest';
import { SPOTS, spotAt } from '@/world/spots';
import { SKINS } from '@/player/skins';
import { groundHit } from '@/player/physicsRays';
import { builtZone, ZONE_BUILDERS } from './rideZone';

describe('spots', () => {
  it('are four to six a zone, with a house rider we know', () => {
    for (const zone of Object.keys(ZONE_BUILDERS)) {
      const here = SPOTS.filter((s) => s.zone === zone);
      expect(here.length).toBeGreaterThanOrEqual(4);
      expect(here.length).toBeLessThanOrEqual(6);
      expect(new Set(here.map((s) => s.score)).size).toBe(here.length);
    }
    for (const s of SPOTS) expect(SKINS.map((k) => k.id)).toContain(s.holder);
    expect(new Set(SPOTS.map((s) => s.id)).size).toBe(SPOTS.length);
  });

  it('never overlap, so a trick belongs to one of them', () => {
    for (const a of SPOTS) for (const b of SPOTS) {
      if (a === b || a.zone !== b.zone) continue;
      expect(a.area[0] < b.area[1] && b.area[0] < a.area[1] && a.area[2] < b.area[3] && b.area[2] < a.area[3], `${a.name} and ${b.name}`).toBe(false);
    }
  });

  it.each(SPOTS.map((s) => [s.name, s] as const))('%s has something to skate in it', (_n, s) => {
    const { world, lines } = builtZone(s.zone), [x0, x1, z0, z1] = s.area;
    const inside = (p: { x: number; z: number }) => spotAt(s.zone, p.x, p.z) === s;
    let low = Infinity, high = -Infinity;
    for (let x = x0; x <= x1; x += 0.25) for (let z = z0; z <= z1; z += 0.25) {
      const y = groundHit(world, x, z, 10)?.y ?? 0;
      low = Math.min(low, y); high = Math.max(high, y);
    }
    // A line to grind that lies wholly in it, or a real rise in the ground
    expect(lines.some((l) => inside(l.start) && inside(l.end)) || high - low > 0.5).toBe(true);
  });
});
