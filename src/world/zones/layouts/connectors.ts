import type { Placement, Rect } from '@/world/assets/place';
import type { Plant } from '@/world/foliage/plants';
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
/** A kicker that throws a rider over the parked beetle, and what stands in the far aisle */
export const JUMP = { x: 245.35, z: 4.6, height: 0.95 };
export const PAD = { x: 238, z: -23, long: 6 };
export const FLATBAR = { x: 224, z: -23, long: 7 };
/** Paving round the pitch, a square in front of it, and the path from the circle */
export const PAVED: Rect[] = [
  ...[-1, 1].map((s) => ({ x: PITCH.x, z: PITCH.z + s * (PITCH.d / 2 + 1.4), w: PITCH.w + 5.6, d: 2.8 })),
  ...[-1, 1].map((s) => ({ x: PITCH.x + s * (PITCH.w / 2 + 1.4), z: PITCH.z, w: 2.8, d: PITCH.d })),
  { x: 230, z: 45.3, w: 5, d: 3.4 }, { x: 230, z: 53.6, w: 45, d: 13.2 }, { x: 230, z: 88.05, w: 45, d: 8.5 },
  ...[-1, 1].map((s) => ({ x: 230 + s * 19.65, z: 72, w: 5.7, d: 23.6 })),
  // Round the basin
  { x: 230, z: 95.9, w: 48, d: 7.2 }, { x: 230, z: 136.4, w: 48, d: 4 }, ...[-1, 1].map((s) => ({ x: 230 + s * 22.2, z: 116.95, w: 3.6, d: 34.9 })),
];
/** Planters, each round a tree: how high their walls are and the earth in them, and how thick the walls */
export const PLANTER = { wall: 0.36, earth: 0.27, thick: 0.36 };
export const BEDS: Rect[] = [
  { x: 216, z: 56, w: 13, d: 6 }, { x: 245, z: 56, w: 13, d: 6 }, { x: 210.5, z: 72, w: 5, d: 11 }, { x: 214, z: 89, w: 11, d: 5 }, { x: 230, z: 89, w: 11, d: 5 }, { x: 246, z: 89, w: 11, d: 5 },
];

/** The basin south of the pitch: shallow enough to ride through, with a walk across it that is broken in the middle */
export const BASIN = {
  x: 230, z: 117, w: 40, d: 34, water: 0.09,
  /** The walk, and how much of it is missing */
  walk: { wide: 3.4, gap: 3.8 },
  /** Fountains: how high each throws, and how far from it the water lands */
  jets: [-1, 1].flatMap((s) => [[-9, 3.2], [0, 4.6], [9, 3.2]].map(([dz, high]) => ({ x: 230 + s * 10.5, z: 117 + dz, high, falls: 0.9 + high * 0.12 }))),
};

/** Grown, not modelled: palms down the long sides of the basin, olives and jacarandas in the garden south of it, cypresses along the wall */
export const GARDEN: Plant[] = [
  ...[-1, 1].flatMap((s) => [102, 110, 118, 126, 134].map((z): Plant => ({ kind: 'palm', x: BASIN.x + s * 25.6, z: z + s }))),
  ...[208, 219, 241, 252].map((x, i): Plant => ({ kind: i % 2 ? 'olive' : 'jacaranda', x, z: 143.5 + (i % 3) })),
  { kind: 'olive', x: 213.5, z: 148 }, { kind: 'olive', x: 224.6, z: 146 }, { kind: 'jacaranda', x: 246, z: 149 }, { kind: 'olive', x: 235.5, z: 149.5 },
  ...Array.from({ length: 13 }, (_, i): Plant => ({ kind: 'cypress', x: 204 + i * 4.4, z: 154 + (i % 2) * 0.7 })),
];
export const LAWNS: (Rect & { y: number })[] = [
  ...[-1, 1].map((s) => ({ x: BASIN.x + s * 25.7, z: 118, w: 3.2, d: 38, y: 0 })), { x: 230, z: 146.5, w: 52, d: 16, y: 0 },
  ...BEDS.map(({ x, z, w, d }) => ({ x, z, w: w - 0.6, d: d - 0.6, y: PLANTER.earth })),
];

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
// None where the road comes in, and the run-up to the kicker is clear
for (const i of [0, 1, 2.3, 3, 5]) { const a = (i + 0.5) * Math.PI / 3; add({ id: 'cityprops/StreetLight', x: EAST_CIRCLE.x + Math.sin(a) * 14, z: EAST_CIRCLE.z + Math.cos(a) * 14, rotY: a + Math.PI }); }
add({ id: 'trees/Tree_04_V', x: EAST_CIRCLE.x, y: 0.28, z: EAST_CIRCLE.z, scale: 0.42 });

