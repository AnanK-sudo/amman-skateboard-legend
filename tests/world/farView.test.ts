import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { lookAtPlants } from '@/world/foliage/farView';
import { lawn, plantTrees } from '@/world/foliage/plants';
import { grow, growCypress, growPalm, growTuft, SPECIES, type Detail } from '@/world/foliage/grow';

const faces = (g: THREE.BufferGeometry) => g.index!.count / 3;
const meshes = (g: THREE.Group) => g.children as THREE.InstancedMesh[];
const drawn = (g: THREE.Group) => meshes(g).reduce((n, m) => n + (m.visible ? m.count * faces(m.geometry) : 0), 0);

describe('plants from further off', () => {
  it.each([
    ['olive', (d: Detail) => grow(SPECIES.olive, 5, d)], ['jacaranda', (d: Detail) => grow(SPECIES.jacaranda, 5, d)], ['palm', (d: Detail) => growPalm(5, 6, d)], ['cypress', (d: Detail) => growCypress(5, 6, d)],
  ] as const)('%s keeps its size with fewer faces', (_n, make) => {
    const all = ([0, 1, 2] as const).map(make), high = all.map(({ leaves }) => { leaves.computeBoundingBox(); return leaves.boundingBox!.max.y; });
    const count = all.map(({ wood, leaves }) => faces(wood) + faces(leaves));
    expect(count[1]).toBeLessThan(count[0] * 0.7);
    expect(count[2]).toBeLessThan(count[1] * 0.5);
    for (const h of high) expect(Math.abs(h - high[0])).toBeLessThan(0.9);
  });

  it('draws each tree once, more simply the further it is', () => {
    const trees = plantTrees([{ kind: 'olive', x: 0, z: 0 }, { kind: 'olive', x: 500, z: 0 }, { kind: 'palm', x: 40, z: 0 }]);
    const counted = () => meshes(trees).reduce((n, m) => n + m.count, 0);
    trees.updateMatrixWorld(true);
    lookAtPlants(new THREE.Vector3(0, 1, 0));
    const near = drawn(trees);
    expect(counted()).toBe(6);
    lookAtPlants(new THREE.Vector3(-900, 1, 0));
    expect(counted()).toBe(6);
    expect(drawn(trees)).toBeLessThan(near * 0.3);
    lookAtPlants(new THREE.Vector3(0, 1, 0));
    expect(drawn(trees)).toBe(near);
  });

  it('a lawn costs a twentieth from across town', () => {
    const grass = lawn([{ x: 0, z: 0, w: 30, d: 20, y: 0 }], 9);
    grass.updateMatrixWorld(true);
    const whole = meshes(grass).reduce((n, m) => n + m.count, 0) * faces(growTuft(4));
    lookAtPlants(new THREE.Vector3(200, 1, 0));
    expect(drawn(grass)).toBeLessThan(whole / 20);
    lookAtPlants(new THREE.Vector3(0, 1, 0));
    expect(drawn(grass)).toBeGreaterThan(whole / 20);
  });
});
