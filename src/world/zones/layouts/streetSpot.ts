import { CATALOG } from '@/world/assets/catalog.gen';
import type { Placement, Rect } from '@/world/assets/place';
import type { CoasterPaint } from '@/world/objects/Coaster';
import type { LoopShape } from '@/world/traffic/StreetLoop';
import type { Roof } from '@/world/objects/RoofGear';
import { FLOOR_HEIGHT, type RowFloor } from '@/world/objects/RowFloors';
import type { ZoneLayout } from './types';

interface Stop { side: 'north' | 'south'; x: number }

export interface StreetVolume {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  tex: 'stucco' | 'stonewall' | 'concrete_bare';
  tint: number;
}

// Sidewalk top: sunk so the curb stays under the skater's 0.3 m step-up instead of acting as a wall
const SW = 0.25;
const HALF_PI = Math.PI / 2;
const ROW_X0 = -62.5;
const CELL = 5;
const CELLS = 25;
const FRONT = 41;
const VOL_DEPTH = 14;
const RECESS = 0.55;
const ROAD_Y = -0.15;

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = rng(20261206);
const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
const size = (id: string) => CATALOG[id].size;

export const SIGNED_SHOPS = [
  'facades/shop_front5', 'facades/shop_front6', 'facades/shop_front8', 'facades/shop_front9', 'facades/shop_front7',
  'facades/shop_front11', 'facades/shop_front13', 'facades/shop_front14', 'facades/shop_front15', 'facades/shop_front16',
  'facades/building_5c', 'facades/shutters_1', 'facades/warehouse_shutters1',
];
const FILLERS = ['facades/wall_shutter2', 'facades/wall_shutter3', 'facades/building_garage'];
export const SHOP_POOL = [...SIGNED_SHOPS, ...FILLERS];
const UPPERS = [
  'facades/apartment_block7', 'facades/apartment_block8', 'facades/apartments9', 'facades/building_dock_apartments',
  'facades/building_empty', 'facades/building_front2', 'facades/building_l2', 'facades/building_office5',
  'facades/apartment_block5',
];
/** Whole blocks of flats squeezed onto a five metre panel: over a shop their windows came out the size of a book. Built as real floors instead */
const MINIATURE = new Set(UPPERS.filter((id) => id !== 'facades/building_front2'));
const TALL = ['facades/building_h_windows', 'facades/building_center', 'facades/building_front3'];
const TINTS = [0xf2ece0, 0xe6dccb, 0xdad2c4, 0xf0e4cf, 0xe4d6c0, 0xd9cdb8];

/** The flats over the shops */
const FLATS = [0xfaecd0, 0xf2e2c2, 0xfff4de, 0xecd8b2, 0xf6ead6];

const placements: Placement[] = [];
const volumes: StreetVolume[] = [];
const roofs: Roof[] = [];
const rowFloorList: RowFloor[] = [];
const add = (p: Placement) => { placements.push(p); };

const frontOf = (id: string, x: number, y: number, side: number, scale = 1): Placement => ({
  id, x, y, z: side * FRONT + side * ((size(id)[2] * scale) / 2), rotY: side < 0 ? 0 : Math.PI, ...(scale !== 1 ? { scale } : {}),
});

