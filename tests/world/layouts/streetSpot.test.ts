import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/world/assets/catalog.gen';
import { overlapsKeepClear } from '@/world/assets/place';
import { STREET_SPOT_LAYOUT, SHOP_POOL } from '@/world/zones/layouts/streetSpot';
import { STREET_SPOT_PEOPLE } from '@/world/zones/layouts/streetSpot.people';
import { STREET_SPOT_PICKUPS } from '@/world/zones/layouts/streetSpot.pickups';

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

  it('has at most 12 people, all in the catalog', () => {
    const all = [...STREET_SPOT_PEOPLE.walkers.map((w) => w.character), ...STREET_SPOT_PEOPLE.idlers.map((i) => i.character)];
    expect(all.length).toBeLessThanOrEqual(12);
    expect(all.filter((n) => !CATALOG[`people/${n}`])).toEqual([]);
  });

  it('has 10 unique street pickups from the catalog', () => {
    expect(STREET_SPOT_PICKUPS).toHaveLength(10);
    expect(new Set(STREET_SPOT_PICKUPS.map((p) => p.key)).size).toBe(10);
    expect(STREET_SPOT_PICKUPS.every((p) => p.key.startsWith('street-') && CATALOG[p.id])).toBe(true);
  });

  it('never repeats a shopfront within 3 cells on a row', () => {
    for (const side of [-1, 1]) {
      const row = placements.filter((p) => p.y === 0.4 && SHOP_POOL.includes(p.id) && Math.sign(p.z) === side).sort((a, b) => a.x - b.x);
      row.forEach((p, i) => {
        for (const q of row.slice(i + 1, i + 4)) expect(q.id).not.toBe(p.id);
      });
    }
  });
});
