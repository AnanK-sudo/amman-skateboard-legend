import { describe, it, expect } from 'vitest';
import { SPECIES, grow, growCypress, growPalm, growTuft } from '@/world/foliage/grow';
import { BASIN, GARDEN } from '@/world/zones/layouts/connectors';

const size = (g: import('three').BufferGeometry) => { g.computeBoundingBox(); const { min, max } = g.boundingBox!; return { low: min.y, high: max.y }; };

describe('grown plants', () => {
  it.each([['olive', () => grow(SPECIES.olive, 3)], ['jacaranda', () => grow(SPECIES.jacaranda, 3)], ['palm', () => growPalm(3)], ['cypress', () => growCypress(3)]] as const)('%s stands on the ground, taller than a rider', (_n, make) => {
    const { wood, leaves } = make();
    for (const g of [wood, leaves]) for (const v of g.attributes.position.array) expect(Number.isFinite(v)).toBe(true);
    expect(size(wood).low).toBeGreaterThan(-0.6);
    expect(size(wood).low).toBeLessThan(0.1);
    expect(size(leaves).high).toBeGreaterThan(2.5);
    expect(size(leaves).high).toBeLessThan(12);
  });

  it('two seeds are two trees, one seed is one', () => {
    const at = (s: number) => [...grow(SPECIES.olive, s).wood.attributes.position.array.slice(0, 600)];
    expect(at(1)).toEqual(at(1));
    expect(at(1)).not.toEqual(at(2));
  });

  it('grass is low enough to ride through', () => expect(size(growTuft(2)).high).toBeLessThan(0.6));
});

describe('the garden', () => {
  it('keeps the way onto the walk free, and stands clear of the water', () => {
    for (const p of GARDEN) {
      expect(Math.abs(p.x - BASIN.x) > 3 || Math.abs(p.z - BASIN.z) > 36).toBe(true);
      expect(Math.abs(p.x - BASIN.x) > BASIN.w / 2 || Math.abs(p.z - BASIN.z) > BASIN.d / 2).toBe(true);
    }
  });
});
