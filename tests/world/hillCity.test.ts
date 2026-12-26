import { describe, it, expect } from 'vitest';
import { INNER, OUTER, groundAt, outAt, ridged } from '@/world/terrain';
import { layOutCity } from '@/world/hillCity';

const seeded = (s: number) => () => ((s = (s * 48271) % 2147483647) / 2147483647);

describe('hills', () => {
  it('ridges stay between 0 and 1', () => {
    for (let i = 0; i < 500; i++) { const r = ridged(i * 0.37, i * -0.21); expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(1); }
  });

  it('leave the town flat and rise past it', () => {
    expect(groundAt(100, 60)).toBe(-2);
    let near = 0, far = 0;
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, at = (k: number) => groundAt(Math.cos(a) * INNER.x * k, Math.sin(a) * INNER.z * k); near += at(1.1); far += at(2.3); }
    expect(far).toBeGreaterThan(near * 2);
  });
});

describe('the city on the hills', () => {
  const { lots, trees } = layOutCity(seeded(11));

  it('stands on the ground, outside town and inside the hills', () => {
    expect(lots.length).toBeGreaterThan(500);
    for (const l of lots) { expect(l.y).toBeCloseTo(groundAt(l.x, l.z), 5); expect(outAt(l.x, l.z)).toBeGreaterThan(0.99); expect(outAt(l.x, l.z)).toBeLessThan(OUTER); }
    for (const t of trees) expect(outAt(t.x, t.z)).toBeGreaterThan(0.95);
  });

  it('has every kind of district, and towers are the rare one', () => {
    const count = (k: string) => lots.filter((l) => l.kind === k).length;
    expect(count('old')).toBeGreaterThan(50);
    expect(count('flats')).toBeGreaterThan(50);
    expect(count('towers')).toBeGreaterThan(0);
    expect(count('towers')).toBeLessThan(lots.length / 5);
  });

  it('is laid out the same way from the same seed', () => expect(layOutCity(seeded(11)).lots.length).toBe(lots.length));
});
