import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';

const WARM = 0xffb765;
/** Real lights at once: the lamps nearest the rider. The rest only glow */
const LIGHTS = 4;
const REACH = 21;
/** More than this and the wall behind the lamp burns out */
const LAMP_POWER = 42;
const POOL = 5.2;

/** Street lamps after dark: a glowing head and a pool of light on every one, and real light from the nearest */
export class Lamps {
  readonly group = new THREE.Group();
  private readonly lights: THREE.PointLight[] = [];
  private level = 0;

  /** Positions of the lamp heads, in the world */
  constructor(private readonly heads: THREE.Vector3[]) {
    this.group.name = 'lamps';
    const halo = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(heads),
      new THREE.PointsMaterial({ color: WARM, size: 4, map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    const pools = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(POOL * 2, POOL * 2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: WARM, map: glow(), transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      heads.length,
    );
    const m = new THREE.Matrix4();
    heads.forEach((h, i) => pools.setMatrixAt(i, m.makeTranslation(h.x, h.y - 4.2 + 0.06, h.z)));
    halo.frustumCulled = pools.frustumCulled = false;
    this.group.add(halo, pools);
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
    const near = this.heads.map((h) => ({ h, d: Math.hypot(h.x - at.x, h.z - at.z) })).sort((a, b) => a.d - b.d);
    this.lights.forEach((light, i) => {
      const n = near[i];
      if (!n) return;
      light.position.copy(n.h);
      // The last one fades out before the next lamp takes its place, so nothing pops
      const limit = near[LIGHTS]?.d ?? Infinity;
      light.intensity = LAMP_POWER * this.level * THREE.MathUtils.clamp((limit - n.d) / 6, 0, 1);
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