function shopRows(): void {
  for (const side of [-1, 1]) {
    const tops: number[] = [];
    for (let c = 0; c < CELLS; c++) {
      const x = ROW_X0 + CELL / 2 + c * CELL;
      const shop = c % 2 === 0 ? SIGNED_SHOPS[(c / 2 + (side < 0 ? 0 : 6)) % SIGNED_SHOPS.length] : FILLERS[(c + (side < 0 ? 0 : 1)) % FILLERS.length];
      const sc = size(shop)[0] > CELL ? CELL / size(shop)[0] : 1;
      add(frontOf(shop, x, SW, side, sc));
      const shopH = size(shop)[1] * sc;
      let top = shopH;
      const target = 6.2 + rand() * 3.2;
      let guard = 0;
      while (top < target && guard++ < 4) {
        const up = top > 3 && rand() < 0.3 ? pick(TALL) : pick(UPPERS);
        if (!MINIATURE.has(up)) { add(frontOf(up, x, SW + top, side)); top += size(up)[1]; continue; }
        // One flat on top of another is one house
        const below = rowFloorList[rowFloorList.length - 1], n = rowFloorList.length;
        if (below?.x === x && Math.sign(below.z) === side && Math.abs(below.y + below.floors * FLOOR_HEIGHT - SW - top) < 0.01) below.floors++;
        else rowFloorList.push({ x, y: SW + top, z: side * FRONT, w: CELL, floors: 1, rotY: side < 0 ? 0 : Math.PI, tex: n % 5 < 3 ? 'stonewall' : 'stucco', tint: FLATS[(n * 3) % FLATS.length], balcony: [1, 0, -1, 0, 1, -1, 0][n % 7], draw: n + 1 });
        top += FLOOR_HEIGHT;
      }
      tops.push(SW + top);

      if (rand() < 0.55 && shopH <= 3.3) {
        add({ id: 'cityprops/AC_Unit_OutDoor', x: x + (rand() - 0.5) * 2.4, y: SW + shopH + 0.4, z: side * (FRONT - 0.3), rotY: HALF_PI });
      }
      if (rand() < 0.4) {
        const px = x + (rand() < 0.5 ? -2.3 : 2.3);
        const pz = side * (FRONT - 0.3);
        for (let i = 0; i < 4; i++) add({ id: 'urban-street/pipe', x: px, y: SW + i, z: pz });
      }
      // In the middle, between the windows
      if (rand() < 0.3) add({ id: 'urban-street/vent_cover', x, y: SW + shopH + 1.4, z: side * (FRONT - 0.06), rotY: HALF_PI });
      if (rand() < 0.25) {
        add({ id: 'industrial/Gas_Cylinder', x: x - 1.8, y: SW, z: side * (FRONT - 0.4) });
        add({ id: 'industrial/Gas_Cylinder', x: x - 1.35, y: SW, z: side * (FRONT - 0.4) });
      }
    }
    for (let b = 0; b < CELLS - 1; b += 2) {
      const h = Math.max(tops[b], tops[b + 1]) + 0.3;
      const w = b + 2 < CELLS ? CELL * 2 : CELL;
      const cx = ROW_X0 + b * CELL + w / 2;
      volumes.push({
        x: cx, z: side * (FRONT + RECESS + VOL_DEPTH / 2), w, h, d: VOL_DEPTH,
        tex: rand() < 0.35 ? 'stonewall' : 'stucco', tint: pick(TINTS),
      });
      roofs.push({ x: cx, y: h, z: side * (FRONT + RECESS + 4.2), w: w - 1.6, d: 6.4, stairs: rand() < 0.4 });
    }
    const lastCx = ROW_X0 + (CELLS - 1) * CELL + CELL / 2;
    const h = tops[CELLS - 1] + 0.3;
    volumes.push({ x: lastCx, z: side * (FRONT + RECESS + VOL_DEPTH / 2), w: CELL, h, d: VOL_DEPTH, tex: 'stucco', tint: pick(TINTS) });
  }
}

function roads(): void {
  for (const zc of [-28, 28]) {
    for (let x = -56; x <= 56; x += 16) {
      add({ id: 'urban-roads/road_1_straight_no_sides', x, y: ROAD_Y, z: zc, rotY: HALF_PI });
    }
  }
  for (const side of [-1, 1]) {
    for (let x = -56; x <= 56; x += 16) {
      add({ id: 'urban-roads/road_side_full_25', x, y: SW - 0.4, z: side * 38.6, rotY: HALF_PI });
    }
  }
}

function endBuildings(): void {
  const east: Array<[string, number]> = [['elbo-buildings/Building_02', 1], ['elbo-buildings/Building_03', 1], ['elbo-buildings/Building_08', 1.16]];
  const west: Array<[string, number]> = [['elbo-buildings/Building_05', 1], ['elbo-buildings/Building_06', 1], ['elbo-buildings/Building_09', 1.1]];
  // The open world continues through each street end: east along the z = 28 road, west along z = -28
  const corridors: Record<number, [number, number]> = { 1: [18.5, 41.2], [-1]: [-41.2, -18.5] };
  for (const [list, dir] of [[east, 1], [west, -1]] as const) {
    const [c0, c1] = corridors[dir];
    let z = c0 <= -41 ? c1 : -41;
    for (const [id, s] of list) {
      const [w, , d] = size(id);
      if (z < c1 && z + w * s > c0) continue;
      if (z + w * s > 41.2) continue;
      add({ id, x: dir * (-ROW_X0 + (d * s) / 2), z: z + (w * s) / 2, rotY: dir > 0 ? -HALF_PI : HALF_PI, scale: s });
      z += w * s;
    }
  }
}

