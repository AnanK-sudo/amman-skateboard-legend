import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAMPS } from '@/shaders/GraffitiMaterial';

export interface GasTruckConfig {
  /** On the ground, under the middle of the truck */
  position: THREE.Vector3;
  /** 0 faces +Z, PI/2 faces +X */
  rotation?: number;
}

/** Lime, orange and grey: the cylinders sold in Amman */
export const CYLINDER_COLORS = [0x86b52c, 0xd96a1f, 0x7f888d];

const BLUE = 0x7cbfe6, BLUE_DARK = 0x5d9fc8, GLASS = 0x2b3a44, TYRE = 0x23221f, STEEL = 0x8f9594, TRIM = 0x3b3d3d;
const LAMP = 0xfff2c9, AMBER = 0xf0922b, RED = 0xb52a22, DUST = 0xc2ab86;

const WIDTH = 1.7;
const BED = { z0: -2.25, z1: -0.02, floor: 0.78 };
const AXLES = [1.42, -1.35];
const WHEEL = 0.33;
const BOTTLE = { radius: 0.165, height: 0.68 };

const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMPS.r3 });

/** A light blue pickup loaded with gas cylinders, a horn speaker on its roof. One mesh, coloured by vertex; it faces +Z */
export class GasTruck {
  readonly mesh: THREE.Mesh;
  readonly bodies: CANNON.Body[];

  constructor({ position, rotation = 0 }: GasTruckConfig, world: CANNON.World) {
    this.mesh = new THREE.Mesh(truckGeometry(), material);
    this.mesh.name = 'gas-truck';
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;
    this.mesh.castShadow = this.mesh.receiveShadow = true;

    // Bonnet, cab and load are different heights: [from z, to z, top]
    this.bodies = [[1.12, 2.3, 1.05], [-0.02, 1.12, 1.78], [-2.32, -0.02, BED.floor + BOTTLE.height]].map(([z0, z1, top]) => {
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
      body.addShape(new CANNON.Box(new CANNON.Vec3(WIDTH / 2, top / 2, (z1 - z0) / 2)));
      const at = new THREE.Vector3(0, top / 2, (z0 + z1) / 2).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation).add(position);
      body.position.set(at.x, at.y, at.z);
      body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotation);
      body.aabbNeedsUpdate = true;
      world.addBody(body);
      return body;
    });
  }
}

function truckGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  /** dusty: road dust climbs the paint from the bottom */
  const add = (geo: THREE.BufferGeometry, color: number, dusty = false) => {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    flat.deleteAttribute('uv');
    flat.computeVertexNormals();
    const pos = flat.attributes.position, colors = new Float32Array(pos.count * 3);
    const paint = new THREE.Color(color), dust = new THREE.Color(DUST), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      c.copy(paint);
      if (dusty) c.lerp(dust, 0.55 * THREE.MathUtils.clamp((0.85 - pos.getY(i)) / 0.5, 0, 1));
      c.toArray(colors, i * 3);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(flat);
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, dusty = false) =>
    add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, dusty);
  /** A side view as [z, y] points, given a width and a small chamfer */
  const slab = (points: [number, number][], width: number, x: number, color: number, dusty = false, bevel = 0) => {
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 6 });
    // The profile's x becomes the truck's length
    add(geo.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2).translate(x, 0, 0), color, dusty);
  };
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, sides = 6) => {
    const geo = new THREE.CylinderGeometry(r, r, a.distanceTo(b), sides, 1, true);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    add(geo.translate(...a.clone().add(b).multiplyScalar(0.5).toArray()), color);
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // --- Cab and bonnet, with the front wheel arch cut out ---
  const arch: [number, number][] = [];
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; arch.push([AXLES[0] - Math.cos(a) * 0.42, WHEEL + Math.sin(a) * 0.42]); }
  slab([[0, 0.36], ...arch, [2.2, 0.36], [2.24, 0.62], [2.2, 0.94], [1.2, 1.08], [0.74, 1.68], [0.62, 1.74], [0.04, 1.74], [0, 1.68]], WIDTH, 0, BLUE, true, 0.05);
  // Glass: sides, windscreen, rear window
  for (const s of [-1, 1]) {
    slab([[0.14, 1.12], [1.04, 1.12], [0.68, 1.6], [0.14, 1.6]], 0.02, s * (WIDTH / 2), GLASS);
    box(0.03, 0.62, 0.02, s * (WIDTH / 2), 0.78, 0.06, BLUE_DARK);
    box(0.03, 0.62, 0.02, s * (WIDTH / 2), 0.78, 0.98, BLUE_DARK);
    box(0.04, 0.03, 0.14, s * (WIDTH / 2 + 0.01), 0.98, 0.2, TRIM);
    // Mirrors on stalks
    bar(v(s * 0.84, 1.14, 1.02), v(s * 0.97, 1.24, 1.05), 0.012, TRIM);
    box(0.05, 0.2, 0.13, s * 0.98, 1.28, 1.05, TRIM);
  }
  const screen = new THREE.BoxGeometry(WIDTH - 0.26, 0.6, 0.02).rotateX(-Math.atan2(0.46, 0.6)).translate(0, 1.385, 0.985);
  add(screen, GLASS);
  box(WIDTH - 0.4, 0.4, 0.02, 0, 1.4, -0.005, GLASS);

  // --- Face ---
  box(WIDTH - 0.5, 0.2, 0.04, 0, 0.8, 2.22, TRIM);
  for (const y of [0.75, 0.8, 0.85]) box(WIDTH - 0.56, 0.015, 0.05, 0, y, 2.23, STEEL);
  for (const s of [-1, 1]) {
    box(0.2, 0.17, 0.05, s * 0.68, 0.8, 2.225, LAMP);
    box(0.06, 0.12, 0.06, s * 0.81, 0.62, 2.2, AMBER);
  }
  box(WIDTH + 0.04, 0.17, 0.14, 0, 0.45, 2.27, STEEL);
  box(0.44, 0.11, 0.02, 0, 0.47, 2.35, 0xe9e6da);

  // --- Chassis and bed ---
  box(1.0, 0.16, 4.2, 0, 0.5, 0, TRIM);
  const length = BED.z1 - BED.z0, middle = (BED.z0 + BED.z1) / 2;
  box(WIDTH, 0.08, length, 0, BED.floor - 0.04, middle, BLUE_DARK, true);
  for (const s of [-1, 1]) {
    box(0.05, 0.24, length, s * (WIDTH / 2 - 0.025), BED.floor + 0.06, middle, BLUE, true);
    box(0.07, 0.04, length, s * (WIDTH / 2 - 0.025), BED.floor + 0.19, middle, BLUE_DARK);
    // Flaps over the back wheels
    box(0.06, 0.1, 1.0, s * (WIDTH / 2 - 0.03), 0.69, AXLES[1], BLUE_DARK, true);
    box(0.12, 0.2, 0.04, s * 0.74, 0.62, BED.z0 - 0.03, RED);
    box(0.12, 0.05, 0.045, s * 0.74, 0.7, BED.z0 - 0.03, AMBER);
  }
  box(WIDTH, 0.24, 0.05, 0, BED.floor + 0.06, BED.z0, BLUE, true);
  box(WIDTH - 0.1, 0.24, 0.05, 0, BED.floor + 0.06, BED.z1 - 0.03, BLUE, true);
  box(WIDTH, 0.1, 0.08, 0, 0.44, BED.z0 - 0.03, STEEL);
  // The rack that holds the load in
  const top = BED.floor + 0.6, side = WIDTH / 2 - 0.03, ends = [BED.z0 + 0.03, BED.z1 - 0.04];
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 3; i++) { const z = THREE.MathUtils.lerp(ends[0], ends[1], i / 3); bar(v(s * side, BED.floor, z), v(s * side, top, z), 0.018, BLUE_DARK); }
    for (const y of [top, top - 0.19]) bar(v(s * side, y, ends[0]), v(s * side, y, ends[1]), 0.018, BLUE);
  }
  for (const z of ends) for (const y of [top, top - 0.2]) bar(v(-side, y, z), v(side, y, z), 0.018, BLUE);

  // --- Wheels ---
  for (const z of AXLES) for (const s of [-1, 1]) {
    const wheel = (r: number, w: number, x: number, color: number) => add(new THREE.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2).translate(s * x, WHEEL, z), color);
    wheel(WHEEL, 0.2, 0.74, TYRE);
    wheel(0.2, 0.21, 0.74, STEEL);
    wheel(0.07, 0.23, 0.74, TRIM);
  }

  // --- Cylinders: four across, six deep, the colours mixed ---
  // Eight of each colour: 0 lime, 1 orange, 2 grey
  const load = ['0120', '2101', '1022', '0210', '2112', '1020'];
  for (let row = 0; row < 6; row++) for (let i = 0; i < 4; i++) {
    bottle((i - 1.5) * 0.385, BED.floor, THREE.MathUtils.lerp(BED.z0 + 0.24, BED.z1 - 0.26, row / 5), CYLINDER_COLORS[Number(load[row][i])]);
  }
  function bottle(x: number, y: number, z: number, color: number): void {
    const { radius: r, height: h } = BOTTLE;
    const profile = [[r * 0.86, 0], [r * 0.86, 0.04], [r, 0.08], [r, h * 0.6], [r * 0.8, h * 0.73], [r * 0.25, h * 0.79]].map(([px, py]) => new THREE.Vector2(px, py));
    add(new THREE.LatheGeometry(profile, 8).translate(x, y, z), color);
    // The valve and the collar you carry it by
    add(new THREE.CylinderGeometry(0.022, 0.028, 0.08, 5).translate(x, y + h * 0.84, z), 0xc79b3b);
    add(new THREE.TorusGeometry(r * 0.56, 0.013, 3, 7).rotateX(Math.PI / 2).translate(x, y + h - 0.013, z), color);
    for (const a of [0.4, 2.5, 4.6]) bar(v(x + Math.cos(a) * r * 0.56, y + h * 0.74, z + Math.sin(a) * r * 0.56), v(x + Math.cos(a) * r * 0.56, y + h - 0.013, z + Math.sin(a) * r * 0.56), 0.012, color, 3);
  }

  // --- The horn that plays the tune ---
  bar(v(0, 1.72, 0.45), v(0, 1.9, 0.45), 0.025, TRIM);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8).rotateX(Math.PI / 2).translate(0, 1.95, 0.36), TRIM);
  add(new THREE.CylinderGeometry(0.19, 0.05, 0.28, 12, 1).rotateX(Math.PI / 2).translate(0, 1.95, 0.57), STEEL);
  add(new THREE.CircleGeometry(0.15, 12).translate(0, 1.95, 0.715), TRIM);

  return mergeGeometries(parts)!;
}
