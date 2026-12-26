import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';

const WARM = 0xffb765;
/** Real lights at once: the lamps nearest the rider. The rest only glow */
const LIGHTS = 4;
const REACH = 21;
/** More than this and the wall behind the lamp burns out */
const LAMP_POWER = 34;
const POOL = 5.2;
/** The floodlights of the parks: whiter, higher and further. How much nearer than it is one counts, when the lights are handed out */
const FLOOD = { color: 0xffdcae, power: 78, reach: 42, pool: 15, counts: 9 };

/** Right beside a lamp a wall gets no more than it would from this many metres: without it the wall burns out white */
const NEAREST = 3.4;
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace('max( pow( lightDistance, decayExponent ), 0.01 )', `pow( max( lightDistance, ${NEAREST} ), decayExponent )`);

interface Head { at: THREE.Vector3; /** Where the lamp is seen, when its light was moved off it */ glow: THREE.Vector3; flood: boolean }

/** Street lamps after dark: a glowing head and a pool of light on every one, and real light from the nearest */
export class Lamps {
  readonly group = new THREE.Group();
  readonly lights: THREE.PointLight[] = [];
  private level = 0;

  private readonly heads: Head[];
  private readonly warm = new THREE.Color(WARM);
  private readonly white = new THREE.Color(FLOOD.color);

  /** Positions of the lamp heads, in the world, and of the floodlights with the ground they light */
  constructor(heads: THREE.Vector3[], floods: { head: THREE.Vector3; glow: THREE.Vector3; ground: THREE.Vector3 }[] = []) {
    this.heads = [...heads.map((at) => ({ at, glow: at, flood: false })), ...floods.map(({ head, glow }) => ({ at: head, glow, flood: true }))];
    this.group.name = 'lamps';
    const halo = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(heads),
      new THREE.PointsMaterial({ color: WARM, size: 4, map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    const poolsOf = (at: THREE.Vector3[], size: number, color: number, opacity: number) => {
      const pools = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(size * 2, size * 2).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color, map: glow(), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        at.length,
      );
      const m = new THREE.Matrix4();
      at.forEach((p, i) => pools.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
      pools.frustumCulled = false;
      return pools;
    };
    halo.frustumCulled = false;
    this.group.add(halo, poolsOf(heads.map((h) => new THREE.Vector3(h.x, h.y - 4.2 + 0.06, h.z)), POOL, WARM, 0.38));
    if (floods.length) this.group.add(poolsOf(floods.map(({ ground }) => ground.clone().setY(0.07)), FLOOD.pool, FLOOD.color, 0.2));
    for (let i = 0; i < LIGHTS; i++) {
      const light = new THREE.PointLight(WARM, 0, REACH, 1.4);
      this.lights.push(light);
      this.group.add(light);
    }
    this.group.visible = false;
  }

  /** 0 off to 1 full */
  set(level: number): void {
    this.level = level;
    this.group.visible = level > 0;
  }

  update(at: THREE.Vector3): void {
    if (this.level <= 0) return;
    const near = this.heads.map((h) => ({ h, d: Math.hypot(h.at.x - at.x, h.at.z - at.z) - (h.flood ? FLOOD.counts : 0) })).sort((a, b) => a.d - b.d);
    this.lights.forEach((light, i) => {
      const n = near[i];
      if (!n) return;
      light.position.copy(n.h.at);
      light.userData.glow = n.h.glow;
      light.color.copy(n.h.flood ? this.white : this.warm);
      light.distance = n.h.flood ? FLOOD.reach : REACH;
      // The last one fades out before the next lamp takes its place, so nothing pops
      const limit = near[LIGHTS]?.d ?? Infinity;
      light.intensity = (n.h.flood ? FLOOD.power : LAMP_POWER) * this.level * THREE.MathUtils.clamp((limit - n.d) / 6, 0, 1);
    });
  }
}

/** A few hundred windows and street lights on the hills around the city */
export function createHillLights(spots: THREE.Vector3[]): THREE.Points {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { nightLevel, dot: { value: glow() } },
    vertexShader: /* glsl */ `
      varying float vOn; void main() { vOn = 0.4 + 0.6 * fract(sin(position.x * 12.9 + position.z * 78.2) * 43758.5);
        vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = 3.0 + 4.0 * vOn; gl_Position = projectionMatrix * p; }`,
    fragmentShader: 'uniform float nightLevel; uniform sampler2D dot; varying float vOn; void main() { gl_FragColor = vec4(vec3(1.0, 0.68, 0.34) * vOn * 1.6, texture2D(dot, gl_PointCoord).r * nightLevel); }',
  });
  const points = new THREE.Points(new THREE.BufferGeometry().setFromPoints(spots), mat);
  points.frustumCulled = false;
  return points;
}

let glowMap: THREE.DataTexture | null = null;
/** A soft round spot of light, shared */
export function glow(): THREE.DataTexture {
  if (glowMap) return glowMap;
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.min(1, Math.hypot(x - 31.5, y - 31.5) / 31.5), v = Math.round(255 * (1 - r) ** 2.2);
    data.set([v, v, v, v], (y * n + x) * 4);
  }
  glowMap = new THREE.DataTexture(data, n, n);
  glowMap.magFilter = glowMap.minFilter = THREE.LinearFilter;
  glowMap.needsUpdate = true;
  return glowMap;
}