function sidewalkProps(): void {
  for (const side of [-1, 1]) {
    const rot = side < 0 ? 0 : Math.PI;
    for (let x = -57; x <= 57; x += 19) {
      add({ id: 'cityprops/StreetLight', x, y: SW, z: side * 36.7 });
    }
    for (const x of [-47, -29, -4, 13, 33, 51]) {
      add({ id: 'urban-street/trash_can_alt1', x, y: SW, z: side * 37.2, rotY: rot });
    }
    for (const x of [-52, -19, 6, 42]) {
      add({ id: 'cityprops/StreetBench', x, y: SW, z: side * 37.4, rotY: side < 0 ? HALF_PI : -HALF_PI });
    }
  }
  add({ id: 'cityprops/Bus_Stop', x: -40, y: SW, z: -38.0, rotY: 0 });
  add({ id: 'cityprops/Bus_Stop', x: 26, y: SW, z: 38.0, rotY: Math.PI });
  add({ id: 'cityprops/ATM', x: -24.5, y: SW, z: -40.6, rotY: 0 });
  add({ id: 'cityprops/Payphone', x: 17, y: SW, z: -40.4, rotY: 0 });
  add({ id: 'cityprops/CityMailBox', x: 22, y: SW, z: -37.5, rotY: 0 });
  add({ id: 'cityprops/CityMailBox', x: -10, y: SW, z: 37.5, rotY: Math.PI });
  add({ id: 'cityprops/Parking_Meter', x: -45, y: SW, z: 36.7, rotY: Math.PI });
  add({ id: 'cityprops/Parking_Meter', x: -41, y: SW, z: 36.7, rotY: Math.PI });
  add({ id: 'cityprops/Parking_Meter', x: 44, y: SW, z: -36.7, rotY: 0 });
  add({ id: 'cityprops/Parking_Meter', x: 48, y: SW, z: -36.7, rotY: 0 });
  add({ id: 'cityprops/Realistic_Electrical_Box', x: 8, y: SW, z: 40.6, rotY: Math.PI });
  add({ id: 'cityprops/Outdoor_Table', x: -34, y: SW, z: 40 });
  add({ id: 'cityprops/Outdoor_Chair', x: -35.2, y: SW, z: 39.2, rotY: 1.2 });
  add({ id: 'cityprops/Outdoor_Chair', x: -32.8, y: SW, z: 39.6, rotY: -1.4 });
  add({ id: 'urban-street/dumpster_lid_closed_red', x: -15, y: SW, z: 40, rotY: HALF_PI });
  add({ id: 'urban-street/dumpster_lid_closed_blue', x: 55, y: SW, z: 40, rotY: HALF_PI });
  add({ id: 'cityprops/SecurityCamera', x: 30, y: SW + 3.4, z: -40.7, rotY: 0 });
  for (let x = -60; x <= 60; x += 4) {
    if (Math.abs(x) < 26) continue;
    add({ id: 'urban-street/simple_bollard', x, z: -35.8 });
    add({ id: 'urban-street/simple_bollard', x, z: 35.8 });
  }
}

function trafficAndCars(): void {
  for (const sx of [-1, 1]) {
    add({ id: 'urban-street/traffic_light_L', x: sx * 58, y: SW, z: -37.5 + 1.9, rotY: 0 });
    add({ id: 'urban-street/traffic_light_L', x: sx * 58, y: SW, z: 37.5 - 1.9, rotY: Math.PI });
  }
  const cars: Array<[string, number, number]> = [
    // Along the plaza: the outer kerbs are for the traffic
    ['cars/Car_01', -20, -22.3], ['cars/Car_04', 10, -22.3], ['cars/Car_05', 24, -22.4],
    ['cars/Car_02', -21, 22.4], ['cars/Car_01', -12, 22.3], ['cars/Car_03', 14, 22.3],
  ];
  for (const [id, x, z] of cars) add({ id, x, z, y: 0.01, rotY: z < 0 ? HALF_PI : -HALF_PI });
}

