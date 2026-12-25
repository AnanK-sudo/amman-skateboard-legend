import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTextured, RIDDEN } from '@/shaders/GraffitiMaterial';

export interface PyramidConfig {
  position: THREE.Vector3;
  /** At the foot, along x and z */
  width: number;
  depth: number;
  height: number;
  /** The flat top, along x and z */
  topWidth: number;
  topDepth: number;
}

/** Four banks and their hips round a flat top, ridden over from any side */
export class Pyramid {
  readonly mesh: THREE.Mesh;
  readonly body: CANNON.Body;

  constructor({ position, width, depth, height, topWidth, topDepth }: PyramidConfig, world: CANNON.World) {
    const [w, d, tw, td] = [width / 2, depth / 2, topWidth / 2, topDepth / 2];
    const corners = [[-w, 0, -d], [w, 0, -d], [w, 0, d], [-w, 0, d], [-tw, height, -td], [tw, height, -td], [tw, height, td], [-tw, height, td]];
    const faces = [[4, 7, 6, 5], [3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4]];
    const vertices = faces.flatMap(([p, q, r, t]) => [p, q, r, p, r, t]).flatMap((i) => corners[i]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    this.mesh = new THREE.Mesh(geo, createTextured('concrete_bare', 4, RIDDEN));
    this.mesh.position.copy(position);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.body = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Trimesh(vertices, vertices.slice(0, vertices.length / 3).map((_, i) => i)),
      position: new CANNON.Vec3(position.x, position.y, position.z),
    });
    world.addBody(this.body);
  }
}
