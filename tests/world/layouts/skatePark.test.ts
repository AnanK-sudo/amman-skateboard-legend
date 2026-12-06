import { describe, it, expect } from 'vitest';
import { CATALOG } from '@/world/assets/catalog.gen';
import { overlapsKeepClear, kitsFor } from '@/world/assets/place';
import { SKATE_PARK_LAYOUT as L } from '@/world/zones/layouts/skatePark';
import { SKATE_PARK_PEOPLE } from '@/world/zones/layouts/skatePark.people';
import { SKATE_PARK_PICKUPS } from '@/world/zones/layouts/skatePark.pickups';

describe('skate park layout', () => {
  it('uses only catalog ids', () => {
    const bad = L.placements.filter((p) => !CATALOG[p.id]).map((p) => p.id);
    expect(bad).toEqual([]);
  });

  it('keeps colliders off the skate lines and the spawn', () => {
    const bad = L.placements.filter((p) => overlapsKeepClear(p, L.keepClear)).map((p) => `${p.id}@${p.x},${p.z}`);
    expect(bad).toEqual([]);
  });

  it('is dense and spans several kits', () => {
    expect(L.placements.length).toBeGreaterThanOrEqual(120);
    expect(kitsFor(L.placements).length).toBeGreaterThanOrEqual(6);
  });

  it('keeps a clear square around the spawn', () => {
    expect(L.keepClear.some((r) => Math.abs(r.x) <= 0.01 && Math.abs(r.z - 8) <= 0.01 && r.w >= 8 && r.d >= 8)).toBe(true);
  });
});

describe('skate park people and pickups', () => {
  it('has at most 12 people that exist in the catalog', () => {
    expect(SKATE_PARK_PEOPLE.walkers.length + SKATE_PARK_PEOPLE.idlers.length).toBeLessThanOrEqual(12);
    const names = [...SKATE_PARK_PEOPLE.walkers, ...SKATE_PARK_PEOPLE.idlers].map((p) => `people/${p.character}`);
    expect(names.filter((n) => !CATALOG[n])).toEqual([]);
  });

  it('has 10 uniquely keyed pickups from the catalog', () => {
    expect(SKATE_PARK_PICKUPS).toHaveLength(10);
    expect(new Set(SKATE_PARK_PICKUPS.map((p) => p.key)).size).toBe(10);
    expect(SKATE_PARK_PICKUPS.every((p) => p.key.startsWith('park-') && CATALOG[p.id])).toBe(true);
  });
});
