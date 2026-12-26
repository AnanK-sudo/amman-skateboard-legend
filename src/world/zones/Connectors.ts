import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Zone, ZoneConfig } from '../ZoneBase';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAll, kitsFor } from '@/world/assets/place';
import { createTextured, ROAD_TINT, STEEL } from '@/shaders/GraffitiMaterial';
import { EAST_CIRCLE, MOUTH, WEST_CIRCLE } from '../traffic/circuit';
import { Ledge } from '../objects/Ledge';
import { CoffeeCart } from '../objects/CoffeeCart';
import { CARTS } from '../coffeeStops';
import { paintedSign } from '../objects/PaintedSign';
import { boxWithWorldUVs, planeWithWorldUVs } from '@/world/geometry/worldUV';
import { roofGear, roofsOf } from '../objects/RoofGear';
import { EAST_FLOODS, eastEnd } from './eastEnd';
import { CONNECTORS_LAYOUT, WORLD_LIMITS } from './layouts/connectors';
import { CONNECTORS_PEOPLE } from './layouts/connectors.people';

/** The streets between the zones, plus the ground under the whole world. Loaded at the world origin. */
export class Connectors implements Zone {
  readonly config: ZoneConfig = { id: 'connectors', name: 'The East End', spawnPoint: new THREE.Vector3(230, 1, 47) };
  readonly kits = kitsFor(CONNECTORS_LAYOUT.placements);
  readonly layout = CONNECTORS_LAYOUT;
  readonly people = CONNECTORS_PEOPLE;
  readonly floods = EAST_FLOODS;
  private ctx: ZoneContext | null = null;

  load(scene: THREE.Scene, world: CANNON.World): void {
    this.ctx = new ZoneContext(scene, world);
    const lay = (w: number, d: number, x: number, y: number, z: number, material: THREE.Material, turn = 0) => {
      const m = new THREE.Mesh(planeWithWorldUVs(w, d), material);
      m.rotation.set(-Math.PI / 2, 0, turn);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.ctx!.add(m);
    };
    lay(560, 360, -5, -0.05, 10, createTextured('asphalt', 6));
    // Where downtown's roads stop short of these streets: a zebra crossing, lapped over the pale ends of the tarmac on both sides
    const tar = createTextured('asphalt', 8, 0xaa9f8c), paint = new THREE.MeshStandardMaterial({ color: 0xd9d4c6, roughness: 0.7 });
    for (const side of [1, -1]) {
      lay(6.8, 16, side * 67, 0.043, side * 28, tar);
      for (let z = -7; z <= 7; z += 1) lay(3.2, 0.5, side * 67, 0.049, side * 28 + z, paint);
    }
    // The side streets of the plaza, one way each: tarmac between two painted lines
    for (const [x, w] of [[-52, 7], [37.9, 5.4]]) {
      lay(w, 41, x, 0.03, 0, tar);
      for (const side of [-1, 1]) lay(0.14, 41, x + side * (w / 2 - 0.2), 0.036, 0, paint);
    }
    // The road's bare edge at Old Amman's square
    lay(0.9, 16.4, -134.1, 0.052, -28, createTextured('sidewalk', 2, 0xe8dcc4));
    // Its two edges past the end of the pavement, and the turning circle painted in front of the gate
    for (const side of [-1, 1]) lay(33, 0.7, -118, 0.05, -28 + side * 8.2, createTextured('sidewalk', 2, 0xe8dcc4));
    this.turningCircle(tar, paint);
    // Down between the houses to the Wadi's gate, with a pavement either side
    lay(35.6, 8, 121, 0.01, 50.1, createTextured('road2', 6, ROAD_TINT), Math.PI / 2);
    for (const side of [-1, 1]) lay(1.8, 35.6, 121 + side * 4.9, 0.02, 50.1, createTextured('sidewalk', 2, 0xf2e8d5));
    // East along the same street, on past the park to the edge of town
    lay(46, 9, 212, 0.02, 28, createTextured('road2', 6, ROAD_TINT));
    for (const side of [-1, 1]) lay(38, 3, 208, 0.025, 28 + side * 6, createTextured('sidewalk', 2, 0xf2e8d5));
    this.circle(world);
    eastEnd(world, (mesh, body) => { this.ctx!.add(mesh); if (body) this.ctx!.addBody(body); });
    for (const c of CARTS) {
      const cart = new CoffeeCart(new THREE.Vector3(c.x, 0, c.z), c.yaw, world);
      world.removeBody(cart.body);
      this.ctx.add(cart.mesh);
      this.ctx.addBody(cart.body);
    }
    this.edge(world, lay);
    const plane = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    plane.addShape(new CANNON.Plane());
    plane.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    this.ctx.addBody(plane);
    placeAll(this.ctx, CONNECTORS_LAYOUT.placements);
    roofsOf(CONNECTORS_LAYOUT.placements).forEach((r, i) => this.ctx!.add(roofGear(r, 200 + i)));
  }

