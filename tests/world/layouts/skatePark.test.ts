import { describe, it, expect } from 'vitest';
import { CATALOG } from '@/world/assets/catalog.gen';
import { overlapsKeepClear, kitsFor } from '@/world/assets/place';
import { SKATE_PARK_LAYOUT as L } from '@/world/zones/layouts/skatePark';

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
