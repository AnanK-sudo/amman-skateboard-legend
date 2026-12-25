import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Zone, ZoneConfig } from '../ZoneBase';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAll, kitsFor } from '@/world/assets/place';
import { createTextured } from '@/shaders/GraffitiMaterial';
import { planeWithWorldUVs } from '@/world/geometry/worldUV';
import { roofGear, roofsOf } from '../objects/RoofGear';
import { CONNECTORS_LAYOUT } from './layouts/connectors';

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
    // Down between the houses to the Wadi's gate, with a pavement either side
    lay(35.6, 8, 121, 0.01, 50.1, createTextured('road2', 6), Math.PI / 2);
    for (const side of [-1, 1]) lay(1.8, 35.6, 121 + side * 4.9, 0.02, 50.1, createTextured('sidewalk', 2, 0xf2e8d5));
    const plane = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    plane.addShape(new CANNON.Plane());
    plane.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    this.ctx.addBody(plane);
    placeAll(this.ctx, CONNECTORS_LAYOUT.placements);
    roofsOf(CONNECTORS_LAYOUT.placements).forEach((r, i) => this.ctx!.add(roofGear(r, 200 + i)));
  }

  unload(): void {
    this.ctx?.dispose();
    this.ctx = null;
  }
}