  private turningCircle(tar: THREE.Material, paint: THREE.Material): void {
    const { x, z, island } = WEST_CIRCLE, flat = (g: THREE.BufferGeometry, y: number, m: THREE.Material) => {
      const { position, uv } = g.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), position.getY(i));
      const mesh = new THREE.Mesh(g.rotateX(-Math.PI / 2), m);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.ctx!.add(mesh);
    };
    flat(new THREE.CircleGeometry(7.6, 48), 0.044, tar);
    flat(new THREE.RingGeometry(island - 0.16, island, 40), 0.05, paint);
    // Hatched inside, dashed outside
    for (let i = -2; i <= 2; i++) { const long = Math.sqrt((island - 0.3) ** 2 - (i * 0.8) ** 2) * 2; flat(new THREE.PlaneGeometry(0.22, long).translate(i * 0.8, 0, 0).rotateZ(Math.PI / 4), 0.05, paint); }
    for (let i = 0; i < 18; i++) flat(new THREE.RingGeometry(7.3, 7.44, 4, 1, (i / 18) * Math.PI * 2, Math.PI / 18), 0.05, paint);
  }

  /** Amman counts its circles, first to eighth. This is the next one: the road goes round it and back to town */
  private circle(world: CANNON.World): void {
    const { x, z, road, island } = EAST_CIRCLE, top = 0.28;
    const disc = (r: number, y: number, material: THREE.Material, inner = 0) => {
      const g = inner ? new THREE.RingGeometry(inner, r, 48) : new THREE.CircleGeometry(r, 48), { position, uv } = g.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), position.getY(i));
      const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), material);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.ctx!.add(m);
    };
    disc(road + 3, 0.028, createTextured('sidewalk', 2, 0xf2e8d5));
    const tar = createTextured('asphalt', 8, 0xa6a5a6);
    disc(road, 0.034, tar);
    // The mouth of the road, opening out into the circle over the pavement round it
    for (const [wider, y, material] of [[3, 0.029, createTextured('sidewalk', 2, 0xf2e8d5)], [0, 0.031, tar]] as const) {
      const half = MOUTH.map(([u, v]) => new THREE.Vector2(u, v + wider));
      const shape = new THREE.Shape([...half, ...half.map((p) => new THREE.Vector2(p.x, -p.y)).reverse()]);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), material);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.ctx!.add(m);
    }
    disc(island + 0.5, 0.04, new THREE.MeshStandardMaterial({ color: 0xd9d4c6, roughness: 0.7 }), island + 0.2);
    const kerb = new THREE.Mesh(new THREE.CylinderGeometry(island, island, top, 40, 1, true), createTextured('stonewall', 3, 0xf4ead2));
    kerb.position.set(x, top / 2, z);
    kerb.receiveShadow = true;
    this.ctx!.add(kerb);
    disc(island, top, createTextured('sidewalk', 2, 0xf2e8d5));
    const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Cylinder(island, island, top, 20) });
    body.position.set(x, top / 2, z);
    this.ctx!.addBody(body);
    // Benches to grind, square round the tree
    for (const [dx, dz, turn] of [[0, 3, 0], [0, -3, 0], [3, 0, Math.PI / 2], [-3, 0, Math.PI / 2]]) {
      const l = new Ledge({ position: new THREE.Vector3(x + dx, top, z + dz), length: 3.6, height: 0.42, width: 0.5, rotation: turn }, world);
      world.removeBody(l.body);
      this.ctx!.add(l.mesh);
      this.ctx!.addBody(l.body);
    }
    const sign = paintedSign('الدوار التاسع', 3.4, 0.95, { back: '#1f4f8f', ink: '#ffffff', lit: true });
    sign.position.set(x - 1.36, top + 1.5, z);
    sign.rotation.y = -Math.PI / 2;
    this.ctx!.add(sign);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.05, 0.09), STEEL);
      post.position.set(x - 1.3, top + 1.02, z + side * 1.4);
      post.castShadow = true;
      this.ctx!.add(post);
    }
  }

  /** A stone wall round it all, with a pavement along it: the town ends somewhere, it does not just run out of ground */
  private edge(world: CANNON.World, lay: (w: number, d: number, x: number, y: number, z: number, material: THREE.Material) => void): void {
    const { x0, x1, z0, z1 } = WORLD_LIMITS, stone = createTextured('stonewall', 3, 0xe6d5b4), cap = createTextured('stonewall', 3, 0xf4ead2), walk = createTextured('sidewalk', 2, 0xe8dcc4);
    const w = x1 - x0 + 2, d = z1 - z0 + 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (const [x, z, sx, sz] of [[cx, z0 - 1, w, 0.6], [cx, z1 + 1, w, 0.6], [x0 - 1, cz, 0.6, d], [x1 + 1, cz, 0.6, d]]) {
      for (const [y, h, out, mat] of [[0.75, 1.5, 0, stone], [1.56, 0.12, 0.14, cap]] as const) {
        const m = new THREE.Mesh(boxWithWorldUVs(sx + out, h, sz + out), mat);
        m.position.set(x, y, z);
        m.castShadow = m.receiveShadow = true;
        this.ctx!.add(m);
      }
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(sx / 2, 0.8, sz / 2)) });
      body.position.set(x, 0.8, z);
      this.ctx!.addBody(body);
      const along = sx > sz;
      lay(along ? w : 5, along ? 5 : d, x + (along ? 0 : Math.sign(cx - x) * 2.8), 0.015, z + (along ? Math.sign(cz - z) * 2.8 : 0), walk);
    }
  }

  unload(): void {
    this.ctx?.dispose();
    this.ctx = null;
  }
}
