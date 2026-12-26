import { describe, it, expect } from 'vitest';
import { BASIN } from '@/world/zones/layouts/connectors';
import { rideLine } from './rideZone';

const north = Math.PI, side = BASIN.x - 8;

describe('the basin', () => {
  it('can be ridden end to end on the walk with one jump', () => {
    let out = false;
    const ok = rideLine('connectors', { x: BASIN.x, z: 149, yaw: north, pop: 28.6 }, (s) => (out = s.feet.z < BASIN.z - BASIN.d / 2 - 3), 8);
    expect(ok && out).toBe(true);
  });

  it('has a wall low enough to ollie into the water and out again', () => {
    let into = false, out = false;
    rideLine('connectors', { x: side, z: 145, yaw: north, pop: 8 }, (s) => (into = s.feet.z < BASIN.z + 10 && s.feet.y < 0.1 && !s.isAirborne), 6);
    rideLine('connectors', { x: side, z: 116, yaw: north, pop: 13 }, (s) => (out = s.feet.z < BASIN.z - BASIN.d / 2 - 2), 6);
    expect([into, out]).toEqual([true, true]);
  });
});
