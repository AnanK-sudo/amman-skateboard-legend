import * as THREE from 'three';

const COUNT = 64;
const LIFE = 0.7;

/** Soft puffs from the wheels */
export class Dust {
  private readonly pos = new Float32Array(COUNT * 3).fill(-100);
  private readonly vel = new Float32Array(COUNT * 3);
  /** x: 1 fresh to 0 gone, y: size */
  private readonly state = new Float32Array(COUNT * 2);
  private readonly geo = new THREE.BufferGeometry();
  private next = 0;
  private live = 0;

  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('state', new THREE.BufferAttribute(this.state, 2));
    const points = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec2 state; varying float vLife;
        void main() {
          vLife = state.x;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = state.x > 0.0 ? state.y * (2.2 - 1.4 * state.x) * projectionMatrix[1][1] * 380.0 / -mv.z : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(0.83, 0.72, 0.55, smoothstep(1.0, 0.0, d) * vLife * vLife * 0.42);
        }`,
    }));
    points.frustumCulled = false;
    scene.add(points);
  }

  /** strength 0 to 1: more and bigger puffs for harder landings */
  emit(x: number, y: number, z: number, count: number, strength = 0.3): void {
    for (let n = 0; n < count; n++) {
      const i = this.next++ % COUNT, a = Math.random() * Math.PI * 2, out = (0.3 + Math.random()) * (0.6 + strength * 2.2);
      this.pos.set([x + Math.cos(a) * 0.15, y + 0.04, z + Math.sin(a) * 0.15], i * 3);
      this.vel.set([Math.cos(a) * out, 0.25 + Math.random() * (0.4 + strength), Math.sin(a) * out], i * 3);
      this.state.set([1, 0.16 + Math.random() * 0.16 + strength * 0.2], i * 2);
    }
    this.live = LIFE;
  }

  update(dt: number): void {
    if (this.live <= 0) return;
    this.live -= dt;
    const drag = Math.exp(-3.5 * dt);
    for (let i = 0; i < COUNT; i++) {
      if (this.state[i * 2] <= 0) continue;
      this.state[i * 2] -= dt / LIFE;
      for (let k = 0; k < 3; k++) {
        this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
        this.vel[i * 3 + k] *= drag;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.state.needsUpdate = true;
  }
}
