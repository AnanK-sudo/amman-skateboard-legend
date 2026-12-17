import type { Placement, Rect } from '@/world/assets/place';
import type { ZoneLayout } from './types';

const P = (id: string, x: number, z: number, rotY = 0, scale = 1, y = 0): Placement => ({ id, x, z, rotY, scale, y });

const run = (id: string, x1: number, z1: number, x2: number, z2: number, step: number, rotY: number, ids: string[] = [id]): Placement[] => {
  const n = Math.max(1, Math.round(Math.hypot(x2 - x1, z2 - z1) / step));
  return Array.from({ length: n + 1 }, (_, i) => P(ids[i % ids.length], x1 + ((x2 - x1) * i) / n, z1 + ((z2 - z1) * i) / n, rotY));
};

const HALF = 27;
const FENCE = 'urban-walls/metalfence_both_sides_topbar';
const POLE = 'urban-walls/brick_wall_pole';
const HEDGES = ['hedges/bush_long_summer', 'hedges/bush_long_overgrown_summer', 'hedges/bush_long_summer', 'hedges/bush_tall_summer'];
const GATE_HALF = 2.7;

const fence: Placement[] = [
  ...run(FENCE, -25.65, -HALF, 25.65, -HALF, 2.7, 0),
  ...run(FENCE, -HALF, -25.65, -HALF, 25.65, 2.7, Math.PI / 2),
  ...run(FENCE, HALF, -25.65, HALF, 25.65, 2.7, Math.PI / 2),
  ...run(FENCE, -25.65, HALF, -GATE_HALF - 1.35, HALF, 2.7, 0),
  ...run(FENCE, GATE_HALF + 1.35, HALF, 25.65, HALF, 2.7, 0),
  P(POLE, -HALF, -HALF), P(POLE, HALF, -HALF), P(POLE, -HALF, HALF), P(POLE, HALF, HALF),
  P(POLE, -GATE_HALF, HALF), P(POLE, GATE_HALF, HALF),
];

const IN = 25.9;
const hedges: Placement[] = [
  ...run('', -24.5, -IN, 24.5, -IN, 2.05, 0, HEDGES),
  ...run('', -IN, -23.5, -IN, 23.5, 2.05, Math.PI / 2, HEDGES),
  ...run('', IN, -23.5, IN, 23.5, 2.05, Math.PI / 2, HEDGES),
  ...run('', -24.5, IN, -GATE_HALF - 1.6, IN, 2.05, 0, HEDGES),
  ...run('', GATE_HALF + 1.6, IN, 24.5, IN, 2.05, 0, HEDGES),
];

const trees: Placement[] = [
  P('trees/Tree_02_V', -23, -21, 0, 0.38), P('trees/Tree_03_V', 22, -22, 1, 0.4),
  P('trees/Tree_04_V', -22, 22, 2, 0.3), P('trees/Tree_05_V', 23, 22, 3, 0.38),
  P('trees/Tree_06_V', 24, -12, 4, 0.3), P('trees/Tree_07_V', -23, 15, 5, 0.3),
  P('trees/Tree_05_V', 23, 13, 1, 0.4), P('trees/Tree_01_V', -23, -13, 2, 0.4),
  P('trees/Tree_02_V', -31, -10, 0, 0.38), P('trees/Tree_03_V', 31, 10, 2, 0.38),
  P('trees/Tree_04_V', 31, -18, 3, 0.38), P('trees/Tree_05_V', -31, 18, 4, 0.38),
  P('trees/Tree_06_V', -31, 0, 1, 0.4), P('trees/Tree_07_V', 31, -2, 2, 0.4),
  P('trees/Tree_05_V', 12, -31, 0, 0.38), P('trees/Tree_01_V', -14, -31, 3, 0.38),
  P('trees/Tree_02_V', 0, -32, 4, 0.5),
];

