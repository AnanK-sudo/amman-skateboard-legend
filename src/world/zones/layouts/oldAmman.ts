import type { Placement, Rect } from '@/world/assets/place';
import type { Roof } from '@/world/objects/RoofGear';
import type { ZoneLayout } from './types';

export interface BuildingSpec { x: number; z: number; w: number; h: number; d: number; color: number; rotY: number; y0: number }
export interface MinaretSpec { x: number; z: number; h: number; y0: number }

const NORTH_FRONT = -28.5;
const SOUTH_FRONT = 26.5;
const WEST_FRONT = -27.5;
const NORTH_PLATEAU = 12;
const SOUTH_PLATEAU = 10;

type Row = [number, number, number, number, number];

/** The terraces cut into the hills above the first row */
const WEST_TERRACE = 14;
const NORTH_TOP = 20;

const north = (rows: Row[], y0 = 0, zc = 0): BuildingSpec[] =>
  rows.map(([x, w, h, d, color]) => ({ x, z: zc || NORTH_FRONT - d / 2, w, h, d, color, rotY: 0, y0 }));
const south = (rows: Row[], y0 = 0, front = SOUTH_FRONT): BuildingSpec[] =>
  rows.map(([x, w, h, d, color]) => ({ x, z: front + d / 2, w, h, d, color, rotY: Math.PI, y0 }));
const west = (rows: Row[], y0 = 0, front = WEST_FRONT): BuildingSpec[] =>
  rows.map(([z, w, h, d, color]) => ({ x: front - d / 2, z, w, h, d, color, rotY: Math.PI / 2, y0 }));

export const OLD_AMMAN_BUILDINGS: BuildingSpec[] = [
  ...north([
    [-30, 10, 12, 9, 0xe0d0b0], [-20, 10, 8, 8, 0xd4c4a0], [-8, 12, 11, 9, 0xe0d0b0], [4, 9, 7, 8, 0xd0c09a],
    [16, 11, 10, 8, 0xc8b890], [26, 8, 6, 7, 0xd4c4a0], [35, 9, 8, 8, 0xc8b890],
  ]),
  ...north([[-15, 14, 6, 10, 0xd4c4a0], [10, 12, 7, 10, 0xdccead], [28, 10, 5, 9, 0xd0c09a]], NORTH_PLATEAU, -41),
  ...north([[-27, 8, 6, 8, 0xc8b890], [-2, 10, 6, 8, 0xd0c09a], [20, 6, 7, 8, 0xe0d0b0]], NORTH_PLATEAU, -41),
  ...north([[-38, 10, 6, 8, 0xdccead], [-24, 8, 9, 8, 0xe0d0b0], [-7, 12, 6, 8, 0xc8b890], [9, 9, 8, 8, 0xd4c4a0], [24, 11, 6, 8, 0xe0d0b0], [38, 9, 9, 8, 0xd0c09a]], NORTH_TOP, -53),
  ...west([[-28, 9, 6, 6.5, 0xd4c4a0], [-15, 11, 7, 6.5, 0xe0d0b0], [-2, 9, 6, 6.5, 0xd0c09a], [10, 10, 9, 6.5, 0xc8b890], [24, 11, 6, 6.5, 0xdccead]], WEST_TERRACE, -41.2),
  ...south([[-38, 9, 6, 7, 0xe0d0b0], [-19, 11, 7, 7, 0xd0c09a], [1, 10, 6, 7, 0xdccead], [18, 11, 8, 7, 0xc8b890]], SOUTH_PLATEAU, 38.8),
  ...south([
    [-32, 9, 9, 9, 0xd4c4a0], [-22, 11, 9, 8, 0xc8b890], [-10, 10, 7, 9, 0xd4c4a0], [2, 12, 11, 8, 0xe0d0b0],
    [14, 9, 8, 8, 0xd0c09a], [24, 10, 6, 7, 0xc8b890], [34, 11, 10, 8, 0xe0d0b0],
  ]),
  ...west([
    [-23, 8, 7, 10, 0xe0d0b0], [-13.5, 9, 8, 9, 0xdccead], [-4, 8, 12, 10, 0xc8b890],
    [6, 10, 9, 9, 0xd4c4a0], [16.5, 9, 9, 10, 0xd0c09a],
  ]),
];

