import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { STEEL, STEEL_DULL } from '@/shaders/GraffitiMaterial';

export interface RailConfig {
  /** What the posts stand on */
  position: THREE.Vector3;
  length: number;
  /** From there to the top of the pipe, where the board grinds */
  height: number;
  rotation?: number; // Y-axis rotation in radians
}

/**
 * The collider reaches down to here, so riders and walkers run into a rail at any height instead of slipping
 * under it; loose boards and fallen bodies still go under.
 */
const COLLIDER_BOTTOM = 0.34;

export class Rail {
  readonly mesh: THREE.Group;
  readonly body: CANNON.Body;
  readonly grindPath: { start: THREE.Vector3; end: THREE.Vector3 };

  constructor(config: RailConfig, world: CANNON.World) {
    const { position, length, height, rotation = 0 } = config;
    const halfLen = length / 2;
    const railRadius = 0.04;
    const postRadius = 0.03;

    // --- Three.js mesh group ---
    this.mesh = new THREE.Group();


    // Main rail cylinder (along X before rotation)
    const railGeo = new THREE.CylinderGeometry(railRadius, railRadius, length, 12);
    railGeo.rotateZ(Math.PI / 2); // lay along X axis
    const railMesh = new THREE.Mesh(railGeo, STEEL);
    railMesh.position.set(0, height - railRadius, 0);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    this.mesh.add(railMesh);

    // Two support posts
    const postHeight = height - railRadius;
    const postGeo = new THREE.CylinderGeometry(postRadius, postRadius, postHeight, 8);
    const footGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.012, 12);
    const postOffsets = [-halfLen * 0.6, halfLen * 0.6];
    for (const xOffset of postOffsets) {
      const post = new THREE.Mesh(postGeo, STEEL_DULL);
      post.position.set(xOffset, postHeight / 2, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      // Bolted down
      const foot = new THREE.Mesh(footGeo, STEEL_DULL);
      foot.position.set(xOffset, 0.006, 0);
      foot.receiveShadow = true;
      this.mesh.add(post, foot);
    }

    // Position and rotate the group
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;

    // --- CANNON physics body (thin upright box along rail axis, its top on the grind line) ---
    const bottom = Math.min(COLLIDER_BOTTOM, height - 2 * railRadius);
    const halfExtents = new CANNON.Vec3(halfLen, (height - bottom) / 2, railRadius);
    const shape = new CANNON.Box(halfExtents);
    this.body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    this.body.addShape(shape);
    this.body.position.set(position.x, position.y + (height + bottom) / 2, position.z);
    this.body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotation);
    world.addBody(this.body);

    // --- Grind path endpoints in world space ---
    const cosR = Math.cos(rotation);
    const sinR = Math.sin(rotation);
    this.grindPath = {
      start: new THREE.Vector3(
        position.x - halfLen * cosR,
        position.y + height,
        position.z + halfLen * sinR,
      ),
      end: new THREE.Vector3(
        position.x + halfLen * cosR,
        position.y + height,
        position.z - halfLen * sinR,
      ),
    };

    // Store grindPath on mesh userData so scene traversal can find it
    this.mesh.userData.grindPath = this.grindPath;
  }
}