const furniture: Placement[] = [
  P('cityprops/StreetBench', -22, -17, Math.PI / 2), P('cityprops/StreetBench', -22, -20, Math.PI / 2),
  P('cityprops/StreetBench', 22, -16, -Math.PI / 2), P('cityprops/StreetBench', 22, -19, -Math.PI / 2),
  P('cityprops/StreetBench', -22, 18, Math.PI / 2), P('cityprops/StreetBench', 22, 18, -Math.PI / 2),
  P('cityprops/StreetBench', -17, 23, Math.PI), P('cityprops/StreetBench', 17, 23, Math.PI),
  P('urban-street/busstop_bench_long', -14, -22, Math.PI / 2), P('urban-street/busstop_bench_long', 14, -22, -Math.PI / 2),
  P('cityprops/Plastic_Trash_Bin', -22, -15), P('cityprops/Plastic_Trash_Bin', 22, -14.5),
  P('urban-street/trash_can', -24, -15.5), P('urban-street/trash_can_alt1', 22, -21.5),
  P('urban-street/trash_can_overflowing', -22, 16), P('urban-street/trash_can_alt2', 22, 16.2),
  P('urban-street/metaltrashcan_closed', -20, 23), P('urban-street/metaltrashcan_open_filled', 20, 23),
  P('urban-street/trash_can_full', -3.5, 23.5), P('urban-street/trash_can_alt1_overflowing', 3.5, 23.5),
  P('cityprops/Portaloo', 23, -24, Math.PI), P('cityprops/Portaloo', -19, -24, 0),
  P('cityprops/StreetLight', -23, -9, 0), P('cityprops/StreetLight', 23, -11, 0),
  P('cityprops/StreetLight', -23, 12, 0), P('cityprops/StreetLight', 24, 13, 0),
  P('cityprops/StreetLight', -14, 24, 0), P('cityprops/StreetLight', 14, 24, 0),
  P('cityprops/StreetLight', -14, -24, 0), P('cityprops/StreetLight', 15, -25, 0),
  P('cityprops/StreetLight', 7.5, 24.5, 0), P('cityprops/StreetLight', -7.5, 24.5, 0),
  P('urban-street/dumpster_trashpile_1', 25, 21, Math.PI / 2),
  P('urban-street/trashbag_1_blue', 23.8, 23.2), P('urban-street/trashbag_2_white', 24.2, 19.5),
  P('urban-street/trashbag_3_red', 22.5, 22.5, 0.5), P('urban-street/trashpile_1', 9, 22.5),
  P('urban-street/trashpile_2', -10, 22), P('urban-street/trashpile_1', -18, -23, 1),
  P('urban-street/trashpile_2_006', 18, 21, 2), P('urban-street/trashpile_1', 5, -26),
  P('urban-street/Construction_cone', -17, 21), P('urban-street/Traffic_cone_round', -16.2, 21.4),
  P('urban-street/Traffic_cone_square', 17, 21.2),
];

const entrance: Placement[] = [
  P('urban-street/retro_bollard', -1.4, 29.5), P('urban-street/retro_bollard', 1.4, 29.5),
  P('urban-street/retro_bollard', -4.2, 29.5), P('urban-street/retro_bollard', 4.2, 29.5),
  P('urban-street/simple_bollard', -2.9, 25.4), P('urban-street/simple_bollard', 2.9, 25.4),
  P('plants/pot5', -4, 25.9), P('plants/pot5', 4, 25.9), P('plants/Bird_of_paradise_single', -4.6, 26.3),
  P('plants/Bird_of_paradise_single', 4.6, 26.3), P('plants/sanseveria', -3.5, 28.3),
  P('plants/sanseveria', 3.5, 28.3), P('plants/pot', -6.5, 28.4), P('plants/pot2', 6.5, 28.4),
  P('plants/calathea', -7.2, 28.2), P('plants/pot3', 7.2, 28.2),
  P('plants/Bird_of_paradise_cluster_2', -9, 28.3), P('plants/Bird_of_paradise_cluster_1', 9, 28.3),
  P('urban-street/trash_can_alt2_open', -11, 29), P('urban-street/metaltrashcan_beaten', 11, 29),
  P('cityprops/StreetLight', -12, 30), P('cityprops/StreetLight', 12, 30, Math.PI),
  P('cityprops/StreetBench', -17, 29.5, Math.PI / 2), P('cityprops/StreetBench', 17, 29.5, -Math.PI / 2),
  P('cityprops/StreetLight', -26, 30), P('cityprops/StreetLight', 26, 30, Math.PI),
  P('urban-street/trashbag_1', -20, 30), P('urban-street/trashbag_2_red', 21, 30.2),
];

const cars: Placement[] = [
  P('cars/Car_01', -15, 34, Math.PI / 2, 1, 0.02), P('cars/Car_03', 10, 33.5, -Math.PI / 2, 1, 0.02),
  P('cars/Car_04', 24, 34, Math.PI / 2, 1, 0.02),
];

