import { describe, it, expect } from 'vitest';
import { CATALOG } from '@/world/assets/catalog.gen';
import { overlapsKeepClear, kitsFor } from '@/world/assets/place';
import { THE_WADI_LAYOUT as L } from '@/world/zones/layouts/theWadi';
import { THE_WADI_PEOPLE } from '@/world/zones/layouts/theWadi.people';
import { THE_WADI_PICKUPS } from '@/world/zones/layouts/theWadi.pickups';

describe('the Wadi layout', () => {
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

  it('keeps clear ground round the spawn', () => {
    expect(L.keepClear.some((r) => Math.abs(r.x + 1) <= 0.01 && Math.abs(r.z - 25) <= 0.01 && r.w >= 8 && r.d >= 4)).toBe(true);
  });
});

describe('the Wadi people and pickups', () => {
  it('has at most 12 people that exist in the catalog', () => {
    expect(THE_WADI_PEOPLE.walkers.length + THE_WADI_PEOPLE.idlers.length).toBeLessThanOrEqual(12);
    const names = [...THE_WADI_PEOPLE.walkers, ...THE_WADI_PEOPLE.idlers].map((p) => `people/${p.character}`);
    expect(names.filter((n) => !CATALOG[n])).toEqual([]);
  });

  it('has 10 uniquely keyed pickups from the catalog', () => {
    expect(THE_WADI_PICKUPS).toHaveLength(10);
    expect(new Set(THE_WADI_PICKUPS.map((p) => p.key)).size).toBe(10);
    expect(THE_WADI_PICKUPS.every((p) => p.key.startsWith('wadi-') && CATALOG[p.id])).toBe(true);
  });
});
