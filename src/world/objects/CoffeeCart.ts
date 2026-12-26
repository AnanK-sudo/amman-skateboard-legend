import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Paintwork } from './Paintwork';
import { paintedSign } from './PaintedSign';

const RED = 0x8f2d22, CREAM = 0xf1e6cf, WOOD = 0x7a5233, DARK = 0x2a2522, BRASS = 0xc79a3f, STEEL = 0xa9adb0, TYRE = 0x1b1a19;
const LONG = 2.1, DEEP = 1, COUNTER = 1.02, ROOF = 2.24;

/** A cart that sells coffee, its counter towards +Z: brass pots, a tray of cups and a striped awning */
export class CoffeeCart {
  readonly mesh = new THREE.Group();
  readonly body: CANNON.Body;

  constructor(position: THREE.Vector3, rotation: number, world: CANNON.World) {
    const p = new Paintwork(-1, 0), { add, box, bar } = p, v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const round = (r0: number, r1: number, h: number, x: number, y: number, z: number, color: number) => add(new THREE.CylinderGeometry(r1, r0, h, 14).translate(x, y + h / 2, z), color);
    box(LONG, COUNTER - 0.3, DEEP, 0, 0.3 + (COUNTER - 0.3) / 2, 0, RED);
    for (let i = 0; i < 5; i++) box(LONG / 5 - 0.07, 0.5, 0.03, (i - 2) * (LONG / 5), 0.64, DEEP / 2, 0x9c3a2c);
    box(LONG + 0.16, 0.06, DEEP + 0.16, 0, COUNTER + 0.03, 0, WOOD);
    for (const x of [-0.72, 0.72]) for (const z of [-1, 1]) add(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 18).rotateX(Math.PI / 2).translate(x, 0.27, z * (DEEP / 2 + 0.05)), TYRE);
    for (const x of [-0.72, 0.72]) for (const z of [-1, 1]) add(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 14).rotateX(Math.PI / 2).translate(x, 0.27, z * (DEEP / 2 + 0.05)), 0x777b7e);
    // Posts, and an awning that hangs over the counter
    for (const x of [-1, 1]) for (const z of [-1, 1]) bar(v(x * (LONG / 2 - 0.03), COUNTER, z * (DEEP / 2 - 0.04)), v(x * (LONG / 2 - 0.03), ROOF, z * (DEEP / 2 - 0.04)), 0.022, STEEL);
    const stripes = 10, wide = (LONG + 0.5) / stripes;
    for (let i = 0; i < stripes; i++) {
      const x = (i - (stripes - 1) / 2) * wide, color = i % 2 ? CREAM : RED;
      add(new THREE.BoxGeometry(wide, 0.035, 1.75).rotateX(0.16).translate(x, ROOF + 0.02, 0.1), color);
      box(wide, 0.16, 0.025, x, ROOF - 0.2, 0.965, color);
    }
    // Hot sand with brass pots in it, a machine, cups, beans
    box(0.78, 0.12, 0.6, -0.52, COUNTER + 0.12, -0.08, STEEL);
    box(0.7, 0.02, 0.52, -0.52, COUNTER + 0.185, -0.08, 0xc9a46a);
    for (const [x, z] of [[-0.72, -0.2], [-0.42, -0.22], [-0.6, 0.06]]) {
      round(0.075, 0.05, 0.13, x, COUNTER + 0.18, z, BRASS);
      bar(v(x + 0.05, COUNTER + 0.29, z), v(x + 0.27, COUNTER + 0.36, z + 0.03), 0.011, WOOD, 5);
    }
    box(0.44, 0.24, 0.36, 0.22, COUNTER + 0.18, -0.2, DARK);
    box(0.4, 0.04, 0.1, 0.22, COUNTER + 0.22, 0.02, BRASS);
    for (let i = 0; i < 6; i++) round(0.032, 0.042, 0.1, 0.6 + (i % 3) * 0.13, COUNTER + 0.06, 0.12 + Math.floor(i / 3) * 0.14, CREAM);
    for (let i = 0; i < 3; i++) round(0.034, 0.044, 0.2 + i * 0.07, 0.62 + i * 0.13, COUNTER + 0.06, -0.24, CREAM);
    this.mesh.add(p.build('coffee-cart'));
    const sign = paintedSign('قهوة', 1.5, 0.52, { back: '#1f1713', ink: '#ffc83d', lit: true, size: 0.86 });
    sign.position.set(0, ROOF + 0.42, 0.55);
    this.mesh.add(sign);
    const back = paintedSign('قهوة', 1.5, 0.52, { back: '#1f1713', ink: '#ffc83d', lit: true, size: 0.86 });
    back.position.set(0, ROOF + 0.42, 0.53);
    back.rotation.y = Math.PI;
    this.mesh.add(back);
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;
    this.body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(LONG / 2, COUNTER / 2, DEEP / 2)) });
    // The awning too: it stops the camera, and whoever jumps at it
    this.body.addShape(new CANNON.Box(new CANNON.Vec3(LONG / 2 + 0.25, 0.2, 0.88)), new CANNON.Vec3(0, ROOF - COUNTER / 2, 0.1));
    this.body.position.set(position.x, position.y + COUNTER / 2, position.z);
    this.body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotation);
    world.addBody(this.body);
  }
}

/** A paper cup with a lid, standing on its foot */
export function paperCup(): THREE.Group {
  const g = new THREE.Group(), add = (r0: number, r1: number, h: number, y: number, color: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 20), new THREE.MeshStandardMaterial({ color, roughness: 0.6, emissive: color, emissiveIntensity: 0.25 }));
    m.position.y = y + h / 2;
    g.add(m);
  };
  add(0.25, 0.36, 0.8, 0, 0xf7eedc);
  add(0.29, 0.335, 0.34, 0.22, 0xff6b35);
  add(0.4, 0.38, 0.09, 0.8, 0x2a2522);
  add(0.3, 0.28, 0.07, 0.89, 0x2a2522);
  return g;
}

/** What a rider carries the coffee in: a square bag on the back. Its straps' side is +Z */
export function coffeeBag(): THREE.Group {
  const g = new THREE.Group(), p = new Paintwork(-1, 0);
  p.box(0.31, 0.33, 0.22, 0, 0, 0, 0xe2571f);
  p.box(0.315, 0.03, 0.225, 0, 0.1, 0, 0x2a2522);
  p.box(0.25, 0.04, 0.02, 0, -0.125, -0.112, 0xf1e6cf);
  for (const s of [-1, 1]) p.bar(new THREE.Vector3(s * 0.1, 0.15, 0.1), new THREE.Vector3(s * 0.11, 0.17, 0.2), 0.014, 0x2a2522);
  g.add(p.build('coffee-bag'));
  const cup = paperCup();
  cup.scale.set(0.17, 0.17, 0.04);
  cup.position.set(0, -0.09, -0.115);
  g.add(cup);
  return g;
}
