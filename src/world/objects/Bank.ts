import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTexturedToon } from '@/shaders/GraffitiMaterial';

export interface BankConfig {
  /** Footprint centre on the ground */
  position: THREE.Vector3;
  width: number;
  height: number;
  /** Run of the slope */
  depth: number;
  /** 0 climbs toward -Z, PI toward +Z, PI/2 toward -X, -PI/2 toward +X */
  rotation?: number;
  color?: number;
}

/** A flat slope with a solid back, seen and ridden on the same triangles */
export class Bank {
  readonly mesh: THREE.Mesh;
  readonly body: CANNON.Body;

  constructor({ position, width, height, depth, rotation = 0, color = 0xdfe8ee }: BankConfig, world: CANNON.World) {
    // The wedge's high side is local -X
    const yaw = rotation - Math.PI / 2;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(depth, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.translate(-depth / 2, 0, -width / 2);

    this.mesh = new THREE.Mesh(geo, createTexturedToon('concrete_bare', 4, color));
    this.mesh.position.copy(position);
    this.mesh.rotation.y = yaw;
    this.mesh.castShadow = this.mesh.receiveShadow = true;

    const vertices = Array.from(geo.attributes.position.array);
    this.body = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Trimesh(vertices, vertices.slice(0, vertices.length / 3).map((_, i) => i)),
      position: new CANNON.Vec3(position.x, position.y, position.z),
    });
    this.body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
    world.addBody(this.body);
  }
}
