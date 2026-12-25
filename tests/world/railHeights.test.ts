import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { SkatePark } from '@/world/zones/SkatePark';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { OldAmman } from '@/world/zones/OldAmman';
import { TheWadi } from '@/world/zones/TheWadi';
import { groundBelow } from '@/player/physicsRays';
import type { Rail } from '@/world/objects/Rail';

// The real Rail, noting each one a zone builds
const built = vi.hoisted(() => [] as unknown[]);
vi.mock('@/world/objects/Rail', async (original) => {
  const real = await original<typeof import('@/world/objects/Rail')>();
  return { ...real, Rail: class extends real.Rail { constructor(...a: ConstructorParameters<typeof real.Rail>) { super(...a); built.push(this); } } };
});

beforeEach(() => { built.length = 0; });

describe.each([
  ['Skate Park', () => new SkatePark(), 4],
  ['Street Spot', () => new StreetSpot(), 3],
  ['Old Amman', () => new OldAmman(), 4],
  ['The Wadi', () => new TheWadi(), 2],
] as const)('%s rails', (_name, zone, count) => {
  it('stand on the surface under them, at a height a rider can get onto', () => {
    const world = new CANNON.World();
    zone().load(new THREE.Scene(), world);
    const rails = built as Rail[];
    expect(rails).toHaveLength(count);
    for (const rail of rails) world.removeBody(rail.body);
    world.step(1 / 60);
    for (const { grindPath: { start, end }, mesh } of rails) {
      // Where the posts are: 60% of the way out from the middle
      for (const t of [0.2, 0.8]) {
        const p = start.clone().lerp(end, t);
        const surface = groundBelow(world, p.x, p.z, p.y) ?? 0;
        const where = `rail at ${mesh.position.toArray()}, post at ${t}`;
        expect(mesh.position.y, `${where} floats`).toBeLessThanOrEqual(surface + 0.02);
        expect(p.y - surface, where).toBeGreaterThan(0.3);
        expect(p.y - surface, where).toBeLessThan(1.2);
      }
    }
  });
});
