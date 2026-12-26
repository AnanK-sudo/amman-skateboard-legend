import * as THREE from 'three';
import { Pass } from 'postprocessing';

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
/** Each goes four times as far to the sides as the one before */
const PASSES = 4;

const BRIGHT = /* glsl */ `
  precision highp float;
  varying vec2 vUv; uniform sampler2D picture; uniform vec2 texel; uniform float over;
  void main() {
    vec3 sum = vec3(0.0); float all = 0.0;
    for (int x = 0; x < 2; x++) for (int y = 0; y < 4; y++) {
      vec3 c = min(texture2D(picture, vUv + (vec2(float(x), float(y)) - vec2(0.5, 1.5)) * texel * 2.0).rgb, vec3(8.0)); float l = max(c.r, max(c.g, c.b)), w = 1.0 / (1.0 + l * 0.25);
      sum += c * smoothstep(over, over * 2.2, l) * w; all += w;
    }
    gl_FragColor = vec4(sum / all, 1.0);
  }`;
const STRETCH = /* glsl */ `
  precision highp float;
  varying vec2 vUv; uniform sampler2D picture; uniform float reach;
  void main() {
    vec3 sum = texture2D(picture, vUv).rgb * 0.28;
    for (int i = 1; i <= 3; i++) { float o = float(i) * reach, w = i == 1 ? 0.19 : i == 2 ? 0.11 : 0.06; sum += (texture2D(picture, vUv + vec2(o, 0.0)).rgb + texture2D(picture, vUv - vec2(o, 0.0)).rgb) * w; }
    gl_FragColor = vec4(sum, 1.0);
  }`;
const LAY = /* glsl */ `
  precision highp float;
  varying vec2 vUv; uniform sampler2D picture, streaks; uniform float strength;
  void main() {
    vec4 c = texture2D(picture, vUv); vec3 s = texture2D(streaks, vUv).rgb; float l = dot(s, vec3(0.3, 0.5, 0.2));
    // The coating on the glass turns it blue, whatever the lamp was
    gl_FragColor = vec4(c.rgb + mix(s, l * vec3(0.32, 0.62, 1.35), 0.72) * strength, 1.0);
  }`;

/** What an anamorphic lens does to a bright lamp: a thin streak from side to side. Taken before the tones are mapped, while a lamp is still far brighter than a wall */
export class LensPass extends Pass {
  private readonly pair = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private readonly bright: THREE.ShaderMaterial;
  private readonly stretch: THREE.ShaderMaterial;
  private readonly lay: THREE.ShaderMaterial;

  constructor() {
    super('LensPass');
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.bright = make(BRIGHT, { picture: { value: null }, texel: { value: new THREE.Vector2() }, over: { value: 1.6 } });
    this.stretch = make(STRETCH, { picture: { value: null }, reach: { value: 0 } });
    this.lay = make(LAY, { picture: { value: null }, streaks: { value: null }, strength: { value: 0.3 } });
  }

  /** strength: of the streaks. over: how bright a light has to be to leave one */
  set look({ strength, over }: { strength: number; over: number }) { this.lay.uniforms.strength.value = strength; this.bright.uniforms.over.value = over; }

  override setSize(width: number, height: number): void {
    for (const t of this.pair) t.setSize(Math.max(1, Math.round(width / 4)), Math.max(1, Math.round(height / 4)));
    this.bright.uniforms.texel.value.set(1 / width, 1 / height);
  }

  override render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget): void {
    const draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { this.fullscreenMaterial = m; renderer.setRenderTarget(to); renderer.render(this.scene, this.camera); };
    this.bright.uniforms.picture.value = input.texture;
    draw(this.bright, this.pair[0]);
    // As wide a streak on any screen: shares of the picture, not pixels
    for (let i = 0; i < PASSES; i++) {
      this.stretch.uniforms.picture.value = this.pair[0].texture;
      this.stretch.uniforms.reach.value = 0.0013 * 3.4 ** i;
      draw(this.stretch, this.pair[1]);
      this.pair.reverse();
    }
    this.lay.uniforms.picture.value = input.texture;
    this.lay.uniforms.streaks.value = this.pair[0].texture;
    draw(this.lay, this.renderToScreen ? null : output);
  }
}
