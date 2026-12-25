import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { STEEL, STEEL_DULL } from '@/shaders/GraffitiMaterial';

export interface HandrailConfig {
  /** Both ends of the pipe, where the board grinds */
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Height of the ground at a place along it, for the posts */
  floor: (at: THREE.Vector3) => number;
}

const RADIUS = 0.035;
const Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);

/** A pipe down a flight of stairs */
export class Handrail {
  readonly mesh = new THREE.Group();
  readonly body: CANNON.Body;

  constructor({ from, to, floor }: HandrailConfig, world: CANNON.World) {
    const along = to.clone().sub(from), length = along.length(), way = along.clone().normalize();
    const middle = from.clone().lerp(to, 0.5), tilt = new THREE.Quaternion().setFromUnitVectors(Z, way);
    const down = UP.clone().addScaledVector(way, -way.y).normalize();

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, length, 12).rotateX(Math.PI / 2), STEEL);
    pipe.quaternion.copy(tilt);
    pipe.position.copy(middle).addScaledVector(down, -RADIUS);
    pipe.castShadow = pipe.receiveShadow = true;
    this.mesh.add(pipe);
    for (const t of [0.12, 0.88]) {
      const top = from.clone().lerp(to, t), foot = floor(top), tall = top.y - RADIUS - foot;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, tall, 8), STEEL_DULL);
      post.position.set(top.x, foot + tall / 2, top.z);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.012, 12), STEEL_DULL);
      plate.position.set(top.x, foot + 0.006, top.z);
      for (const m of [post, plate]) { m.castShadow = m.receiveShadow = true; this.mesh.add(m); }
    }
    this.mesh.userData.grindPath = { start: from.clone(), end: to.clone() };

    // Thin and upright, its top on the grind line
    this.body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(RADIUS, 0.12, length / 2)) });
    const at = middle.addScaledVector(down, -0.12);
    this.body.position.set(at.x, at.y, at.z);
    this.body.quaternion.set(tilt.x, tilt.y, tilt.z, tilt.w);
    this.body.aabbNeedsUpdate = true;
    world.addBody(this.body);
  }
}
