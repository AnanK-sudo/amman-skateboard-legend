import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTextured, RIDDEN } from '@/shaders/GraffitiMaterial';
import { extrudeProfile } from './extrudeProfile';

export interface RollersConfig {
  /** Middle of the row, on the ground */
  position: THREE.Vector3;
  /** How many, from crest to crest, and how high */
  count: number;
  spacing: number;
  height: number;
  width: number;
  /** At 0 the row runs along X */
  rotation?: number;
}

const STEPS = 16;
/** The dips stay this far off the ground, so the row is one piece */
const SLAB = 0.03;

/** Round bumps in a row, for pumping speed without a push */
export class Rollers {
  readonly mesh: THREE.Mesh;
  readonly body: CANNON.Body;

  constructor({ position, count, spacing, height, width, rotation = 0 }: RollersConfig, world: CANNON.World) {
    const length = count * spacing, pts = [new THREE.Vector2(-length / 2, 0)];
    for (let i = 0; i <= count * STEPS; i++) pts.push(new THREE.Vector2(-length / 2 + (spacing * i) / STEPS, SLAB + (height - SLAB) * (0.5 - 0.5 * Math.cos((i / STEPS) * Math.PI * 2))));
    pts.push(new THREE.Vector2(length / 2, 0));
    const { geometry, body } = extrudeProfile(pts.reverse(), width, position, rotation, world);
    this.body = body;
    this.mesh = new THREE.Mesh(geometry, createTextured('concrete_bare', 2, RIDDEN));
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
}
