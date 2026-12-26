import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BASIN } from '@/world/zones/layouts/connectors';
import { sea } from './spectrum';
import { WAVES, TILE, waterUniforms } from './waterSurface';

const SIZE = 256;
const FULL = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Every wave added up over one tile. xy: slope, z: height, w: how much it bends, which is what gathers light on the floor */
const SEA = /* glsl */ `
  precision highp float;
  in vec2 vUv; out vec4 result; uniform vec4 waves[${WAVES}];
  void main() {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < ${WAVES}; i++) {
      vec4 w = waves[i]; vec2 k = w.xy * 6.2831853 / ${TILE.toFixed(1)};
      float a = dot(w.xy, vUv) * 6.2831853 - w.w, s = sin(a) * w.z, c = cos(a) * w.z;
      sum += vec4(-k * s, c, dot(k, k) * c);
    }
    result = sum;
  }`;

/** What is thrown into it runs on by itself: x is the height now, y the height a step ago, z how torn the surface is */
const RIPPLE = /* glsl */ `
  precision highp float;
  in vec2 vUv; out vec4 result;
  uniform sampler2D was; uniform vec2 texel, cells; uniform vec4 board; uniform vec3 jets[6]; uniform float time, flow;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }
  void main() {
    vec4 c = texture(was, vUv);
    float round_ = texture(was, vUv + vec2(texel.x, 0.0)).x + texture(was, vUv - vec2(texel.x, 0.0)).x + texture(was, vUv + vec2(0.0, texel.y)).x + texture(was, vUv - vec2(0.0, texel.y)).x;
    float next = (2.0 * c.x - c.y + 0.22 * (round_ - 4.0 * c.x)) * 0.988, torn = c.z * 0.972;
    // The board pushes it aside; w is how hard
    vec2 d = (vUv - board.xy) * cells;
    float push = board.w * exp(-dot(d, d) * 6.0);
    next -= push * 0.018; torn = max(torn, push * 1.4);
    // Drops from the jets, each frame somewhere else round where they fall
    vec2 cell = floor(vUv / texel);
    for (int i = 0; i < 6; i++) {
      float r = length((vUv - jets[i].xy) * cells);
      if (r < jets[i].z) { float hit = step(0.965, hash(vec3(cell, time))) * smoothstep(jets[i].z, 0.2, r) * flow; next -= hit * 0.04; torn = max(torn, hit * 0.45 + 0.9 * flow * smoothstep(jets[i].z, 0.0, r)); }
    }
    result = vec4(next, c.x, torn, 1.0);
  }`;

/** How far the eye may be from the basin before the ripples on it are left alone, and how often a second they step */
const NEAR = 75, RATE = 60;

/** Keeps the water moving: the waves of a spectrum over a tile, and ripples from the board and the fountain over the basin itself */
export class Water {
  /** Off when no drops are drawn: the fountains are turned off with them */
  set flowing(on: boolean) { this.ripple.uniforms.flow.value = on ? 1 : 0; }
  private readonly waves = sea({ count: WAVES, tile: TILE, wind: 3.4, fetch: 60, deep: 0.5, heading: 0.6 });
  private readonly sea = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
  private readonly pair: THREE.WebGLRenderTarget[];
  private readonly add: THREE.ShaderMaterial;
  private readonly ripple: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private time = 0;
  private due = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const cells = new THREE.Vector2(256, Math.round((256 * BASIN.d) / BASIN.w));
    this.pair = [0, 1].map(() => new THREE.WebGLRenderTarget(cells.x, cells.y, { type: THREE.HalfFloatType, depthBuffer: false }));
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.add = make(SEA, { waves: { value: this.waves.map((w) => new THREE.Vector4(w.kx, w.kz, w.height, 0)) } });
    this.ripple = make(RIPPLE, {
      was: { value: null }, texel: { value: new THREE.Vector2(1 / cells.x, 1 / cells.y) }, cells: { value: new THREE.Vector2(BASIN.w, BASIN.d) }, board: { value: new THREE.Vector4() }, time: { value: 0 }, flow: { value: 1 },
      jets: { value: Array.from({ length: 6 }, (_, i) => { const j = BASIN.jets[i]; return j ? new THREE.Vector3(...this.uvOf(j.x, j.z), j.falls) : new THREE.Vector3(9, 9, 0); }) },
    });
    waterUniforms.seaMap.value = this.sea.texture;
    waterUniforms.rippleMap.value = this.pair[0].texture;
  }

  private uvOf(x: number, z: number): [number, number] { return [(x - BASIN.x) / BASIN.w + 0.5, (z - BASIN.z) / BASIN.d + 0.5]; }

  /** eye: from where it is seen. board: where the board is in it, or null, and its speed */
  update(dt: number, eye: THREE.Vector3, board: { x: number; z: number; speed: number } | null): void {
    if (Math.hypot(eye.x - BASIN.x, eye.z - BASIN.z) > NEAR + BASIN.w / 2) return;
    this.time += dt;
    const list = this.add.uniforms.waves.value as THREE.Vector4[];
    this.waves.forEach((w, i) => { list[i].w = (w.turn * this.time + w.phase) % (Math.PI * 2); });
    const before = this.renderer.getRenderTarget();
    this.draw(this.add, this.sea);
    const u = this.ripple.uniforms;
    if (board) u.board.value.set(...this.uvOf(board.x, board.z), 0, Math.min(1, board.speed / 6)); else u.board.value.w = 0;
    this.due = Math.min(this.due + dt * RATE, 3);
    for (; this.due >= 1; this.due--) {
      u.was.value = this.pair[0].texture;
      u.time.value = (u.time.value + 0.137) % 10;
      this.draw(this.ripple, this.pair[1]);
      this.pair.reverse();
    }
    waterUniforms.rippleMap.value = this.pair[0].texture;
    this.renderer.setRenderTarget(before);
  }

  private draw(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }
}