/** The middles of the shops at the foot of a house, along its front */
export const shopFronts = (b: BuildingSpec): number[] => (b.y0 > 0 ? [] : b.w >= 10 ? [-b.w / 2 + 2.9, b.w / 2 - 2.9] : [b.w / 2 - 2.9]);

export const OLD_AMMAN_MINARETS: MinaretSpec[] = [
  { x: -35, z: -40, h: 11, y0: NORTH_PLATEAU },
  { x: 38, z: -40, h: 9, y0: NORTH_PLATEAU },
  { x: -30, z: 40, h: 10, y0: SOUTH_PLATEAU },
  { x: 28, z: 40, h: 8, y0: SOUTH_PLATEAU },
];

const out: Placement[] = [];
/** The half of each roof that the solar panels leave free */
export const OLD_AMMAN_ROOFS: Roof[] = [];
const roofs = OLD_AMMAN_ROOFS;
const put = (id: string, x: number, z: number, rotY = 0, scale = 1, y = 0): void => {
  out.push({ id, x, z, ...(rotY ? { rotY } : {}), ...(scale !== 1 ? { scale } : {}), ...(y ? { y } : {}) });
};

let seed = 20261206;
const rnd = (): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(list: T[]): T => list[Math.floor(rnd() * list.length)];

const line = (id: string, x1: number, z1: number, x2: number, z2: number, step: number, skip: (i: number) => boolean = () => false): void => {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.floor(len / step);
  const rot = -Math.atan2(z2 - z1, x2 - x1);
  for (let i = 0; i < n; i++) {
    if (skip(i)) continue;
    const t = (i + 0.5) / n;
    put(id, x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, rot);
  }
};

const POTS = ['plants/pot', 'plants/pot2', 'plants/pot3', 'plants/pot4', 'plants/pot5'];
const GREEN = ['plants/sanseveria', 'plants/Bird_of_paradise_single', 'plants/calathea', 'plants/Bird_of_paradise_cluster_1'];
const SHOP_FRONTS = ['facades/wall_shutter2', 'facades/building_garage', 'facades/shutters_1', 'facades/wall_shutter3', 'facades/wall_shutter2', 'facades/building_garage', 'facades/wall_shutter1'];
/** What closes the kth shop of the ith house */
export const shopKind = (i: number, k: number): string => SHOP_FRONTS[(i + k) % SHOP_FRONTS.length];
const TREES = ['trees/Tree_03_V', 'trees/Tree_04_V', 'trees/Tree_05_V', 'trees/Tree_07_V', 'trees/Tree_06_V'];

