import { describe, it, expect } from 'vitest';
import { SKIN_CHARACTERS } from '@/player/skins';
import * as THREE from 'three';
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
