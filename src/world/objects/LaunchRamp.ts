import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTexturedToon } from '@/shaders/GraffitiMaterial';
import { extrudeProfile, transitionArc } from './extrudeProfile';

export interface LaunchRampConfig {
  /** Footprint centre on the ground */
  position: THREE.Vector3;
  width: number;
  /** Lip height */
  height: number;
  /** Angle of the face at the lip */
  lipAngleDeg?: number;
  /** Y-axis rotation in radians; at 0 the face climbs toward +X */
  rotation?: number;
}

const ARC_SEGMENTS = 16;

/** A kicker: a short curve into a straight face at the lip angle, open behind */
export class LaunchRamp {
  readonly mesh: THREE.Mesh;
  readonly body: CANNON.Body;
  /** Local X (rotation 0) of the foot */
  readonly footLocalX: number;
  /** Local X (rotation 0) of the lip */
  readonly topLocalX: number;

  constructor(config: LaunchRampConfig, world: CANNON.World) {
    const { position, width, height, lipAngleDeg = 30, rotation = 0 } = config;
    const lip = THREE.MathUtils.degToRad(lipAngleDeg);
    // The curve takes the first 40% of the height, the straight face the rest
    const radius = (0.4 * height) / (1 - Math.cos(lip));
    const arcRun = radius * Math.sin(lip);
    const straightRun = (0.6 * height) / Math.tan(lip);
    const length = arcRun + straightRun;

    this.footLocalX = -length / 2;
    this.topLocalX = length / 2;

    const pts = transitionArc(this.footLocalX, radius, lip, ARC_SEGMENTS);
    pts.push(new THREE.Vector2(this.topLocalX, height), new THREE.Vector2(this.topLocalX, 0));

    const { geometry, body } = extrudeProfile(pts, width, position, rotation, world);
    this.body = body;
    this.mesh = new THREE.Mesh(geometry, createTexturedToon('concrete_bare', 2, 0xdfe8ee));
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotation;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }
}
