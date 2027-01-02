import { describe, it, expect } from 'vitest';
import { SKIN_CHARACTERS } from '@/player/skins';
import * as THREE from 'three';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { stepAlongRoute, routeLength, avoidState, pickCharacters, type Route } from '@/world/people/walk';
import { Pedestrians } from '@/world/people/Pedestrians';

const square: Route = { points: [[0, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10]], speed: 1.2 };

describe('stepAlongRoute', () => {
  it('measures the closed loop', () => {
    expect(routeLength(square)).toBeCloseTo(40);
  });

  it('wraps the loop', () => {
    expect(stepAlongRoute(square, 40).pos).toEqual([0, 0, 0]);
    expect(stepAlongRoute(square, 45).pos[0]).toBeCloseTo(5);
  });

  it('interpolates height between points', () => {
    const ramp: Route = { points: [[0, 0, 0], [10, 1, 0]], speed: 1 };
    expect(stepAlongRoute(ramp, 5).pos[1]).toBeCloseTo(0.5);
  });

  it('heading faces the next point (+Z forward)', () => {
    expect(stepAlongRoute(square, 2).heading).toBeCloseTo(Math.PI / 2);
    expect(stepAlongRoute(square, 12).heading).toBeCloseTo(0);
  });
});

/** A bare skeleton with the bones a Rig needs */
function fakeCharacter(): THREE.Object3D {
  const root = new THREE.Group();
  const bone = (name: string, parent: THREE.Object3D, x: number, y: number) => {
    const b = new THREE.Object3D();
    b.name = `mixamorig${name}`;
    b.position.set(x, y, 0);
    parent.add(b);
    return b;
  };
  const hips = bone('Hips', root, 0, 0.95);
  const chest = bone('Spine2', bone('Spine1', bone('Spine', hips, 0, 0.1), 0, 0.15), 0, 0.15);
  bone('Head', bone('Neck', chest, 0, 0.15), 0, 0.1);
  for (const [side, s] of [['Left', 1], ['Right', -1]] as const) {
    bone(`${side}Hand`, bone(`${side}ForeArm`, bone(`${side}Arm`, chest, 0.18 * s, 0.1), 0.28 * s, 0), 0.26 * s, 0);
    bone(`${side}Foot`, bone(`${side}Leg`, bone(`${side}UpLeg`, hips, 0.1 * s, -0.03), 0, -0.42), 0, -0.42);
  }
  return root;
}

describe('avoidState', () => {
  it('yields under 1.6 m and walks again past 2.5 m', () => {
    expect(avoidState('walk', 1.5)).toBe('yield');
    expect(avoidState('walk', 2.0)).toBe('walk');
    expect(avoidState('yield', 2.0)).toBe('yield');
    expect(avoidState('yield', 2.6)).toBe('walk');
  });
});

describe('pickCharacters', () => {
  it('keeps available names and replaces missing ones without repeats', () => {
    const got = pickCharacters(['A', 'X', 'B'], ['people/A', 'people/B', 'people/C']);
    expect(got).toEqual(['people/A', 'people/C', 'people/B']);
  });

  it('reuses a model when the layout names it twice and nothing spare is loaded', () => {
    expect(pickCharacters(['A', 'A'], ['people/A'])).toEqual(['people/A', 'people/A']);
  });

  it('returns nulls when no people are loaded', () => {
    expect(pickCharacters(['A', 'B'], [])).toEqual([null, null]);
  });
});

