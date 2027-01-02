import * as THREE from 'three';

/** Cells of the noise cube, which repeats */
const CUBE = 64;
/** The sky overhead, folded flat into a square of this many pixels, and drawn in this many strips, one a frame */
const MAP = 960, STRIPS = 120;

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** r: round billows with softer noise through them. g: finer billows, to eat the edges with */
const NOISE = /* glsl */ `
  precision highp float;
  uniform float layer; varying vec2 vUv;
  vec3 hash(vec3 p, float n) {
    p = mod(p, n);
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453);
  }
  float billow(vec3 p, float n) {
    p *= n;
    vec3 i = floor(p), f = p - i; float d = 1.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 o = vec3(float(x), float(y), float(z)), r = o + hash(i + o, n) - f;
      d = min(d, dot(r, r));
    }
    return 1.0 - sqrt(d);
  }
  float soft(vec3 p, float n) {
    p *= n;
    vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    #define H(a, b, c) hash(i + vec3(a, b, c), n).x
    return mix(mix(mix(H(0,0,0), H(1,0,0), f.x), mix(H(0,1,0), H(1,1,0), f.x), f.y), mix(mix(H(0,0,1), H(1,0,1), f.x), mix(H(0,1,1), H(1,1,1), f.x), f.y), f.z);
  }
  void main() {
    vec3 p = vec3(vUv, layer);
    float low = soft(p, 4.0) * 0.5 + soft(p, 8.0) * 0.3 + soft(p, 16.0) * 0.2;
    float round_ = billow(p, 4.0) * 0.6 + billow(p, 8.0) * 0.28 + billow(p, 16.0) * 0.12;
    gl_FragColor = vec4(mix(low, round_, 0.55), billow(p, 8.0) * 0.6 + billow(p, 16.0) * 0.4, 0.0, 1.0);
  }`;

/** r: light of the sun, g: light of the sky, both already thinned by what is in front. a: how much of the sky behind comes through */
const MARCH = /* glsl */ `
  precision highp float; precision highp sampler3D;
  uniform sampler3D cube; uniform vec3 sunDir, drift; uniform float cover; varying vec2 vUv;
  const float LOW = 1500.0, HIGH = 3300.0, EARTH = 420000.0;
  const int STEPS = 48;
  float reach(float up, float h) { float b = EARTH * up; return -b + sqrt(b * b + 2.0 * EARTH * h + h * h); }
  float density(vec3 p, float tall, bool fine) {
    vec3 q = p + drift;
    // Where there are clouds at all, and how high each one stands
    float where = texture(cube, vec3(q.xz / 21000.0, 0.31)).r * 0.6 + texture(cube, vec3(q.xz / 9000.0, 0.72)).r * 0.4;
    float body = smoothstep(0.0, 0.1, tall) * (1.0 - smoothstep(0.25 + where * 0.5, 1.0, tall));
    float d = texture(cube, q / 5200.0).r * body - (1.0 - cover) + (where - 0.5) * 1.35;
    if (d <= 0.0) return 0.0;
    if (fine) d -= ((1.0 - texture(cube, q / 1500.0).g) * 0.2 + (1.0 - texture(cube, q / 560.0).g) * 0.12) * (1.0 - smoothstep(0.05, 0.5, d));
    return max(d, 0.0) * 2.6;
  }
  float height(vec3 p) { return (p.y + dot(p.xz, p.xz) / (2.0 * EARTH) - LOW) / (HIGH - LOW); }
  float lobe(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
  void main() {
    vec2 s = vUv * 2.0 - 1.0; float l = dot(s, s);
    vec3 d = vec3(2.0 * s.x, 1.0 - l, 2.0 * s.y) / (1.0 + l);
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    if (d.y < 0.012) return;
    float from = reach(d.y, LOW), to = min(reach(d.y, HIGH), from + 16000.0), dt = (to - from) / float(STEPS);
    float t = from + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float c = dot(d, sunDir), phase = mix(lobe(c, 0.72) * 0.55, lobe(c, -0.12), 0.62), through = 1.0; vec2 light = vec2(0.0);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = d * t; float tall = height(p), n = density(p, tall, true);
      if (n > 0.003) {
        // Towards the sun: each step longer than the last
        float thick = 0.0, stride = 70.0; vec3 q = p;
        for (int k = 0; k < 5; k++) { q += sunDir * stride; thick += density(q, height(q), false) * stride; stride *= 1.75; }
        float depth = thick * 0.0075, sun = exp(-depth) * 0.8 + exp(-depth * 0.22) * 0.26;
        sun *= 1.0 - 0.6 * exp(-n * 9.0);
        float gone = exp(-n * dt * 0.0085), part = through * (1.0 - gone);
        light += part * vec2(sun * phase, 0.35 + 0.65 * clamp(tall, 0.0, 1.0));
        through *= gone;
        if (through < 0.015) { through = 0.0; break; }
      }
      t += dt;
    }
    gl_FragColor = vec4(light, 0.0, through);
  }`;

