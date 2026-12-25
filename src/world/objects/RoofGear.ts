import * as THREE from 'three';
import { CATALOG } from '@/world/assets/catalog.gen';
import type { Placement } from '@/world/assets/place';
import { Paintwork } from './Paintwork';

/** A flat roof: its middle, its height, and the room there is on it */
export interface Roof { x: number; y: number; z: number; w: number; d: number; rotY?: number; /** With the little house the stairs come up in */ stairs?: boolean }

const ZINC = 0xa4a9ac, FRAME = 0x6f6a62, WHITE = 0xe6e3da, BLACK = 0x303236, DISH = 0xcfccc3, GLASS = 0x1d2a3c, STONE = 0xd9c9a6, DOOR = 0x5b6b73;
const HALF_PI = Math.PI / 2;
/** Every dish in town looks at the same satellites, low in the south west */
const DISH_YAW = -0.75, DISH_UP = 0.7;

/** Galvanised box on an angle iron stand */
function zincTank(p: Paintwork, x: number, z: number, size: number): void {
  const stand = 0.55;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.box(0.06, stand, 0.06, x + sx * size * 0.44, stand / 2, z + sz * size * 0.44, FRAME);
  p.box(size, size, size, x, stand + size / 2, z, ZINC);
  // Folded seams, and the lid
  for (const y of [0.02, 0.5, 0.98]) p.box(size + 0.05, 0.04, size + 0.05, x, stand + size * y, z, ZINC);
  p.add(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10).translate(x + size * 0.2, stand + size + 0.05, z), ZINC);
}

/** Ribbed plastic barrel on blocks */
function plasticTank(p: Paintwork, x: number, z: number, r: number, color: number): void {
  const h = r * 2.1;
  p.box(r * 1.7, 0.2, r * 1.7, x, 0.1, z, 0x9a9488);
  p.add(new THREE.CylinderGeometry(r, r, h, 14).translate(x, 0.2 + h / 2, z), color);
  for (const y of [0.25, 0.5, 0.75]) p.add(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.06, 14).translate(x, 0.2 + h * y, z), color);
  p.add(new THREE.CylinderGeometry(r * 0.35, r, r * 0.3, 14).translate(x, 0.2 + h + r * 0.15, z), color);
}

function dish(p: Paintwork, x: number, z: number, r: number, rotY: number): void {
  const top = 0.75 + r * 0.3;
  p.bar(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, top, z), 0.03, FRAME);
  const turn = new THREE.Matrix4().makeRotationY(DISH_YAW - rotY).multiply(new THREE.Matrix4().makeRotationX(HALF_PI - DISH_UP)).setPosition(x, top, z);
  // A shallow cap of a sphere, hollow side out, and the arm that holds the receiver in front of it
  const bowl = r * 2.2, cap = Math.asin(r / bowl);
  p.add(new THREE.SphereGeometry(bowl, 16, 4, 0, Math.PI * 2, 0, cap).rotateX(Math.PI).translate(0, bowl, 0).applyMatrix4(turn), DISH);
  p.bar(new THREE.Vector3(0, 0.12, r * 0.9).applyMatrix4(turn), new THREE.Vector3(0, r * 1.1, 0).applyMatrix4(turn), 0.015, FRAME, 4);
  p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8).translate(0, r * 1.1, 0).applyMatrix4(turn), WHITE);
}

/** Two collectors leaning south under a drum of hot water */
function solarHeater(p: Paintwork, x: number, z: number, rotY: number): void {
  const at = new THREE.Matrix4().makeRotationY(-rotY).setPosition(x, 0, z);
  for (const side of [-0.52, 0.52]) {
    p.add(new THREE.BoxGeometry(0.98, 0.09, 1.9).rotateX(0.75).translate(side, 0.78, 0.35).applyMatrix4(at), 0x8d9194);
    p.add(new THREE.BoxGeometry(0.9, 0.1, 1.8).rotateX(0.75).translate(side, 0.79, 0.355).applyMatrix4(at), GLASS);
  }
  p.add(new THREE.CylinderGeometry(0.27, 0.27, 1.9, 12).rotateZ(HALF_PI).translate(0, 1.72, -0.42).applyMatrix4(at), WHITE);
  for (const side of [-0.8, 0.8]) p.add(new THREE.BoxGeometry(0.05, 1.5, 0.05).translate(side, 0.75, -0.42).applyMatrix4(at), FRAME);
}

function stairHouse(p: Paintwork, x: number, z: number): void {
  p.box(2.7, 2.35, 2.9, x, 1.17, z, STONE);
  p.box(3, 0.16, 3.2, x, 2.42, z, STONE);
  p.box(0.85, 1.95, 0.05, x, 0.98, z + 1.47, DOOR);
}

/** What stands on the roofs of Amman: water tanks for the days the mains are off, dishes and solar heaters. n picks the mix */
export function roofGear(roof: Roof, n: number): THREE.Mesh {
  const p = new Paintwork(-1, 0), rotY = roof.rotY ?? 0;
  let seed = n * 7919 + 17;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  // Places in rows, dealt out so nothing stands in anything else
  const cols = Math.max(2, Math.floor(roof.w / 2.6)), rows = Math.max(1, Math.floor(roof.d / 3));
  const free = Array.from({ length: cols * rows }, (_, i): [number, number] => [((i % cols) + 0.5) / cols * roof.w - roof.w / 2, (Math.floor(i / cols) + 0.5) / rows * roof.d - roof.d / 2]);
  const take = () => free.splice(Math.floor(rnd() * free.length), 1)[0];
  if (roof.stairs && free.length > 5) stairHouse(p, ...take());
  const tanks = Math.min(free.length, 2 + Math.floor(rnd() * 3));
  for (let i = 0; i < tanks; i++) {
    const [x, z] = take();
    if (rnd() < 0.45) zincTank(p, x, z, 1 + rnd() * 0.3);
    else plasticTank(p, x, z, 0.5 + rnd() * 0.18, rnd() < 0.7 ? WHITE : BLACK);
  }
  if (free.length) solarHeater(p, ...take(), rotY);
  for (let i = 1 + Math.floor(rnd() * 3); i > 0 && free.length; i--) dish(p, ...take(), 0.42 + rnd() * 0.2, rotY);
  const mesh = p.build('roof gear');
  mesh.position.set(roof.x, roof.y, roof.z);
  mesh.rotation.y = rotY;
  return mesh;
}

/** Flat-topped blocks from the kits, and how far below their highest point the roof lies */
const FLAT: [RegExp, number][] = [[/^elbo-buildings\//, 0.6], [/^urban-buildings\/flat_square/, 0.9]];

/** The roofs of the big buildings among these placements */
export function roofsOf(placements: Placement[]): Roof[] {
  return placements.flatMap(({ id, x, z, y = 0, rotY = 0, scale = 1 }) => {
    const below = FLAT.find(([re]) => re.test(id))?.[1];
    if (below === undefined) return [];
    const [w, h, d] = CATALOG[id].size;
    return [{ x, z, y: y + (h - below) * scale, rotY, w: w * scale * 0.62, d: d * scale * 0.55, stairs: true }];
  });
}
