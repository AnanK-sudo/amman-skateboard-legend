import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Zone, ZoneConfig } from '../ZoneBase';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAll, kitsFor } from '@/world/assets/place';
import { createTextured } from '@/shaders/GraffitiMaterial';
import { boxWithWorldUVs, planeWithWorldUVs } from '@/world/geometry/worldUV';
import { roofGear, roofsOf } from '../objects/RoofGear';
import { CONNECTORS_LAYOUT, WORLD_LIMITS } from './layouts/connectors';

/** The streets between the zones, plus the ground under the whole world. Loaded at the world origin. */
export class Connectors implements Zone {
  readonly config: ZoneConfig = { id: 'connectors', name: 'Downtown', spawnPoint: new THREE.Vector3(86, 1, 28) };
  readonly kits = kitsFor(CONNECTORS_LAYOUT.placements);
  readonly layout = CONNECTORS_LAYOUT;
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
    lay(560, 360, -5, -0.05, 10, createTextured('asphalt', 8, 0xc9bda6));
    // Where downtown's roads stop short of these streets: a zebra crossing, level with the tarmac on both sides
    const tar = createTextured('asphalt', 8, 0xa6a5a6), paint = new THREE.MeshStandardMaterial({ color: 0xd9d4c6, roughness: 0.7 });
    for (const side of [1, -1]) {
      lay(6.1, 16, side * 67, 0.04, side * 28, tar);
      for (let z = -7; z <= 7; z += 1) lay(3.2, 0.5, side * 67, 0.046, side * 28 + z, paint);
    }
    // Down between the houses to the Wadi's gate, with a pavement either side
    lay(35.6, 8, 121, 0.01, 50.1, createTextured('road2', 6), Math.PI / 2);
    for (const side of [-1, 1]) lay(1.8, 35.6, 121 + side * 4.9, 0.02, 50.1, createTextured('sidewalk', 2, 0xf2e8d5));
    // East along the same street, on past the park to the edge of town
    lay(74, 9, 227, 0.02, 28, createTextured('road2', 6));
    for (const side of [-1, 1]) lay(74, 3, 227, 0.025, 28 + side * 6, createTextured('sidewalk', 2, 0xf2e8d5));
    this.edge(world, lay);
    const plane = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    plane.addShape(new CANNON.Plane());
    plane.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    this.ctx.addBody(plane);
    placeAll(this.ctx, CONNECTORS_LAYOUT.placements);
    roofsOf(CONNECTORS_LAYOUT.placements).forEach((r, i) => this.ctx!.add(roofGear(r, 200 + i)));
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