/**
 * Clouds with a depth of their own, marched through by ray. Kilometres off, they look the same from anywhere in town,
 * so they are drawn into a map of the sky, a strip a frame, and the sky turns slowly from one finished map to the next.
 */
export class CloudDome {
  /** For the shader of the sky */
  readonly uniforms = { cloudsWas: { value: null as THREE.Texture | null }, cloudsNow: { value: null as THREE.Texture | null }, cloudsTurn: { value: 0 } };
  private readonly maps = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(MAP, MAP, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }));
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly stage = new THREE.Scene();
  private readonly eye = new THREE.Camera();
  private strip = 0;
  /** Noise that fills space, for other things that drift */
  readonly cube: THREE.Texture;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const cube = this.cube = this.makeCube();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: FULL, fragmentShader: MARCH, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { cube: { value: cube }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, drift: { value: new THREE.Vector3() }, cover: { value: 0.5 } },
    }));
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  private makeCube(): THREE.Texture {
    const target = new THREE.WebGL3DRenderTarget(CUBE, CUBE, CUBE, { depthBuffer: false }), tex = target.texture;
    tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    const mat = new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: NOISE, uniforms: { layer: { value: 0 } }, depthTest: false, depthWrite: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), stage = new THREE.Scene().add(quad), was = this.renderer.getRenderTarget();
    quad.frustumCulled = false;
    for (let z = 0; z < CUBE; z++) {
      mat.uniforms.layer.value = (z + 0.5) / CUBE;
      this.renderer.setRenderTarget(target, z);
      this.renderer.render(stage, this.eye);
    }
    this.renderer.setRenderTarget(was);
    mat.dispose();
    quad.geometry.dispose();
    return tex;
  }

  /** A new sky at once, for another time of day. cover: 0 clear to 1 grey */
  set(sun: THREE.Vector3, cover: number): void {
    const u = this.quad.material.uniforms;
    u.sunDir.value.copy(sun).normalize();
    u.cover.value = cover;
    this.draw(0, MAP);
    this.turn();
    this.uniforms.cloudsWas.value = this.uniforms.cloudsNow.value;
  }

  update(dt: number): void {
    // Wind from the west, off the sea
    this.quad.material.uniforms.drift.value.x -= dt * 26;
    const high = MAP / STRIPS;
    this.draw(this.strip * high, high);
    this.uniforms.cloudsTurn.value = ++this.strip / STRIPS;
    if (this.strip === STRIPS) this.turn();
  }

  /** The map just finished is the next to turn to */
  private turn(): void {
    const [a, b, done] = this.maps;
    this.maps.splice(0, 3, b, done, a);
    this.uniforms.cloudsWas.value = b.texture;
    this.uniforms.cloudsNow.value = done.texture;
    this.uniforms.cloudsTurn.value = this.strip = 0;
  }

  private draw(from: number, rows: number): void {
    const { renderer } = this, target = this.maps[2], was = renderer.getRenderTarget(), clears = renderer.autoClear;
    target.scissorTest = true;
    target.scissor.set(0, from, MAP, rows);
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(this.stage, this.eye);
    renderer.setRenderTarget(was);
    renderer.autoClear = clears;
  }
}

/** For the sky: what the clouds do to its colour, looking along d. lit, shade: colours of the light on them */
export const CLOUDS = /* glsl */ `
  uniform sampler2D cloudsWas, cloudsNow; uniform float cloudsTurn;
  vec3 overcast(vec3 behind, vec3 d, vec3 lit, vec3 shade) {
    vec2 at = d.xz / (1.0 + max(d.y, 0.0)) * 0.5 + 0.5;
    // The map has the grain of the march in it, which the places round about even out
    vec4 c = vec4(0.0);
    for (int i = 0; i < 5; i++) { vec2 o = at + (i == 0 ? vec2(0.0) : i == 1 ? vec2(1.3, 0.5) : i == 2 ? vec2(-0.5, 1.3) : i == 3 ? vec2(-1.3, -0.5) : vec2(0.5, -1.3)) / ${MAP}.0; c += mix(textureLod(cloudsWas, o, 0.0), textureLod(cloudsNow, o, 0.0), cloudsTurn) * 0.2; }
    // Those far away are lost in the haze
    float near = smoothstep(0.015, 0.2, d.y);
    return behind * mix(1.0, c.a, near) + (lit * c.r + shade * c.g) * near;
  }`;
