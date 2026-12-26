import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Vehicle } from '../traffic/Traffic';
import { steelWheels, type Wheel } from './wheels';
import { hangPlates } from './plates';
import { Paintwork, vehicleBodies, wheelArch } from './Paintwork';

export interface GasTruckConfig {
  /** On the ground, under the middle of the truck */
  position: THREE.Vector3;
  /** 0 faces +Z, PI/2 faces +X */
  rotation?: number;
  /** Which number is on its plates */
  plate?: number;
}

/** Lime, orange and grey: the cylinders sold in Amman */
export const CYLINDER_COLORS = [0x6b8f38, 0xb05a34, 0x74767b];

const BLUE = 0x6698bd, BLUE_DARK = 0x4a7596, GLASS = 0x36414a, STEEL = 0x8c8d8c, TRIM = 0x34363a;
const LAMP = 0xdfe3e0, AMBER = 0xd9772b, RED = 0xa02c24, RUST = 0x6f5848;

const WIDTH = 1.7;
/** The back of the cab, which sits over the front wheels */
const CAB = 0.76;
const BED = { z0: -2.2, z1: 0.7, floor: 0.88, side: 1.06, rail: 1.52 };
const AXLES = [1.3, -1.3];
const WHEEL = 0.34;
const BOTTLE = { radius: 0.17, height: 0.7 };

/** A light blue flat-nosed pickup loaded with gas cylinders, a horn speaker on its roof. Its bodywork is one mesh, coloured by vertex; it faces +Z */
export class GasTruck {
  readonly mesh = new THREE.Group();
  readonly sprung = paint();
  readonly wheels: Wheel[];
  readonly bodies: CANNON.Body[];
  readonly axles: [number, number] = [AXLES[1], AXLES[0]];
  readonly engine = 1;
  readonly lamps: Vehicle['lamps'] = { head: [0.6, 0.83, 2.24], tail: [0.72, 0.64, BED.z0 - 0.1] };

  constructor({ position, rotation = 0, plate = 0 }: GasTruckConfig, world: CANNON.World) {
    this.mesh.name = 'gas-truck';
    this.mesh.add(this.sprung);
    this.wheels = steelWheels(this.mesh, this.axles, [0.72, 0.7], { radius: WHEEL, width: 0.2, rim: 0.215, hub: 0.07, dish: -0.01 });
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;
    hangPlates(this.sprung, 0.55, 0.5, plate);
    // The cab is taller than the load: [from z, to z, top]
    this.bodies = vehicleBodies([[CAB, 2.24, 1.86], [-2.26, CAB, BED.floor + BOTTLE.height]], WIDTH, position, rotation, world);
  }
}

