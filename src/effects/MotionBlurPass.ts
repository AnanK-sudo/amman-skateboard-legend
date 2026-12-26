import * as THREE from 'three';
import { Pass } from 'postprocessing';

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
/** Things that move by themselves, the rider first */
const MOVERS = 9, TAPS = 9;
/** Share of the frame the shutter is open, at this many frames a second whatever the screen does, and the longest a streak may be, as a share of the picture's width */
const SHUTTER = 0.5, FRAMES = 60, LONGEST = 0.028;

const SPEED = /* glsl */ `
  precision highp float;
  varying vec2 vUv; uniform sampler2D depthMap; uniform mat4 unproject, before; uniform vec4 at[${MOVERS}], size[${MOVERS}]; uniform vec3 moved[${MOVERS}]; uniform float share; uniform vec2 shape, slope;
  void main() {
    float depth = texture2D(depthMap, vUv).r;
    vec4 h = unproject * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0); vec3 p = h.xyz / h.w, was = p; float self = 0.0;
    for (int i = 0; i < ${MOVERS}; i++) {
      if (size[i].x <= 0.0) break;
      vec2 d = p.xz - at[i].xz, way = vec2(sin(at[i].w), cos(at[i].w)); float along = dot(d, way), across = d.x * way.y - d.y * way.x;
      if (abs(across) < size[i].x && along > size[i].y && along < size[i].z && p.y > at[i].y + (i == 0 ? dot(slope, d) + 0.03 + 0.2 * dot(d, d) : 0.05) && p.y < at[i].y + size[i].w) { was -= moved[i]; self = i == 0 ? 1.0 : 0.5; break; }
    }
    vec4 c = before * vec4(was, 1.0);
    vec2 v = c.w > 0.0 ? (vUv - (c.xy / c.w * 0.5 + 0.5)) * share : vec2(0.0);
    float far = length(v * shape);
    if (far > ${LONGEST}) v *= ${LONGEST} / far;
    gl_FragColor = vec4(v, self, 1.0);
  }`;

const BLUR = /* glsl */ `
  precision highp float;
  varying vec2 vUv; uniform sampler2D picture, speeds; uniform vec2 pixels;
  void main() {
    vec4 here = texture2D(picture, vUv); vec4 s = texture2D(speeds, vUv);
    if (length(s.xy * pixels) < 1.0) { gl_FragColor = here; return; }
    vec3 sum = here.rgb; float all = 1.0, shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    for (int i = 0; i < ${TAPS}; i++) {
      vec2 at = vUv + s.xy * ((float(i) + 0.5 + shift) / ${TAPS}.0 - 0.5);
      // The rider and the cars keep to themselves, and are not smeared over the street behind them
      float w = 1.0 - step(0.25, abs(texture2D(speeds, at).z - s.z));
      sum += min(texture2D(picture, at).rgb, vec3(20.0)) * w; all += w;
    }
    gl_FragColor = vec4(sum / all, here.a);
  }`;

export interface Mover { x: number; y: number; z: number; yaw: number; /** Metres to either side, to the back (below 0) and to the front, and up */ half: number; back: number; front: number; top: number; /** Metres a second */ vx: number; vy: number; vz: number }

/** The street smears past as it does in a photograph, by how far each place moved across the picture. The rider moves with the camera and stays sharp; cars smear by their own speed */
export class MotionBlurPass extends Pass {
  movers: Mover[] = [];
  /** How much the ground under the rider climbs along x and along z: it is the street's, and smears with it */
  readonly slope = new THREE.Vector2();
  private readonly speeds = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private readonly speed: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly now = new THREE.Matrix4();
  private readonly was = new THREE.Vector3();

  constructor(private readonly view: THREE.PerspectiveCamera) {
    super('MotionBlurPass');
    this.needsDepthTexture = true;
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.speed = make(SPEED, { depthMap: { value: null }, unproject: { value: new THREE.Matrix4() }, before: { value: new THREE.Matrix4() }, share: { value: 0 }, shape: { value: new THREE.Vector2(1, 1) }, slope: { value: this.slope }, at: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4()) }, size: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4()) }, moved: { value: Array.from({ length: MOVERS }, () => new THREE.Vector3()) } });
    this.blur = make(BLUR, { picture: { value: null }, speeds: { value: this.speeds.texture }, pixels: { value: new THREE.Vector2() } });
  }

  override setDepthTexture(depth: THREE.Texture): void { this.speed.uniforms.depthMap.value = depth; }

  override setSize(width: number, height: number): void {
    this.speeds.setSize(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(height / 2)));
    this.blur.uniforms.pixels.value.set(width, height);
    this.speed.uniforms.shape.value.set(1, height / width);
  }

  override render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget, dt = 0): void {
    const u = this.speed.uniforms, { view } = this, eye = _eye.setFromMatrixPosition(view.matrixWorld);
    u.unproject.value.copy(view.matrixWorld).multiply(view.projectionMatrixInverse);
    u.before.value.copy(this.now);
    this.now.copy(view.projectionMatrix).multiply(view.matrixWorldInverse);
    // A cut, or time standing still, is not a movement
    const cut = dt <= 0 || eye.distanceTo(this.was) > 60 * dt + 0.5;
    this.was.copy(eye);
    u.share.value = cut ? 0 : Math.min(1.5, SHUTTER / (FRAMES * dt));
    for (let i = 0; i < MOVERS; i++) {
      const m = this.movers[i];
      if (!m) { u.size.value[i].x = 0; continue; }
      u.at.value[i].set(m.x, m.y, m.z, m.yaw);
      u.size.value[i].set(m.half, m.back, m.front, m.top);
      u.moved.value[i].set(m.vx * dt, m.vy * dt, m.vz * dt);
    }
    this.fullscreenMaterial = this.speed;
    renderer.setRenderTarget(this.speeds);
    renderer.render(this.scene, this.camera);
    this.blur.uniforms.picture.value = input.texture;
    this.fullscreenMaterial = this.blur;
    renderer.setRenderTarget(this.renderToScreen ? null : output);
    renderer.render(this.scene, this.camera);
  }
}
const _eye = new THREE.Vector3();
export const MOST_MOVERS = MOVERS;
