import * as THREE from 'three';

const _up = new THREE.Vector3(0, 0, 1);
const _n = new THREE.Vector3();

/** Soft dark spot on whatever is under the rider: where they will come down */
export class GroundShadow {
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { strength: { value: 0.5 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform float strength; void main() { float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.06, 0.04, 0.05, smoothstep(1.0, 0.1, d) * strength); }',
    }));
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  /** height: the rider's feet above that surface */
  update(x: number, y: number, z: number, height: number, normal?: { nx: number; ny: number; nz: number }): void {
    this.mesh.position.set(x, y + 0.02, z);
    this.mesh.quaternion.setFromUnitVectors(_up, normal ? _n.set(normal.nx, normal.ny, normal.nz) : _n.set(0, 1, 0));
    this.mesh.scale.setScalar(Math.max(0.45, 1 - height * 0.12));
    this.mesh.material.uniforms.strength.value = 0.55 * Math.max(0.5, 1 - height * 0.08);
  }
}
