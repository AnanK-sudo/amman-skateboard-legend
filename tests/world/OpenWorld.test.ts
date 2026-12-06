import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { OpenWorld } from '@/world/OpenWorld';
import type { Zone } from '@/world/ZoneBase';

function zoneWithLedge(id: string): Zone {
  return {
    config: { id, name: id, spawnPoint: new THREE.Vector3(1, 1, 2) },
    kits: [id === 'a' ? 'cars' : 'plants'],
    load(scene, world) {
      const ledge = new THREE.Object3D();
      ledge.userData.grindPath = { start: new THREE.Vector3(0, 0.5, 0), end: new THREE.Vector3(4, 0.5, 0) };
      scene.add(ledge);
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(1, 1, 1)) });
      body.position.set(5, 1, 0);
      world.addBody(body);
    },
    unload: vi.fn(),
  };
}

function setup() {
  const scene = new THREE.Scene();
  const world = new CANNON.World();
  const lib = { preload: vi.fn<(kits: string[], onProgress?: (d: number, t: number) => void) => Promise<void>>(() => Promise.resolve()) };
  const ow = new OpenWorld(scene, world, lib);
  ow.add(zoneWithLedge('a'), [100, 0, -10], { x0: 50, x1: 150, z0: -60, z1: 40 });
  ow.add(zoneWithLedge('b'), [0, 0, 0], { x0: -40, x1: 40, z0: -40, z1: 40 });
  return { scene, world, lib, ow };
}

describe('OpenWorld', () => {
  it('preloads every zone kit once, then loads all zones', async () => {
    const { lib, ow, scene } = setup();
    await ow.load();
    expect(lib.preload).toHaveBeenCalledTimes(1);
    expect(lib.preload.mock.calls[0][0]).toEqual(['cars', 'plants']);
    expect(scene.children).toHaveLength(2);
  });

  it('moves each zone and its physics bodies to the zone offset', async () => {
    const { ow, world, scene } = setup();
    const preexisting = new CANNON.Body({ mass: 1 });
    world.addBody(preexisting);
    await ow.load();
    expect(scene.children[0].position.toArray()).toEqual([100, 0, -10]);
    expect(world.bodies[1].position.x).toBeCloseTo(105);
    expect(world.bodies[1].position.z).toBeCloseTo(-10);
    expect(world.bodies[2].position.x).toBeCloseTo(5);
    expect(preexisting.position.x).toBe(0);
  });

  it('returns grind paths in world space', async () => {
    const { ow } = setup();
    await ow.load();
    const paths = ow.grindPaths();
    expect(paths).toHaveLength(2);
    expect(paths[0].start.toArray()).toEqual([100, 0.5, -10]);
    expect(paths[0].end.toArray()).toEqual([104, 0.5, -10]);
  });

  it('finds the region under a position and its world spawn', async () => {
    const { ow } = setup();
    expect(ow.regionAt(120, 0)?.zone.config.id).toBe('a');
    expect(ow.regionAt(0, 0)?.zone.config.id).toBe('b');
    expect(ow.regionAt(45, 0)).toBeNull();
    expect(ow.spawnOf(ow.regions[0]).toArray()).toEqual([101, 1, -8]);
  });
});