describe('Pedestrians', () => {
  it('spawns nothing and updates safely without a people kit', () => {
    const peds = new Pedestrians({ instance: () => null, peopleIds: () => [] });
    const scene = new THREE.Scene();
    const n = peds.spawn(scene, {
      walkers: [{ character: 'Character_06', route: square, offset: 0 }],
      idlers: [{ character: 'Character_09', x: 1, z: 1, rotY: 0 }],
    });
    expect(n).toBe(0);
    expect(() => peds.update(0.016, new THREE.Vector3())).not.toThrow();
    peds.clear();
    expect(scene.children).toHaveLength(0);
  });

  describe('reacting', () => {
    const street = () => {
      const peds = new Pedestrians({ instance: () => fakeCharacter(), peopleIds: () => ['people/A', 'people/B'] });
      peds.spawn(new THREE.Scene(), {
        walkers: [{ character: 'A', route: square, offset: 0 }],
        idlers: [{ character: 'B', x: 0, z: 5, rotY: -1 }],
      });
      type P = { root: THREE.Object3D; yaw: number; distance: number; reaction: string | null };
      const [walker, idler] = (peds as unknown as { people: P[] }).people;
      const run = (s: number, at = far) => { for (let i = 0; i < s * 60; i++) peds.update(1 / 60, at); };
      return { peds, walker, idler, run };
    };
    const far = new THREE.Vector3(5, 0, 9);

    it('only reaches people within 15 m', () => {
      const { peds } = street();
      expect(peds.react('cheer', far)).toBe(2);
      expect(peds.react('cheer', new THREE.Vector3(60, 0, 0))).toBe(0);
    });

    it('stops a walker to face the skater, then carries on from the same spot', () => {
      const { peds, walker, run } = street();
      const before = walker.distance;
      peds.react('cheer', far);
      run(1.5);
      expect(walker.distance).toBe(before);
      const want = Math.atan2(far.x - walker.root.position.x, far.z - walker.root.position.z);
      expect(Math.cos(walker.yaw - want)).toBeGreaterThan(0.99);
      run(3);
      expect(walker.distance).toBeGreaterThan(before + 1);
    });

    it('turns an idler back to where they stood', () => {
      const { peds, idler, run } = street();
      peds.react('watch', far);
      run(1);
      expect(Math.cos(idler.yaw + 1)).toBeLessThan(0.95);
      run(4);
      expect(Math.cos(idler.yaw + 1)).toBeGreaterThan(0.999);
    });

    it('lets a flinch replace a cheer, but not a glance', () => {
      const { peds, walker } = street();
      peds.react('cheer', far);
      peds.react('watch', far);
      expect(walker.reaction).toBe('cheer');
      peds.react('flinch', far);
      expect(walker.reaction).toBe('flinch');
    });
  });

  it('keeps a planted foot where it is, and both feet when standing', () => {
    const bytes = readFileSync('public/models/skater.fbx');
    const real = () => { const r = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, ''); r.scale.setScalar(0.01); return r; };
    for (const pace of [1, 1.3, 1.6]) {
      const peds = new Pedestrians({ instance: real, peopleIds: () => ['people/A', 'people/B'] }), away = new THREE.Vector3(60, 0, 0);
      const straight: Route = { points: [[0, 0, 0], [0, 0, 40]], speed: pace };
      peds.spawn(new THREE.Scene(), { walkers: [{ character: 'A', route: straight, offset: 0 }], idlers: [{ character: 'B', x: 5, z: 0, rotY: 1 }] });
      const people = (peds as unknown as { people: { root: THREE.Object3D; phase: number }[] }).people;
      const feet = people.map(({ root }) => ['LeftToeBase', 'RightToeBase'].map((n) => root.getObjectByName(`mixamorig${n}`)!));
      const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < 90; i++) peds.update(1 / 60, away);
      let was = feet.map((f) => f.map(at)), low = 0, slid = 0, stood = 0;
      for (let i = 0; i < 180; i++) {
        peds.update(1 / 60, away);
        const now = feet.map((f) => f.map(at));
        // Whichever foot is lower carries the weight
        const down = now[0][0].y < now[0][1].y ? 0 : 1;
        if (now[0][down].y < 0.05) { low++; slid += Math.abs(now[0][down].z - was[0][down].z); }
        for (const f of [0, 1]) stood = Math.max(stood, now[1][f].distanceTo(was[1][f]));
        was = now;
      }
      expect(low, `${pace}`).toBeGreaterThan(120);
      // Walked 3 to 5 m in that time
      expect(slid, `${pace}`).toBeLessThan(0.35);
      expect(stood, `${pace}`).toBeLessThan(0.002);
    }
  });

  it('crosses the road only when the lights say so, and waits on the other side', () => {
    const peds = new Pedestrians({ instance: () => fakeCharacter(), peopleIds: () => ['people/A'] }), light = { walk: false }, off = { x: 0, y: 0, z: 0 };
    peds.lights = [light];
    peds.spawn(new THREE.Scene(), { walkers: [{ character: 'A', route: { points: [[0, 0, 0], [0, 0, 17]], speed: 1.7 }, offset: 0, crossing: 0 }], idlers: [] });
    const z = () => peds.spots(off)[0].z, run = (s: number) => { for (let i = 0; i < s * 60; i++) peds.update(1 / 60, new THREE.Vector3(50, 0, 0)); };
    run(5);
    expect(z()).toBeCloseTo(0, 1);
    expect(peds.onRoad(off)).toEqual([]);
    light.walk = true; run(0.5); light.walk = false; run(4);
    expect(z()).toBeGreaterThan(5);
    expect(peds.onRoad(off)).toHaveLength(1);
    run(20);
    expect(z()).toBeCloseTo(17, 1);
    expect(peds.onRoad(off)).toEqual([]);
    light.walk = true; run(0.5); light.walk = false; run(20);
    expect(z()).toBeCloseTo(0, 1);
  });

  it('never dresses a pedestrian as a rider skin, even as a spare', () => {
    const asked: string[] = [];
    const peds = new Pedestrians({
      instance: (id) => { asked.push(id); return null; },
      peopleIds: () => ['people/Character_51_Female', 'people/Character_06', 'people/Character_Monster'],
    });
    peds.spawn(new THREE.Scene(), {
      walkers: [{ character: 'Character_51_Female', route: square, offset: 0 }, { character: 'Character_06', route: square, offset: 1 }],
      idlers: [{ character: 'Character_06', x: 1, z: 1, rotY: 0 }],
    });
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((id) => SKIN_CHARACTERS.has(id))).toEqual([]);
  });
});
