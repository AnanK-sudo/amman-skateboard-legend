import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { CARTS, COFFEE_STOPS } from '@/world/coffeeStops';
import { roads, route, type Place } from '@/world/streets';
import { firstHit, groundHit } from '@/player/physicsRays';
import { builtZone } from './rideZone';

const OFFSETS: Record<string, [number, number]> = { street: [0, 0], old_amman: [-160, -26], skate_park: [150, -7.5], wadi: [121, 112], connectors: [0, 0] };
const TAU = Math.PI * 2;

/** Rough spots round a place: steps in the ground, and walls between it and the edge */
function rough(p: Place, reach: number): string[] {
  const bad: string[] = [];
  for (const [zone, [ox, oz]] of Object.entries(OFFSETS)) {
    const { world } = builtZone(zone), x = p.x - ox, z = p.z - oz, floor = groundHit(world, x, z, 3)?.y ?? 0;
    for (let a = 0; a < 12; a++) {
      const dx = Math.cos(a / 12 * TAU), dz = Math.sin(a / 12 * TAU);
      if (firstHit(world, new THREE.Vector3(x, floor + 0.5, z), new THREE.Vector3(x + dx * reach, floor + 0.5, z + dz * reach)) !== null) bad.push(`${zone}: wall at ${a}`);
      for (let r = 0.5; r <= reach; r += 0.5) if (Math.abs((groundHit(world, x + dx * r, z + dz * r, 3)?.y ?? floor) - floor) > 0.12) bad.push(`${zone}: step ${r} m off at ${a}`);
    }
  }
  return bad;
}

describe('coffee stops', () => {
  it.each(COFFEE_STOPS.map((s) => [s.name, s] as const))('%s is flat and clear', (_n, s) => expect(rough(s, 2.4)).toEqual([]));

  it.each(CARTS.map((c, i) => [i, c] as const))('cart %i has room to stand at', (_i, c) => expect(rough(c.stand, 1.2)).toEqual([]));

  it('no road on the map runs into anything that has to be ridden round', () => {
    const hits: string[] = [];
    for (const [a, b] of [...roads(), ...[...COFFEE_STOPS, ...CARTS.map((c) => c.stand)].flatMap((s) => { const { points } = route(s, { x: 0, z: 12 }); return points.length > 2 ? [[points[0], points[1]] as [Place, Place]] : []; })]) {
      const long = Math.hypot(b.x - a.x, b.z - a.z), sx = (b.z - a.z) / long * 0.9, sz = -(b.x - a.x) / long * 0.9;
      for (const [zone, [ox, oz]] of Object.entries(OFFSETS)) for (const s of [-1, 0, 1]) {
        const at = firstHit(builtZone(zone).world, new THREE.Vector3(a.x - ox + s * sx, 0.45, a.z - oz + s * sz), new THREE.Vector3(b.x - ox + s * sx, 0.45, b.z - oz + s * sz));
        if (at !== null) hits.push(`${zone} at ${(a.x + (b.x - a.x) * at / long).toFixed(1)}, ${(a.z + (b.z - a.z) * at / long).toFixed(1)} on ${a.x},${a.z} to ${b.x},${b.z}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('every one can be reached from every cart by the streets', () => {
    for (const c of CARTS) for (const s of COFFEE_STOPS) {
      const { points, length } = route(c.stand, s);
      expect(points[points.length - 1]).toEqual(s);
      expect(length).toBeLessThan(520);
    }
  });
});
