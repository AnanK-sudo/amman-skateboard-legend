import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GasTruck, CYLINDER_COLORS } from '@/world/objects/GasTruck';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { STREET_SPOT_LAYOUT, STREET_SPOT_TRUCK } from '@/world/zones/layouts/streetSpot';
import { footprint } from '@/world/assets/place';
import { kindOf } from '@/world/assets/kinds';
import { firstHit } from '@/player/physicsRays';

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

describe('the gas truck downtown', () => {
  const at = { x: STREET_SPOT_TRUCK.x, z: STREET_SPOT_TRUCK.z };
  const w = Math.abs(Math.sin(STREET_SPOT_TRUCK.rotation)) > 0.5 ? 4.6 : 1.9, d = w > 2 ? 1.9 : 4.6;
  const hits = (r: { x: number; z: number; w: number; d: number }) => Math.abs(at.x - r.x) < (w + r.w) / 2 && Math.abs(at.z - r.z) < (d + r.d) / 2;

  it('is parked clear of the skate lines and of every solid prop', () => {
    expect(STREET_SPOT_LAYOUT.keepClear.filter(hits)).toEqual([]);
    expect(STREET_SPOT_LAYOUT.placements.filter((p) => kindOf(p.id).collider === 'box' && !p.id.startsWith('urban-roads/') && hits(footprint(p)))).toEqual([]);
  });

  it('stops a rider coming along the kerb, and leaves the road open', () => {
    const world = new CANNON.World();
    new StreetSpot().load(new THREE.Scene(), world);
    world.step(1 / 60);
    const ray = (z: number) => firstHit(world, new THREE.Vector3(at.x + 6, 0.6, z), new THREE.Vector3(at.x - 6, 0.6, z));
    expect(ray(at.z)).not.toBeNull();
    expect(ray(-28)).toBeNull();
  });
});
