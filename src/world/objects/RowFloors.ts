import * as THREE from 'three';
import { createTextured } from '@/shaders/GraffitiMaterial';
import { lightAtNight } from '@/shaders/night';
import { paintWindows, planWalls } from '@/shaders/windows';
import { boxWithWorldUVs } from '@/world/geometry/worldUV';

/** The floors over one shop of a street row: where the foot of the lowest is, and which way they face */
export interface RowFloor { x: number; y: number; z: number; w: number; floors: number; rotY: number; tex: 'stucco' | 'stonewall'; tint: number; /** Which half of each floor has a balcony, -1 left, 1 right, 0 none */ balcony: number; /** Another number, other windows */ draw: number }

export const FLOOR_HEIGHT = 3.05;
/** Windows are spread this far apart, so two fit over a shop */
const BAY = 2.4;
const DEEP = 0.4, OUT = 0.85, RAILING = 0.8;
const IRON = new THREE.MeshStandardMaterial({ color: 0x35322e, roughness: 0.55, metalness: 0.4 });

/** Flats over a shop, at the size flats are: two windows a floor, a line at every slab, and a balcony on some */
export function rowFloors({ x, y, z, w, floors, rotY, tex, tint, balcony, draw }: RowFloor): THREE.Group {
  const group = new THREE.Group(), h = floors * FLOOR_HEIGHT;
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const wall = new THREE.Mesh(boxWithWorldUVs(w, h, DEEP), paintWindows(lightAtNight(createTextured(tex, 3, tint), 'wall'), FLOOR_HEIGHT));
  wall.position.set(0, h / 2, -DEEP / 2);
  planWalls(wall, new THREE.Matrix4().makeTranslation(0, h / 2, 0), FLOOR_HEIGHT, 0, (_, nz) => nz > 0.5, BAY, draw);
  const trim = createTextured('stucco', 3, 0xf0e8d8);
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number): void => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    group.add(m);
  };
  group.add(wall);
  for (let f = 0; f <= floors; f++) put(boxWithWorldUVs(w, f === floors ? 0.24 : 0.12, 0.16), trim, 0, f * FLOOR_HEIGHT, 0.04);
  if (balcony) for (let f = 0; f < floors; f++) {
    const bw = w / 2 - 0.35, cx = (balcony * w) / 4, foot = f * FLOOR_HEIGHT + 0.12;
    put(boxWithWorldUVs(bw, 0.14, OUT), trim, cx, foot, OUT / 2);
    const posts = Math.floor(bw / 0.16);
    for (let p = 0; p <= posts; p++) put(new THREE.BoxGeometry(0.025, RAILING, 0.025), IRON, cx - bw / 2 + 0.02 + (p * (bw - 0.04)) / posts, foot + 0.07 + RAILING / 2, OUT - 0.03);
    put(new THREE.BoxGeometry(bw, 0.05, 0.05), IRON, cx, foot + 0.07 + RAILING, OUT - 0.03);
    for (const s of [-1, 1]) for (const up of [0.1, RAILING / 2, RAILING]) put(new THREE.BoxGeometry(0.035, 0.035, OUT), IRON, cx + s * (bw / 2 - 0.02), foot + 0.07 + up, OUT / 2);
  }
  group.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return group;
}
