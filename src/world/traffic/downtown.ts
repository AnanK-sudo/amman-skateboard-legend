import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { CityBus } from '../objects/CityBus';
import { Coaster, type CoasterPaint } from '../objects/Coaster';
import { GasTruck } from '../objects/GasTruck';
import { KitCar, type KitCarConfig, type Models } from '../objects/KitCar';
import { BUS_STOPS, CIRCUIT, CROSSINGS, HAILS, TRUCK_STOPS, WIDE, type Stop } from './circuit';
import { Signal } from './Signals';
import { GroundShades, shadesOf } from '../objects/groundShade';
import { WheelFleet } from '../objects/wheels';
import { StreetPath } from './StreetPath';
import { Traffic, type Driver, type Manner } from './Traffic';

/** Heavy and patient, heavy and late, and everybody else */
const BUS: Manner = { pull: 1.2, brake: 1.5, headway: 1.3, react: 0.9, corner: 3.8, passes: false, flat: 15.5 };
const PICKUP: Manner = { pull: 1.4, brake: 1.7, headway: 1.3, react: 0.8, corner: 3.8, passes: false, flat: 15 };
const COASTER: Manner = { pull: 1.9, brake: 2.4, headway: 0.7, react: 0.45, corner: 4.4, passes: false, flat: 17 };
const CAR: Manner = { pull: 2.3, brake: 2.2, headway: 1.1, react: 0.6, corner: 4.6, passes: true, flat: 18 };
const TAXI: Manner = { pull: 2.9, brake: 2.8, headway: 0.7, react: 0.35, corner: 5, passes: true, flat: 19.5 };

const BUS_ROUTES = ['99  صويلح - رأس العين', '41  وسط البلد - الدوار التاسع'];
const COASTERS: { paint: CoasterPaint; route?: string }[] = [{ paint: 'white', route: 'عمّان - وادي السير' }, { paint: 'turquoise' }, { paint: 'yellow' }];
const CARS: (Omit<KitCarConfig, 'position'> & { cruise: number; horn: number; /** Too long to swing out round anybody */ waits?: boolean })[] = [
  { id: 'Car_04', taxi: true, cruise: 9, horn: 400 },
  { id: 'Car_03', cruise: 7.8, horn: 370 },
  { id: 'Car_05', tint: 0x8d3a35, cruise: 8.4, horn: 310 },
  { id: 'Car_04', taxi: true, cruise: 8.6, horn: 440 },
  { id: 'Car_02', cruise: 7, horn: 290, waits: true },
  { id: 'Car_01', cruise: 6.8, horn: 480 },
  { id: 'Car_03', tint: 0x4d5f74, cruise: 8.8, horn: 350 },
  { id: 'Car_04', taxi: true, cruise: 9.3, horn: 415 },
  { id: 'Car_01', tint: 0x9aa58c, cruise: 7.2, horn: 460 },
  { id: 'Car_05', cruise: 8, horn: 325 },
  { id: 'Car_03', tint: 0x2f3338, cruise: 9.1, horn: 335 },
  { id: 'Car_04', taxi: true, cruise: 8.3, horn: 425 },
  { id: 'Car_01', tint: 0xb9975f, cruise: 7.6, horn: 495 },
  { id: 'Car_05', tint: 0xd8d4c8, cruise: 8.2, horn: 300 },
];

/** The buses, the Coasters, the gas truck, the taxis and the rest, on one line through the whole town. Add the meshes after the bake: they move */
export function createDowntownTraffic(world: CANNON.World, models: Models = () => null): { traffic: Traffic; path: StreetPath; signals: Signal[]; meshes: THREE.Object3D[]; truck: THREE.Object3D; /** Once a picture: the wheels and the shade go where the traffic went */ follow: () => void } {
  const path = new StreetPath(CIRCUIT), position = new THREE.Vector3(), on = ({ x, z, way }: Stop) => path.near(x, z, way);
  const buses = BUS_STOPS.map(on), hails = HAILS.map(on), truck = new GasTruck({ position }, world);
  const big: Omit<Driver, 'start'>[] = [
    { vehicle: truck, stops: TRUCK_STOPS.map(on), dwell: 9, cruise: 5.5, horn: 420, manner: PICKUP },
    ...BUS_ROUTES.map((route, i) => ({ vehicle: new CityBus({ position, route, plate: 1 + i }, world), stops: buses, dwell: 7, cruise: 6.5, horn: 260 - i * 15, manner: BUS })),
    ...COASTERS.map((c, i) => ({ vehicle: new Coaster({ position, ...c, plate: 3 + i }, world), stops: buses, dwell: 5, cruise: 7.2 + i * 0.3, horn: 340 + i * 12, manner: COASTER })),
  ];
  let taxis = 0;
  const small: Omit<Driver, 'start'>[] = CARS.map(({ cruise, horn, waits, ...c }, i) => ({
    vehicle: new KitCar({ position, ...c, plate: 6 + i }, world, models), cruise, horn, manner: c.taxi ? TAXI : { ...CAR, passes: !waits },
    stops: c.taxi ? [hails[(taxis++ * 2) % hails.length]] : [], dwell: 4, hails: c.taxi,
  }));
  // The big ones spread out, everybody else in between
  const n = big.length + small.length, slots = big.map((_, i) => Math.floor((i * n) / big.length)), free = Array.from({ length: n }, (_, i) => i).filter((i) => !slots.includes(i));
  const list = [...big, ...small].map((d, i) => ({ ...d, start: ((i < big.length ? slots[i] : free[i - big.length]) / n) * path.length }));
  const signals = CROSSINGS.map((c, i) => new Signal(c, c.stops.map(on), i * 11, world));
  const traffic = new Traffic(path, list, WIDE.map(([from, to]) => [on(from), on(to)]), hails, signals);
  const fleet = new WheelFleet(list.flatMap(({ vehicle }) => vehicle.wheels ?? []));
  const shades = new GroundShades(traffic.vehicles.map(({ vehicle, half, back, front }) => ({
    of: vehicle.mesh, shades: shadesOf(half * 2, back, front, (vehicle.wheels ?? []).map(({ hub, radius, half: wide }) => ({ x: hub.position.x, z: hub.position.z, radius, half: wide }))),
  })));
  return {
    traffic, path, signals, meshes: [...list.map((d) => d.vehicle.mesh), ...signals.map((s) => s.mesh), ...fleet.meshes, shades.mesh], truck: truck.mesh,
    follow: () => { fleet.update(); shades.update(); },
  };
}
