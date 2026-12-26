import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { bakeStatic } from '@/world/geometry/bakeStatic';
import { fitOut, parkedCar } from '@/world/objects/KitCar';

/** A car as the pack has them: a body, and four tyres of which one side stands further in */
const packed = (): THREE.Object3D => {
  const car = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, 5).translate(0, 0.9, 0), new THREE.MeshStandardMaterial());
  car.add(body);
  for (const [x, z] of [[0.9, 1.6], [0.9, -1.3], [-0.78, 1.6], [-0.78, -1.3]]) {
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 16).rotateZ(Math.PI / 2), body.material);
    tyre.name = 'Tire_Car_04';
    tyre.position.set(x, 0.34, z);
    car.add(tyre);
  }
  return car;
};
const meshes = (o: THREE.Object3D) => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };

describe('a kit car made ready for the road', () => {
  it('has its wheels level, as far out on both sides, and outside out', () => {
    const { car, wheels } = fitOut(packed(), 'Car_04', undefined, 0);
    car.updateMatrixWorld(true);
    expect(wheels.map((w) => w.x).sort()).toEqual([-0.9, -0.9, 0.9, 0.9]);
    for (const { tyre, x } of wheels) {
      const at = new THREE.Box3().setFromObject(tyre, true).getCenter(new THREE.Vector3());
      expect(at.x).toBeCloseTo(x, 5);
      expect(at.y).toBeCloseTo(0.34, 5);
      expect(new THREE.Vector3(1, 0, 0).transformDirection(tyre.matrixWorld).x).toBeCloseTo(Math.sign(x), 5);
    }
  });

  it('wears a plate on the bodywork at each end, facing out', () => {
    const { car } = fitOut(packed(), 'Car_04', undefined, 3), plates = car.getObjectByName('plates') as THREE.Mesh;
    const { position, normal } = plates.geometry.attributes;
    expect(position.count).toBe(12);
    for (let i = 0; i < position.count; i++) {
      expect(Math.abs(position.getZ(i))).toBeGreaterThan(2.5);
      expect(Math.abs(position.getZ(i))).toBeLessThan(2.54);
      expect(Math.sign(normal.getZ(i))).toBe(Math.sign(position.getZ(i)));
    }
  });

  it('shares one paint between cars of a colour, and never touches the kit\'s', () => {
    const kit = packed(), own = (kit.children[0] as THREE.Mesh).material as THREE.Material;
    const [a, b, c] = [0x123456, 0x123456, undefined].map((paint) => { const model = kit.clone(); fitOut(model, 'Car_04', paint, 0); return model.children[0] as THREE.Mesh; });
    expect(a.material).toBe(b.material);
    expect(a.material).not.toBe(c.material);
    expect(own.userData.car).toBeUndefined();
    const again = a.clone();
    expect(again.material).toBe(a.material);
    expect(b.geometry.attributes.car).toBeDefined();
  });

  it('keeps where its paint goes when it is merged into the scenery', () => {
    const root = new THREE.Group();
    // Somewhere it is not left in the kit's own paint
    const x = [0, 1, 2, 3].find((at) => meshes(parkedCar(packed(), 'Car_04', at, 0)).some((m) => (m.material as THREE.Material).userData.car))!;
    const car = parkedCar(packed(), 'Car_04', x, 0);
    car.position.set(200, 0, -90);
    root.add(car);
    const baked = bakeStatic(root).find((m) => (m.material as THREE.Material).userData.car)!;
    const { car: on, position } = baked.geometry.attributes;
    for (let i = 0; i < on.count; i++) {
      expect(on.getX(i)).toBeCloseTo(position.getX(i) - 200, 3);
      expect(on.getZ(i)).toBeCloseTo(position.getZ(i) + 90, 3);
    }
  });
});
