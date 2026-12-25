import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CityBus } from '@/world/objects/CityBus';
import { COASTER_PAINTS, Coaster, type CoasterPaint } from '@/world/objects/Coaster';
import { GasTruck } from '@/world/objects/GasTruck';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { STREET_SPOT_BUS, STREET_SPOT_COASTERS, STREET_SPOT_LAYOUT, STREET_SPOT_TRUCK } from '@/world/zones/layouts/streetSpot';
import { footprint, type Rect } from '@/world/assets/place';
import { kindOf } from '@/world/assets/kinds';
import { firstHit } from '@/player/physicsRays';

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

  it('is one light body and its signs', () => {
    const { mesh } = make();
    const signs = mesh.children.filter((c) => c.name === 'sign');
    expect(signs).toHaveLength(is.signs);
    expect(mesh.children).toHaveLength(is.signs + 1);
    expect((mesh.children[0] as THREE.Mesh).geometry.attributes.position.count / 3).toBeLessThan(4000);
  });

  it.each([0, Math.PI / 2])('is solid where it is seen, turned %f', (rotation) => {
    const bus = make(rotation), seen = new THREE.Box3().setFromObject(bus.mesh), hard = solid(bus.bodies);
    // The mirrors stick out
    for (const axis of ['x', 'z'] as const) for (const end of ['min', 'max'] as const) expect(Math.abs(hard[end][axis] - seen[end][axis])).toBeLessThan(0.36);
  });
});

it.each(Object.keys(COASTER_PAINTS) as CoasterPaint[])('a %s Coaster wears its paint, and a board only when it has a route', (paint) => {
  const { mesh } = new Coaster({ position: new THREE.Vector3(), paint }, new CANNON.World());
  expect(mesh.children).toHaveLength(1);
  const colors = (mesh.children[0] as THREE.Mesh).geometry.attributes.color, seen = new Set<string>();
  for (let i = 0; i < colors.count; i++) seen.add(new THREE.Color().fromBufferAttribute(colors, i).getHexString());
  for (const c of Object.values(COASTER_PAINTS[paint])) expect(seen).toContain(new THREE.Color(c).getHexString());
});

describe('vehicles parked downtown', () => {
  const world = () => new CANNON.World();
  const at = (v: { x: number; z: number }) => new THREE.Vector3(v.x, 0, v.z);
  const parked = [
    { name: 'gas truck', ...STREET_SPOT_TRUCK, bodies: new GasTruck({ position: at(STREET_SPOT_TRUCK), rotation: STREET_SPOT_TRUCK.rotation }, world()).bodies },
    { name: 'city bus', ...STREET_SPOT_BUS, bodies: new CityBus({ ...STREET_SPOT_BUS, position: at(STREET_SPOT_BUS) }, world()).bodies },
    ...STREET_SPOT_COASTERS.map((c) => ({ name: `${c.paint} Coaster`, ...c, bodies: new Coaster({ ...c, position: at(c) }, world()).bodies })),
  ].map((v) => { const b = solid(v.bodies), size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3()); return { ...v, rect: { x: mid.x, z: mid.z, w: size.x, d: size.z } as Rect }; });
  const hit = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2;

  it.each(parked)('$name is clear of the skate lines, every solid prop and the others', ({ rect, name }) => {
    expect(STREET_SPOT_LAYOUT.keepClear.filter((r) => hit(rect, r))).toEqual([]);
    expect(STREET_SPOT_LAYOUT.placements.filter((p) => kindOf(p.id).collider === 'box' && !p.id.startsWith('urban-roads/') && hit(rect, footprint(p))).map((p) => p.id)).toEqual([]);
    expect(parked.filter((o) => o.name !== name && hit(rect, o.rect)).map((o) => o.name)).toEqual([]);
  });

  it('stop a rider along the kerb and leave both roads open', () => {
    const w = world();
    new StreetSpot().load(new THREE.Scene(), w);
    w.step(1 / 60);
    const ray = (x: number, z: number) => firstHit(w, new THREE.Vector3(x + 7, 0.6, z), new THREE.Vector3(x - 7, 0.6, z));
    for (const v of parked) {
      expect(ray(v.x, v.z), v.name).not.toBeNull();
      expect(ray(v.x, Math.sign(v.z) * 28), v.name).toBeNull();
    }
  });
});
