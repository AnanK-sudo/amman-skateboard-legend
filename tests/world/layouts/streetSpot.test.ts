import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/world/assets/catalog.gen';
import { overlapsKeepClear } from '@/world/assets/place';
import { STREET_SPOT_LAYOUT } from '@/world/zones/layouts/streetSpot';

const { placements, keepClear } = STREET_SPOT_LAYOUT;

describe('street spot layout', () => {
  it('uses only catalog ids', () => {
    expect(placements.filter((p) => !CATALOG[p.id]).map((p) => p.id)).toEqual([]);
  });

  it('keeps colliders out of the skate lines and spawn area', () => {
    expect(placements.filter((p) => overlapsKeepClear(p, keepClear)).map((p) => `${p.id}@${p.x},${p.z}`)).toEqual([]);
  });

  it('has at least 200 placements across the required kits', () => {
    expect(placements.length).toBeGreaterThanOrEqual(200);
    const kits = new Set(placements.map((p) => CATALOG[p.id].kit));
    for (const k of ['facades', 'urban-roads', 'urban-street', 'cars', 'cityprops', 'industrial']) expect(kits.has(k)).toBe(true);
  });

  it('defines four cameras', () => {
    expect(STREET_SPOT_LAYOUT.cameras).toHaveLength(4);
  });
});
