import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { CityBus } from '../objects/CityBus';
import { Coaster } from '../objects/Coaster';
import { GasTruck } from '../objects/GasTruck';
import { KitCar, type KitCarConfig, type Models } from '../objects/KitCar';
import { STREET_SPOT_TRAFFIC } from '../zones/layouts/streetSpot';
import { StreetLoop } from './StreetLoop';
import { Traffic, type Driver, type Manner } from './Traffic';

/** Heavy and patient, heavy and late, and everybody else */
const BUS: Manner = { pull: 1.2, brake: 1.5, headway: 1.3, react: 0.9, corner: 3.8, passes: false };
const PICKUP: Manner = { pull: 1.4, brake: 1.7, headway: 1.3, react: 0.8, corner: 3.8, passes: false };
const COASTER: Manner = { pull: 1.9, brake: 2.4, headway: 0.7, react: 0.45, corner: 4.4, passes: false };
const CAR: Manner = { pull: 2.3, brake: 2.2, headway: 1.1, react: 0.6, corner: 4.6, passes: true };
const TAXI: Manner = { pull: 2.9, brake: 2.8, headway: 0.7, react: 0.35, corner: 5, passes: true };

const CARS: (Omit<KitCarConfig, 'position'> & { cruise: number; horn: number; /** Too long to swing out round anybody */ waits?: boolean })[] = [
  { id: 'Car_04', taxi: true, cruise: 9, horn: 400 },
  { id: 'Car_03', cruise: 7.8, horn: 370 },
  { id: 'Car_05', tint: 0x8d3a35, cruise: 8.4, horn: 310 },
  { id: 'Car_04', taxi: true, cruise: 8.6, horn: 440 },
  { id: 'Car_02', cruise: 7, horn: 290, waits: true },
  { id: 'Car_01', cruise: 6.8, horn: 480 },
];

/** The buses, the Coasters, the gas truck, the taxis and the rest, going round the plaza. Add the meshes after the bake: they move */
export function createDowntownTraffic(world: CANNON.World, models: Models = () => null): { traffic: Traffic; meshes: THREE.Object3D[]; truck: THREE.Object3D } {
  const { loop: shape, busStops, truckStops, route, coasters } = STREET_SPOT_TRAFFIC;
  const loop = new StreetLoop(shape), position = new THREE.Vector3();
  const buses = busStops.map((s) => loop.along(s.side, s.x));
  const truck = new GasTruck({ position }, world);
  const big: Omit<Driver, 'start'>[] = [
    { vehicle: truck, stops: truckStops.map((s) => loop.along(s.side, s.x)), dwell: 9, cruise: 5.5, horn: 420, manner: PICKUP },
    { vehicle: new CityBus({ position, route }, world), stops: buses, dwell: 7, cruise: 6.5, horn: 260, manner: BUS },
    ...coasters.map((c) => ({ vehicle: new Coaster({ position, ...c }, world), stops: buses, dwell: 5, cruise: 7.2, horn: 340, manner: COASTER })),
  ];
  const small: Omit<Driver, 'start'>[] = CARS.map(({ cruise, horn, waits, ...c }, i) => ({
    vehicle: new KitCar({ position, ...c }, world, models), cruise, horn, manner: c.taxi ? TAXI : { ...CAR, passes: !waits },
    stops: c.taxi ? [loop.along(i ? 'north' : 'south', i ? -14 : 4)] : [], dwell: 4, hails: c.taxi,
  }));
  // A big one, a small one, and so on round the block
  const list = [...big, ...small], order = list.map((_, i) => (i < big.length ? i * 2 : i - big.length < big.length ? (i - big.length) * 2 + 1 : i));
  const traffic = new Traffic(loop, list.map((d, i) => ({ ...d, start: (order[i] / list.length) * loop.length })), [loop.along('north', shape.x1 - shape.r), loop.along('south', shape.x1 - shape.r)]);
  return { traffic, meshes: list.map((d) => d.vehicle.mesh), truck: truck.mesh };
}
