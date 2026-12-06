import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CATALOG } from '@/world/assets/catalog.gen';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAsset, overlapsKeepClear, footprint } from '@/world/assets/place';
import { kindOf } from '@/world/assets/kinds';

const fakeLib = {
  instance(id: string): THREE.Object3D | null {
    const e = CATALOG[id];
    if (!e) return null;
    const node = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...e.size), new THREE.MeshToonMaterial());
    mesh.position.y = e.size[1] / 2;
    node.add(mesh);
    return node;
  },
};

function setup() {
  const scene = new THREE.Scene();
  const world = new CANNON.World();
  return { scene, world, ctx: new ZoneContext(scene, world, fakeLib) };
}

function grindPaths(scene: THREE.Scene): Array<{ start: THREE.Vector3; end: THREE.Vector3 }> {
  const out: Array<{ start: THREE.Vector3; end: THREE.Vector3 }> = [];
  scene.traverse((o) => { if (o.userData.grindPath) out.push(o.userData.grindPath); });
  return out;
}

describe('placeAsset', () => {
  it('puts the bounding box bottom center at the target', () => {
    const { scene, ctx } = setup();
    placeAsset(ctx, { id: 'cars/Car_01', x: 5, z: -3, y: 1 });
    const box = new THREE.Box3().setFromObject(scene);
    const c = box.getCenter(new THREE.Vector3());
    expect(box.min.y).toBeCloseTo(1, 2);
    expect(c.x).toBeCloseTo(5, 2);
    expect(c.z).toBeCloseTo(-3, 2);
  });

  it('runs a rotated bench grind path along the seat', () => {
    const { scene, ctx } = setup();
    placeAsset(ctx, { id: 'cityprops/StreetBench', x: 0, z: 0, rotY: Math.PI / 2 });
    const [path] = grindPaths(scene);
    expect(path.start.z).toBeCloseTo(0, 5);
    expect(path.end.z).toBeCloseTo(0, 5);
    expect(path.start.y).toBeCloseTo(0.45, 5);
    expect(path.start.distanceTo(path.end)).toBeCloseTo(CATALOG['cityprops/StreetBench'].size[2] - 0.1, 2);
  });

  it('scales grind paths with the placement', () => {
    const { scene, ctx } = setup();
    placeAsset(ctx, { id: 'urban-street/Jersey_barrier', x: 2, z: 1, scale: 2 });
    const [path] = grindPaths(scene);
    expect(path.start.y).toBeCloseTo(CATALOG['urban-street/Jersey_barrier'].size[1] * 2, 3);
  });

  it('adds a box collider matching size, rotation and scale', () => {
    const { world, ctx } = setup();
    placeAsset(ctx, { id: 'cars/Car_01', x: 0, z: 0, rotY: 0.3 });
    const [w, h, d] = CATALOG['cars/Car_01'].size;
    const body = world.bodies[0];
    const half = (body.shapes[0] as CANNON.Box).halfExtents;
    expect([half.x, half.y, half.z]).toEqual([w / 2, h / 2, d / 2]);
    expect(body.position.y).toBeCloseTo(h / 2);
    const q = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), 0.3);
    expect(body.quaternion.y).toBeCloseTo(q.y);
  });

  it('adds no body for collider none', () => {
    const { world, ctx } = setup();
    expect(kindOf('pickups/CoffeeCup').collider).toBe('none');
    placeAsset(ctx, { id: 'pickups/CoffeeCup', x: 0, z: 0 });
    expect(world.bodies).toHaveLength(0);
  });

  it('returns null for an unknown id', () => {
    const { ctx } = setup();
    expect(placeAsset(ctx, { id: 'nope/Nothing', x: 0, z: 0 })).toBeNull();
  });
});

describe('geometry colliders', () => {
  it('places an off-center trunk collider where the trunk is, after rotation', () => {
    const scene = new THREE.Scene();
    const world = new CANNON.World();
    const lib = {
      instance: fakeLib.instance,
      colliderOf: () => ({ center: [2, 1.5, 0] as THREE.Vector3Tuple, size: [0.4, 3, 0.4] as THREE.Vector3Tuple }),
    };
    placeAsset(new ZoneContext(scene, world, lib), { id: 'cars/Car_01', x: 10, z: 0, rotY: Math.PI / 2 });
    const body = world.bodies[0];
    expect(body.position.x).toBeCloseTo(10, 3);
    expect(body.position.z).toBeCloseTo(-2, 3);
    expect(body.position.y).toBeCloseTo(1.5, 3);
  });

  it('adds no body when nothing is at body height', () => {
    const world = new CANNON.World();
    placeAsset(new ZoneContext(new THREE.Scene(), world, { instance: fakeLib.instance, colliderOf: () => null }), { id: 'cars/Car_01', x: 0, z: 0 });
    expect(world.bodies).toHaveLength(0);
  });
});

describe('ZoneContext', () => {
  it('dispose removes meshes and bodies', () => {
    const { scene, world, ctx } = setup();
    placeAsset(ctx, { id: 'cars/Car_01', x: 0, z: 0 });
    expect(scene.children.length).toBeGreaterThan(0);
    ctx.dispose();
    expect(scene.children).toHaveLength(0);
    expect(world.bodies).toHaveLength(0);
  });
});

describe('keep clear', () => {
  it('footprint swaps width and depth at a quarter turn', () => {
    const [w, , d] = CATALOG['cars/Car_01'].size;
    const r = footprint({ id: 'cars/Car_01', x: 0, z: 0, rotY: Math.PI / 2 });
    expect(r.w).toBeCloseTo(d, 3);
    expect(r.d).toBeCloseTo(w, 3);
  });

  it('detects overlap and clearance', () => {
    const [w] = CATALOG['cars/Car_01'].size;
    const rect = { x: 10, z: 0, w: 2, d: 2 };
    expect(overlapsKeepClear({ id: 'cars/Car_01', x: 10 - 1 - w / 2 + 0.05, z: 0 }, [rect])).toBe(true);
    expect(overlapsKeepClear({ id: 'cars/Car_01', x: 10 - 1 - w / 2 - 0.1, z: 0 }, [rect])).toBe(false);
  });

  it('ignores placements without a collider', () => {
    expect(overlapsKeepClear({ id: 'pickups/CoffeeCup', x: 0, z: 0 }, [{ x: 0, z: 0, w: 5, d: 5 }])).toBe(false);
  });
});

describe('kitsFor', () => {
  it('lists each kit once, skipping unknown ids', async () => {
    const { kitsFor } = await import('@/world/assets/place');
    expect(kitsFor([
      { id: 'cars/Car_01', x: 0, z: 0 },
      { id: 'cars/Car_02', x: 0, z: 0 },
      { id: 'plants/pot', x: 0, z: 0 },
      { id: 'nope/Nothing', x: 0, z: 0 },
    ])).toEqual(['cars', 'plants']);
  });
});
