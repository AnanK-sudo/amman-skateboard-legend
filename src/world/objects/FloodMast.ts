import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { lightAtNight } from '@/shaders/night';
import { STEEL } from '@/shaders/GraffitiMaterial';

/** Where a mast stands and the middle of what it lights, in the zone's own coordinates */
export interface Flood { x: number; z: number; aim: [x: number, z: number] }

export const MAST = 9.4;
const LAMP = lightAtNight(new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.3 }), 'lamp');

/** A tall steel mast with three floodlights leaning over the park. The light itself comes from Lamps */
export class FloodMast {
  readonly mesh = new THREE.Group();
  readonly body: CANNON.Body;

  constructor({ x, z, aim }: Flood, world: CANNON.World) {
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, dx = 0, dz = 0, tilt = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(dx, y, dz);
      m.rotation.x = tilt;
      m.castShadow = true;
      this.mesh.add(m);
    };
    add(new THREE.CylinderGeometry(0.07, 0.13, MAST, 10), STEEL, MAST / 2);
    add(new THREE.BoxGeometry(2.3, 0.08, 0.08), STEEL, MAST);
    for (const dx of [-0.85, 0, 0.85]) {
      add(new THREE.BoxGeometry(0.6, 0.42, 0.2), STEEL, MAST + 0.06, dx, 0.14, 0.75);
      add(new THREE.BoxGeometry(0.52, 0.34, 0.03), LAMP, MAST - 0.02, dx, 0.23, 0.75);
    }
    this.mesh.position.set(x, 0, z);
    this.mesh.rotation.y = Math.atan2(aim[0] - x, aim[1] - z);
    this.body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(0.13, MAST / 2, 0.13)) });
    this.body.position.set(x, MAST / 2, z);
    world.addBody(this.body);
  }
}
