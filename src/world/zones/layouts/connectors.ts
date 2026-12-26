import type { Placement } from '@/world/assets/place';
import type { ZoneLayout } from './types';
import { EAST_CIRCLE } from '@/world/traffic/circuit';

// World coordinates. Downtown (Street Spot) sits at the origin with its roads at z = +/-28;
// the east boulevard runs along z = 28 to the Skate Park, the west one along z = -28 to Old Amman's east gate.
const HALF_PI = Math.PI / 2;
const ROAD = 'urban-roads/road_1_straight_no_sides';
const SIDE = 'urban-roads/road_side_full_25';
const ROAD_Y = -0.12;
const SIDE_Y = -0.15;
const SW = 0.25;

/** Edge of the ground plate under the whole world, less a margin */
export const WORLD_LIMITS = { x0: -275, x1: 265, z0: -165, z1: 185 };

/** The football pitch south of the circle, its length along x */
export const PITCH = { x: 230, z: 72, w: 28, d: 18 };
/** The car park north of it: rows of bays along x, the first line at x */
export const BAY = { wide: 2.9, deep: 5 };
export const BAYS = { x: 212, count: 14 };
export const BAY_ROWS = [0, -12, -17, -29];
/** Kerbs where the two middle rows meet, and the benches either side of the pitch */
export const STOPS = [218, 232.3, 246.6].map((x) => ({ x, z: -14.5, length: 11 }));
export const BENCHES = [-1, 1].flatMap((s) => [-7, 7].map((dx) => ({ x: PITCH.x + dx, z: PITCH.z + s * 10.6, length: 9 })));

const placements: Placement[] = [];
const add = (p: Placement) => { placements.push(p); };

function boulevard(xs: number[], walkXs: number[], z: number, dir: 1 | -1): void {
  for (const x of xs) add({ id: ROAD, x, y: ROAD_Y, z, rotY: HALF_PI });
  for (const x of walkXs) {
    add({ id: SIDE, x, y: SIDE_Y, z: z + 10.6, rotY: HALF_PI });
    add({ id: SIDE, x, y: SIDE_Y, z: z - 10.6, rotY: HALF_PI });
  }
  for (const x of walkXs.flatMap((w) => [w - 6, w + 2])) {
    add({ id: 'cityprops/StreetLight', x, y: SW, z: z + 9.2, rotY: Math.PI });
    add({ id: 'cityprops/StreetLight', x, y: SW, z: z - 9.2 });
  }
  walkXs.forEach((x, i) => {
    add({ id: 'trees/Tree_04_V', x: x - 2, y: SW, z: z + 11.8, scale: 0.32 });
    add({ id: 'trees/Tree_06_V', x: x + 5, y: SW, z: z - 11.8, scale: 0.3 });
    add({ id: 'cityprops/StreetBench', x: x + 1, y: SW, z: z + 11.6, rotY: HALF_PI });
    add({ id: 'urban-street/metaltrashcan_closed', x: x - 4.5, y: SW, z: z - 11.4 });
    // None in front of Old Amman's gate, where the buses turn
    if (dir > 0 || i === 0) add({ id: i % 2 ? 'cars/Car_03' : 'cars/Car_05', x: x + dir * 3, z: z - 6.2, rotY: HALF_PI });
  });
}

boulevard([78, 94, 110], [78, 94], 28, 1);
boulevard([-78, -94, -110, -126], [-78, -94], -28, -1);

add({ id: 'elbo-buildings/Building_07', x: 80, z: 53, rotY: Math.PI, scale: 0.9 });
add({ id: 'elbo-buildings/Building_01', x: -92, z: -56, scale: 0.8 });
add({ id: 'urban-buildings/flat_square_concrete', x: -90, z: -1, scale: 0.9 });
add({ id: 'urban-street/Jersey_barrier', x: -100, z: -16.2 });
add({ id: 'urban-street/Jersey_barrier', x: 100, z: 16.2 });

// The street south to the Wadi
for (const z of [40, 52, 64]) add({ id: 'cityprops/StreetLight', x: z === 52 ? 116.4 : 125.6, z, rotY: z === 52 ? HALF_PI : -HALF_PI });
add({ id: 'cars/Car_01', x: 118.2, z: 58 });

// The far east end: trees and parked cars up to the wall at the edge of town
[-60, -42, -20, 2, 14, 44, 58, 78, 98, 118].forEach((z, i) => {
  add({ id: i % 2 ? 'trees/Tree_04_V' : 'trees/Tree_06_V', x: 261.5, z, scale: 0.34 + (i % 3) * 0.05 });
  if (i % 3 === 1) add({ id: i % 2 ? 'cars/Car_01' : 'cars/Car_04', x: 256.5, z: z + 6 });
});
for (const x of [186, 202]) for (const s of [-1, 1]) add({ id: 'cityprops/StreetLight', x: x + s * 3, z: 28 + s * 6.4, rotY: s > 0 ? Math.PI : 0 });
// None where the road comes in
for (const i of [0, 1, 2, 3, 5]) { const a = (i + 0.5) * Math.PI / 3; add({ id: 'cityprops/StreetLight', x: EAST_CIRCLE.x + Math.sin(a) * 14, z: EAST_CIRCLE.z + Math.cos(a) * 14, rotY: a + Math.PI }); }
add({ id: 'trees/Tree_04_V', x: EAST_CIRCLE.x, y: 0.28, z: EAST_CIRCLE.z, scale: 0.42 });

// The car park, half full. Which bay, which row, which car, nose in or out
for (const [bay, row, car, out] of [[1, 0, 1, 0], [2, 0, 5, 0], [6, 0, 3, 1], [11, 0, 1, 0], [0, 1, 4, 1], [4, 1, 5, 0], [5, 1, 1, 0], [10, 1, 3, 0], [3, 2, 1, 1], [8, 2, 4, 0], [12, 2, 5, 1], [2, 3, 3, 0], [6, 3, 1, 1], [9, 3, 5, 0]]) {
  add({ id: `cars/Car_0${car}`, x: BAYS.x + (bay + 0.5) * BAY.wide, z: BAY_ROWS[row], rotY: out ? Math.PI : 0 });
}
for (const [x, z, n] of [[209, 0, 4], [209, -29, 6], [225.1, -14.5, 6], [239.4, -14.5, 4], [213, 57, 4], [247, 57, 6], [211.5, 72, 6], [213, 88, 4], [230, 87.5, 4], [248, 88, 6]]) add({ id: `trees/Tree_0${n}_V`, x, z, scale: 0.34 });
for (const [x, z, r] of [[224, -6.4, 0], [240, -22.6, 0], [222, 57.5, Math.PI], [238, 57.5, Math.PI]]) add({ id: 'cityprops/StreetLight', x, z, rotY: r });
add({ id: 'urban-street/metaltrashcan_closed', x: 230, z: 60.6 });
add({ id: 'urban-street/dumpster_open', x: 209, z: -20, rotY: HALF_PI });

export const CONNECTORS_LAYOUT: ZoneLayout = {
  placements,
  keepClear: [
    { x: 94, z: 28, w: 48, d: 12 },
    { x: -102, z: -28, w: 64, d: 12 },
    { x: 121.6, z: 50, w: 5, d: 36 },
  ],
  cameras: [
    { pos: [0, 170, 190], target: [0, 0, -10] },
    { pos: [-40, 120, 120], target: [-140, 0, -20] },
    { pos: [40, 120, 120], target: [140, 0, 10] },
    { pos: [20, 340, 21], target: [20, 0, 20] },
  ],
};
