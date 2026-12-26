import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { steelWheels, type Wheel } from './wheels';
import { Paintwork, vehicleBodies, wheelArch } from './Paintwork';
import type { Vehicle } from '../traffic/Traffic';
import { hangPlates } from './plates';
import { lettering, paintedPanel, paintedSign } from './PaintedSign';

export interface CityBusConfig {
  /** On the ground, under the middle of the bus */
  position: THREE.Vector3;
  /** 0 faces +Z, PI/2 faces +X */
  rotation?: number;
  /** Where it is going, in lights over the windscreen */
  route: string;
  /** Which number is on its plates */
  plate?: number;
}

const CRIMSON = 0x964050, WHITE = 0xe9ebea, FRAME = 0x17181b, GLASS = 0x303d46;
const LAMP = 0xdfe3e0, AMBER = 0xe07a26, RED = 0xb02a24, GREY = 0x55585b, RAIL = 0xe0a92c;

const WIDTH = 2.5, HEIGHT = 3.0, BACK = -6, FRONT = 6, SILL = 0.34;
const FRONT_AXLE = 3.3, BACK_AXLE = -2.6;
const AXLES = [BACK_AXLE, FRONT_AXLE];
const WHEEL = 0.48;
/** The painted part of the side, below the windows */
const SIDE = 0.98;

/** Amman's rapid bus: crimson, black glass up to a white roof, the city painted along its sides and its doors on the right */
export class CityBus {
  readonly mesh = new THREE.Group();
  readonly sprung = new THREE.Group();
  readonly wheels: Wheel[];
  readonly bodies: CANNON.Body[];
  readonly axles: [number, number] = [BACK_AXLE, FRONT_AXLE];
  readonly engine = 0.7;
  readonly lamps: Vehicle['lamps'] = { head: [0.92, 0.86, FRONT + 0.08], tail: [1.04, 1.14, BACK - 0.08] };

  constructor({ position, rotation = 0, route, plate = 0 }: CityBusConfig, world: CANNON.World) {
    this.mesh.name = 'city-bus';
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;
    this.mesh.add(this.sprung);
    this.sprung.add(bodywork(plate));
    this.wheels = steelWheels(this.mesh, this.axles, [1.06, 1], { radius: WHEEL, width: 0.3, rim: 0.29, hub: 0.1, dish: -0.01 }, { dish: -0.1 });
    const lights = paintedSign(route, 1.9, 0.3, { back: '#0d0d0e', ink: '#ffb02e', lit: true, size: 0.92 });
    lights.position.set(0, 2.68, FRONT + 0.005);
    lights.rotation.x = -0.06;
    const nose = paintedPanel(1.2, 0.36, 'الباص سريع التردد', (c) => rapidBus(c, 0.6, 0));
    nose.position.set(0, 1.0, FRONT + 0.03);
    this.sprung.add(lights, nose);
    for (const s of [-1, 1]) {
      const side = paintedPanel(FRONT - BACK, SIDE, 'عمّان الباص سريع التردد', s > 0 ? hillsSide : skylineSide);
      side.position.set(s * (WIDTH / 2 + 0.008), SILL + SIDE / 2, 0);
      side.rotation.y = (s * Math.PI) / 2;
      this.sprung.add(side);
    }
    hangPlates(this.sprung, 0.6, 0.7, plate);
    this.bodies = vehicleBodies([[BACK - 0.04, FRONT + 0.06, HEIGHT]], WIDTH, position, rotation, world);
  }
}

type Ink = CanvasRenderingContext2D;
const INK = '#f1efee', PINK = '#d9607c';

function shape(c: Ink, color: string, ...points: [number, number][]): void {
  c.fillStyle = color;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.fill();
}

/** The name of the service, on two lines */
function rapidBus(c: Ink, x: number, y: number): void {
  lettering(c, 'الباص', x, y + 0.13, 0.27, INK);
  lettering(c, 'سريع التردد', x, y + 0.29, 0.15, INK);
}

function cityName(c: Ink, x: number, y: number): void {
  lettering(c, 'عمّان', x, y, 0.46, INK);
  lettering(c, 'AMMAN', x, y + 0.27, 0.25, INK);
}

/** No paint over the wheels */
function openArches(c: Ink, ...at: number[]): void {
  c.globalCompositeOperation = 'destination-out';
  for (const x of at) { c.beginPath(); c.arc(x, SIDE, 0.7, 0, Math.PI * 2); c.fill(); }
  c.globalCompositeOperation = 'source-over';
}

