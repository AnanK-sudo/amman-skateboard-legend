import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { SEA_AT, waterUniforms } from '@/world/water/waterSurface';

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
/** Steps along a reflection, how far it is followed, and the halvings that settle where it lands */
const STEPS = 30, FAR = 60, HALVINGS = 5;

const TRACE = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D picture, depthMap; uniform mat4 unproject, toScreen; uniform vec3 eye; uniform vec2 nearFar; uniform float time;
  ${SEA_AT}
  float metres(vec2 uv) { float d = textureLod(depthMap, uv, 0.0).r; return nearFar.x * nearFar.y / (nearFar.y - d * (nearFar.y - nearFar.x)); }
  // Sixteen even steps in a square of four, which the square of four in LAY averages away without a trace
  float two(vec2 p) { p = mod(floor(p), 2.0); return mod(p.x * 2.0 + p.y * 3.0, 4.0); }
  float even(vec2 p) { return (two(p) * 4.0 + two(p * 0.5) + 0.5) / 16.0; }
  void main() {
    gl_FragColor = vec4(0.0);
    float mirror = 1.0 - texture2D(picture, vUv).a, depth = texture2D(depthMap, vUv).r;
    if (mirror < 0.02 || depth >= 1.0) return;
    vec4 h = unproject * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0); vec3 p = h.xyz / h.w, look = normalize(p - eye);
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec2 in_ = abs(p.xz - basin.xy) / basin.zw;
    bool water = max(in_.x, in_.y) < 0.5 && abs(p.y - waterAt) < 0.04;
    float a = even(gl_FragCoord.xy), b = even(gl_FragCoord.yx + vec2(1.0, 2.0));
    // Waves lean the mirror; on the ground it is only as rough as it is dry
    if (water) { vec4 s = seaAt(p.xz); up = normalize(vec3(-s.x, 1.0, -s.y)); }
    else up = normalize(vec3((a - 0.5) * 0.09 * (1.0 - mirror), 1.0, (b - 0.5) * 0.09 * (1.0 - mirror)));
    vec3 ray = reflect(look, up);
    ray.y = abs(ray.y);
    float cosine = clamp(dot(-look, up), 0.0, 1.0), shine = 0.03 + 0.97 * pow(1.0 - cosine, 5.0);
    float t = 0.05, last = 0.0; vec2 at = vec2(0.0); bool hit = false;
    float grow = pow(${FAR}.0 / 0.12, 1.0 / ${STEPS}.0);
    float next = 0.12 * mix(1.0, grow, a);
    for (int i = 0; i < ${STEPS}; i++) {
      last = t; t = next; next *= grow;
      vec4 c = toScreen * vec4(p + ray * t, 1.0);
      if (c.w <= 0.0) break;
      at = c.xy / c.w * 0.5 + 0.5;
      if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) break;
      float behind = c.w - metres(at);
      if (behind > 0.0 && behind < (t - last) * 1.6 + 0.15) { hit = true; break; }
    }
    if (!hit) return;
    for (int i = 0; i < ${HALVINGS}; i++) {
      float mid = (last + t) * 0.5; vec4 c = toScreen * vec4(p + ray * mid, 1.0); vec2 m = c.xy / c.w * 0.5 + 0.5;
      if (c.w > metres(m)) { t = mid; at = m; } else last = mid;
    }
    if (textureLod(depthMap, at, 0.0).r >= 1.0) return;
    vec2 edge = smoothstep(vec2(0.0), vec2(0.08), at) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - at);
    gl_FragColor = vec4(min(textureLod(picture, at, 0.0).rgb, vec3(12.0)), 1.0) * edge.x * edge.y * (1.0 - smoothstep(${FAR}.0 * 0.6, ${FAR}.0, t)) * shine * mirror;
  }`;

const LAY = /* glsl */ `
  precision highp float;
  varying vec2 vUv; uniform sampler2D picture, traced; uniform vec2 texel;
  void main() {
    vec4 here = texture2D(picture, vUv);
    if (here.a > 0.98) { gl_FragColor = vec4(here.rgb, 1.0); return; }
    vec4 sum = vec4(0.0);
    for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) sum += textureLod(traced, vUv + (vec2(float(x), float(y)) - 0.5) * texel, 0.0);
    sum /= 16.0;
    gl_FragColor = vec4(here.rgb * (1.0 - sum.a) + sum.rgb, 1.0);
  }`;

/**
 * What stands in the picture, seen again in water and wet ground: each mirror's ray is followed through the depth of the picture.
 * What is out of the picture cannot show, and there the mirror keeps the sky it already had. Straight after the scene, while its alpha still says what is a mirror
 */
export class ReflectionPass extends Pass {
  private readonly half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly trace: THREE.ShaderMaterial;
  private readonly lay: THREE.ShaderMaterial;

  constructor(private readonly view: THREE.PerspectiveCamera) {
    super('ReflectionPass');
    this.needsDepthTexture = true;
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.trace = make(TRACE, { picture: { value: null }, depthMap: { value: null }, unproject: { value: new THREE.Matrix4() }, toScreen: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, nearFar: { value: new THREE.Vector2() }, time: { value: 0 }, ...waterUniforms });
    this.lay = make(LAY, { picture: { value: null }, traced: { value: this.half.texture }, texel: { value: new THREE.Vector2() } });
  }

  override setDepthTexture(depth: THREE.Texture): void { this.trace.uniforms.depthMap.value = depth; }

  override setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width / 2)), h = Math.max(1, Math.round(height / 2));
    this.half.setSize(w, h);
    this.lay.uniforms.texel.value.set(1 / w, 1 / h);
  }

  override render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget): void {
    const u = this.trace.uniforms, { view } = this;
    u.picture.value = this.lay.uniforms.picture.value = input.texture;
    u.unproject.value.copy(view.matrixWorld).multiply(view.projectionMatrixInverse);
    u.toScreen.value.copy(view.projectionMatrix).multiply(view.matrixWorldInverse);
    u.eye.value.setFromMatrixPosition(view.matrixWorld);
    u.nearFar.value.set(view.near, view.far);
    this.fullscreenMaterial = this.trace;
    renderer.setRenderTarget(this.half);
    renderer.render(this.scene, this.camera);
    this.fullscreenMaterial = this.lay;
    renderer.setRenderTarget(this.renderToScreen ? null : output);
    renderer.render(this.scene, this.camera);
  }
}
