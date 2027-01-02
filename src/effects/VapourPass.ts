import * as THREE from 'three';
import { Pass } from 'postprocessing';

const _at = new THREE.Vector3(), _dir = new THREE.Vector3();
const STEPS = 22;
/** Metres the march goes, and the lamps it takes in */
const FAR = 85, LAMPS = 4;

const FULL = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
const PLACE = /* glsl */ `
  uniform mat4 unproject; uniform vec3 eye;
  vec3 placeAt(vec2 uv, float depth) { vec4 p = unproject * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;

const MARCH = /* glsl */ `
  precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
  in vec2 vUv; out vec4 result;
  uniform sampler2D depthMap; uniform sampler3D cube; uniform sampler2DShadow shadowMap, townMap; uniform mat4 toShadow, toTown;
  uniform vec3 sunDir, sunColor, skyColor, drift; uniform float thick, lit, shafts; uniform vec3 sunAt; uniform vec4 lampAt[${LAMPS}]; uniform vec3 lampColor[${LAMPS}];
  ${PLACE}
  float lobe(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
  // Low and patchy: it lies in the street and thins out by the first floors
  float vapour(vec3 p) {
    float wisp = texture(cube, (p + drift) * vec3(0.021, 0.05, 0.021)).r * 0.65 + texture(cube, (p + drift * 1.7) * vec3(0.071, 0.12, 0.071)).r * 0.35;
    return thick * (exp(-max(p.y, 0.0) * 0.14) * smoothstep(0.32, 0.72, wisp) * 1.5 + 0.15 * exp(-max(p.y, 0.0) * 0.03));
  }
  void main() {
    float depth = texture(depthMap, vUv).r;
    vec3 ray = placeAt(vUv, depth) - eye; float dist = length(ray), c;
    ray /= dist;
    float far = min(dist, ${FAR}.0), dt = far / float(${STEPS}), through = 1.0;
    float t = dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    c = dot(ray, sunDir);
    vec3 sun = sunColor * (lobe(c, 0.55) * 0.42 + 0.3 * lobe(c, 0.05)) * lit, light = vec3(0.0);
    for (int i = 0; i < ${STEPS}; i++) {
      vec3 p = eye + ray * t; float n = vapour(p) * dt;
      vec4 s = toShadow * vec4(p, 1.0);
      vec2 edge = abs(s.xy - 0.5);
      float open = max(edge.x, edge.y) < 0.5 && s.z < 1.0 ? texture(shadowMap, vec3(s.xy, s.z - 0.0008)) : 1.0;
      // Further off the map of the whole town knows
      float off = smoothstep(0.42, 0.5, max(edge.x, edge.y));
      if (off > 0.0) { vec3 w = (toTown * vec4(p, 1.0)).xyz; open = mix(open, texture(townMap, vec3(w.xy, w.z - 0.0008)), off); }
      float gone = exp(-n);
      light += through * (1.0 - gone) * (sun * open + skyColor);
      through *= gone;
      t += dt;
    }
    // Lamps, added up along the ray at once instead of step by step: they are too small to be stepped over
    vec3 glow = vec3(0.0);
    for (int i = 0; i < ${LAMPS}; i++) {
      if (lampAt[i].w <= 0.0) continue;
      vec3 to = lampAt[i].xyz - eye; float b = dot(to, ray), h = sqrt(max(dot(to, to) - b * b, 0.0) + 0.06);
      glow += lampColor[i] * (atan((far - b) / h) + atan(b / h)) / h * thick * 0.6 * exp(-h * 0.55);
    }
    // Under a lamp every way one looks goes through its light: never so much that it colours the sky
    light += glow / (1.0 + max(glow.r, max(glow.g, glow.b)) * 3.0);
    // Shafts from where the sun is cut off by a roof or a tree: how much open sky lies between here and it
    if (sunAt.z > 0.0) {
      vec2 step_ = (sunAt.xy - vUv) / 26.0, at = vUv + step_ * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.00583715, 0.06711056)))); float open = 0.0;
      for (int i = 0; i < 26; i++) { vec2 in_ = step(vec2(0.0), at) * step(at, vec2(1.0)); open += step(0.99999, textureLod(depthMap, at, 0.0).r) * in_.x * in_.y * (1.0 - float(i) / 40.0); at += step_; }
      light += sunColor * open / 26.0 * pow(max(c, 0.0), 5.0) * shafts * sunAt.z;
    }
    result = vec4(light, through);
  }`;

const LAY = /* glsl */ `
  precision highp float;
  in vec2 vUv; out vec4 result;
  uniform sampler2D picture, vapour, depthMap; uniform vec2 texel, nearFar;
  float metres(vec2 uv) { float d = texture(depthMap, uv).r; return nearFar.x * nearFar.y / (nearFar.y - d * (nearFar.y - nearFar.x)); }
  void main() {
    float here = metres(vUv), sum = 0.0; vec4 v = vec4(0.0);
    // Sixteen of the small picture's pixels even out the grain of the march, only those as far away as this one
    for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) {
      vec2 at = vUv + (vec2(float(x), float(y)) - 1.5) * texel;
      float w = 1.0 / (0.02 + abs(metres(at) - here) / here);
      v += textureLod(vapour, at, 0.0) * w; sum += w;
    }
    v /= sum;
    vec4 behind = texture(picture, vUv);
    result = vec4(behind.rgb * v.a + v.rgb, behind.a);
  }`;

export interface VapourLook { /** How much of it there is */ thick: number; sun: number; sky: number; /** Strength of the sun in it, so how clear its rays are */ lit: number; /** The long rays past roofs and trees */ shafts: number }

/**
 * Dust and mist in the streets, marched through by ray with the sun's own shadows: where a wall or a tree
 * stands in the light, what is left of it comes past as rays. Drawn at a third of the size and laid over by depth
 */
export class VapourPass extends Pass {
  /** Street lamps that light it after dark */
  lamps: readonly THREE.PointLight[] = [];
  private readonly small = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly march: THREE.ShaderMaterial;
  private readonly lay: THREE.ShaderMaterial;

  constructor(private readonly view: THREE.PerspectiveCamera, private readonly sun: THREE.DirectionalLight, cube: THREE.Texture, private readonly town: THREE.DirectionalLight) {
    super('VapourPass');
    this.needsDepthTexture = true;
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.march = make(MARCH, {
      depthMap: { value: null }, cube: { value: cube }, shadowMap: { value: null }, toShadow: { value: sun.shadow.matrix }, townMap: { value: null }, toTown: { value: town.shadow.matrix }, unproject: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() },
      sunDir: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() }, skyColor: { value: new THREE.Color() }, drift: { value: new THREE.Vector3() }, thick: { value: 0 }, lit: { value: 1 }, shafts: { value: 0 }, sunAt: { value: new THREE.Vector3() },
      lampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, lampColor: { value: Array.from({ length: LAMPS }, () => new THREE.Color()) },
    });
    this.lay = make(LAY, { picture: { value: null }, vapour: { value: this.small.texture }, depthMap: { value: null }, texel: { value: new THREE.Vector2() }, nearFar: { value: new THREE.Vector2() } });
  }

  set look({ thick, sun, sky, lit, shafts }: VapourLook) {
    const u = this.march.uniforms;
    u.thick.value = thick;
    u.lit.value = lit;
    u.shafts.value = shafts;
    u.sunColor.value.set(sun);
    u.skyColor.value.set(sky);
  }

  override setDepthTexture(depth: THREE.Texture): void {
    this.march.uniforms.depthMap.value = this.lay.uniforms.depthMap.value = depth;
  }

  override setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width / 3)), h = Math.max(1, Math.round(height / 3));
    this.small.setSize(w, h);
    this.lay.uniforms.texel.value.set(1 / w, 1 / h);
  }

  override render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget, dt = 0): void {
    const u = this.march.uniforms, { view, sun } = this;
    u.shadowMap.value = sun.shadow.map?.depthTexture ?? null;
    u.townMap.value = this.town.shadow.map?.depthTexture ?? null;
    u.unproject.value.copy(view.matrixWorld).multiply(view.projectionMatrixInverse);
    u.eye.value.setFromMatrixPosition(view.matrixWorld);
    u.sunDir.value.subVectors(sun.position, sun.target.position).normalize();
    // Where the sun is in the picture. z: 0 when it is out of sight, a little way past the edge
    _at.copy(u.sunDir.value).multiplyScalar(500).add(u.eye.value).project(view);
    const seen = view.getWorldDirection(_dir).dot(u.sunDir.value) > 0 ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(_at.x), Math.abs(_at.y)), 1, 1.5) : 0;
    u.sunAt.value.set(_at.x * 0.5 + 0.5, _at.y * 0.5 + 0.5, seen);
    u.drift.value.x -= dt * 0.9;
    u.drift.value.z += dt * 0.35;
    for (let i = 0; i < LAMPS; i++) {
      const lamp = this.lamps[i], on = lamp?.parent?.visible ? lamp.intensity : 0;
      u.lampAt.value[i].set(0, 0, 0, on);
      if (on > 0) { const { x, y, z } = (lamp.userData.glow as THREE.Vector3 | undefined) ?? lamp.position; u.lampAt.value[i].set(x, y, z, on); u.lampColor.value[i].copy(lamp.color).multiplyScalar(on / (1 + on / 60) * 1.3); }
    }
    this.lay.uniforms.nearFar.value.set(view.near, view.far);
    this.lay.uniforms.picture.value = input.texture;
    if (u.shadowMap.value && u.townMap.value) {
      this.fullscreenMaterial = this.march;
      renderer.setRenderTarget(this.small);
      renderer.render(this.scene, this.camera);
    }
    this.fullscreenMaterial = this.lay;
    renderer.setRenderTarget(this.renderToScreen ? null : output);
    renderer.render(this.scene, this.camera);
  }
}
