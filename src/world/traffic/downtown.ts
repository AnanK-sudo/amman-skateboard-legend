import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { CityBus } from '../objects/CityBus';
import { Coaster } from '../objects/Coaster';
import { GasTruck } from '../objects/GasTruck';
import { STREET_SPOT_TRAFFIC } from '../zones/layouts/streetSpot';
import { StreetLoop } from './StreetLoop';
import { Traffic, type Vehicle } from './Traffic';

/** The buses, the Coasters and the gas truck, going round the plaza. Add the meshes after the bake: they move */
export function createDowntownTraffic(world: CANNON.World): { traffic: Traffic; meshes: THREE.Object3D[]; truck: THREE.Object3D } {
  const { loop: shape, busStops, truckStops, route, coasters } = STREET_SPOT_TRAFFIC;
  const loop = new StreetLoop(shape), position = new THREE.Vector3();
  const buses = busStops.map((s) => loop.along(s.side, s.x));
  const truck = new GasTruck({ position }, world);
  const list: { vehicle: Vehicle; stops: number[]; dwell: number; cruise: number; horn: number }[] = [
    { vehicle: truck, stops: truckStops.map((s) => loop.along(s.side, s.x)), dwell: 9, cruise: 5.5, horn: 420 },
    { vehicle: new CityBus({ position, route }, world), stops: buses, dwell: 7, cruise: 6.5, horn: 260 },
    ...coasters.map((c) => ({ vehicle: new Coaster({ position, ...c }, world), stops: buses, dwell: 5, cruise: 6.5, horn: 340 })),
  ];
  const traffic = new Traffic(loop, list.map((d, i) => ({ ...d, start: (i / list.length) * loop.length })));
  return { traffic, meshes: list.map((d) => d.vehicle.mesh), truck: truck.mesh };
}
