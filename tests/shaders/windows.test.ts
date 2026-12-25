import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { planWalls } from '@/shaders/windows';
import { bakeStatic } from '@/world/geometry/bakeStatic';

const house = (w: number, h: number, d: number) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshStandardMaterial());
const wallsOf = (mesh: THREE.Mesh) => mesh.geometry.attributes.wall;

describe('planWalls', () => {
  it('spreads whole bays over a wall, and as many storeys as fit under the roof', () => {
    const mesh = house(23, 18.5, 16);
    planWalls(mesh, new THREE.Matrix4());
    const wall = wallsOf(mesh), n = mesh.geometry.attributes.normal;
    for (let i = 0; i < wall.count; i++) {
      if (Math.abs(n.getY(i)) > 0.5) { expect(wall.getZ(i)).toBe(0); continue; }
      const long = Math.abs(n.getZ(i)) > 0.5, bays = long ? 6 : 4;
      expect(wall.getZ(i)).toBe(6);
      expect(wall.getW(i)).toBeCloseTo((long ? 23 : 16) / bays);
      expect([0, bays].some((v) => Math.abs(wall.getX(i) - v) < 1e-4)).toBe(true);
    }
  });

  it('leaves out the faces it is not asked for', () => {
    const mesh = house(17, 17, 17);
    planWalls(mesh, new THREE.Matrix4(), 4.25, 0, (nx, nz) => Math.abs(nz) > Math.abs(nx));
    const wall = wallsOf(mesh), n = mesh.geometry.attributes.normal;
    for (let i = 0; i < wall.count; i++) expect(wall.getZ(i)).toBe(Math.abs(n.getZ(i)) > 0.5 ? 4 : 0);
  });

  it('survives the bake, next to a wall that has none', () => {
    const root = new THREE.Group(), a = house(10, 9, 8), b = house(10, 9, 8);
    b.material = a.material;
    planWalls(a, new THREE.Matrix4());
    root.add(a, b);
    const [baked] = bakeStatic(root), wall = wallsOf(baked);
    expect(wall.count).toBe(48);
    expect(Math.max(...Array.from({ length: 24 }, (_, i) => wall.getZ(i)))).toBe(2);
    expect(Math.max(...Array.from({ length: 24 }, (_, i) => wall.getZ(i + 24)))).toBe(0);
  });
});
