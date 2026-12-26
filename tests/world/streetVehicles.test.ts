import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CityBus } from '@/world/objects/CityBus';
import { COASTER_PAINTS, Coaster, type CoasterPaint } from '@/world/objects/Coaster';

const solid = (bodies: CANNON.Body[]) => {
  const box = new THREE.Box3();
  for (const b of bodies) {
    b.updateAABB();
    box.expandByPoint(new THREE.Vector3(b.aabb.lowerBound.x, b.aabb.lowerBound.y, b.aabb.lowerBound.z));
    box.expandByPoint(new THREE.Vector3(b.aabb.upperBound.x, b.aabb.upperBound.y, b.aabb.upperBound.z));
  }
  return box;
};

describe.each([
  ['city bus', CityBus, { length: [11.8, 12.6], height: [2.9, 3.3], signs: 4 }],
  ['Coaster', Coaster, { length: [6.8, 7.4], height: [2.5, 2.8], signs: 2 }],
] as const)('%s', (_name, Vehicle, is) => {
  const make = (rotation = 0) => new Vehicle({ position: new THREE.Vector3(3, 0, -4), rotation, paint: 'white', route: 'عمّان' }, new CANNON.World());

  it('stands on the ground at its real size', () => {
    const box = new THREE.Box3().setFromObject(make().mesh), size = box.getSize(new THREE.Vector3());
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(size.z).toBeGreaterThan(is.length[0]);
    expect(size.z).toBeLessThan(is.length[1]);
    expect(size.y).toBeGreaterThan(is.height[0]);
    expect(size.y).toBeLessThan(is.height[1]);
  });

  it('is one light body and its signs, on four wheels', () => {
    const { mesh, sprung, wheels } = make();
    const signs = sprung.children.filter((c) => c.name === 'sign');
    expect(signs).toHaveLength(is.signs);
    expect(sprung.children.filter((c) => c.name === 'plates')).toHaveLength(1);
    expect(sprung.children).toHaveLength(is.signs + 2);
    expect(mesh.children).toEqual([sprung, ...wheels.map((w) => w.hub)]);
    expect((sprung.children[0] as THREE.Mesh).geometry.attributes.position.count / 3).toBeLessThan(4000);
  });

  it.each([0, Math.PI / 2])('is solid where it is seen, turned %f', (rotation) => {
    const bus = make(rotation), seen = new THREE.Box3().setFromObject(bus.mesh), hard = solid(bus.bodies);
    // The mirrors stick out
    for (const axis of ['x', 'z'] as const) for (const end of ['min', 'max'] as const) expect(Math.abs(hard[end][axis] - seen[end][axis])).toBeLessThan(0.36);
  });
});

it.each(Object.keys(COASTER_PAINTS) as CoasterPaint[])('a %s Coaster wears its paint, and a board only when it has a route', (paint) => {
  const { sprung } = new Coaster({ position: new THREE.Vector3(), paint }, new CANNON.World());
  expect(sprung.children.filter((c) => c.name === 'sign')).toHaveLength(0);
  const colors = (sprung.children[0] as THREE.Mesh).geometry.attributes.color, seen = new Set<string>();
  for (let i = 0; i < colors.count; i++) seen.add(new THREE.Color().fromBufferAttribute(colors, i).getHexString());
  for (const c of Object.values(COASTER_PAINTS[paint])) expect(seen).toContain(new THREE.Color(c).getHexString());
});
