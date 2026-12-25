import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createDowntownTraffic } from '@/world/traffic/downtown';
import { VehicleLights } from '@/world/traffic/VehicleLights';

const DT = 1 / 60;
const make = () => {
  const { traffic } = createDowntownTraffic(new CANNON.World());
  const lights = new VehicleLights(traffic.vehicles), groups = traffic.vehicles.map((v) => v.vehicle.mesh.getObjectByName('vehicle-lights')!);
  return { traffic, lights, groups };
};
const points = (g: THREE.Object3D) => (g.children[0] as THREE.Points).geometry.attributes;
const tail = (g: THREE.Object3D) => points(g).color.getX(2);

describe('vehicle lights', () => {
  it('are dark by day and on after dark', () => {
    const { lights, groups } = make();
    expect(groups.some((g) => g.visible)).toBe(false);
    lights.set(1);
    expect(groups.every((g) => g.visible)).toBe(true);
    lights.set(0);
    expect(groups.some((g) => g.visible)).toBe(false);
  });

  it('sit on the nose and the tail, inside the width of the vehicle', () => {
    const { traffic, groups } = make();
    traffic.vehicles.forEach((v, i) => {
      const at = points(groups[i]).position;
      for (const k of [0, 1]) {
        expect(Math.abs(at.getZ(k) - v.front)).toBeLessThan(0.3);
        expect(Math.abs(at.getZ(k + 2) - v.back)).toBeLessThan(0.3);
      }
      for (let k = 0; k < 4; k++) { expect(Math.abs(at.getX(k))).toBeLessThan(v.half); expect(at.getY(k)).toBeGreaterThan(0.4); }
    });
  });

  it('brighten at the back while braking and standing, not while driving', () => {
    const { traffic, lights, groups } = make();
    lights.set(1);
    const seen = { driving: 0, braking: Infinity, standing: Infinity };
    let last = traffic.vehicles.map((v) => v.speed);
    for (let i = 0; i < 60 / DT; i++) {
      traffic.update(DT, []);
      lights.update(DT);
      traffic.vehicles.forEach((v, k) => {
        const red = tail(groups[k]), change = (v.speed - last[k]) / DT;
        if (v.speed < 0.01) seen.standing = Math.min(seen.standing, red);
        else if (v.speed > 1 && change > -0.01) seen.driving = Math.max(seen.driving, red);
        else if (v.speed > 1 && change < -1) seen.braking = Math.min(seen.braking, red);
      });
      last = traffic.vehicles.map((v) => v.speed);
    }
    expect(seen.driving).toBeGreaterThan(0);
    expect(seen.braking).toBeGreaterThan(seen.driving * 2);
    expect(seen.standing).toBeGreaterThan(seen.driving * 2);
  });
});