function plazaFurniture(): void {
  for (const [x, z, r] of [[-30, -17, 0], [31, -10, 0], [-30, 18, Math.PI], [-20, 18, Math.PI], [-45.5, 12, 0], [-45.5, -12, 0]] as const) {
    add({ id: 'cityprops/StreetBench', x, z, rotY: r + HALF_PI });
  }
  for (const [x, z] of [[-31, 10], [32, -3.5], [-43, -4], [-43, 4], [30, -12], [41, 13], [-38, -18]] as const) {
    add({ id: 'urban-street/trash_can_alt2', x, z });
  }
  for (const [x, z] of [[-26, -19], [31, -19.6], [-44, 19], [44, 19]] as const) {
    add({ id: 'cityprops/StreetLight', x, z });
  }
  for (const x of [-60, -58, -56, 56, 58, 60]) add({ id: 'urban-street/retro_bollard', x, z: -19.2 });
  for (const x of [-60, -58, -56, 56, 58, 60]) add({ id: 'urban-street/retro_bollard', x, z: 19.2 });
  add({ id: 'cityprops/Roadblock02', x: -38, z: -19.5, rotY: 0 });
  add({ id: 'urban-street/Jersey_barrier_dirty', x: 46.4, z: 19.4, rotY: 0 });
  add({ id: 'urban-street/Jersey_barrier', x: 42.2, z: 19.4, rotY: 0 });
  add({ id: 'urban-street/Construction_cone', x: 41.4, z: 18.3 });
  add({ id: 'urban-street/Construction_cone_thin', x: 42.4, z: 18.1 });
  add({ id: 'urban-street/Traffic_cone_round', x: -40, z: -18.5 });
  add({ id: 'cityprops/Traffic_Cone', x: -41, z: -18.4 });

  add({ id: 'cityprops/ATM', x: -60.8, z: 8, rotY: HALF_PI });
  add({ id: 'cityprops/Payphone', x: -60.9, z: 4, rotY: HALF_PI });
  add({ id: 'cityprops/CityMailBox', x: -60.9, z: 1.5, rotY: HALF_PI });
  add({ id: 'cityprops/Mailbox', x: -60.5, z: -6, rotY: HALF_PI });
  add({ id: 'urban-street/busstop_three_seats', x: -60.4, z: -12, rotY: HALF_PI });
  add({ id: 'cityprops/Parking_Meter', x: 60.5, z: 10, rotY: -HALF_PI });
}

function construction(): void {
  for (let i = 0; i < 6; i++) {
    add({ id: i === 2 ? 'urban-walls/plackard_open' : i % 2 ? 'urban-walls/plackard_closed' : 'urban-walls/plackard_broken', x: 43.5 + i * 3, z: -5, rotY: 0 });
  }
  for (let i = 0; i < 5; i++) {
    add({ id: i % 2 ? 'urban-walls/plackard_open_alt' : 'urban-walls/plackard_closed_full', x: 42, z: -7 - i * 3, rotY: -HALF_PI });
  }
  for (let i = 0; i < 6; i++) {
    add({ id: i % 2 ? 'urban-walls/plackard_closed' : 'urban-walls/plackard_open_patched', x: 43.5 + i * 3, z: -19, rotY: Math.PI });
  }
  add({ id: 'industrial/Cement_Mixer', x: 46, z: -9, rotY: 0.6 });
  add({ id: 'industrial/CableDrum', x: 47.5, z: -7 });
  add({ id: 'industrial/CableDrum', x: 48.6, z: -7.6, rotY: 0.5 });
  add({ id: 'industrial/Wood_Pallet', x: 45, z: -12.5 });
  add({ id: 'industrial/Wood_Pallet', x: 45.2, y: 0.1, z: -12.4, rotY: 0.3 });
  add({ id: 'industrial/Wood_Pallet', x: 46.6, z: -15 });
  add({ id: 'industrial/Worklight02', x: 44.2, z: -17.5, rotY: 2.4 });
  add({ id: 'industrial/WorkLight', x: 52, z: -7.2 });
  add({ id: 'industrial/Gas_Cylinder', x: 50.5, z: -6.5 });
  add({ id: 'industrial/Gas_Cylinder', x: 51, z: -6.9 });
  add({ id: 'industrial/ExplosiveBarrel', x: 56, z: -7 });
  add({ id: 'industrial/Water_Barrel', x: 57, z: -8 });
  add({ id: 'industrial/Platform_Trolley', x: 54, z: -16, rotY: 0.4 });
  add({ id: 'industrial/PalletTruck', x: 49, z: -16.5, rotY: 1.2 });
  add({ id: 'industrial/Generator', x: 58, z: -17.5 });
  add({ id: 'industrial/CautionSign_WetFloor', x: 44.5, z: -4 });
  add({ id: 'industrial/CautionSign_WetFloor', x: 41, z: -4.2, rotY: 0.5 });
  add({ id: 'urban-street/Type_3_barrier_3_planks', x: 41.1, z: -8, rotY: HALF_PI });
  add({ id: 'urban-street/Type_3_barrier_2_planks', x: 41.1, z: -12, rotY: HALF_PI });
  add({ id: 'urban-street/Construction_cone_rubber', x: 40.6, z: -4.8 });
  add({ id: 'urban-street/Construction_cone_thin_rubber', x: 41.2, z: -15 });
  add({ id: 'urban-street/Traffic_cone_square', x: 40.9, z: -17.6 });
  add({ id: 'urban-street/dumpster_full_no_lid_red', x: 58, z: -13, rotY: HALF_PI });
  add({ id: 'urban-street/trashbag_1', x: 56.5, z: -10.5 });
}

