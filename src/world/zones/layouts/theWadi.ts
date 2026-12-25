import type { Placement } from '@/world/assets/place';
import { ART_WALLS } from '@/world/artWalls';
import type { ZoneLayout } from './types';

const P = (id: string, x: number, z: number, rotY = 0, scale = 1, y = 0): Placement => ({ id, x, z, rotY, scale, y });
const HALF_PI = Math.PI / 2;
/** Middle of the painted wall */
const ART_X = ART_WALLS.wadi.x;

const run = (ids: string[], x1: number, z1: number, x2: number, z2: number, step: number, rotY: number): Placement[] => {
  const n = Math.max(1, Math.round(Math.hypot(x2 - x1, z2 - z1) / step));
  return Array.from({ length: n + 1 }, (_, i) => P(ids[i % ids.length], x1 + ((x2 - x1) * i) / n, z1 + ((z2 - z1) * i) / n, rotY));
};

/** The fence: half its size, and half the gate in its north side */
const X = 43, Z = 31, GATE = 4.05;
const FENCE = ['urban-walls/metalfence_both_sides_topbar'];
const POLE = 'urban-walls/brick_wall_pole';
const fence: Placement[] = [
  ...run(FENCE, -X + 1.35, Z, X - 1.35, Z, 2.7, 0),
  ...run(FENCE, -X, -Z + 1.35, -X, Z - 1.35, 2.7, HALF_PI),
  ...run(FENCE, X, -Z + 1.35, X, Z - 1.35, 2.7, HALF_PI),
  ...run(FENCE, -X + 1.35, -Z, -GATE - 1.35, -Z, 2.7, 0),
  ...run(FENCE, GATE + 1.35, -Z, X - 1.35, -Z, 2.7, 0),
  ...[[-X, -Z], [X, -Z], [-X, Z], [X, Z], [-GATE, -Z], [GATE, -Z]].map(([x, z]) => P(POLE, x, z)),
];

const HEDGES = ['hedges/bush_long_summer', 'hedges/bush_tall_summer', 'hedges/bush_long_overgrown_summer'];
const green: Placement[] = [
  ...run(HEDGES, -40, 29.6, 40, 29.6, 2.05, 0),
  ...run(HEDGES, -41.6, -26, -41.6, 26, 2.05, HALF_PI),
  ...run(HEDGES, 41.7, 8, 41.7, 26, 2.05, HALF_PI),
  P('trees/Tree_02_V', -40.8, 28, 0, 0.38), P('trees/Tree_05_V', -40.8, 16, 1, 0.38), P('trees/Tree_06_V', 9.8, 28.2, 4, 0.3),
  P('trees/Tree_03_V', 17.2, 28.2, 2, 0.38), P('trees/Tree_04_V', 39.6, 13, 3, 0.34), P('trees/Tree_07_V', 39.6, 28.2, 5, 0.32),
  P('trees/Tree_05_V', -8, -29.5, 1, 0.36), P('trees/Tree_01_V', 7.6, -29.5, 2, 0.38), P('trees/Tree_06_V', 17.5, 9.8, 2, 0.28),
  P('trees/Tree_04_V', 33.5, 9.2, 0, 0.3),
  ...[[-48, -26, 2], [-48, -4, 5], [-48, 14, 3], [48, -20, 7], [48, 2, 1], [48, 22, 4], [-30, 35, 6], [-8, 35, 2], [16, 35, 3], [36, 35, 5]]
    .map(([x, z, n]) => P(`trees/Tree_0${n}_V`, x, z, n, 0.38)),
  ...[[-41, 20], [41, 18], [10.5, 26], [18, 26.5], [-9.5, -28.5], [6.4, -28], [-46, -14], [46, 10], [-20, 33.4], [24, 33.6], [4, 33.2]]
    .map(([x, z], i) => P(`trees/Grass_P00${(i % 6) + 1}`, x, z, i, 0.8)),
  P('trees/Rock_07', -41, -29.6, 0.4, 0.3), P('trees/Rock_08', 41.4, 29, 1.2, 0.3), P('trees/Rock_05', 9.6, 24, 2, 0.12), P('trees/Rock_06', -47, 28, 0.3, 0.3),
];

