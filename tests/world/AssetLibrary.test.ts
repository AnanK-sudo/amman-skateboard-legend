import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { AssetLibrary, type KitLoader } from '@/world/assets/AssetLibrary';

function fakeKit(...names: string[]): THREE.Group {
  const root = new THREE.Group();
  for (const n of names) {
    const node = new THREE.Group();
    node.name = n;
    node.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xff0000 })));
    root.add(node);
  }
  return root;
}

function fakeLoader(kits: Record<string, () => THREE.Object3D>): KitLoader & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    load: (url: string) => {
      calls.push(url);
      const key = Object.keys(kits).find((k) => url.includes(k));
      return key ? Promise.resolve(kits[key]()) : Promise.reject(new Error('404 ' + url));
    },
  };
}

describe('AssetLibrary', () => {
  it('loads each kit once', async () => {
    const loader = fakeLoader({ 'kits/cars.glb': () => fakeKit('Car_01') });
    const lib = new AssetLibrary(loader);
    await lib.preload(['cars']);
    await lib.preload(['cars']);
    expect(loader.calls).toHaveLength(1);
  });

  it('instance returns a clone with toon materials', async () => {
    const lib = new AssetLibrary(fakeLoader({ 'kits/cars.glb': () => fakeKit('Car_01') }));
    await lib.preload(['cars']);
    const a = lib.instance('cars/Car_01')!;
    const b = lib.instance('cars/Car_01')!;
    expect(a).not.toBe(b);
    const mesh = a.children[0] as THREE.Mesh;
    expect(mesh.material).toBeInstanceOf(THREE.MeshToonMaterial);
    expect((b.children[0] as THREE.Mesh).material).toBe(mesh.material);
    expect(lib.has('cars/Car_01')).toBe(true);
  });

  it('missing kit resolves, warns once and returns null', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const lib = new AssetLibrary(fakeLoader({}));
    await expect(lib.preload(['people/Character_06'])).resolves.toBeUndefined();
    expect(lib.instance('people/Character_06')).toBeNull();
    expect(lib.peopleIds()).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('unknown id returns null', async () => {
    const lib = new AssetLibrary(fakeLoader({}));
    expect(lib.instance('nope/Nothing')).toBeNull();
  });

  it('reports progress as kits finish', async () => {
    const lib = new AssetLibrary(fakeLoader({ 'kits/cars.glb': () => fakeKit('Car_01'), 'kits/plants.glb': () => fakeKit('pot') }));
    const seen: Array<[number, number]> = [];
    await lib.preload(['cars', 'plants'], (d, t) => seen.push([d, t]));
    expect(seen).toEqual([[1, 2], [2, 2]]);
  });

  it('lists loaded people', async () => {
    const lib = new AssetLibrary(fakeLoader({ 'people/Character_06.glb': () => fakeKit('Character_06') }));
    await lib.preload(['people/Character_06']);
    expect(lib.peopleIds()).toEqual(['people/Character_06']);
  });
});

describe('AssetLibrary retry', () => {
  it('retries a kit that failed to load on the next preload', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let fail = true;
    const loader = { load: () => (fail ? Promise.reject(new Error('net')) : Promise.resolve(fakeKit('Car_01'))) };
    const lib = new AssetLibrary(loader);
    await lib.preload(['cars']);
    expect(lib.has('cars/Car_01')).toBe(false);
    fail = false;
    await lib.preload(['cars']);
    expect(lib.has('cars/Car_01')).toBe(true);
    warn.mockRestore();
  });
});
