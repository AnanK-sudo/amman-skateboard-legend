import { describe, it, expect } from 'vitest';
import { CATALOG } from '@/world/assets/catalog.gen';
import { overlapsKeepClear, kitsFor } from '@/world/assets/place';
import { OLD_AMMAN_LAYOUT } from '@/world/zones/layouts/oldAmman';
import { OLD_AMMAN_PEOPLE } from '@/world/zones/layouts/oldAmman.people';
import { OLD_AMMAN_PICKUPS } from '@/world/zones/layouts/oldAmman.pickups';

const { placements, keepClear } = OLD_AMMAN_LAYOUT;

describe('old amman layout is valid', () => {
  it('uses only catalog ids', () => {
    const missing = placements.filter((p) => !CATALOG[p.id]).map((p) => p.id);
    expect(missing).toEqual([]);
  });

  it('keeps colliders off the skate lines and spawn', () => {
    const bad = placements.filter((p) => overlapsKeepClear(p, keepClear));
    expect(bad).toEqual([]);
  });

  it('has enough placements and rooftop props', () => {
    expect(placements.length).toBeGreaterThanOrEqual(160);
    expect(placements.filter((p) => (p.y ?? 0) > 5).length).toBeGreaterThanOrEqual(10);
  });

  it('uses the required kits', () => {
    const kits = kitsFor(placements);
    for (const k of ['urban-walls', 'plants', 'cityprops', 'trees']) expect(kits).toContain(k);
  });

  it('has at most 12 people, all in the catalog', () => {
    const all = [...OLD_AMMAN_PEOPLE.walkers.map((w) => w.character), ...OLD_AMMAN_PEOPLE.idlers.map((i) => i.character)];
    expect(all.length).toBeLessThanOrEqual(12);
    expect(all.filter((c) => !CATALOG[`people/${c}`])).toEqual([]);
  });

  it('has 10 unique amman pickups from the catalog', () => {
    expect(OLD_AMMAN_PICKUPS).toHaveLength(10);
    expect(new Set(OLD_AMMAN_PICKUPS.map((p) => p.key)).size).toBe(10);
    expect(OLD_AMMAN_PICKUPS.every((p) => p.key.startsWith('amman-') && CATALOG[p.id])).toBe(true);
  });
});