// The car park, half full. Which bay, which row, which car, nose in or out
for (const [bay, row, car, out] of [[1, 0, 1, 0], [2, 0, 5, 0], [6, 0, 3, 1], [0, 1, 4, 1], [4, 1, 5, 0], [5, 1, 1, 0], [10, 1, 3, 0], [3, 2, 1, 1], [8, 2, 4, 0], [12, 2, 5, 1], [2, 3, 3, 0], [6, 3, 1, 1], [9, 3, 5, 0]]) {
  add({ id: `cars/Car_0${car}`, x: BAYS.x + (bay + 0.5) * BAY.wide, z: BAY_ROWS[row], rotY: out ? Math.PI : 0 });
}
// Left across two bays by somebody in a hurry: narrow enough to jump
add({ id: 'cars/Car_01', x: JUMP.x, z: -0.4, rotY: HALF_PI });
for (const [x, z, n] of [[225.1, -14.5, 6], [239.4, -14.5, 4], [214, 56, 4], [246, 56, 6], [211.5, 72, 6], [213, 88.5, 4], [230, 88.5, 4], [247, 88.5, 6]]) add({ id: `trees/Tree_0${n}_V`, x, y: z > 50 ? PLANTER.earth : 0, z, scale: 0.34 });
for (const [x, z, r] of [[224, -6.4, 0], [253.8, -23, 0], [223.6, 59.4, Math.PI], [236.4, 59.4, Math.PI]]) add({ id: 'cityprops/StreetLight', x, z, rotY: r });
add({ id: 'urban-street/metaltrashcan_closed', x: 234, z: 59.6 });
// The planters: clipped box along the street side, low enough to see over from a board, tufts of grass and low bushes over the rest
for (const { x, z, w, d } of BEDS) {
  const long = w > d, half = (long ? w : d) / 2, out = z < 60 ? -1 : 1, y = PLANTER.earth;
  for (let u = -half + 0.95; u <= half - 0.9; u += 1.2) add({ id: 'hedges/bush_long_summer', scale: 0.6, x: long ? x + u : x - 1.95, y, z: long ? z + out * (d / 2 - 0.55) : z + u, rotY: long ? 0 : HALF_PI });
  // Two loose rows, no two plants in line
  for (let i = 0, u = -half + 0.7; u < half - 0.6; i++, u += 0.72) {
    const over = (i % 2 ? 1.35 : 0.1) + Math.sin(i * 2.3 + x) * 0.35;
    add({ id: `trees/Grass_P00${1 + ((i * 3 + Math.round(x)) % 4)}`, x: long ? x + u : x + over, y, z: long ? z - out * over : z + u, rotY: i * 2 + x, scale: 0.42 + (i % 3) * 0.12 });
  }
}
// Somewhere to sit and watch
for (const x of [221.5, 238.5]) {
  add({ id: 'cityprops/Outdoor_Table', x, z: 50 });
  for (const s of [-1, 1]) add({ id: 'cityprops/Outdoor_Chair', x: x + s * 1.3, z: 50.2, rotY: s * HALF_PI });
}
for (const [x, z] of [[212.6, 66], [212.6, 78], [247.6, 66], [247.6, 78]]) add({ id: 'cityprops/StreetBench', x: x < 230 ? 213.6 : 246.6, z, rotY: x < 230 ? 0 : Math.PI });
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
