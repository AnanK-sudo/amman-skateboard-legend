import { describe, it, expect } from 'vitest';
import { StreetPath } from '@/world/traffic/StreetPath';
import { CIRCUIT, EAST_CIRCLE, MOUTH } from '@/world/traffic/circuit';

const block = new StreetPath([{ x: 40, z: -30, r: 8 }, { x: -50, z: -30, r: 8 }, { x: -50, z: 30, r: 8 }, { x: 40, z: 30, r: 8 }]);

describe('StreetPath', () => {
  it.each([['a block', block], ['the town circuit', new StreetPath(CIRCUIT)]])('%s is one smooth closed line that faces the way it goes', (_, path) => {
    for (let s = 0; s < path.length + 5; s += 0.25) {
      const a = path.at(s), b = path.at(s + 0.05);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(0.05, 3);
      expect((b.x - a.x) * Math.sin(a.yaw) + (b.z - a.z) * Math.cos(a.yaw)).toBeGreaterThan(0.0499);
    }
  });

  it('finds the place on the line next to one beside it, in the lane that goes the right way', () => {
    const at = block.at(block.near(5, -33));
    expect([at.x, at.z]).toEqual([expect.closeTo(5), expect.closeTo(-30)]);
    const town = new StreetPath(CIRCUIT), east = town.at(town.near(150, 28, 'east')), west = town.at(town.near(150, 28, 'west'));
    expect(east.z).toBeCloseTo(30.3);
    expect(west.z).toBeCloseTo(25.7);
  });

  it('stays on the tarmac into the circle in the east and round it', () => {
    const town = new StreetPath(CIRCUIT), off: string[] = [], { x, z, road } = EAST_CIRCLE;
    for (let s = 0; s < town.length; s += 0.5) {
      const p = town.at(s), u = p.x - x;
      if (u < -34) continue;
      // Both sides of a wide vehicle
      for (const side of [-1.35, 1.35]) {
        const across = p.x + side * Math.cos(p.yaw) - x, along = Math.abs(p.z - side * Math.sin(p.yaw) - z);
        const i = MOUTH.findIndex(([v]) => v > across), [a, b] = [MOUTH[i - 1], MOUTH[i]];
        const half = a && b ? a[1] + ((across - a[0]) / (b[0] - a[0])) * (b[1] - a[1]) : across < MOUTH[0][0] ? 4.5 : 0;
        if (along > half && Math.hypot(across, along) > road) off.push(`${across.toFixed(1)}, ${along.toFixed(1)}`);
      }
    }
    expect(off).toEqual([]);
  });

  it('knows how far the next corner is', () => {
    expect(block.corners(block.near(-32, -30), 30)).toEqual([{ left: expect.closeTo(10), r: 8 }]);
    expect(block.corners(block.near(-42, -30) + 3, 30)[0]).toEqual({ left: 0, r: 8 });
    expect(block.corners(block.near(20, -30), 30)).toEqual([]);
  });

  it('will not bend where there is no room to', () => {
    expect(() => new StreetPath([{ x: 0, z: 0, r: 9 }, { x: 10, z: 0, r: 9 }, { x: 10, z: 30, r: 2 }])).toThrow(/run into each other/);
  });
});
