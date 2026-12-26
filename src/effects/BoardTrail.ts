import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';

const POINTS = 36;
/** Metres between two points of the ribbon */
const SPACING = 0.16;
const HALF_WIDTH = 0.13;

const PLAIN = new THREE.Color(0xffd2a1);
const SPECIAL = new THREE.Color(0xffb31a);

/** A ribbon behind the board: faint while rolling fast, bright through air and grinds, gold while a special is ready */
export class BoardTrail {
  special = false;
  /** A colour from the shop, or null */
  tint: THREE.Color | null = null;
  private readonly at = Array.from({ length: POINTS }, () => new THREE.Vector3());
  private readonly glow = new Float32Array(POINTS);
  private count = 0;
  private brightness = 0;
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos = new Float32Array(POINTS * 6);
  /** How bright each edge point is, and which edge it is on */
  private readonly glowing = new Float32Array(POINTS * 4);
  private readonly color = { value: new THREE.Color() };

  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('glowing', new THREE.BufferAttribute(this.glowing, 2));
    const index: number[] = [];
    for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setIndex(index);
    const mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // Part paint, part light: it shows on pale concrete by day without glaring at night
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { color: this.color, nightLevel },
      vertexShader: `
        attribute vec2 glowing; varying vec2 vGlow;
        void main() { vGlow = glowing; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 color; uniform float nightLevel; varying vec2 vGlow;
        void main() {
          float edge = 1.0 - vGlow.y * vGlow.y, core = pow(edge, 6.0);
          float a = vGlow.x * edge * edge * 0.6;
          gl_FragColor = vec4(color * (a + core * vGlow.x * 0.35) * mix(1.25, 0.42, nightLevel), a);
        }`,
    }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  /** lit: in the air or on a rail. The ribbon lies flat across the way the board travels */
  update(dt: number, board: THREE.Vector3, speed: number, lit: boolean): void {
    const want = speed < 0.8 ? 0 : lit ? 0.75 : Math.max(0, speed / 13 - (this.tint ? 0.25 : 0.55)) * (this.tint ? 0.7 : 0.5);
    this.brightness += (want - this.brightness) * (1 - Math.exp(-9 * dt));
    const far = this.count > 1 && this.at[0].distanceToSquared(board) > 9;
    if (this.count === 0 || far) {
      this.count = 2;
      this.at[0].copy(board);
      this.at[1].copy(board);
      this.glow.fill(0);
    }
    if (this.at[1].distanceToSquared(board) > SPACING * SPACING) {
      const last = this.at.pop()!;
      this.at.unshift(last);
      this.glow.copyWithin(1, 0, POINTS - 1);
      this.count = Math.min(POINTS, this.count + 1);
    }
    this.at[0].copy(board);
    this.glow[0] = this.brightness;

    this.color.value.copy(this.special ? SPECIAL : this.tint ?? PLAIN);
    const decay = Math.exp(-2.2 * dt);
    for (let i = 0; i < this.count; i++) {
      if (i > 0) this.glow[i] *= decay;
      const p = this.at[i], a = this.at[Math.max(0, i - 1)], b = this.at[Math.min(this.count - 1, i + 1)];
      let sx = a.z - b.z, sz = b.x - a.x;
      const len = Math.hypot(sx, sz) || 1;
      // After a drop, what is left up on the ledge would hang across the rider's back
      const taper = 1 - i / (this.count - 1 || 1), w = HALF_WIDTH * (0.3 + 0.7 * taper) / len, g = this.glow[i] * taper * (1 - THREE.MathUtils.smoothstep(p.y - board.y, 0.45, 1.1));
      sx *= w; sz *= w;
      this.pos[i * 6] = p.x + sx; this.pos[i * 6 + 1] = p.y + 0.05; this.pos[i * 6 + 2] = p.z + sz;
      this.pos[i * 6 + 3] = p.x - sx; this.pos[i * 6 + 4] = p.y + 0.05; this.pos[i * 6 + 5] = p.z - sz;
      this.glowing.set([g, 1, g, -1], i * 4);
    }
    this.geo.setDrawRange(0, (this.count - 1) * 6);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.glowing.needsUpdate = true;
  }

  clear(): void { this.count = 0; this.geo.setDrawRange(0, 0); }
}