shopRows();
roads();
endBuildings();
sidewalkProps();
trafficAndCars();
plazaFurniture();
construction();

volumes.push({ x: 53, z: -12, w: 7, h: 6.5, d: 6, tex: 'concrete_bare', tint: 0xd0ccc4 });

const keepClear: Rect[] = [
  { x: -22, z: 12.6, w: 16, d: 5 },
  { x: -10, z: -4.6, w: 7, d: 14 },
  { x: 0, z: -7.3, w: 8, d: 14 },
  { x: 13, z: -5, w: 12, d: 15 },
  { x: -8, z: 8, w: 12, d: 6 },
  { x: 8, z: 10, w: 6, d: 5 },
  { x: -15, z: -15, w: 9, d: 7 },
  { x: 0, z: 15, w: 11, d: 6 },
  { x: -21, z: 5, w: 6, d: 6 },
  { x: 24, z: -18, w: 12, d: 6 },
  { x: 24.5, z: 8, w: 14, d: 21 },
  { x: -23, z: 5, w: 20, d: 7 },
  { x: -15, z: -8, w: 6, d: 10 },
  { x: 12, z: 2, w: 8, d: 12 },
  { x: 0, z: 10, w: 8, d: 8 },
  ...[-15, 0, 15].flatMap((z) => [-35, 35].map((x) => ({ x, z, w: 4, d: 14 }))),
  ...[-15, 0, 15].map((x) => ({ x, z: -35, w: 16, d: 2 })),
  { x: 0, z: 35, w: 16, d: 2 },
];

/** One-way round the plaza, hugging the outer kerbs: x and z of the line the vehicles follow */
export const STREET_SPOT_TRAFFIC: {
  loop: LoopShape; busStops: Stop[]; truckStops: Stop[]; route: string; coasters: { paint: CoasterPaint; route?: string }[];
} = {
  loop: { x0: -52, x1: 37.9, z0: -32.5, z1: 32.5, r: 9 },
  busStops: [{ side: 'north', x: -39.5 }, { side: 'south', x: 25 }],
  /** Where the gas seller pulls up; the first is in sight of the start */
  truckStops: [{ side: 'north', x: 7 }, { side: 'south', x: -20 }],
  route: '99  صويلح - رأس العين',
  coasters: [{ paint: 'white', route: 'عمّان - وادي السير' }, { paint: 'turquoise' }, { paint: 'yellow' }],
};

export const STREET_SPOT_VOLUMES: StreetVolume[] = volumes;
/** Of the row houses */
export const STREET_SPOT_FLOORS: RowFloor[] = rowFloorList;

export const STREET_SPOT_ROOFS: Roof[] = roofs;

export const STREET_SPOT_LAYOUT: ZoneLayout = {
  placements,
  keepClear,
  cameras: [
    { pos: [-6, 1.9, 24], target: [42, 3, -26] },
    { pos: [24, 2.2, -14], target: [-30, 3, 30] },
    { pos: [-70, 55, 75], target: [5, 0, -5] },
    { pos: [-8, 2.2, -29], target: [-8, 3.5, -41] },
  ],
};
