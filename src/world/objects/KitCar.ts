import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { CATALOG } from '../assets/catalog.gen';
import { patch } from '@/shaders/patch';
import type { Vehicle } from '../traffic/Traffic';
import { vehicleBodies } from './Paintwork';
import { paintedSign } from './PaintedSign';

export type KitCarId = 'Car_01' | 'Car_02' | 'Car_03' | 'Car_04' | 'Car_05';
/** Hands out a copy of a kit model, or null where there are none, as in tests */
export type Models = (id: string) => THREE.Object3D | null;

/** Back and front axle, wheel radius, a headlight and back lamp of each kit car, and the height where its windows begin */
const SHAPES: Record<KitCarId, { axles: [number, number]; wheel: number; head: [number, number, number]; tail: [number, number, number]; belt: number }> = {
  Car_01: { axles: [-1.2, 1.41], wheel: 0.33, head: [0.6, 0.62, 1.85], tail: [0.6, 0.6, -1.85], belt: 1.02 },
  Car_02: { axles: [-1.54, 1.92], wheel: 0.38, head: [0.78, 0.8, 2.6], tail: [0.88, 0.95, -2.6], belt: 1.4 },
  Car_03: { axles: [-1.34, 1.77], wheel: 0.34, head: [0.66, 0.62, 2.45], tail: [0.72, 0.75, -2.5], belt: 0.98 },
  Car_04: { axles: [-1.27, 1.62], wheel: 0.34, head: [0.72, 0.62, 2.55], tail: [0.75, 0.7, -2.55], belt: 1.1 },
  Car_05: { axles: [-1.45, 1.63], wheel: 0.42, head: [0.82, 0.9, 2.4], tail: [0.85, 1.05, -2.45], belt: 1.2 },
};
const TAXI = 0xffc400;
/** The mirrors stick out further than the bodywork */
const MIRRORS = 0.3;

export interface KitCarConfig { id: KitCarId; position: THREE.Vector3; /** Over its own paint */ tint?: number; taxi?: boolean }

/** One of the kit's cars, driven: its wheels turn and its body rides on them */
export class KitCar implements Vehicle {
  readonly mesh = new THREE.Group();
  readonly bodies: CANNON.Body[];
  readonly axles: [number, number];
  readonly engine = 1.25;
  readonly lamps: Vehicle['lamps'];
  readonly sprung = new THREE.Group();
  readonly wheels: THREE.Object3D[] = [];
  readonly wheelRadius: number;

  constructor({ id, position, tint, taxi = false }: KitCarConfig, world: CANNON.World, models: Models) {
    const { axles, wheel, head, tail, belt } = SHAPES[id], [w, h, d] = CATALOG[`cars/${id}`].size;
    this.axles = axles;
    this.wheelRadius = wheel;
    this.lamps = { head, tail };
    this.mesh.name = taxi ? 'taxi' : 'car';
    this.mesh.position.copy(position);
    this.mesh.add(this.sprung);
    this.bodies = vehicleBodies([[-d / 2, d / 2, h]], Math.min(w, w > 2 ? w - MIRRORS : w), position, 0, world);
    const model = models(`cars/${id}`);
    if (!model) return;
    model.updateMatrixWorld(true);
    const parts: THREE.Mesh[] = [];
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
    for (const part of parts) {
      const wheelPart = /^tire/i.test(part.name) || /^tire/i.test(part.parent?.name ?? '');
      (wheelPart ? this.mesh : this.sprung).attach(part);
      if (wheelPart) this.wheels.push(part);
      else if (taxi || tint !== undefined) part.material = painted(part, taxi ? TAXI : tint!, belt, h);
    }
    // The kit's taxi stands wider on one side: every wheel as far in as the other one on its axle
    for (const a of this.wheels) for (const b of this.wheels) if (Math.abs(a.position.z - b.position.z) < 0.3) a.position.x = Math.sign(a.position.x) * Math.min(Math.abs(a.position.x), Math.abs(b.position.x));
    if (taxi) this.sprung.add(roofSign(h));
  }
}

/** Its material in another colour, keeping what was added to the shader. What the kit painted dark stays so, tyres and side windows, and the windscreens, which lean back above the belt, are glass */
function painted(part: THREE.Mesh, color: number, belt: number, top: number): THREE.MeshStandardMaterial {
  const of = part.material as THREE.MeshStandardMaterial, mat = of.clone();
  part.updateMatrix();
  const toCar = part.matrix.clone();
  mat.onBeforeCompile = of.onBeforeCompile;
  mat.customProgramCacheKey = of.customProgramCacheKey;
  mat.color.set(color);
  return patch(mat, 'car-glass', (shader) => {
    Object.assign(shader.uniforms, { toCar: { value: toCar }, glassFrom: { value: new THREE.Vector2(belt, top) } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 toCar; varying float vHigh; varying vec3 vCarN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = (toCar * vec4(transformed, 1.0)).y; vCarN = mat3(toCar) * normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 glassFrom; varying float vHigh; varying vec3 vCarN;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 bare = diffuseColor.rgb / max(diffuse, vec3(0.02)), carN = normalize(vCarN);
      float ends = smoothstep(0.3, 0.4, abs(carN.z)) * (1.0 - smoothstep(0.93, 0.96, abs(carN.y))) * smoothstep(glassFrom.x - 0.02, glassFrom.x + 0.02, vHigh) * step(vHigh, glassFrom.y - 0.05);
      float light = dot(bare, vec3(0.3, 0.6, 0.1)), high = smoothstep(glassFrom.x - 0.02, glassFrom.x + 0.02, vHigh);
      float dark = 1.0 - smoothstep(mix(0.1, 0.24, high), mix(0.22, 0.36, high), light);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, mix(bare, vec3(light * 0.45), high), dark), light * vec3(0.2, 0.23, 0.26), ends);`);
  });
}

function roofSign(top: number): THREE.Group {
  const sign = new THREE.Group();
  sign.position.set(0, top + 0.05, -0.25);
  for (const side of [0, Math.PI]) {
    const face = paintedSign('تكسي', 0.62, 0.2, { back: '#f7f3e2', ink: '#141414', lit: true, size: 0.95 });
    face.position.z = side ? -0.05 : 0.05;
    face.rotation.y = side;
    sign.add(face);
  }
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.22, 0.09), new THREE.MeshStandardMaterial({ color: 0xe9e4d2, roughness: 0.5 }));
  sign.add(box);
  return sign;
}