function paint(): THREE.Mesh {
  const p = new Paintwork(0.35, 0.85), { add, box, slab, bar } = p;
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const sides = [-1, 1];

  // --- Cab: one profile over the front wheel, its windscreen running straight down to the nose ---
  slab([[CAB, 0.4], ...wheelArch(AXLES[0], 0.42, 0.4, 0.38), [2.1, 0.4], [2.15, 0.5], [2.15, 0.94], [2.08, 1.08], [1.68, 1.76], [1.54, 1.85], [CAB + 0.08, 1.86], [CAB, 1.8]], WIDTH, 0, BLUE, true, 0.05);
  const slope = Math.atan2(0.4, 0.68);
  const onScreen = (w: number, h: number, d: number, x: number, up: number, color: number) =>
    add(new THREE.BoxGeometry(w, h, d).translate(x, up, 0).rotateX(-slope).translate(0, 1.42, 1.88), color);
  onScreen(WIDTH - 0.18, 0.72, 0.03, 0, 0, TRIM);
  onScreen(WIDTH - 0.28, 0.62, 0.05, 0, 0.01, GLASS);
  for (const x of [-0.38, 0.22]) add(new THREE.BoxGeometry(0.46, 0.015, 0.02).rotateZ(-0.32).translate(x, -0.25, 0.04).rotateX(-slope).translate(0, 1.42, 1.88), TRIM);
  for (const s of sides) {
    const x = s * (WIDTH / 2);
    slab([[0.88, 1.12], [1.97, 1.12], [1.63, 1.71], [0.88, 1.71]], 0.016, x, TRIM);
    slab([[0.93, 1.16], [1.89, 1.16], [1.6, 1.67], [0.93, 1.67]], 0.028, x, GLASS);
    // Door seams, the crease along it and its handle
    box(0.012, 0.26, 0.015, x, 0.96, 0.86, BLUE_DARK);
    box(0.012, 0.3, 0.015, x, 0.94, 1.9, BLUE_DARK);
    box(0.014, 0.018, 1.36, x, 0.84, 1.44, BLUE_DARK);
    box(0.03, 0.035, 0.13, x, 1.02, 0.98, TRIM);
    box(0.03, 0.09, 0.05, x, 1.62, 0.82, AMBER);
    bar(v(s * 0.84, 1.16, 1.86), v(s * 0.96, 1.2, 1.94), 0.014, TRIM);
    box(0.08, 0.17, 0.2, s * 0.97, 1.24, 1.93, TRIM);
  }
  box(WIDTH - 0.4, 0.36, 0.02, 0, 1.52, CAB - 0.005, GLASS);

  // --- Face: lamps wrapping the corners, a slim grille, a black bumper ---
  box(0.92, 0.17, 0.03, 0, 0.83, 2.15, STEEL);
  box(0.84, 0.1, 0.04, 0, 0.815, 2.155, TRIM);
  for (const y of [0.795, 0.835]) box(0.82, 0.012, 0.05, 0, y, 2.155, STEEL);
  for (const s of sides) {
    box(0.36, 0.2, 0.03, s * 0.65, 0.83, 2.15, TRIM);
    box(0.24, 0.15, 0.05, s * 0.6, 0.83, 2.15, LAMP);
    box(0.09, 0.16, 0.1, s * 0.8, 0.83, 2.12, AMBER);
    box(0.06, 0.24, 0.36, s * (WIDTH / 2 - 0.005), 0.53, 2.0, TRIM);
    box(0.18, 0.06, 0.03, s * 0.58, 0.56, 2.24, AMBER);
  }
  box(WIDTH + 0.05, 0.24, 0.14, 0, 0.53, 2.16, TRIM);
  box(WIDTH - 0.12, 0.1, 0.1, 0, 0.38, 2.12, BLUE, true);

  // --- Chassis, tank, and the guards round the back wheels ---
  for (const s of sides) box(0.1, 0.14, 4.0, s * 0.38, 0.6, 0, TRIM);
  box(0.3, 0.26, 0.56, 0.62, 0.56, -0.05, TRIM);
  box(0.3, 0.2, 0.4, -0.62, 0.58, 0.05, TRIM);
  for (const s of sides) {
    const guard = (length: number, y: number, z: number, tilt: number) => add(new THREE.BoxGeometry(0.3, 0.035, length).rotateX(tilt).translate(s * 0.7, y, z), BLUE_DARK);
    guard(0.5, 0.77, AXLES[1], 0);
    guard(0.32, 0.67, AXLES[1] + 0.35, 0.75);
    guard(0.32, 0.67, AXLES[1] - 0.35, -0.75);
    box(0.28, 0.24, 0.02, s * 0.7, 0.44, AXLES[1] - 0.47, TRIM);
    box(0.28, 0.2, 0.02, s * 0.7, 0.4, 0.82, TRIM);
  }

  // --- Bed: folded steel sides with a rack above them, open at the back ---
  const length = BED.z1 - BED.z0, middle = (BED.z0 + BED.z1) / 2, low = BED.floor - 0.1, tall = BED.side - low;
  box(WIDTH, 0.06, length, 0, BED.floor - 0.03, middle, BLUE_DARK);
  for (const s of sides) {
    const x = s * (WIDTH / 2);
    box(0.05, tall, length, x, low + tall / 2, middle, BLUE, true);
    for (const y of [low + 0.02, low + 0.14, BED.side]) box(0.075, 0.03, length + 0.02, x, y, middle, BLUE_DARK);
    // Where the paint has gone: along the bottom edge and at the corners
    for (const [z, w, y, h] of [[-2.0, 0.3, low + 0.06, 0.04], [-1.1, 0.16, low + 0.05, 0.03], [0.3, 0.22, low + 0.055, 0.035], [-2.1, 0.14, BED.side - 0.06, 0.05]]) box(0.053, h, w, x, y, z, RUST);
    for (const z of [-1.7, -0.5, 0.45]) box(0.09, 0.05, 0.04, x, low + 0.02, z, STEEL);
    const posts = 6;
    for (let i = 0; i < posts; i++) box(0.04, BED.rail - BED.side, 0.04, x, (BED.rail + BED.side) / 2, THREE.MathUtils.lerp(BED.z0 + 0.02, BED.z1 - 0.06, i / (posts - 1)), BLUE);
    box(0.045, 0.045, length, x, BED.rail, middle, BLUE);
    box(0.035, 0.035, length, x, (BED.rail + BED.side) / 2 + 0.02, middle, BLUE);
    box(0.13, 0.2, 0.04, s * 0.72, 0.64, BED.z0 - 0.03, RED);
    box(0.13, 0.06, 0.045, s * 0.72, 0.72, BED.z0 - 0.03, AMBER);
    // The hoop behind the cab
    box(0.05, 0.42, 0.05, x - s * 0.02, BED.rail + 0.2, BED.z1 - 0.04, BLUE);
  }
  box(WIDTH, 0.05, 0.05, 0, BED.rail + 0.41, BED.z1 - 0.04, BLUE);
  box(WIDTH - 0.05, tall, 0.05, 0, low + tall / 2, BED.z0, BLUE, true);
  box(WIDTH, 0.03, 0.075, 0, BED.side, BED.z0, BLUE_DARK);
  box(WIDTH - 0.05, tall + 0.1, 0.04, 0, low + tall / 2, BED.z1 - 0.02, BLUE_DARK);
  box(WIDTH - 0.1, 0.1, 0.06, 0, 0.5, BED.z0 - 0.02, TRIM);

  // --- Cylinders, seven rows of four: 0 lime, 1 orange, 2 grey ---
  const load = ['0121', '2102', '1020', '0212', '2101', '1220', '0112'];
  load.forEach((row, r) => [...row].forEach((c, i) => {
    // A different turn for each collar, so they do not stand like soldiers
    bottle((i - 1.5) * 0.39, THREE.MathUtils.lerp(BED.z0 + 0.24, BED.z1 - 0.26, r / (load.length - 1)), CYLINDER_COLORS[Number(c)], r * 2.1 + i * 1.3);
  }));
  function bottle(x: number, z: number, color: number, turn: number): void {
    const { radius: r, height: h } = BOTTLE, y = BED.floor;
    const profile = [[r * 0.9, 0], [r, 0.05], [r, h * 0.58], [r * 0.84, h * 0.7], [r * 0.4, h * 0.77], [0.01, h * 0.78]].map(([px, py]) => new THREE.Vector2(px, py));
    add(new THREE.LatheGeometry(profile, 8).translate(x, y, z), color);
    add(new THREE.CylinderGeometry(0.02, 0.03, 0.09, 5).translate(x, y + h * 0.83, z), 0x7a5a38);
    // The collar: a C of sheet metal on three feet, open toward the valve
    const rim = r * 0.62;
    const sheet = (height: number, at: number, from: number, sweep: number, parts: number) =>
      add(new THREE.CylinderGeometry(rim, rim, height, parts, 1, true, turn + from, sweep).translate(x, y + at, z), color);
    sheet(0.06, h - 0.03, 0, 5.2, 7);
    for (const from of [0, 2.2, 4.5]) sheet(h * 0.24, h * 0.84, from, 0.7, 1);
  }

  // --- The horn that plays the tune, on the back of the roof ---
  box(0.05, 0.1, 0.05, 0.1, 1.9, 1.0, TRIM);
  add(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 8).rotateX(Math.PI / 2).translate(0.1, 2.0, 0.96), TRIM);
  add(new THREE.CylinderGeometry(0.17, 0.045, 0.26, 12, 1, true).rotateX(Math.PI / 2).translate(0.1, 2.0, 1.17), 0xa9a69c);
  add(new THREE.CylinderGeometry(0.035, 0.05, 0.12, 8).rotateX(Math.PI / 2).translate(0.1, 2.0, 1.2), 0xa9a69c);

  return p.build('gas-truck-body', { glass: GLASS, half: WIDTH / 2 - 0.02, back: CAB, front: 2.05, belt: 1.14, roof: 1.84, seats: [{ x: 0.42, y: 1.4, z: 1.28, who: 5 }, { x: -0.42, y: 1.38, z: 1.28, who: 8 }] });
}
