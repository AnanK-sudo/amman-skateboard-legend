import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { kindOf } from '@/world/assets/kinds';
import { footprint } from '@/world/assets/place';
import { buildOpenWorld } from '@/world/worldLayout';
import { createDowntownTraffic } from '@/world/traffic/downtown';
import type { Traffic, VehicleState } from '@/world/traffic/Traffic';
import { toLocal } from '@/world/traffic/Traffic';

export const DT = 1 / 60;
export const makeTraffic = (world = new CANNON.World()): Traffic => createDowntownTraffic(world).traffic;

/** Everything solid in the whole town, within 8 m of the road */
export function solidByTheRoad(): { name: string; x0: number; x1: number; z0: number; z1: number }[] {
  const world = new CANNON.World(), town = buildOpenWorld(new THREE.Scene(), world), { path } = createDowntownTraffic(new CANNON.World());
  const solid = world.bodies.filter((b) => !(b.shapes[0] instanceof CANNON.Plane)).map((b) => { b.updateAABB(); const { lowerBound: l, upperBound: u } = b.aabb; return { name: `body at ${b.position.x}, ${b.position.z}`, x0: l.x, x1: u.x, z0: l.z, z1: u.z }; });
  for (const { zone, offset } of town.regions) for (const p of zone.layout?.placements ?? []) {
    if (kindOf(p.id).collider === 'none' || p.id.startsWith('urban-roads/')) continue;
    const f = footprint(p), x = f.x + offset.x, z = f.z + offset.z;
    solid.push({ name: `${p.id} at ${x}, ${z}`, x0: x - f.w / 2, x1: x + f.w / 2, z0: z - f.d / 2, z1: z + f.d / 2 });
  }
  const line = Array.from({ length: Math.ceil(path.length) }, (_, s) => path.at(s));
  return solid.filter((s) => line.some((p) => p.x > s.x0 - 8 && p.x < s.x1 + 8 && p.z > s.z0 - 8 && p.z < s.z1 + 8));
}

/** World place of a spot in a vehicle's own space */
export const at = (v: VehicleState, across: number, along: number) => {
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw);
  return { x: v.x + across * cos + along * sin, z: v.z - across * sin + along * cos };
};
/** Metres from a point to the bodywork, below zero inside */
export const roomTo = (v: VehicleState, p: { x: number; z: number }) => {
  const { across, along } = toLocal(v, p);
  const a = Math.abs(across) - v.half, b = Math.max(v.back - along, along - v.front);
  return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b);
};
/** Drives on until the bus is at full speed on a straight */
export const untilFast = (t: Traffic, i = 1, speed = 6.4): VehicleState => {
  const v = t.vehicles[i];
  for (let n = 0; n < 20000 && v.speed < speed; n++) t.update(DT, []);
  return v;
};