/** On the terrace, 1.26 up */
const T = 1.26;
const furniture: Placement[] = [
  // Looking out over the course from the back of the terrace
  ...[-30, -20, -8, 4].map((x) => P('cityprops/StreetBench', x, 27.2, HALF_PI, 1, T)),
  P('cityprops/Plastic_Trash_Bin', -17.5, 27.3, 0, 1, T), P('cityprops/Plastic_Trash_Bin', 6, 27.3, 0, 1, T),
  P('plants/pot5', -28, 27.3, 0, 1.3, T), P('plants/Bird_of_paradise_single', -28, 27.3, 0, 1.2, T),
  P('plants/pot5', -5.6, 27.3, 0, 1.3, T), P('plants/sanseveria', -5.6, 27.3, 0, 1.1, T),
  P('cityprops/Outdoor_Table', -35.4, 26.6, 0, 1, T), P('cityprops/Outdoor_Chair', -35.4, 25, 0, 1, T),
  // Round the floor
  P('cityprops/StreetBench', -5.5, -27, HALF_PI), P('cityprops/StreetBench', 5.5, -28.7, HALF_PI),
  P('urban-street/busstop_bench_long', 40.2, 17, 0), P('urban-street/busstop_bench_long', 40.2, 23, 0),
  P('cityprops/Portaloo', 39.6, 9.4, -HALF_PI), P('urban-street/trash_can', 40.3, 20), P('urban-street/trash_can_alt1', -7.6, -27.4),
  P('urban-street/trash_can_overflowing', 7.8, -27), P('urban-street/trashpile_1', 17.6, 28.8, 1), P('cityprops/ATM', 7.9, -30, 0),
  P('urban-street/Construction_cone', 10.2, 9.8), P('urban-street/Traffic_cone_round', 11, 8.9),
  // Lamps, in pairs down the sides and along the terrace
  ...[-28, -10, 8].map((x) => P('cityprops/StreetLight', x, 28.6, Math.PI)),
  P('cityprops/StreetLight', -40.6, -12, HALF_PI), P('cityprops/StreetLight', -40.6, 6, HALF_PI), P('cityprops/StreetLight', 41, -14, -HALF_PI),
  P('cityprops/StreetLight', 41, 2, -HALF_PI), P('cityprops/StreetLight', 28, 28.6, Math.PI), P('cityprops/StreetLight', 18.2, 13.2), P('cityprops/StreetLight', 38, 13.2),
  P('cityprops/StreetLight', -11.6, -29.4), P('cityprops/StreetLight', 24, -29.6), P('cityprops/StreetLight', -26, -29.6), P('cityprops/StreetLight', 38, -29.6),
];

const street: Placement[] = [
  ...[-2, 2].map((x) => P('urban-street/retro_bollard', x, -32.2)),
  ...[-6, 6].flatMap((x) => [P('plants/pot5', x, -32, 0, 1.3), P('plants/Bird_of_paradise_single', x, -32, 0, 1.2)]),
  ...[-46, -30, -14, 14, 30, 46].map((x) => P('cityprops/StreetLight', x, -34.8)),
  ...[-38, -22, 22, 38].map((x) => P('cityprops/StreetBench', x, -32.2, HALF_PI)),
  P('cars/Car_03', -26, -37, HALF_PI), P('cars/Car_01', -14, -37, HALF_PI), P('cars/Car_05', 18, -37, -HALF_PI), P('cars/Car_04', 34, -42.6, HALF_PI),
  P('urban-street/busstop_clean_bench', -36, -33.4, Math.PI / 2), P('urban-street/dumpster_lid_closed_blue', 44, -33.6, HALF_PI, 0.7),
  P('cityprops/CityMailBox', 10, -34.4), P('urban-street/trash_can_alt2', -9, -34.4), P('cityprops/Payphone', 12, -34.4),
];

const city: Placement[] = [
  ...([['elbo-buildings/Building_04', -44, 1], ['elbo-buildings/Building_08', -20, 1.1], ['urban-buildings/flat_square_concrete', 0, 0.9], ['elbo-buildings/Building_03', 22, 1], ['elbo-buildings/Building_09', 46, 1.15]] as const)
    .map(([id, x, s]) => P(id, x, 48, Math.PI, s)),
  ...([['urban-buildings/flat_square_brick', -20, 0.9], ['elbo-buildings/Building_07', 6, 1]] as const).map(([id, z, s]) => P(id, -62, z, HALF_PI, s)),
  ...([['elbo-buildings/Building_05', -14, 0.85], ['urban-buildings/flat_square_concrete_alt', 14, 0.85]] as const).map(([id, z, s]) => P(id, 62, z, -HALF_PI, s)),
];

export const THE_WADI_LAYOUT: ZoneLayout = {
  placements: [...fence, ...green, ...furniture, ...street, ...city],
  keepClear: [
    // Spawn, the stairs and the way from the gate
    { x: -1, z: 25, w: 8, d: 4 }, { x: 0, z: 10, w: 8, d: 20 }, { x: 0, z: -14, w: 7, d: 33 },
    // Bowl, vert, rollers
    { x: 25, z: -11, w: 30, d: 34 }, { x: 25, z: 9, w: 8, d: 10 }, { x: 28, z: 20.5, w: 17.4, d: 10 }, { x: 13, z: 19, w: 4, d: 18 },
    { x: 7.5, z: -11, w: 5, d: 34 },
    // Pocket, funbox, rail, ledge, wall
    { x: -37.5, z: -8.5, w: 3, d: 39 }, { x: -26, z: -26.5, w: 24, d: 3 }, { x: -20, z: -4, w: 28, d: 34 }, { x: ART_X, z: 13, w: 10, d: 2.6 },
    // Along the terrace
    { x: -13, z: 21.5, w: 41, d: 9 },
  ],
  cameras: [
    { pos: [-1, 4.2, 28], target: [2, 0, -10] },
    { pos: [6, 5, -14], target: [26, 0, -10] },
    { pos: [0, 46, 58], target: [0, 0, 0] },
    { pos: [-33, 3, -21], target: [-6, 0.5, 8] },
  ],
};
