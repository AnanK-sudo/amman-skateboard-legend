import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTextured, STEEL, RIDDEN } from '@/shaders/GraffitiMaterial';
import { boxWithWorldUVs } from '@/world/geometry/worldUV';

export interface LedgeConfig {
  position: THREE.Vector3;
  length: number;
  height: number;
  width: number;
  rotation?: number; // Y-axis rotation in radians
}

/** Size of the angle iron, and how far it stands out of the concrete */
const EDGE = 0.05, PROUD = 0.004;

export class Ledge {
  readonly mesh: THREE.Group;
  readonly body: CANNON.Body;
  /** The edge on the +Z side; the other one is on a child of the mesh */
  readonly grindPath: { start: THREE.Vector3; end: THREE.Vector3 };

  constructor(config: LedgeConfig, world: CANNON.World) {
    const { position, length, height, width, rotation = 0 } = config;
    const halfLen = length / 2;

    // --- Three.js group (ledge body + steel edges) ---
    this.mesh = new THREE.Group();

    const geo = boxWithWorldUVs(length, height, width);
    const mat = createTextured('concrete_bare', 2, RIDDEN);
    const ledgeMesh = new THREE.Mesh(geo, mat);
    ledgeMesh.castShadow = true;
    ledgeMesh.receiveShadow = true;
    this.mesh.add(ledgeMesh);

    // Angle iron let into both long edges, where trucks would chew the concrete away
    for (const side of [-1, 1]) {
      const iron = new THREE.Mesh(new THREE.BoxGeometry(length, EDGE, EDGE), STEEL);
      iron.position.set(0, height / 2 - EDGE / 2 + PROUD, side * (width / 2 - EDGE / 2 + PROUD));
      iron.castShadow = iron.receiveShadow = true;
      this.mesh.add(iron);
    }

    this.mesh.position.copy(position);
    // Mesh origin is center; lift so bottom sits at position.y
    this.mesh.position.y = position.y + height / 2;
    this.mesh.rotation.y = rotation;

    // --- CANNON box physics ---
    const halfExtents = new CANNON.Vec3(halfLen, height / 2, width / 2);
    const shape = new CANNON.Box(halfExtents);
    this.body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    this.body.addShape(shape);
    this.body.position.set(position.x, position.y + height / 2, position.z);
    this.body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotation);
    world.addBody(this.body);

    // --- Grind paths (world space): one on the steel of each long edge, so the board locks onto the side it came from ---
    const cosR = Math.cos(rotation), sinR = Math.sin(rotation);
    const [far, near] = [-1, 1].map((side) => {
      const out = side * (width / 2 - EDGE);
      const at = (along: number) => new THREE.Vector3(position.x + along * cosR + out * sinR, position.y + height, position.z - along * sinR + out * cosR);
      return { start: at(-halfLen), end: at(halfLen) };
    });
    this.grindPath = near;

    // On userData, so scene traversal can find them
    this.mesh.userData.grindPath = near;
    const other = new THREE.Object3D();
    other.userData.grindPath = far;
    this.mesh.add(other);
  }
}
