import * as CANNON from 'cannon-es';
import { createDowntownTraffic } from '@/world/traffic/downtown';
import type { Traffic, VehicleState } from '@/world/traffic/Traffic';
import { toLocal } from '@/world/traffic/Traffic';

export const DT = 1 / 60;
export const makeTraffic = (world = new CANNON.World()): Traffic => createDowntownTraffic(world).traffic;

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
