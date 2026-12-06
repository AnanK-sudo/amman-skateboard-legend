import { describe, it, expect } from 'vitest';
import { CATALOG } from '@/world/assets/catalog.gen';
import { overlapsKeepClear, kitsFor } from '@/world/assets/place';
import { OLD_AMMAN_LAYOUT } from '@/world/zones/layouts/oldAmman';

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
});
