import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { ZoneManager } from '@/world/ZoneManager';
import { Zone } from '@/world/ZoneBase';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

function makeMockZone(id: string, kits: string[] = []): Zone {
  return {
    config: { id, name: id, spawnPoint: new THREE.Vector3() },
    kits,
    load: vi.fn(),
    unload: vi.fn(),
  };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}

describe('ZoneManager', () => {
  let scene: THREE.Scene;
  let world: CANNON.World;
  type Preload = (kits: string[], onProgress?: (done: number, total: number) => void) => Promise<void>;
  let lib: { preload: Mock<Preload> };
  let manager: ZoneManager;

  beforeEach(() => {
    scene = new THREE.Scene();
    world = new CANNON.World();
    lib = { preload: vi.fn<Preload>(() => Promise.resolve()) };
    manager = new ZoneManager(scene, world, lib);
  });

  it('registers zones', () => {
    const zone = makeMockZone('park');
    manager.register(zone);
    expect(manager.getZone('park')).toBe(zone);
  });

  it('loads a zone and calls load()', async () => {
    const zone = makeMockZone('park');
    manager.register(zone);
    await manager.switchTo('park');
    expect(zone.load).toHaveBeenCalledWith(scene, world);
    expect(manager.activeZoneId).toBe('park');
  });

  it('unloads previous zone when switching', async () => {
    const park = makeMockZone('park');
    const street = makeMockZone('street');
    manager.register(park);
    manager.register(street);
    await manager.switchTo('park');
    await manager.switchTo('street');
    expect(park.unload).toHaveBeenCalledWith(scene, world);
    expect(street.load).toHaveBeenCalledWith(scene, world);
  });

  it('returns null for unknown zone', () => {
    expect(manager.getZone('unknown')).toBeNull();
  });

  it('rejects for an unregistered zone and keeps working', async () => {
    const park = makeMockZone('park');
    manager.register(park);
    await expect(manager.switchTo('nope')).rejects.toThrow('not registered');
    await manager.switchTo('park');
    expect(manager.activeZoneId).toBe('park');
  });

  it('awaits preload before load and passes the zone kits', async () => {
    const gate = deferred();
    lib.preload.mockImplementation(() => gate.promise);
    const zone = makeMockZone('park', ['cars', 'plants']);
    manager.register(zone);
    const done = manager.switchTo('park');
    await Promise.resolve();
    expect(lib.preload).toHaveBeenCalledWith(['cars', 'plants'], undefined);
    expect(zone.load).not.toHaveBeenCalled();
    gate.resolve();
    await done;
    expect(zone.load).toHaveBeenCalledTimes(1);
  });

  it('runs concurrent switches in order without leftovers', async () => {
    const gate = deferred();
    lib.preload.mockImplementationOnce(() => gate.promise);
    const a = makeMockZone('a');
    const b = makeMockZone('b');
    manager.register(a);
    manager.register(b);
    const first = manager.switchTo('a');
    const second = manager.switchTo('b');
    gate.resolve();
    await Promise.all([first, second]);
    expect(a.load).toHaveBeenCalledTimes(1);
    expect(a.unload).toHaveBeenCalledTimes(1);
    expect(b.load).toHaveBeenCalledTimes(1);
    expect(manager.activeZoneId).toBe('b');
  });
});
