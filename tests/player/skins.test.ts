import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { SKINS, SKIN_CHARACTERS, availableSkins, skinById, SkinLoader, SkinSwitcher, type LoadedSkin } from '@/player/skins';
import { CATALOG } from '@/world/assets/catalog.gen';

function fakeLib(missing = new Set<string>()) {
  return {
    preload: vi.fn<(kits: string[]) => Promise<void>>(() => Promise.resolve()),
    has: (id: string) => !missing.has(id),
    instance: vi.fn<(id: string) => THREE.Object3D | null>((id) => (missing.has(id) ? null : Object.assign(new THREE.Group(), { name: id }))),
  };
}

describe('skins', () => {
  it('lists 14 unique riders, Teta first and the original skater last', () => {
    expect(SKINS).toHaveLength(14);
    expect(new Set(SKINS.map((s) => s.id)).size).toBe(14);
    expect(SKINS[0]).toMatchObject({ id: 'teta', character: 'Character_51_Female' });
    expect(SKINS[SKINS.length - 1]).toMatchObject({ id: 'original', character: null });
  });

  it('points every skin at a converted character', () => {
    for (const id of SKIN_CHARACTERS) expect(CATALOG[id], id).toBeDefined();
    expect(SKIN_CHARACTERS.size).toBe(13);
  });

  it('offers only the original skater without the people kit', () => {
    expect(availableSkins(false).map((s) => s.id)).toEqual(['original']);
    expect(availableSkins(true)).toBe(SKINS);
  });

  it('falls back to the first available skin for an unknown or unavailable id', () => {
    expect(skinById('teta', availableSkins(false)).id).toBe('original');
    expect(skinById('gone', SKINS).id).toBe('teta');
    expect(skinById('alien', SKINS).character).toBe('Character_Monster');
  });
});

describe('SkinLoader', () => {
  it('loads a person once and reuses it', async () => {
    const lib = fakeLib();
    const loader = new SkinLoader(lib, () => Promise.resolve(new THREE.Group()));
    const a = await loader.load(skinById('alien', SKINS));
    const b = await loader.load(skinById('alien', SKINS));
    expect(a.root).toBe(b.root);
    expect(a.tintable).toBe(false);
    expect(lib.preload).toHaveBeenCalledTimes(1);
    expect(lib.preload.mock.calls[0][0]).toEqual(['people/Character_Monster']);
  });

  it('falls back to the original skater when a character fails to load', async () => {
    const original = Object.assign(new THREE.Group(), { name: 'skater' });
    const loader = new SkinLoader(fakeLib(new Set(['people/Character_51_Female'])), () => Promise.resolve(original));
    const skin = await loader.load(SKINS[0]);
    expect(skin.root.name).toBe('skater');
    expect(skin.tintable).toBe(true);
    expect((await loader.load(SKINS[SKINS.length - 1])).root).toBe(skin.root);
  });

  it('makes a separate copy for portraits', async () => {
    const lib = fakeLib();
    const loader = new SkinLoader(lib, () => Promise.resolve(new THREE.Group()));
    const inGame = await loader.load(SKINS[0]);
    const copy = await loader.fresh(SKINS[0]);
    expect(copy).not.toBe(inGame.root);
    const original = SKINS[SKINS.length - 1];
    expect(await loader.fresh(original)).not.toBe((await loader.load(original)).root);
  });
});

describe('SkinLoader sizing', () => {
  it('scales a rider with a target head height, in game and in portraits', async () => {
    const giant = () => {
      const root = new THREE.Group();
      const head = new THREE.Bone();
      head.name = 'mixamorigHead';
      head.position.y = 533;
      root.add(head);
      return root;
    };
    const lib = { preload: () => Promise.resolve(), instance: () => giant(), has: () => true };
    const loader = new SkinLoader(lib, () => Promise.resolve(new THREE.Group()));
    const alien = skinById('alien', SKINS);
    expect(alien.head).toBeGreaterThan(1.4);
    for (const root of [(await loader.load(alien)).root, await loader.fresh(alien)]) {
      root.updateMatrixWorld(true);
      expect(root.getObjectByName('mixamorigHead')!.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(alien.head!, 5);
    }
    const teta = (await loader.load(SKINS[0])).root;
    expect(teta.scale.x).toBe(1);
  });
});

describe('SkinSwitcher', () => {
  it('applies only the latest pick when loads finish out of order', async () => {
    const roots = { teta: new THREE.Group(), alien: new THREE.Group() };
    let releaseTeta = () => {};
    const loader = {
      has: async () => true,
      load: (def: { id: string }) => def.id === 'teta'
        ? new Promise<LoadedSkin>((r) => { releaseTeta = () => r({ root: roots.teta, tintable: false }); })
        : Promise.resolve({ root: roots.alien, tintable: false }),
    };
    const applied: THREE.Object3D[] = [];
    const switcher = new SkinSwitcher(loader, (s) => applied.push(s.root));
    const first = switcher.pick(skinById('teta', SKINS));
    await switcher.pick(skinById('alien', SKINS));
    releaseTeta();
    await first;
    expect(applied).toEqual([roots.alien]);
  });

  it('leaves the rider on the board when the new one cannot be had, and takes the last one that can', async () => {
    const original = () => Promise.resolve(new THREE.Group());
    const names: string[] = [], taken: string[] = [];
    const switcher = new SkinSwitcher(new SkinLoader(fakeLib(new Set(['people/Character_Monster'])), original), (s) => names.push(s.root.name));
    await switcher.pick(SKINS[0]);
    const swap = (id: string) => switcher.swap(skinById(id, SKINS), () => taken.push(id));
    expect(await Promise.all([swap('jiddo'), swap('alien')])).toEqual([true, false]);
    expect(names).toEqual(['people/Character_51_Female', 'people/Character_30']);
    expect(taken).toEqual(['jiddo']);
  });

  it('tries the original skater again after a failure', async () => {
    let online = false;
    const loader = new SkinLoader(fakeLib(), () => (online ? Promise.resolve(new THREE.Group()) : Promise.reject(new Error('offline'))));
    const original = SKINS[SKINS.length - 1];
    expect(await loader.has(original)).toBe(false);
    online = true;
    expect(await loader.has(original)).toBe(true);
  });
});