const place = (b: BuildingSpec, lx: number, lz: number): [number, number] => {
  const c = Math.cos(b.rotY);
  const s = Math.sin(b.rotY);
  return [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
};

OLD_AMMAN_BUILDINGS.forEach((b, i) => {
  const roof = b.y0 + b.h + 0.11;
  const [tx, tz] = place(b, b.w * 0.24, -b.d * 0.1);
  OLD_AMMAN_ROOFS.push({ x: tx, y: roof, z: tz, w: b.w * 0.46, d: b.d * 0.7, rotY: b.rotY });
  if (i % 4 !== 3) {
    for (const off of [0, 1.45]) {
      const [sx, sz] = place(b, -b.w * 0.3 + off, b.d * 0.05);
      put('industrial/SolarpanelSetup', sx, sz, b.rotY, 0.6, roof);
    }
  }
  if (i % 3 === 0) {
    const [gx, gz] = place(b, -b.w * 0.1, -b.d * 0.3);
    put('industrial/Gas_Cylinder', gx, gz, 0, 1, roof);
  }

  if (b.y0 > 0) return;
  shopFronts(b).forEach((lx, k) => {
    const [fx, fz] = place(b, lx, b.d / 2 + 0.19);
    put(shopKind(i, k), fx, fz, b.rotY);
    const [p1x, p1z] = place(b, lx + 2.3, b.d / 2 + 0.7);
    put(pick(POTS), p1x, p1z, rnd() * 6);
    const [g1x, g1z] = place(b, lx + 2.9, b.d / 2 + 0.7);
    put(pick(GREEN), g1x, g1z, rnd() * 6, 0.9);
    const [p2x, p2z] = place(b, lx - 2.2, b.d / 2 + 0.7);
    put(pick(POTS), p2x, p2z, rnd() * 6);
  });
  if (i % 2 === 0) {
    const [cx, cz] = place(b, b.w / 2 - 0.5, b.d / 2 + 0.6);
    put('industrial/Gas_Cylinder', cx, cz);
    const [dx, dz] = place(b, b.w / 2 - 1.0, b.d / 2 + 0.6);
    put('industrial/Gas_Cylinder', dx, dz);
  }
});

OLD_AMMAN_MINARETS.forEach((m, i) => {
  put(TREES[i % TREES.length], m.x + 5, m.z + 2, 0, 0.3, m.y0);
});

line('urban-walls/drystone_wall_capped', -22, -20.5, 22, -20.5, 2, (i) => i >= 10 && i <= 12);
line('urban-walls/drystone_wall_capped', -22, 22.5, 22, 22.5, 2, (i) => i >= 4 && i <= 5 || i >= 15 && i <= 16);
line('urban-walls/drystone_wall_capped', 27.5, -22, 27.5, -9, 2);
line('urban-walls/drystone_wall_capped', -26.5, -22, -26.5, -9, 2);
line('urban-walls/drystone_wall_capped', 27.5, 6, 27.5, 22, 2, (i) => i === 3 || i === 4);
line('urban-walls/drystone_wall_capped', -26.5, 8, -26.5, 22, 2, (i) => i === 3);
for (const [x, z] of [[-22, -20.5], [22, -20.5], [-22, 22.5], [22, 22.5], [27.5, -22], [27.5, 22]] as const) put('urban-walls/drystone_column_capped', x, z);

line('urban-walls/plaster_wall', 33, -22, 33, 22, 2, (i) => i >= 6 && i <= 13);
put('urban-walls/plaster_wall_column_fancy', 33, -22);
put('urban-walls/plaster_wall_column_fancy', 33, 22);
put('urban-walls/plaster_wall_column', 33, -10);
put('urban-walls/plaster_wall_column', 33, 6);
line('urban-walls/plaster_wall_fenced', -24, 26, -4, 26, 2, (i) => i === 4 || i === 5);
line('urban-walls/plaster_wall_fenced', 8, 26, 24, 26, 2, (i) => i === 3 || i === 4);

line('hedges/bush_long_summer', -20, 24.4, 20, 24.4, 2, (i) => (i >= 4 && i <= 5) || (i >= 15 && i <= 16) || i % 5 === 2);
line('hedges/bush_tall_summer', 30.2, -20, 30.2, 20, 2, (i) => (i >= 5 && i <= 12) || i % 4 === 1);
line('hedges/bush_long_summer', -28.2, -20, -28.2, 20, 2, (i) => i % 3 === 1);
line('hedges/bush_long_half_summer', -16, -22.4, 16, -22.4, 1, (i) => i % 3 !== 0);

for (let x = -19; x <= 19; x += 3.8) {
  if (Math.abs(x) < 4.5) continue;
  put(pick(POTS), x, -21.4, rnd() * 6);
  put(pick(GREEN), x + 1.2, -21.6, rnd() * 6, 1, 0.0);
}
for (let x = -19; x <= 19; x += 4.2) {
  if (Math.abs(x) < 4.5 || Math.abs(x) > 17) continue;
  put(pick(POTS), x, 21.4, rnd() * 6);
}
for (let z = -20; z <= 20; z += 4.5) {
  put(pick(POTS), 26.6, z + 1.5, rnd() * 6);
  put(pick(GREEN), 26.6, z + 2.2, rnd() * 6);
}

const TABLES: Array<[number, number]> = [[-16, -18.4], [-8, -18.4], [8, -18.4], [16, -18.4]];
for (const [x, z] of TABLES) {
  put('cityprops/Outdoor_Table', x, z, 0, 0.9);
  put('cityprops/Outdoor_Chair', x - 1.3, z, Math.PI / 2 + 0.3);
  put('cityprops/Outdoor_Chair', x + 1.3, z, -Math.PI / 2 - 0.3);
  put('cityprops/Outdoor_Chair', x, z + 1.3, Math.PI + 0.2);
}
put('cityprops/Outdoor_Table', -27.5, 15, 0, 0.9);
put('cityprops/Outdoor_Chair', -26.2, 16.2, 2.6);
put('cityprops/Outdoor_Chair', -26.2, 13.8, 3.6);

for (const [x, z, r] of [
  [29, -14, 0], [29, 0, 0], [29, 14, 0], [-12, 22, Math.PI / 2], [10, 22, Math.PI / 2], [0, -22.2, Math.PI / 2], [-26.4, 4, 0],
] as const) put('cityprops/StreetBench', x, z, r);

for (const [x, z] of [[-18, 23.2], [-6, 23.2], [6, 23.2], [18, 23.2], [29.5, -10], [29.5, 10], [-27.5, -4], [-27.5, 18]] as const) {
  put('cityprops/StreetLight', x, z, 0);
}

for (const [x, z, id] of [
  [28.8, -18, 'trees/Tree_04_V'], [31.5, -9, 'trees/Tree_03_V'], [28.8, -3, 'trees/Tree_06_V'], [31.5, 4, 'trees/Tree_05_V'],
  [28.8, 10, 'trees/Tree_03_V'], [31.5, 17, 'trees/Tree_04_V'], [-24, 24, 'trees/Tree_03_V'], [-12, 24.3, 'trees/Tree_07_V'],
  [-1, 24.3, 'trees/Tree_04_V'], [11, 24.3, 'trees/Tree_03_V'], [23, 24.3, 'trees/Tree_06_V'], [-27.8, -24.5, 'trees/Tree_03_V'],
  [-20, -22.6, 'trees/Tree_V'], [20, -22.6, 'trees/Tree_03_V'], [-8, -22.6, 'trees/Tree_04_V'], [8, -22.6, 'trees/Tree_06_V'],
  [27.8, -24.5, 'trees/Tree_04_V'], [-28.4, 21, 'trees/Tree_04_V'], [-28.4, -10, 'trees/Tree_03_V'], [-28.4, 6, 'trees/Tree_06_V'],
] as const) put(id, x, z, 0, id === 'trees/Tree_V' ? 0.3 : 0.32 + (Math.abs(x * z) % 7) / 60);

for (const [x, z, id] of [
  [-3, -36, 'trees/Tree_03_V'], [21, -36, 'trees/Tree_04_V'], [-38, -36, 'trees/Tree_03_V'], [40, -34, 'trees/Tree_06_V'],
] as const) put(id, x, z, 0, 0.3, NORTH_PLATEAU);
for (const [x, z, id] of [[-8, 38, 'trees/Tree_03_V'], [10, 38, 'trees/Tree_04_V'], [40, 38, 'trees/Tree_03_V']] as const) {
  put(id, x, z, 0, 0.3, SOUTH_PLATEAU);
}

const R = (x: number, z: number, w: number, d: number): Rect => ({ x, z, w, d });

export const OLD_AMMAN_LAYOUT: ZoneLayout = {
  placements: out,
  keepClear: [
    R(-10, 0, 19, 19),
    R(-10, -10, 14, 9), R(-10, 10, 14, 9), R(-20, 0, 9, 14), R(0, 0, 9, 14),
    R(2, -6, 6, 9), R(2, 8, 6, 9), R(-5, -6, 6, 7), R(-5, 8, 6, 7),
    R(12, -8, 15, 9), R(12, -4.5, 4.5, 13), R(12, -8, 21, 4),
    R(14, 8, 11, 7), R(14, 6.2, 11, 4),
    R(8, 2, 10, 3.5), R(18, 4, 9, 5.5), R(5, 12, 8, 3.5),
    R(10, -2, 10, 4), R(20, -2, 9, 4.5), R(6, 15, 8, 4),
    R(20, 12, 7, 7),
    R(0, 5, 8, 8),
  ],
  cameras: [
    { pos: [-3, 4.5, 18], target: [0, 6, -30] },
    { pos: [-6, 4.5, -17], target: [0, 5, 34] },
    { pos: [-34, 58, 62], target: [0, 3, -4] },
    { pos: [14, 8, -19], target: [-10, 11, -36] },
  ],
};
