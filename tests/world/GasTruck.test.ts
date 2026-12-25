import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GasTruck, CYLINDER_COLORS } from '@/world/objects/GasTruck';

const build = (rotation = 0) => {
  const world = new CANNON.World();
  return { world, truck: new GasTruck({ position: new THREE.Vector3(3, 0, -4), rotation }, world) };
};

describe('GasTruck', () => {
  it('is the size of a small pickup and stands on the ground', () => {
    const { truck } = build();
    const box = new THREE.Box3().setFromObject(truck.mesh), size = box.getSize(new THREE.Vector3());
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(size.x).toBeGreaterThan(1.6);
    expect(size.x).toBeLessThan(2.2);
    expect(size.z).toBeGreaterThan(4);
    expect(size.z).toBeLessThan(5);
    expect(size.y).toBeLessThan(2.4);
  });

  it('is one light mesh, so it costs one draw call', () => {
    const { truck } = build();
    expect(truck.mesh.children).toHaveLength(0);
    expect(truck.mesh.geometry.attributes.position.count / 3).toBeLessThan(6000);
    expect(truck.mesh.geometry.attributes.color).toBeDefined();
  });

  it('carries lime, orange and grey cylinders', () => {
    const { truck } = build();
    const col = truck.mesh.geometry.attributes.color;
    const seen = new Set<string>();
    for (let i = 0; i < col.count; i++) seen.add(new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)).getHexString());
    for (const c of CYLINDER_COLORS) expect(seen).toContain(new THREE.Color(c).getHexString());
  });

  it.each([0, -Math.PI / 2])('has colliders that cover what is seen, turned %f', (rotation) => {
    const { truck } = build(rotation);
    const seen = new THREE.Box3().setFromObject(truck.mesh);
    const solid = new THREE.Box3();
    for (const b of truck.bodies) {
      b.updateAABB();
      solid.expandByPoint(new THREE.Vector3(b.aabb.lowerBound.x, b.aabb.lowerBound.y, b.aabb.lowerBound.z));
      solid.expandByPoint(new THREE.Vector3(b.aabb.upperBound.x, b.aabb.upperBound.y, b.aabb.upperBound.z));
    }
    for (const axis of ['x', 'z'] as const) {
      expect(Math.abs(solid.min[axis] - seen.min[axis])).toBeLessThan(0.2);
      expect(Math.abs(solid.max[axis] - seen.max[axis])).toBeLessThan(0.2);
    }
  });
});