/** A hill with a few flat-roofed houses stepping over it */
function hill(c: Ink, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y + r, r, Math.PI * 1.22, Math.PI * 1.78);
  c.fill();
  for (const [dx, w, h] of [[-0.3, 0.12, 0.05], [-0.18, 0.1, 0.16], [0.06, 0.12, 0.1], [0.18, 0.1, 0.02]]) c.fillRect(x + dx * r, y - h * r + 0.06 * r, w * r, (h + 0.12) * r);
}

/** Left side, read from the front of the bus */
function hillsSide(c: Ink): void {
  c.fillStyle = INK;
  c.fillRect(3.5, 0.82, 3.9, 0.025);
  cityName(c, 4.35, 0.3);
  c.save();
  c.translate(6.3, 0.02);
  c.scale(1.9, 1.9);
  rapidBus(c, 0, 0);
  c.restore();
  hill(c, 7.85, 0.4, 1.0, INK);
  hill(c, 10.6, 0.5, 1.3, PINK);
  hill(c, 9.75, 0.28, 1.1, INK);
  hill(c, 11.1, 0.24, 1.1, INK);
  hill(c, 10.3, 0.68, 1.1, INK);
  shape(c, PINK, [7.0, 0.98], [7.9, 0.7], [7.9, 0.98]);
  openArches(c, FRONT - FRONT_AXLE, FRONT - BACK_AXLE);
}

/** Right side, read from the back: the Citadel's columns, the Abdoun bridge, a minaret and a dome */
function skylineSide(c: Ink): void {
  shape(c, INK, [0.08, 0.98], [0.08, 0.66], [1.5, 0.7], [2.3, 0.78], [4.6, 0.8], [6.0, 0.95], [6.0, 0.98]);
  c.fillStyle = INK;
  for (const [x, top] of [[0.2, 0.14], [0.46, 0.24], [0.72, 0.05], [0.98, 0.05]]) { c.fillRect(x, top, 0.13, 0.7); c.fillRect(x - 0.03, top, 0.19, 0.05); }
  c.fillRect(0.68, 0, 0.47, 0.06);
  for (const x of [1.75, 2.62]) {
    shape(c, INK, [x - 0.12, 0.8], [x - 0.02, 0.1], [x + 0.05, 0.1], [x - 0.02, 0.8]);
    for (let i = 1; i <= 4; i++) for (const s of [-1, 1]) shape(c, INK, [x, 0.1 + i * 0.04], [x + s * i * 0.11, 0.76], [x + s * i * 0.11 + 0.018, 0.76], [x + 0.012, 0.1 + i * 0.04]);
  }
  c.fillRect(4.2, 0.14, 0.09, 0.7);
  shape(c, INK, [4.17, 0.16], [4.245, 0], [4.32, 0.16]);
  c.fillRect(4.15, 0.34, 0.19, 0.04);
  c.beginPath(); c.arc(4.68, 0.62, 0.24, Math.PI, Math.PI * 2); c.fill();
  c.fillRect(4.44, 0.6, 0.48, 0.25);
  lettering(c, 'BRT', 5.62, 0.5, 0.5, INK);
  cityName(c, 8.12, 0.34);
  openArches(c, BACK_AXLE - BACK, FRONT_AXLE - BACK);
}

