import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BASIN } from '@/world/zones/layouts/connectors';
import { breeze } from '@/shaders/wind';
import { nightLevel } from '@/shaders/night';

const WIDE = 128;
/** Rows of the state picture for each kind: water from the jets, water off the board, dust in the light, leaves */
const JETS = 56, SPRAY = 10, MOTES = 18, LEAF = 3;
const HIGH = JETS + SPRAY + MOTES + LEAF;
/** Metres round the eye that have dust and leaves in them */
const ROOM = 26, YARD = 44;
const G = 9.81;

const COMMON = /* glsl */ `
  precision highp float; precision highp sampler3D;
  const float JETS = ${JETS}.0, SPRAY = ${JETS + SPRAY}.0, MOTES = ${JETS + SPRAY + MOTES}.0;`;

/** Moves everything on by one step, on the graphics card: one pixel is one particle, its place and life in the first picture, its speed in the second */
const STEP = /* glsl */ `
  ${COMMON}
  layout(location = 0) out vec4 place; layout(location = 1) out vec4 going;
  uniform sampler2D places, goings; uniform float dt, time; uniform vec3 eye, wind; uniform vec4 jets[6]; uniform vec4 board; uniform vec3 boardGoing; uniform vec4 basin; uniform float waterAt; uniform bool fresh;
  float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  float n1(vec3 p) { return sin(p.x * 1.7 + sin(p.z * 2.3 + p.y)) * 0.5 + sin(p.y * 2.9 + p.x * 0.6 + sin(p.x * 1.1)) * 0.5; }
  // Eddies: a field that only turns and never piles up
  vec3 eddy(vec3 p) {
    float e = 0.15; vec3 a = vec3(0.0, 31.4, 12.7), b = vec3(71.1, 5.3, 44.2);
    float dy = n1(p + vec3(0, e, 0) + a) - n1(p - vec3(0, e, 0) + a), dz = n1(p + vec3(0, 0, e) + b) - n1(p - vec3(0, 0, e) + b), dx = n1(p + vec3(e, 0, 0) + b) - n1(p - vec3(e, 0, 0) + b), dw = n1(p + vec3(0, 0, e) + a) - n1(p - vec3(0, 0, e) + a);
    return vec3(dy - dz, dw - dx, dx + dz - dy) / (2.0 * e);
  }
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy); float row = gl_FragCoord.y;
    vec2 id = gl_FragCoord.xy / vec2(${WIDE}.0, ${HIGH}.0);
    place = texelFetch(places, at, 0); going = texelFetch(goings, at, 0);
    float r1 = hash(id + time), r2 = hash(id * 1.7 + time + 3.1), r3 = hash(id * 2.3 - time + 7.7), who = hash(id + 0.5);
    if (row < JETS) {
      if (fresh) { place = vec4(0.0, -50.0, 0.0, -who * 2.0); going = vec4(0.0); return; }
      place.w += dt;
      if (place.w >= 0.0 && place.y < -10.0) {
        vec4 j = jets[int(mod(float(at.x), 6.0))];
        float a = r1 * 6.2832, spread = sqrt(r2) * 0.075, up = sqrt(2.0 * ${G} * j.y) * (0.94 + r3 * 0.08);
        place.xyz = vec3(j.x, waterAt + 0.12, j.z); going.xyz = vec3(cos(a) * spread * up, up, sin(a) * spread * up); going.w = 1.0;
      } else if (place.w >= 0.0) {
        // The higher and finer, the more the air has of it
        going.xyz += (vec3(0.0, -${G}, 0.0) + (wind * 1.2 - going.xyz) * (0.1 + who * 0.22)) * dt;
        place.xyz += going.xyz * dt;
        if (place.y < waterAt) {
          // Some jump up again, smaller; the rest are water in water
          if (going.w > 0.75 && r1 > 0.45) { place.y = waterAt; going = vec4(going.x + (r2 - 0.5) * 1.6, -going.y * (0.1 + 0.16 * r3), going.z + (r1 - 0.72) * 3.0, 0.5); }
          else { place = vec4(0.0, -50.0, 0.0, -r2 * 0.12); going = vec4(0.0); }
        }
      }
    } else if (row < SPRAY) {
      if (fresh) { place = vec4(0.0, -50.0, 0.0, 9.0); going = vec4(0.0); return; }
      place.w += dt;
      if (place.y < -10.0) {
        if (board.w > 0.05 && r1 < board.w * 0.22) {
          vec3 side = normalize(vec3(-boardGoing.z, 0.0, boardGoing.x) + 1e-4) * (r2 > 0.5 ? 1.0 : -1.0);
          place = vec4(board.x, max(board.y, waterAt + 0.02), board.z, 0.0); place.xyz += side * 0.12 + normalize(boardGoing + 1e-4) * (r3 - 0.5) * 0.7;
          going = vec4(boardGoing * (0.35 + 0.3 * r3) + side * (0.5 + 1.9 * r3) * board.w * 1.5 + vec3(0.0, (0.7 + 2.3 * who * r2) * (0.4 + board.w), 0.0), 0.8);
        }
      } else {
        going.xyz += vec3(0.0, -${G}, 0.0) * dt; going.xyz *= exp(-0.5 * dt); place.xyz += going.xyz * dt;
        if (place.y < waterAt * step(abs(place.x - basin.x), basin.z * 0.5)) place.y = -50.0;
      }
    } else if (row < MOTES) {
      if (fresh) place.xyz = eye + (vec3(r1, r2, r3) - 0.5) * ${ROOM}.0;
      vec3 flow = wind * 0.35 + eddy(place.xyz * 0.45 + time * 0.13) * 0.22;
      going.xyz = mix(going.xyz, flow, min(1.0, dt * 1.5)); place.xyz += going.xyz * dt;
      place.xyz = eye + mod(place.xyz - eye + ${ROOM / 2}.0, ${ROOM}.0) - ${ROOM / 2}.0;
      place.w = who;
    } else {
      if (fresh) { place.xyz = eye + (vec3(r1, 0.0, r3) - 0.5) * ${YARD}.0; place.y = 0.03; going = vec4(0.0); }
      vec3 before = place.xyz; float held = step(place.y, 0.04);
      place.xz = eye.xz + mod(place.xz - eye.xz + ${YARD / 2}.0, ${YARD}.0) - ${YARD / 2}.0;
      // Brought in from the other side: from up a tree as often as off the ground
      if (distance(before.xz, place.xz) > 1.0) { place.y = r1 > 0.6 ? 1.5 + r2 * 4.0 : 0.03; going.xyz = wind; }
      float gust = max(0.0, sin(time * 0.31 + place.x * 0.06) + sin(time * 0.47 + place.z * 0.05) - 0.9);
      vec3 air = wind * (0.35 + gust * 1.6) + eddy(place.xyz * 0.7 + time * 0.3) * (0.35 + gust * 0.7);
      // Whatever goes by takes them along
      vec3 d = place.xyz - board.xyz; float near = exp(-dot(d, d) * 0.7) * min(1.0, length(boardGoing) / 7.0);
      air += (boardGoing * 0.7 + normalize(d + 1e-4) * 1.6 + vec3(0.0, 2.4, 0.0)) * near;
      if (held > 0.5) {
        float loose = step(1.35 + who * 1.2, length(air.xz) + near * 4.0);
        going.xyz = mix(going.xyz * exp(-7.0 * dt), air + vec3(0.0, 0.6 + near, 0.0), loose);
      } else {
        going.xyz += (air - going.xyz) * min(1.0, dt * 2.6); going.y -= 1.7 * dt * (0.6 + 0.4 * sin(time * 5.0 + who * 40.0));
      }
      place.xyz += going.xyz * dt;
      if (place.y < 0.03) place.y = 0.03;
      place.w = who;
    }
  }`;

