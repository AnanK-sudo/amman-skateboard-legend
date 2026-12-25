import type { Placement } from '@/world/assets/place';
import type { ZoneLayout } from './types';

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
    add({ id: i % 2 ? 'cars/Car_03' : 'cars/Car_05', x: x + dir * 3, z: z - 6.2, rotY: HALF_PI });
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
for (const x of [200, 216, 232, 248]) for (const s of [-1, 1]) add({ id: 'cityprops/StreetLight', x: x + s * 3, z: 28 + s * 6.4, rotY: s > 0 ? Math.PI : 0 });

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
