import { describe, it, expect } from 'vitest';
import { StreetLoop } from '@/world/traffic/StreetLoop';

const loop = new StreetLoop({ x0: -50, x1: 40, z0: -30, z1: 30, r: 8 });

describe('StreetLoop', () => {
  it('is one smooth closed line that faces the way it goes', () => {
    for (let s = 0; s < loop.length + 5; s += 0.25) {
      const a = loop.at(s), b = loop.at(s + 0.05);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(0.05, 3);
      expect((b.x - a.x) * Math.sin(a.yaw) + (b.z - a.z) * Math.cos(a.yaw)).toBeGreaterThan(0.0499);
    }
  });

  it('runs west along the north side and east along the south', () => {
    expect(loop.at(loop.along('north', 5))).toMatchObject({ x: 5, z: -30, yaw: -Math.PI / 2 });
    const south = loop.at(loop.along('south', 5));
    expect([south.x, south.z, south.yaw]).toEqual([expect.closeTo(5), expect.closeTo(30), expect.closeTo(Math.PI / 2)]);
  });

  it('knows how far the next corner is', () => {
    expect(loop.toCorner(loop.along('north', -32))).toBeCloseTo(10);
    expect(loop.toCorner(loop.along('north', -42) + 3)).toBe(0);
  });
});
