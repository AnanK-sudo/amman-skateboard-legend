import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';

const COUNT = 96;
/** Seconds a puff lasts, give or take */
const LIFE = 0.85;

/** Soft puffs from the wheels, lit by the time of day and thinning out where they meet the ground */
export class Dust {
  private readonly pos = new Float32Array(COUNT * 3).fill(-100);
  private readonly vel = new Float32Array(COUNT * 3);
  /** 1 fresh to 0 gone, size in metres, a number of its own, height of the ground */
  private readonly state = new Float32Array(COUNT * 4);
  private readonly geo = new THREE.BufferGeometry();
  private next = 0;
  private live = 0;

  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('state', new THREE.BufferAttribute(this.state, 4));
    const screen = { value: 900 }, buffer = new THREE.Vector2();
    const points = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { screen, nightLevel },
      vertexShader: `
        uniform float screen;
        attribute vec4 state; varying float vLife, vSize, vSeed, vAbove;
        void main() {
          vLife = state.x; vSeed = state.z;
          vSize = state.y * (2.6 - 1.7 * state.x * state.x);
          vAbove = position.y - state.w;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = state.x > 0.0 ? vSize * projectionMatrix[1][1] * screen * 0.5 / -mv.z : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float nightLevel;
        varying float vLife, vSize, vSeed, vAbove;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + vSeed) * 43758.5); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.0), f.x), f.y);
        }
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float a = vSeed + vLife * 0.7, up = -p.y;
          vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
          // Ragged edges, so it is a cloud and not a disc
          float cloud = 0.65 * noise(q * 2.2 + vSeed) + 0.35 * noise(q * 5.0 - vSeed);
          float body = smoothstep(1.0, 0.1, length(p) + (cloud - 0.5) * 0.7) * smoothstep(1.0, 0.8, length(p));
          float foot = smoothstep(0.0, 0.09, vAbove + up * vSize * 0.5);
          float fade = vLife * vLife * smoothstep(1.0, 0.88, vLife);
          vec3 day = vec3(0.80, 0.70, 0.55), dusk = vec3(0.86, 0.52, 0.33), night = vec3(0.075, 0.08, 0.13);
          vec3 lit = nightLevel < 0.55 ? mix(day, dusk, nightLevel / 0.55) : mix(dusk, night, (nightLevel - 0.55) / 0.45);
          gl_FragColor = vec4(lit * (0.86 + 0.2 * up + 0.2 * (cloud - 0.5)), body * foot * fade * 0.5);
        }`,
    }));
    points.frustumCulled = false;
    points.onBeforeRender = (renderer) => { screen.value = renderer.getDrawingBufferSize(buffer).y; };
    scene.add(points);
  }

  /** strength 0 to 1: more and bigger puffs for harder landings. along: metres a second the board is going, which carries them a little */
  emit(x: number, y: number, z: number, count: number, strength = 0.3, along = { x: 0, z: 0 }): void {
    for (let n = 0; n < count; n++) {
      const i = this.next++ % COUNT, a = Math.random() * Math.PI * 2, out = (0.3 + Math.random()) * (0.5 + strength * 2.2);
      this.pos.set([x + Math.cos(a) * 0.15, y + 0.05, z + Math.sin(a) * 0.15], i * 3);
      this.vel.set([Math.cos(a) * out + along.x * 0.3, 0.25 + Math.random() * (0.4 + strength), Math.sin(a) * out + along.z * 0.3], i * 3);
      this.state.set([1, 0.2 + Math.random() * 0.2 + strength * 0.28, Math.random() * 6.28, y], i * 4);
    }
    this.live = LIFE * 1.3;
  }

  update(dt: number): void {
    if (this.live <= 0) return;
    this.live -= dt;
    const drag = Math.exp(-3.5 * dt);
    for (let i = 0; i < COUNT; i++) {
      if (this.state[i * 4] <= 0) continue;
      this.state[i * 4] = Math.max(0, this.state[i * 4] - dt / (LIFE * (0.8 + this.state[i * 4 + 2] * 0.06)));
      for (let k = 0; k < 3; k++) {
        this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
        this.vel[i * 3 + k] *= drag;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.state.needsUpdate = true;
  }
}