const nature: Placement[] = [
  P('trees/Rock_07', -26.8, -24, 0.4, 0.3), P('trees/Rock_08', 26.5, -25, 1.2, 0.3), P('trees/Rock_05', -26.5, 20, 2, 0.15),
  P('trees/Rock_06', 26.4, 5, 0.3, 0.12), P('trees/Rock_08', 30, 25, 0.8, 0.3), P('trees/Rock_07', -31, -22, 0.1, 0.3),
  P('trees/Rock_05', 33, -8, 0.3, 0.3), P('trees/Rock_06', -33, 8, 0.9, 0.3), P('trees/Rock_07', 7, -29.5, 0.2, 0.3),
  P('trees/Grass_P001', -24.5, -24.5, 0, 0.8), P('trees/Grass_P002', 24.5, -24.8, 1, 0.8), P('trees/Grass_P003', -24.5, 24, 2, 0.8),
  P('trees/Grass_P004', 24.5, 24.5, 3, 0.8), P('trees/Grass_P005', -24.5, 14, 0, 0.4), P('trees/Grass_P006', 24.5, -8, 1, 0.4),
  P('trees/Grass_P005', 24.8, 8, 2, 0.4), P('trees/Grass_P006', -24.8, -10, 3, 0.4), P('trees/Grass_P001', -10, -25, 0, 0.8),
  P('trees/Grass_P002', 10, -25, 1, 0.8), P('trees/Grass_P003', 28.5, 12, 2, 1), P('trees/Grass_P004', -28.5, -14, 3, 1),
  P('trees/Grass_P005', 29, -4, 0, 0.5), P('trees/Grass_P006', -29, 6, 1, 0.5), P('trees/Grass_P001', 30, 18, 2, 1),
  P('trees/Grass_P002', -30, -20, 3, 1), P('trees/Grass_P003', 29, -24, 0, 1), P('trees/Grass_P004', -29, 24, 1, 1),
];

const BLOCKS = ['elbo-buildings/Building_03', 'elbo-buildings/Building_08', 'urban-buildings/flat_square_brick', 'elbo-buildings/Building_04', 'elbo-buildings/Building_09', 'urban-buildings/flat_square_concrete', 'elbo-buildings/Building_07', 'elbo-buildings/Building_05'];
const SCALES = [0.9, 1.1, 0.85, 1, 1.15, 0.95, 1.05, 0.8];
const city: Placement[] = [
  ...[-45, -15, 15, 45].map((x, i) => P(BLOCKS[i], x, -48, 0, SCALES[i])),
  ...[-45, -15, 15, 45].map((x, i) => P(BLOCKS[i + 4], x, 58, Math.PI, SCALES[i + 4])),
  ...[-20, 6].map((z, i) => P(BLOCKS[i + 2], -52, z, Math.PI / 2, SCALES[i + 2])),
  ...[-20, 12].map((z, i) => P(BLOCKS[i + 5], 52, z, -Math.PI / 2, SCALES[i + 5])),
];

export const SKATE_PARK_LAYOUT: ZoneLayout = {
  placements: [...fence, ...hedges, ...trees, ...furniture, ...entrance, ...cars, ...nature, ...city],
  keepClear: [
    { x: 9.5, z: 20.6, w: 13, d: 3.4 },
    { x: 0, z: -17.5, w: 23, d: 14 },
    { x: 6, z: -12, w: 8, d: 8 },
    { x: -18, z: 0, w: 15, d: 15 },
    { x: 18, z: 0, w: 8, d: 20 },
    { x: 10, z: 10, w: 7, d: 7 },
    { x: -8, z: 12, w: 8, d: 6 },
    { x: 12, z: -8, w: 6, d: 8 },
    { x: -12, z: 8, w: 7, d: 8 },
    { x: 12, z: 8, w: 7, d: 8 },
    { x: 0, z: 0, w: 8, d: 9 },
    { x: 5, z: 3, w: 10, d: 10 },
    { x: -5, z: 5, w: 8, d: 8 },
    { x: -8, z: 15, w: 10, d: 5 },
    { x: 0, z: 18, w: 9, d: 5 },
    { x: 8, z: 15, w: 6, d: 6 },
    { x: -10, z: -8, w: 11, d: 11 },
    { x: 0, z: 8, w: 8, d: 8 },
  ],
  cameras: [
    { pos: [-3, 2.2, 15], target: [2, 0.8, -8] },
    { pos: [-5, 2.6, 38.5], target: [3, 1.5, 12] },
    { pos: [0, 50, 62], target: [0, 0, 8] },
    { pos: [-24, 1.0, 24], target: [-24, 1.2, -10] },
  ],
};
