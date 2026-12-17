import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTexturedToon } from '@/shaders/GraffitiMaterial';
import { extrudeProfile, transitionArc, copingMesh } from './extrudeProfile';

export interface QuarterPipeConfig {
  /** Footprint centre on the ground */
  position: THREE.Vector3;
  width: number;
  /** Coping height */
  height: number;
  /** Transition radius; by default the one that reaches `height` at the top angle */
  radius?: number;
  /** Flat deck behind the coping */
  deckDepth?: number;
  /** Y-axis rotation in radians; at 0 the face climbs toward +X */
  rotation?: number;
}

/** The transition stops just short of vertical so the rider leaves straight up and comes back onto it */
const TOP_ANGLE = THREE.MathUtils.degToRad(85);
const ARC_SEGMENTS = 24;

/** Curved transition, coping, deck and a solid back */
export class QuarterPipe {
  readonly mesh: THREE.Group;
  readonly body: CANNON.Body;
  /** Local X (rotation 0) of the foot of the transition */
  readonly footLocalX: number;
  /** Local X (rotation 0) of the coping */
  readonly topLocalX: number;
  /** Along the coping */
  readonly grindPath: { start: THREE.Vector3; end: THREE.Vector3 };

  constructor(config: QuarterPipeConfig, world: CANNON.World) {
    const { position, width, height, deckDepth = 1.2, rotation = 0 } = config;
    const fullRadius = height / (1 - Math.cos(TOP_ANGLE));
    const radius = Math.min(config.radius ?? fullRadius, fullRadius);
    // A smaller radius reaches the top angle early; a straight face at that angle carries it to the coping
    const arcTop = radius * (1 - Math.cos(TOP_ANGLE));
    const straightRun = (height - arcTop) / Math.tan(TOP_ANGLE);
    const arcRun = radius * Math.sin(TOP_ANGLE);
    const length = arcRun + straightRun + deckDepth;

    this.footLocalX = -length / 2;
    this.topLocalX = this.footLocalX + arcRun + straightRun;

    const pts = transitionArc(this.footLocalX, radius, TOP_ANGLE, ARC_SEGMENTS);
    if (straightRun > 1e-4) pts.push(new THREE.Vector2(this.topLocalX, height));
    pts.push(new THREE.Vector2(length / 2, height), new THREE.Vector2(length / 2, 0));

    const { geometry, body } = extrudeProfile(pts, width, position, rotation, world);
    this.body = body;

    const ramp = new THREE.Mesh(geometry, createTexturedToon('concrete_bare', 2, 0xdfe8ee));
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    this.mesh = new THREE.Group();
    this.mesh.add(ramp, copingMesh(this.topLocalX, height, width));
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;
    const end = (z: number) => new THREE.Vector3(this.topLocalX, height, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation).add(position);
    this.grindPath = { start: end(-width / 2), end: end(width / 2) };
    this.mesh.userData.grindPath = this.grindPath;
  }
}