/** A streak of water between where it is and where it just was */
const DROP = /* glsl */ `
  ${COMMON}
  uniform sampler2D places, goings; uniform mat4 projectionMatrix, viewMatrix; uniform float light;
  in vec3 position; out vec2 vAt; out float vA;
  void main() {
    ivec2 at = ivec2(gl_InstanceID % ${WIDE}, gl_InstanceID / ${WIDE});
    vec4 p = texelFetch(places, at, 0), g = texelFetch(goings, at, 0);
    vAt = position.xy; vA = p.y < -10.0 ? 0.0 : 1.0;
    vec3 head = (viewMatrix * vec4(p.xyz, 1.0)).xyz, tail = head - (viewMatrix * vec4(g.xyz, 0.0)).xyz * 0.02;
    vec2 along = head.xy - tail.xy; float l = length(along); along = l > 1e-4 ? along / l : vec2(0.0, 1.0);
    float one = fract(float(gl_InstanceID) * 0.618), real = mix(0.004, 0.019, one * one) * g.w, wide = max(real, -head.z * 0.0007);
    vA *= min(1.0, real / wide * 1.6) * (0.45 + 0.55 * fract(float(gl_InstanceID) * 0.377));
    // Spray thins out as it goes
    if (at.y >= ${JETS}) vA *= 0.8 * (1.0 - 0.75 * smoothstep(0.08, 0.5, p.w));
    vec3 v = mix(tail, head, position.y * 0.5 + 0.5);
    v.xy += vec2(-along.y, along.x) * position.x * wide + along * position.y * wide;
    gl_Position = vA > 0.0 ? projectionMatrix * vec4(v, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const DROP_SEEN = /* glsl */ `
  precision highp float;
  in vec2 vAt; in float vA; uniform vec3 shine; layout(location = 0) out vec4 pc;
  void main() { pc = vec4(shine, smoothstep(1.0, 0.35, length(vAt)) * vA * 0.75); }`;

/** Dust hanging in the sun: seen against the light more than with it */
const MOTE = /* glsl */ `
  ${COMMON}
  uniform sampler2D places; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 eye, sunDir; uniform float tall;
  in vec3 position; out float vA;
  void main() {
    int i = gl_VertexID; vec4 p = texelFetch(places, ivec2(i % ${WIDE}, ${JETS + SPRAY} + i / ${WIDE}), 0);
    vec4 mv = viewMatrix * vec4(p.xyz, 1.0); vec3 d = p.xyz - eye; float l = length(d);
    float against = pow(max(dot(d / max(l, 0.01), sunDir), 0.0), 4.0);
    vA = (0.1 + 0.9 * against) * smoothstep(0.6, 2.0, l) * smoothstep(${(ROOM / 2).toFixed(1)}, ${(ROOM / 4).toFixed(1)}, l) * step(0.05, p.y) * (0.4 + 0.6 * p.w);
    float size = (0.006 + 0.012 * p.w * p.w) * projectionMatrix[1][1] * tall * 0.5 / max(-mv.z, 0.1);
    vA *= min(1.0, size / 1.5); gl_PointSize = max(size, 1.5);
    gl_Position = projectionMatrix * mv;
  }`;
const MOTE_SEEN = /* glsl */ `
  precision highp float;
  in float vA; uniform vec3 shine; layout(location = 0) out vec4 pc;
  void main() { vec2 d = gl_PointCoord * 2.0 - 1.0; pc = vec4(shine, max(0.0, 1.0 - dot(d, d)) * vA); }`;

const LEAF_VERT = /* glsl */ `
  uniform sampler2D places, goings; uniform float lately; varying float vWho;
  mat3 about(vec3 a, float t) { float c = cos(t), s = sin(t), k = 1.0 - c; return mat3(c + a.x*a.x*k, a.y*a.x*k + a.z*s, a.z*a.x*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.z*a.y*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k); }
  void leafAt(out vec3 p, out mat3 turn) {
    vec4 s = texelFetch(places, ivec2(gl_InstanceID % ${WIDE}, ${JETS + SPRAY + MOTES} + gl_InstanceID / ${WIDE}), 0);
    vWho = s.w; p = s.xyz;
    float up = smoothstep(0.04, 0.25, s.y), a = s.w * 61.0;
    turn = about(vec3(0.0, 1.0, 0.0), a + up * lately * (1.0 + s.w * 2.0)) * about(normalize(vec3(sin(a), 0.2, cos(a))), up * (sin(lately * (2.0 + s.w * 3.0) + a) * 1.3 + 0.6));
  }`;

/** All that is loose in the air, worked out on the graphics card: fountain water, spray off the wheels, dust in the sunlight and leaves that blow about and are kicked up */
export class Particles {
  readonly group = new THREE.Group();
  private readonly pair: THREE.WebGLRenderTarget[];
  private readonly step: THREE.RawShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly water: THREE.Mesh;
  private readonly motes: THREE.Points;
  private readonly leaves: THREE.InstancedMesh;
  private readonly shared = { places: { value: null as THREE.Texture | null }, goings: { value: null as THREE.Texture | null }, lately: { value: 0 }, eye: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3() }, tall: { value: 900 } };
  private readonly shine = { value: new THREE.Color() };
  private readonly dustShine = { value: new THREE.Color() };

  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    const { shared } = this;
    this.pair = [0, 1].map(() => new THREE.WebGLRenderTarget(WIDE, HIGH, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }));
    this.step = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: STEP,
      uniforms: {
        places: { value: null }, goings: { value: null }, dt: { value: 0 }, time: { value: 0 }, eye: shared.eye, wind: { value: new THREE.Vector3(breeze.way.x, 0, breeze.way.z) }, fresh: { value: true },
        jets: { value: BASIN.jets.map((j) => new THREE.Vector4(j.x, j.high, j.z, 0)) }, board: { value: new THREE.Vector4() }, boardGoing: { value: new THREE.Vector3() }, basin: { value: new THREE.Vector4(BASIN.x, BASIN.z, BASIN.w, BASIN.d) }, waterAt: { value: BASIN.water },
      },
    });
    this.quad = new FullScreenQuad(this.step);
    const seen = (vertexShader: string, fragmentShader: string, shine: THREE.IUniform, blending: THREE.Blending) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: { ...shared, shine }, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide });
    const card = new THREE.InstancedBufferGeometry();
    card.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    card.setIndex([0, 1, 2, 2, 1, 3]);
    card.instanceCount = WIDE * (JETS + SPRAY);
    this.water = new THREE.Mesh(card, seen(DROP, DROP_SEEN, this.shine, THREE.NormalBlending));
    const dots = new THREE.BufferGeometry();
    dots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WIDE * MOTES * 3), 3));
    this.motes = new THREE.Points(dots, seen(MOTE, MOTE_SEEN, this.dustShine, THREE.AdditiveBlending));
    this.leaves = new THREE.InstancedMesh(leaf(), this.leafMaterial(), WIDE * LEAF);
    for (let i = 0; i < WIDE * LEAF; i++) this.leaves.setMatrixAt(i, new THREE.Matrix4());
    this.leaves.receiveShadow = true;
    for (const o of [this.water, this.motes, this.leaves]) { o.frustumCulled = false; this.group.add(o); }
    this.group.name = 'loose in the air';
    scene.add(this.group);
  }

  private leafMaterial(): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.7 });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shared);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${LEAF_VERT}`)
        .replace('#include <beginnormal_vertex>', 'vec3 leafP; mat3 leafTurn; leafAt(leafP, leafTurn);\nvec3 objectNormal = leafTurn * normal;')
        .replace('#include <begin_vertex>', 'vec3 transformed = leafTurn * position * (0.7 + vWho * 0.7) + leafP;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWho;')
        .replace('#include <map_fragment>', 'diffuseColor.rgb = vWho < 0.5 ? mix(vec3(0.36, 0.2, 0.06), vec3(0.5, 0.36, 0.1), vWho * 2.0) : mix(vec3(0.24, 0.24, 0.08), vec3(0.42, 0.16, 0.06), vWho * 2.0 - 1.0);');
    };
    return mat;
  }

  /** on: how much of it there is, 0 none, 1 water and leaves only, 2 everything. board: where the rider is and how it goes; wet: 0 to 1, how hard it ploughs through the water */
  update(dt: number, on: number, eye: THREE.Vector3, sunDir: THREE.Vector3, sun: THREE.Color, board: THREE.Vector3, going: { x: number; z: number }, wet: number): void {
    this.group.visible = on > 0;
    if (!on || dt <= 0) return;
    const u = this.step.uniforms, step = Math.min(dt, 0.04);
    this.shared.eye.value.copy(eye);
    this.shared.sunDir.value.copy(sunDir).normalize();
    this.shared.lately.value += step;
    this.shared.tall.value = this.renderer.domElement.height;
    u.dt.value = step;
    u.time.value = (u.time.value + step) % 1000;
    u.board.value.set(board.x, board.y + 0.06, board.z, wet);
    u.boardGoing.value.set(going.x, 0, going.z);
    const night = nightLevel.value;
    this.shine.value.setRGB(0.92, 0.97, 1).lerp(_tint.copy(sun).multiplyScalar(0.8), 0.4).multiplyScalar(1 - night * 0.62);
    this.dustShine.value.copy(sun).multiplyScalar(night > 0.9 ? 0.12 : 0.85);
    this.water.visible = wet > 0 || Math.hypot(eye.x - BASIN.x, eye.z - BASIN.z) < 130;
    this.motes.visible = on > 1;
    const before = this.renderer.getRenderTarget();
    u.places.value = this.pair[0].textures[0];
    u.goings.value = this.pair[0].textures[1];
    this.renderer.setRenderTarget(this.pair[1]);
    this.quad.render(this.renderer);
    this.renderer.setRenderTarget(before);
    this.pair.reverse();
    u.fresh.value = false;
    this.shared.places.value = this.pair[0].textures[0];
    this.shared.goings.value = this.pair[0].textures[1];
  }
}
const _tint = new THREE.Color();

/** A dry leaf, folded a little along its middle */
function leaf(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), l = 0.055, w = 0.022, f = 0.008;
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -l, w, f, -l * 0.2, 0, 0, l, -w, f, -l * 0.2], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  g.computeVertexNormals();
  return g;
}
