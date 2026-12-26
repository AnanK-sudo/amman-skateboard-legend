import * as THREE from 'three';

/** Dark under a car where the sky does not reach, which is what makes it stand on the road and not over it */
const DARK = 0.75;
/** Above the ground, over its paint */
const UP = 0.012;
const SIZE = 48;

let look: THREE.MeshBasicMaterial | null = null;

/** Full in the middle and gone at the edge, with round corners */
function soft(): THREE.MeshBasicMaterial {
  if (look) return look;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const [u, v] = [x, y].map((n) => Math.abs((n + 0.5) / SIZE * 2 - 1)), out = Math.min(1, (u ** 4 + v ** 4) ** 0.25);
    data[(y * SIZE + x) * 4 + 3] = 255 * (1 - THREE.MathUtils.smoothstep(out, 0.2, 1));
  }
  const map = new THREE.DataTexture(data, SIZE, SIZE);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return (look = new THREE.MeshBasicMaterial({ color: 0x0a0b10, map, transparent: true, opacity: DARK, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}

/** On the ground, in a vehicle's own space: its middle, and how wide and long */
export interface Shade { x: number; z: number; w: number; l: number }

/** Under the body, and darker again where each tyre stands */
export function shadesOf(width: number, back: number, front: number, wheels: readonly { x: number; z: number; radius: number; half: number }[]): Shade[] {
  return [
    { x: 0, z: (back + front) / 2, w: width * 1.12, l: (front - back) * 1.05 },
    ...wheels.map(({ x, z, radius, half }) => ({ x, z, w: half * 2 + 0.2, l: radius * 1.9 })),
  ];
}

/** All of them in one draw. Each stands wherever the thing it belongs to is */
export class GroundShades {
  readonly mesh: THREE.InstancedMesh;

  constructor(private readonly under: readonly { of: THREE.Object3D; shades: readonly Shade[] }[]) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), soft(), under.reduce((n, u) => n + u.shades.length, 0));
    this.mesh.name = 'ground-shades';
    this.mesh.frustumCulled = false;
    this.update();
  }

  update(): void {
    const m = new THREE.Matrix4(), at = new THREE.Matrix4();
    let i = 0;
    for (const { of, shades } of this.under) {
      of.updateWorldMatrix(true, false);
      for (const { x, z, w, l } of shades) this.mesh.setMatrixAt(i++, m.multiplyMatrices(of.matrixWorld, at.makeScale(w, 1, l).setPosition(x, UP, z)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
