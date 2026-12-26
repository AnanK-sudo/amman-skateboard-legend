import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Vehicle } from '../traffic/Traffic';
import { steelWheels, type Wheel } from './wheels';
import { Paintwork, vehicleBodies, wheelArch } from './Paintwork';
import { hangPlates } from './plates';
import { paintedSign } from './PaintedSign';

export interface CoasterConfig {
  /** On the ground, under the middle of the bus */
  position: THREE.Vector3;
  /** 0 faces +Z, PI/2 faces +X */
  rotation?: number;
  paint: CoasterPaint;
  /** On a yellow board at the back of each side */
  route?: string;
  /** Which number is on its plates */
  plate?: number;
}

const FRAME = 0x1f2124, GLASS = 0x36424a, STEEL = 0x9a9b9a, LAMP = 0xe8ebe8, AMBER = 0xe07a26, RED = 0xb02a24;

/** The paint jobs seen around Amman. skirt is everything below the waist */
export const COASTER_PAINTS = {
  white: { body: 0xe8e5da, skirt: 0xe8e5da },
  turquoise: { body: 0xebebe6, skirt: 0x1f9fb0 },
  yellow: { body: 0xdf9a1c, skirt: 0xdf9a1c },
};
export type CoasterPaint = keyof typeof COASTER_PAINTS;

const WIDTH = 2.06, HEIGHT = 2.55, BACK = -3.5, FRONT = 3.48, SILL = 0.4;
const AXLES = [-1.75, 2.2];
const WHEEL = 0.38;

/** The minibus that runs the shared routes: an upright face with four round lamps and a folding door on the right */
export class Coaster {
  readonly mesh = new THREE.Group();
  readonly sprung = new THREE.Group();
  readonly wheels: Wheel[];
  readonly bodies: CANNON.Body[];
  readonly axles: [number, number] = [AXLES[0], AXLES[1]];
  readonly engine = 0.85;
  readonly lamps: Vehicle['lamps'] = { head: [0.66, 0.98, FRONT + 0.08], tail: [0.86, 1.0, BACK - 0.08] };

  constructor({ position, rotation = 0, paint, route, plate = 0 }: CoasterConfig, world: CANNON.World) {
    this.mesh.name = 'coaster';
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;
    this.mesh.add(this.sprung);
    this.sprung.add(bodywork(paint, plate));
    this.wheels = steelWheels(this.mesh, this.axles, [0.89, 0.85], { radius: WHEEL, width: 0.24, rim: 0.23, hub: 0.075, dish: -0.01 }, { dish: -0.07 });
    if (route) for (const s of [-1, 1]) {
      const board = paintedSign(route, 1.95, 0.42, { back: '#f0cf2c', ink: '#1c1b19', size: 0.9 });
      board.position.set(s * (WIDTH / 2 + 0.014), 1.1, -2.3);
      board.rotation.y = (s * Math.PI) / 2;
      this.sprung.add(board);
    }
    hangPlates(this.sprung, 0.55, 0.84, plate);
    this.bodies = vehicleBodies([[BACK - 0.05, FRONT + 0.08, HEIGHT]], WIDTH, position, rotation, world);
  }
}

