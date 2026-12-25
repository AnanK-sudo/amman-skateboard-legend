import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ZONE_BUILDERS } from './rideZone';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import { groundHit } from '@/player/physicsRays';

/** Places where a slope a rider would roll up stops short of the flat behind it */
function lips(zone: string): string[] {
  const physics = new PhysicsWorld(), found: string[] = [];
  ZONE_BUILDERS[zone]().load(new THREE.Scene(), physics.world);
  physics.refresh();
  const height = (x: number, z: number) => groundHit(physics.world, x, z, 12)?.y ?? NaN;
  // The end of a ledge is not a deck
  const wide = (x: number, z: number, sx: number, sz: number, y: number) => [-6, 6].every((n) => Math.abs(height(x + sx * n, z + sz * n) - y) < 0.02);
  // Heights along lines a metre apart, both ways across the zone, each looked at from either end
  const END = 32, SPARE = 10, N = END * 10;
  for (const alongZ of [true, false]) for (let across = -END; across <= END; across++) {
    const at = (n: number): [number, number] => (alongZ ? [across, n / 10] : [n / 10, across]);
    const line = Array.from({ length: (N + SPARE) * 2 + 1 }, (_, k) => height(...at(k - N - SPARE)));
    for (const way of [1, -1]) for (let n = -N; n <= N; n++) {
      const [a, b, c, d, e] = [-3, -1, 1, 3, 9].map((o) => line[n + o * way + N + SPARE]);
      const slope = (b - a) / 0.2, step = c - b - 0.2 * slope;
      // Up to 1.2: higher than that is the wall behind a ramp, not its deck
      if (!(slope > 0.15 && slope < 1.2 && step > 0.11 && step < 1.2 && Math.abs(d - c) < 0.02 && Math.abs(e - c) < 0.02)) continue;
      const [x, z] = at(n), [dx, dz] = alongZ ? [0, way * 0.1] : [way * 0.1, 0];
      if (wide(x + dx * 3, z + dz * 3, dz, dx, c)) found.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${step.toFixed(2)}`);
    }
  }
  return found;
}

describe('slopes meet the decks they lead to', () => {
  it.each(Object.keys(ZONE_BUILDERS))('%s', (zone) => { expect(lips(zone)).toEqual([]); }, 30000);
});
