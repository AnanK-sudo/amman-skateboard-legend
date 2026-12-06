import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Zone, ZoneConfig } from '../ZoneBase';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAll, kitsFor } from '@/world/assets/place';
import { createTexturedToon } from '@/shaders/GraffitiMaterial';
import { planeWithWorldUVs } from '@/world/geometry/worldUV';
import { CONNECTORS_LAYOUT } from './layouts/connectors';

/** The streets between the zones, plus the ground under the whole world. Loaded at the world origin. */
export class Connectors implements Zone {
  readonly config: ZoneConfig = { id: 'connectors', name: 'Downtown', spawnPoint: new THREE.Vector3(86, 1, 28) };
  readonly kits = kitsFor(CONNECTORS_LAYOUT.placements);
  readonly layout = CONNECTORS_LAYOUT;
  private ctx: ZoneContext | null = null;

  load(scene: THREE.Scene, world: CANNON.World): void {
    this.ctx = new ZoneContext(scene, world);
    const ground = new THREE.Mesh(planeWithWorldUVs(560, 320), createTexturedToon('asphalt', 8, 0xc9bda6));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(-5, -0.05, -10);
    ground.receiveShadow = true;
    this.ctx.add(ground);
    const plane = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    plane.addShape(new CANNON.Plane());
    plane.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    this.ctx.addBody(plane);
    placeAll(this.ctx, CONNECTORS_LAYOUT.placements);
  }

  unload(): void {
    this.ctx?.dispose();
    this.ctx = null;
  }
}
