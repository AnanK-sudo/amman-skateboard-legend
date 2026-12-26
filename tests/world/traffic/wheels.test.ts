import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CityBus } from '@/world/objects/CityBus';
import { Coaster } from '@/world/objects/Coaster';
import { GasTruck } from '@/world/objects/GasTruck';
import { KitCar } from '@/world/objects/KitCar';
import { StreetPath } from '@/world/traffic/StreetPath';
import { Traffic, type Vehicle } from '@/world/traffic/Traffic';

const R = 0.35;
/** A car as the pack has them: the tyres' own X axis points at the ground, and one side sits further forward */
const packed = (): THREE.Object3D => {
  const car = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 4).translate(0, 1, 0), new THREE.MeshStandardMaterial());
  body.name = 'Body';
  car.add(body);
  [[0.76, 1.7], [0.76, -1.41], [-0.76, 1.84], [-0.76, -1.27]].forEach(([x, z], i) => {
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.7, 24), body.material);
    tyre.name = `Tire_Car_03${i}`;
    tyre.scale.setScalar(R);
    tyre.rotation.z = -Math.PI / 2;
    tyre.position.set(x, R, z);
    car.add(tyre);
  });
  return car;
};
const at = { position: new THREE.Vector3() }, world = new CANNON.World();
const VEHICLES: [string, () => Vehicle][] = [
  ['kit car', () => new KitCar({ id: 'Car_03', ...at }, world, packed)],
  ['gas truck', () => new GasTruck(at, world)],
  ['city bus', () => new CityBus({ ...at, route: '99' }, world)],
  ['Coaster', () => new Coaster({ ...at, paint: 'white' }, world)],
];
const DT = 1 / 60;
const drive = (vehicle: Vehicle) => {
  const path = new StreetPath([{ x: 0, z: 0, r: 9 }, { x: 0, z: 60, r: 9 }, { x: 60, z: 60, r: 9 }, { x: 60, z: 0, r: 9 }]);
  return new Traffic(path, [{ vehicle, start: 10, cruise: 7, stops: [], dwell: 0, horn: 1, manner: { pull: 2, brake: 2, headway: 1, react: 0.5, corner: 4, passes: false } }]);
};

describe.each(VEHICLES)('the wheels of a %s', (_name, make) => {
  it('roll: what touches the road stands still on it', () => {
    const vehicle = make(), traffic = drive(vehicle), car = traffic.vehicles[0];
    expect(vehicle.wheels).toHaveLength(4);
    let steered = 0, inner = 0;
    for (let i = 0; i < 25 / DT; i++) {
      vehicle.mesh.updateMatrixWorld(true);
      // The piece of rubber on the road now, and where it is a moment later
      const down = vehicle.wheels!.map(({ hub, radius }) => hub.worldToLocal(hub.getWorldPosition(new THREE.Vector3()).setY(hub.position.y - radius)));
      const before = down.map((p, k) => vehicle.wheels![k].hub.localToWorld(p.clone()));
      traffic.update(DT, []);
      vehicle.mesh.updateMatrixWorld(true);
      if (car.speed < 1) continue;
      const [right, left] = vehicle.wheels!.filter((w) => w.steers).map((w) => w.hub).sort((a, b) => a.position.x - b.position.x).map((h) => h.rotation.y);
      // To the left is more than nothing
      if (Math.abs(left + right) > 0.02) { expect(Math.sign(Math.abs(left) - Math.abs(right))).toBe(Math.sign(left + right)); inner = Math.max(inner, Math.abs(Math.abs(left) - Math.abs(right))); }
      vehicle.wheels!.forEach(({ hub, steers }, k) => {
        const went = hub.localToWorld(down[k].clone()).sub(before[k]), axle = new THREE.Vector3(1, 0, 0).transformDirection(hub.matrixWorld), rolls = new THREE.Vector3(axle.z, 0, -axle.x);
        expect(axle.y).toBeCloseTo(0, 5);
        expect(Math.abs(went.dot(rolls))).toBeLessThan(car.speed * DT * 0.06);
        // The back wheels of anything short enough follow without sliding sideways
        if (!steers && vehicle.axles[1] - vehicle.axles[0] < 3.6) expect(Math.abs(went.dot(axle))).toBeLessThan(car.speed * DT * 0.02);
        if (steers) { expect(Math.abs(went.dot(axle))).toBeLessThan(car.speed * DT * 0.12); steered = Math.max(steered, Math.abs(axle.x * Math.cos(car.yaw) - axle.z * Math.sin(car.yaw) - 1)); }
      });
    }
    // Round a corner the front ones point into it, the inner one further
    expect(inner).toBeGreaterThan(0.01);
    expect(steered).toBeGreaterThan(0.005);
  });

  it('stand on the road, in line, and stay down when the body dips', () => {
    const vehicle = make(), traffic = drive(vehicle);
    for (const { hub, radius } of vehicle.wheels!) {
      const box = new THREE.Box3().setFromObject(hub, true);
      expect(hub.position.y - radius).toBeCloseTo(0, 2);
      expect((box.max.y - box.min.y) / 2).toBeCloseTo(radius, 1);
      const axle = vehicle.wheels!.filter((w) => Math.abs(w.hub.position.z - hub.position.z) < 0.5);
      expect(axle).toHaveLength(2);
      expect(axle[0].hub.position.z).toBeCloseTo(axle[1].hub.position.z, 3);
      expect(axle[0].hub.position.x).toBeCloseTo(-axle[1].hub.position.x, 3);
    }
    let dipped = 0;
    for (let i = 0; i < 120; i++) { traffic.update(DT, []); dipped = Math.max(dipped, Math.abs(vehicle.sprung!.rotation.x)); expect(vehicle.mesh.rotation.x).toBe(0); }
    expect(dipped).toBeGreaterThan(0.001);
  });
});
