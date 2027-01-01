import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';

/** Kept at once; the oldest go first */
const RINGS = 3;
/** Corners along each side of a mark, laid on the ground one by one so that it bends with a ramp */
const SIDE = 7;
const CORNERS = SIDE * SIDE, FACES = (SIDE - 1) * (SIDE - 1);
/** Seconds a ring runs, and seconds until paint has worn off */
const RING_LASTS = 0.55, PAINT_LASTS = 90;
/** Metres from the middle to the edge */
const RING_SIZE = { medium: 1.1, big: 1.9 }, PAINT_SIZE = 0.95;
/** Just clear of the paving */
const ABOVE = 0.014;
/** A corner this far off the slope under the board is over an edge or up a wall, so nothing is drawn there */
const OFF_SLOPE = 0.45;

export const GOLD = new THREE.Color(0xffb31a);
const CHALK = new THREE.Color(0xffe6c4);
/** Pool tile, sunflower, bougainvillea and door blue. No red: on the ground it looks like blood */
const PAINTS_OF_AMMAN = [0x0f8f8c, 0xf0a818, 0xc4307f, 0x2b5fc4].map((c) => new THREE.Color(c));

/** Height of the ground at x, z, looking down from fromY */
export type Ground = (x: number, z: number, fromY: number) => { y: number } | null;

interface Lie { at: THREE.Vector3; yaw: number; pitch: number; roll: number }

const _turn = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();

/** What a good landing leaves on the ground: a ring that runs outward, and paint under a special. One draw for all of it */
export class LandingMarks {
  private readonly geo = new THREE.BufferGeometry();
  private readonly mesh: THREE.Mesh;
  private readonly now = { value: 0 };
  private readonly until: Float32Array;
  private ring = 0;
  private paints = 0;

  /** most: how many splashes of paint are kept */
  constructor(scene: THREE.Scene, private readonly ground: Ground, private readonly most = 10) {
    this.until = new Float32Array(RINGS + most);
    const all = (RINGS + most) * CORNERS, index: number[] = [];
    for (let m = 0; m < RINGS + most; m++) for (let j = 0; j < SIDE - 1; j++) for (let i = 0; i < SIDE - 1; i++) {
      const v = m * CORNERS + j * SIDE + i;
      index.push(v, v + 1, v + SIDE, v + 1, v + SIDE + 1, v + SIDE);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(all * 3), 3));
    // Place on the mark (-1 to 1 each way), when it was laid, and a number of its own: under 0 for a ring
    this.geo.setAttribute('mark', new THREE.BufferAttribute(new Float32Array(all * 4).fill(-999), 4));
    // Colour, and whether there is ground there
    this.geo.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(all * 4), 4));
    this.geo.setIndex(index);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { now: this.now, nightLevel },
      vertexShader: `
        attribute vec4 mark, paint; varying vec4 vMark, vPaint;
        void main() { vMark = mark; vPaint = paint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float now, nightLevel; varying vec4 vMark, vPaint;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + vMark.w) * 43758.5); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.0), f.x), f.y);
        }
        void main() {
          float age = now - vMark.z, there = smoothstep(0.6, 1.0, vPaint.a), far = length(vMark.xy);
          vec2 way = vMark.xy / max(far, 1e-3);
          if (vMark.w < 0.0) {
            float t = age / ${RING_LASTS.toFixed(2)};
            if (t > 1.0) discard;
            float out_ = 1.0 - (1.0 - t) * (1.0 - t), edge = 0.94 * out_, wide = 0.05 + 0.13 * (1.0 - t);
            float line = smoothstep(wide, 0.0, abs(far - edge + 0.04 * noise(way * 4.0)));
            // Short strokes running out behind the ring
            float rays = smoothstep(0.62, 0.8, noise(way * 7.0)) * smoothstep(edge - 0.45, edge, far) * step(far, edge);
            float a = (line * 0.75 + rays * 0.4) * (1.0 - t) * there;
            gl_FragColor = vec4(vPaint.rgb * a * mix(1.35, 0.6, nightLevel), a * 0.8);
            return;
          }
          float worn = smoothstep(${(PAINT_LASTS * 0.5).toFixed(1)}, ${PAINT_LASTS.toFixed(1)}, age), grow = 1.0 - exp(-age * 16.0);
          // A wet patch with long fingers, then drops thrown clear of it
          float fingers = 0.30 + 0.16 * noise(way * 2.0) + 0.34 * pow(noise(way * 6.5 + 3.0), 3.0);
          float body = smoothstep(0.03, 0.0, far - fingers * grow);
          vec2 q = vMark.xy * 6.5, cell = floor(q), spot = vec2(rnd(cell), rnd(cell + 7.3)) * 0.6 + 0.2;
          float size = 0.34 * rnd(cell + 3.1) * step(0.45, rnd(cell + 5.7)) * smoothstep(1.0, 0.35, far);
          float drops = smoothstep(size, size - 0.1, length(fract(q) - spot)) * step(0.05, size) * step(far, grow);
          float chips = smoothstep(worn - 0.25, worn + 0.05, noise(vMark.xy * 22.0) * 0.8 + 0.2);
          float a = max(body, drops) * chips * (1.0 - worn) * there * 0.86;
          gl_FragColor = vec4(vPaint.rgb * (0.85 + 0.3 * noise(vMark.xy * 9.0)) * mix(0.9, 0.5, nightLevel) * a, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Marks still to be seen */
  get count(): number { return this.until.reduce((n, t) => n + (t > this.now.value ? 1 : 0), 0); }

  /** gold: a perfect landing or a special */
  burst(lie: Lie, level: 'medium' | 'big', gold: boolean): void {
    this.lay(this.ring++ % RINGS, lie, RING_SIZE[level], gold ? GOLD : CHALK, -1 - Math.random() * 9, RING_LASTS);
  }

  paint(lie: Lie): void {
    const n = this.paints++;
    this.lay(RINGS + n % this.most, lie, PAINT_SIZE, PAINTS_OF_AMMAN[n % PAINTS_OF_AMMAN.length], 1 + Math.random() * 9, PAINT_LASTS);
  }

  update(dt: number): void {
    this.now.value += dt;
    this.mesh.visible = this.count > 0;
  }

  private lay(slot: number, { at, yaw, pitch, roll }: Lie, size: number, color: THREE.Color, own: number, lasts: number): void {
    const { position, mark, paint } = this.geo.attributes as Record<string, THREE.BufferAttribute>;
    _turn.setFromEuler(_e.set(-pitch, yaw, roll, 'YXZ'));
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const v = slot * CORNERS + j * SIDE + i, a = i / (SIDE - 1) * 2 - 1, b = j / (SIDE - 1) * 2 - 1;
      _p.set(a * size, 0, b * size).applyQuaternion(_turn).add(at);
      const under = this.ground(_p.x, _p.z, _p.y + OFF_SLOPE), there = under !== null && Math.abs(under.y - _p.y) < OFF_SLOPE;
      position.setXYZ(v, _p.x, (there ? under.y : _p.y) + ABOVE, _p.z);
      mark.setXYZW(v, a, b, this.now.value, own);
      paint.setXYZW(v, color.r, color.g, color.b, there ? 1 : 0);
    }
    for (const attribute of [position, mark, paint]) attribute.needsUpdate = true;
    this.until[slot] = this.now.value + lasts;
    this.mesh.visible = true;
  }
}