function bodywork(paint: CoasterPaint, who: number): THREE.Mesh {
  const { body, skirt } = COASTER_PAINTS[paint];
  const seam = new THREE.Color(body).multiplyScalar(0.72).getHex();
  const p = new Paintwork(0.35, 0.8, 0.35), { box, slab, bar } = p;
  const arches = AXLES.flatMap((z) => wheelArch(z, 0.48, SILL, 0.46));
  slab([[-3.42, SILL], ...arches, [3.38, SILL], [3.46, 0.55], [FRONT, 1.2], [3.42, 1.36], [3.08, 2.24], [2.92, 2.44], [2.6, HEIGHT], [-3.2, HEIGHT], [-3.42, 2.42], [BACK, 1.4], [BACK, 0.6]], WIDTH, 0, body, true, 0.1);
  // Its chamfer sinks into the body at the waist
  if (skirt !== body) slab([[-3.44, SILL], ...arches, [3.4, SILL], [3.48, 0.55], [FRONT + 0.015, 1.0], [BACK - 0.015, 1.0], [BACK - 0.015, 0.6]], WIDTH + 0.024, 0, skirt, true, 0.1);
  for (const z of AXLES) box(1.16, 0.6, 0.9, 0, 0.66, z, FRAME);

  for (const s of [-1, 1]) {
    const x = s * (WIDTH / 2);
    for (const [z0, z1] of [[-3.24, -2.32], [-2.24, -1.12], [-1.04, 0.08], [0.16, 1.62]]) {
      // The door takes the end of the last window on the right
      const to = s < 0 && z1 === 1.62 ? 0.66 : z1;
      box(0.02, 0.84, to - z0, x, 1.78, (z0 + to) / 2, FRAME);
      box(0.034, 0.74, to - z0 - 0.08, x, 1.78, (z0 + to) / 2, GLASS);
      if (to - z0 > 0.6) box(0.04, 0.74, 0.03, x, 1.78, (z0 + to) / 2, FRAME);
    }
    // The driver's window drops lower than the rest
    slab([[1.72, 1.3], [3.26, 1.3], [2.96, 2.16], [1.72, 2.2]], 0.02, x, FRAME);
    slab([[1.78, 1.36], [3.17, 1.36], [2.92, 2.1], [1.78, 2.14]], 0.034, x, GLASS);
    box(0.014, 0.025, 6.6, x + s * 0.006, 1.02, 0, seam);
    box(0.014, 0.02, 6.2, x, 2.28, -0.3, seam);
    bar(new THREE.Vector3(s * 0.98, 1.5, 3.2), new THREE.Vector3(s * 1.17, 1.72, 3.46), 0.018, FRAME);
    box(0.1, 0.32, 0.18, s * 1.18, 1.74, 3.48, FRAME);
  }

  // --- Folding door ---
  const dx = -WIDTH / 2;
  box(0.04, 1.8, 0.9, dx, 1.34, 1.18, FRAME);
  for (const h of [-1, 1]) {
    box(0.056, 0.96, 0.34, dx, 1.7, 1.18 + h * 0.21, GLASS);
    box(0.066, 0.6, 0.34, dx, 0.84, 1.18 + h * 0.21, skirt);
  }

  // --- Face: a tall windscreen over a flat nose, a scoop in the roof above it ---
  const rake = Math.atan2(0.34, 0.88);
  const screen = (w: number, h: number, d: number, color: number, x = 0, y = 0, turn = 0) =>
    p.add(new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, 0).rotateX(-rake).translate(0, 1.79, 3.25), color);
  screen(WIDTH - 0.14, 0.98, 0.05, FRAME);
  screen(WIDTH - 0.26, 0.87, 0.075, GLASS);
  for (const x of [-0.5, 0.3]) screen(0.62, 0.018, 0.1, FRAME, x, -0.34, -0.22);
  box(1.3, 0.12, 0.7, 0, HEIGHT + 0.03, 2.35, body);
  for (const s of [-1, 1]) box(0.52, 0.07, 0.03, s * 0.31, HEIGHT + 0.03, 2.71, FRAME);
  const disc = (r: number, d: number, x: number, color: number) => p.add(new THREE.CylinderGeometry(r, r, d, 12).rotateX(Math.PI / 2).translate(x, 0.98, FRONT), color);
  box(WIDTH - 0.24, 0.24, 0.03, 0, 0.98, FRONT, FRAME);
  for (let i = 0; i < 3; i++) box(0.86, 0.02, 0.05, 0, 0.91 + i * 0.07, FRONT, 0x4a4d50);
  for (const s of [-1, 1]) {
    for (const x of [0.56, 0.77]) { disc(0.1, 0.05, s * x, STEEL); disc(0.082, 0.07, s * x, LAMP); }
    box(0.13, 0.2, 0.14, s * 0.96, 0.98, FRONT - 0.05, AMBER);
  }
  // Bumpers
  box(WIDTH + 0.04, 0.34, 0.14, 0, 0.6, FRONT, skirt, true);
  for (const s of [-1, 1]) for (const x of [0.36, 0.72]) box(0.28, 0.07, 0.15, s * x, 0.68, FRONT, FRAME);
  box(WIDTH + 0.02, 0.22, 0.12, 0, 0.56, BACK, skirt === body ? seam : skirt, true);

  // --- Back ---
  box(WIDTH - 0.36, 0.72, 0.05, 0, 1.82, BACK + 0.05, FRAME);
  box(WIDTH - 0.48, 0.6, 0.08, 0, 1.82, BACK + 0.05, GLASS);
  for (const s of [-1, 1]) { box(0.15, 0.32, 0.06, s * 0.86, 1.0, BACK, RED); box(0.15, 0.1, 0.066, s * 0.86, 1.0, BACK, AMBER); }

  // The driver, somebody next to them, then the rows
  const rows = [1.0, -0.2, -1.4, -2.6].flatMap((z, i) => [-1, 1].map((s) => ({ x: s * 0.6, y: 1.72, z, who: (i + s + who) % 4 === 0 ? null : i * 2 + s + who * 3 })));
  return p.build('coaster-body', { glass: GLASS, half: WIDTH / 2 - 0.03, back: BACK + 0.06, front: 3.36, belt: 1.38, roof: 2.42, lamp: 0.8, seats: [{ x: 0.55, y: 1.74, z: 2.3, who: 1 + who }, { x: -0.55, y: 1.72, z: 2.3, who: who % 2 ? 6 + who : null }, ...rows] });
}