function bodywork(who: number): THREE.Mesh {
  const p = new Paintwork(0.3, 0.75, 0.3), { box, slab, bar } = p;
  const arches = AXLES.flatMap((z) => wheelArch(z, 0.62, SILL, 0.66));
  slab([[-5.94, SILL], ...arches, [5.9, SILL], [FRONT, 0.55], [FRONT, 1.15], [5.86, 2.86], [5.72, HEIGHT - 0.04], [-5.86, HEIGHT - 0.04], [-5.98, 2.8], [BACK, 0.55]], WIDTH, 0, CRIMSON, true, 0.09);
  for (const z of AXLES) box(1.36, 0.75, 1.2, 0, 0.74, z, FRAME);
  // White roof edge, the air conditioning, the engine's cowl at the back
  box(WIDTH - 0.1, 0.1, 11.5, 0, HEIGHT - 0.03, -0.05, WHITE);
  box(1.8, 0.18, 3.2, 0, HEIGHT + 0.1, 1.2, WHITE);
  box(1.5, 0.06, 2.8, 0, HEIGHT + 0.21, 1.2, WHITE);
  box(1.9, 0.18, 2.0, 0, HEIGHT + 0.1, -4.4, GREY);

  /** Black glass between z0 and z1, split into panes, each with an opening light at the top */
  const windows = (s: number, z0: number, z1: number, panes: number, lean = 0) => {
    const x = s * (WIDTH / 2), w = (z1 - z0) / panes;
    slab([[z0, 1.34], [z1, 1.34], [z1, 2.8], [z0 - lean, 2.8]], 0.03, x, FRAME);
    for (let i = 0; i < panes; i++) {
      const z = z0 + (i + 0.5) * w;
      box(0.046, 0.8, w - 0.08, x, 1.8, z, GLASS);
      box(0.046, 0.26, w - 0.08, x, 2.37, z, GLASS);
      // The yellow poles inside
      box(0.05, 0.78, 0.025, x, 1.8, z + w * 0.22, RAIL);
    }
  };
  windows(1, -4.3, 5.75, 7, 0.35);
  windows(-1, -4.3, 0.1, 3, 0.45);
  // The right side is solid over the front wheel
  box(0.03, 0.02, 2.6, -WIDTH / 2, 1.34, 3.0, FRAME);

  // --- Doors, on the kerb side ---
  for (const [z, w, solid] of [[0.92, 1.44, true], [5.06, 1.3, false]] as const) {
    const x = -WIDTH / 2;
    box(0.05, 2.42, w, x, 1.6, z, FRAME);
    for (const h of [-1, 1]) {
      box(0.066, 2.02, w / 2 - 0.1, x, 1.5, z + (h * w) / 4, GLASS);
      if (solid) box(0.074, 0.74, w / 2 - 0.1, x, 0.88, z + (h * w) / 4, CRIMSON);
      box(0.08, 0.6, 0.03, x, 1.62, z + h * 0.1, RAIL);
    }
  }

  // --- Face: one black sheet of glass from the crown to the badge ---
  const face = (w: number, h: number, y: number, d: number, color: number) => p.add(new THREE.BoxGeometry(w, h, d).rotateX(-0.08).translate(0, y, FRONT - 0.065), color);
  face(WIDTH - 0.12, 1.62, 2.08, 0.11, FRAME);
  face(WIDTH - 0.3, 1.1, 1.92, 0.17, GLASS);
  box(WIDTH - 0.3, 0.05, 0.03, 0, 0.44, FRONT - 0.01, FRAME);
  for (const s of [-1, 1]) {
    // Slanted lamps, their outer ends riding up
    const lamp = (w: number, h: number, d: number, x: number, color: number) => p.add(new THREE.BoxGeometry(w, h, d).rotateZ(s * 0.42).translate(s * x, 0.86, FRONT), color);
    lamp(0.52, 0.2, 0.04, 0.92, FRAME);
    lamp(0.4, 0.12, 0.06, 0.92, LAMP);
    bar(new THREE.Vector3(s * 0.12, 1.33, FRONT + 0.05), new THREE.Vector3(s * 0.95, 1.5, FRONT + 0.03), 0.014, FRAME, 4);
    bar(new THREE.Vector3(s * 1.1, 2.72, 5.84), new THREE.Vector3(s * 1.36, 2.6, 6.2), 0.03, FRAME);
    box(0.13, 0.44, 0.2, s * 1.38, 2.34, 6.2, FRAME);
    for (const z of [-4.9, -1.5, 2.3, 4.2]) box(0.02, 0.05, 0.1, s * (WIDTH / 2 + 0.012), 0.6, z, AMBER);
  }

  // --- Back: a window, the engine's grilles, lamps ---
  box(2.05, 0.8, 0.05, 0, 2.3, BACK, FRAME);
  box(1.9, 0.66, 0.07, 0, 2.3, BACK, GLASS);
  for (let i = 0; i < 6; i++) {
    box(1.5, 0.03, 0.03, 0, 1.0 + i * 0.09, BACK, FRAME);
    box(0.03, 0.05, 0.8, WIDTH / 2, 1.75 + i * 0.15, -5.3, FRAME);
  }
  for (const s of [-1, 1]) { box(0.13, 0.42, 0.05, s * 1.04, 1.14, BACK, RED); box(0.13, 0.13, 0.05, s * 1.04, 1.44, BACK, AMBER); }

  // The driver, then rows of two on both sides, some of them empty
  const rows = [3.9, 2.6, -0.4, -1.9, -3.4].flatMap((z, i) => [-1, 1].map((s) => ({ x: s * (0.78 - 0.1 * ((i + who) % 2)), y: 1.86, z, who: (i * 3 + s + who * 2) % 4 === 0 ? null : i * 2 + s + who * 5 })));
  return p.build('city-bus-body', { glass: GLASS, half: WIDTH / 2 - 0.04, back: BACK + 0.05, front: FRONT - 0.05, belt: 1.38, roof: 2.82, lamp: 1.1, seats: [{ x: 0.62, y: 1.88, z: 4.95, who: 3 + who }, ...rows] });
}
