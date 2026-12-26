import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '@/shaders/patch';

/** A wheel on its axle. The hub stands in the vehicle's own space: it turns about X to roll and about Y to steer, whatever way the model on it was made */
export interface Wheel { hub: THREE.Group; radius: number; /** Half as wide as its tyre */ half: number; /** At the front */ steers: boolean }

const TYRE = 0x2b2a29, STEEL = 0x9a9b9a, DISH = 0x5e5f5f;
const SIDES = 32, HOLES = 8;
/** Looks at the wheel's face this many times over the turn it is blurred by */
const LOOKS = 14;

export interface SteelWheel { radius: number; width: number; /** Of the steel inside the tyre */ rim: number; hub: number; /** How far the middle stands out, or with less than nothing sits back in */ dish: number; paint?: number }

/** Rings as [radius, how far out], turned on the axle, which is X */
const lathe = (rings: [number, number][]): THREE.BufferGeometry => new THREE.LatheGeometry(rings.map(([r, x]) => new THREE.Vector2(r, x)), SIDES).rotateZ(-Math.PI / 2);

/** For the face of a wheel, in the wheel's own space: vWheel is the place on it, vArc how far it turned while the picture was taken */
const SPIN_VERTEX = `#include <common>
attribute float arc; varying float vArc; varying vec3 vWheel;`;
const SPIN_FRAGMENT = `#include <common>
varying float vArc; varying vec3 vWheel;
vec2 turned(float a) { float s = sin(a), c = cos(a); return vec2(vWheel.y * c - vWheel.z * s, vWheel.y * s + vWheel.z * c); }`;

function spins(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', SPIN_VERTEX).replace('#include <begin_vertex>', '#include <begin_vertex>\nvArc = arc; vWheel = position;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', SPIN_FRAGMENT);
}

const STEELS = new Map<string, THREE.Mesh>();

/** A pressed steel wheel, its outside to +X: a rounded tyre, a dish with a ring of holes, and a hub with its nuts. The holes are what shows it turning */
function steelWheel(make: SteelWheel): THREE.Mesh {
  const key = JSON.stringify(make), known = STEELS.get(key);
  if (known) return known.clone();
  const { radius, width, rim, hub, dish, paint = STEEL } = make, parts: THREE.BufferGeometry[] = [], w = width / 2, face = w + dish, inner = Math.min(w, face) - 0.03;
  const add = (rings: [number, number][], color: number) => {
    const geo = lathe(rings), c = new THREE.Color(color), n = geo.attributes.position.count;
    geo.deleteAttribute('uv');
    geo.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]), 3));
    parts.push(geo);
  };
  const s = Math.min(0.05, width * 0.22);
  add([[rim, -w + 0.012], [radius - s, -w], [radius - s * 0.3, -w + s * 0.3], [radius, -w + s], [radius, w - s], [radius - s * 0.3, w - s * 0.3], [radius - s, w], [rim, w - 0.012]], TYRE);
  add([[rim + 0.004, w - 0.012], [rim, w + 0.004], [rim - 0.014, w + 0.004]], paint);
  add([[rim - 0.014, w + 0.004], [rim - 0.03, w - 0.012], [rim * 0.86, inner]], paint);
  add([[rim * 0.86, inner], [hub * 1.5, face]], paint);
  add([[hub * 1.5, face], [hub, face]], paint);
  add([[hub, face], [hub * 0.92, face + 0.022]], paint);
  add([[hub * 0.92, face + 0.022], [hub * 0.55, face + 0.032], [0.001, face + 0.032]], paint);
  add([[0.001, -w + 0.03], [rim, -w + 0.03]], DISH);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  // The ring of holes, the ring of nuts between them, and where the rubber starts
  const rings = { value: new THREE.Vector4((rim * 0.86 + hub * 1.5) / 2, rim * 0.115, hub * 1.24, rim * 0.05) };
  patch(mat, 'steel-wheel', (shader) => {
    spins(shader);
    Object.assign(shader.uniforms, { rings, faceFrom: { value: inner - 0.02 } });
    shader.fragmentShader = shader.fragmentShader.replace('varying vec3 vWheel;', 'varying vec3 vWheel; uniform vec4 rings; uniform float faceFrom;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float out_ = length(vWheel.yz);
      if (vWheel.x > faceFrom && out_ < rings.x + rings.y * 2.0) {
        float soft = max(fwidth(out_), 0.002), hole = 0.0, nut = 0.0;
        for (int i = 0; i < ${LOOKS}; i++) {
          vec2 p = turned(vArc * ((float(i) + 0.5) / ${LOOKS}.0 - 0.5));
          float pitch = 6.2831853 / ${HOLES}.0, a = atan(p.y, p.x), h = (fract(a / pitch) - 0.5) * pitch, n = (fract(a / pitch + 0.5) - 0.5) * pitch;
          hole += 1.0 - smoothstep(rings.y - soft, rings.y + soft, length(out_ * vec2(cos(h), sin(h)) - vec2(rings.x, 0.0)));
          nut += 1.0 - smoothstep(rings.w - soft, rings.w + soft, length(out_ * vec2(cos(n), sin(n)) - vec2(rings.z, 0.0)));
        }
        diffuseColor.rgb *= mix(1.0, 0.1, hole / ${LOOKS}.0) * mix(1.0, 0.45, nut / ${LOOKS}.0);
      }`);
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, mat);
  mesh.name = 'wheel';
  mesh.castShadow = mesh.receiveShadow = true;
  STEELS.set(key, mesh);
  return mesh.clone();
}

/** Where a kit tyre's picture lies: the middle of its hubcap, and which way across the picture up and forward on the wheel go */
interface Picture { middle: THREE.Vector2; up: THREE.Vector2; forward: THREE.Vector2; rim: number }

/** A kit tyre is a slab with twelve corners. This is the same tyre made round, its own picture on it, its outside to +X. tyre: standing at the origin with its axle along X */
export function roundTyre(tyre: THREE.Mesh, radius: number): THREE.Mesh {
  const { position, uv } = tyre.geometry.attributes, p = new THREE.Vector3();
  tyre.updateMatrixWorld(true);
  const all = Array.from({ length: position.count }, (_, i) => { p.fromBufferAttribute(position, i).applyMatrix4(tyre.matrixWorld); return { x: p.x, y: p.y, z: p.z, u: uv?.getX(i) ?? 0, v: uv?.getY(i) ?? 0 }; });
  const far = Math.max(...all.map((a) => a.x)), corners = new Map(all.filter((a) => a.x > far - 0.005 && Math.hypot(a.y, a.z) > radius * 0.3).map((a) => [Math.round(a.y * 99) * 1000 + Math.round(a.z * 99), a])), face = [...corners.values()];
  // How the picture runs across the face, from the corners of it. They stand evenly round the middle, each counted once
  const mean = (of: (a: (typeof all)[number]) => number) => face.reduce((sum, a) => sum + of(a), 0) / face.length;
  const u = mean((a) => a.u), v = mean((a) => a.v), yy = mean((a) => a.y * a.y), zz = mean((a) => a.z * a.z);
  const at: Picture = {
    middle: new THREE.Vector2(u, v), rim: Math.max(...face.map((a) => Math.hypot(a.y, a.z))),
    up: new THREE.Vector2(mean((a) => (a.u - u) * a.y), mean((a) => (a.v - v) * a.y)).divideScalar(yy || 1),
    forward: new THREE.Vector2(mean((a) => (a.u - u) * a.z), mean((a) => (a.v - v) * a.z)).divideScalar(zz || 1),
  };
  const rim = Math.min(at.rim, radius * 0.86), s = Math.min(0.045, far * 0.4);
  const parts = [
    lathe([[rim, -far], [radius - s, -far + s * 0.2], [radius - s * 0.3, -far + s * 0.5], [radius, -far + s * 1.2], [radius, far - s * 1.2], [radius - s * 0.3, far - s * 0.5], [radius - s, far - s * 0.2], [rim, far]]),
    lathe([[rim, far], [rim * 0.9, far - 0.012], [rim * 0.5, far - 0.004], [0.001, far]]),
    lathe([[0.001, -far], [rim, -far]]),
  ];
  const geo = mergeGeometries(parts)!, pos = geo.attributes.position, back = pos.count - parts[2].attributes.position.count;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), z = pos.getZ(i), out = Math.hypot(y, z) || 1;
    // The tread and the inside have no picture of their own: they take the colour of the rubber just outside the rim
    const k = i >= back || out > rim * 1.12 ? (rim * 1.12) / out : 1;
    geo.attributes.uv.setXY(i, at.middle.x + (at.up.x * y + at.forward.x * z) * k, at.middle.y + (at.up.y * y + at.forward.y * z) * k);
  }
  const mesh = new THREE.Mesh(geo, tyre.material);
  mesh.name = tyre.name;
  mesh.castShadow = tyre.castShadow;
  mesh.receiveShadow = tyre.receiveShadow;
  mesh.userData.picture = at;
  return mesh;
}

/** A kit tyre's material, its hubcap blurred by its turning */
function spinning(of: THREE.MeshStandardMaterial, { middle, up, forward, rim }: Picture): THREE.MeshStandardMaterial {
  const mat = of.clone();
  mat.onBeforeCompile = of.onBeforeCompile;
  mat.customProgramCacheKey = of.customProgramCacheKey;
  return patch(mat, 'kit-wheel', (shader) => {
    spins(shader);
    Object.assign(shader.uniforms, { picture: { value: new THREE.Vector4(up.x, up.y, forward.x, forward.y) }, middle: { value: middle }, rimAt: { value: rim * 1.02 } });
    shader.fragmentShader = shader.fragmentShader.replace('varying vec3 vWheel;', 'varying vec3 vWheel; uniform vec4 picture; uniform vec2 middle; uniform float rimAt;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
      if (vArc > 0.01 && vWheel.x > 0.0 && length(vWheel.yz) < rimAt) {
        vec3 sum = vec3(0.0); vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
        for (int i = 0; i < ${LOOKS}; i++) {
          vec2 p = turned(vArc * ((float(i) + 0.5) / ${LOOKS}.0 - 0.5));
          sum += textureGrad(map, middle + picture.xy * p.x + picture.zw * p.y, dx, dy).rgb;
        }
        diffuseColor.rgb = diffuse * sum / ${LOOKS}.0;
      }
      #endif`);
  });
}

/** Hangs a model on a hub at a place in the vehicle's own space */
export function hang(vehicle: THREE.Object3D, model: THREE.Object3D, x: number, z: number, radius: number, half: number, steers: boolean): Wheel {
  const hub = new THREE.Group();
  hub.name = 'hub';
  // Steered first, rolled inside that
  hub.rotation.order = 'YXZ';
  hub.position.set(x, radius, z);
  hub.add(model);
  vehicle.add(hub);
  return { hub, radius, half, steers };
}

/** Four steel wheels, half the track out from the middle. The back ones sit deep in their dish where they are doubled up, as on a bus */
export function steelWheels(vehicle: THREE.Object3D, axles: readonly [back: number, front: number], track: readonly [back: number, front: number], make: SteelWheel, back: Partial<SteelWheel> = {}): Wheel[] {
  return axles.flatMap((z, i) => [-1, 1].map((side) => {
    const model = steelWheel(i ? make : { ...make, ...back });
    if (side < 0) model.rotation.y = Math.PI;
    return hang(vehicle, model, side * track[i], z, make.radius, make.width / 2, i === 1);
  }));
}

/** Eased, so that an uneven frame does not make it flicker */
const EASE = 0.35;
/** Past this it is one blur */
const MOST = 2.6;
const LEAST_TURN = 1e-4;

interface Kind { mesh: THREE.InstancedMesh; arcs: THREE.InstancedBufferAttribute; of: { hub: THREE.Object3D; model: THREE.Matrix4; was: number }[] }

/**
 * Every wheel in the traffic, one draw for each kind of wheel. A wheel's face is blurred over twice what it turned since the last picture:
 * drawn sharp, its holes would seem to stand still or run backwards from about 20 km/h, as in old films
 */
export class WheelFleet {
  readonly meshes: THREE.InstancedMesh[];
  private readonly kinds: Kind[];

  /** Takes the models off their hubs. The hubs stay, and say where the wheels go */
  constructor(wheels: readonly Wheel[]) {
    const kinds = new Map<string, { model: THREE.Mesh; of: Kind['of'] }>();
    for (const { hub } of wheels) {
      const model = hub.children[0] as THREE.Mesh;
      model.updateMatrix();
      const key = `${model.geometry.uuid}|${(model.material as THREE.Material).uuid}`, kind = kinds.get(key) ?? { model, of: [] };
      kinds.set(key, kind);
      kind.of.push({ hub, model: model.matrix.clone(), was: hub.rotation.x });
      hub.remove(model);
    }
    this.kinds = [...kinds.values()].map(({ model, of }) => {
      const geometry = model.geometry.clone(), arcs = new THREE.InstancedBufferAttribute(new Float32Array(of.length), 1).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('arc', arcs);
      const { picture } = model.userData as { picture?: Picture }, mat = model.material as THREE.MeshStandardMaterial;
      const mesh = new THREE.InstancedMesh(geometry, picture ? spinning(mat, picture) : mat, of.length);
      mesh.name = 'wheels';
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      // They are all over town
      mesh.frustumCulled = false;
      return { mesh, arcs, of };
    });
    this.meshes = this.kinds.map((k) => k.mesh);
    this.update();
  }

  /** Once a picture, after the traffic has moved */
  update(): void {
    const m = new THREE.Matrix4();
    for (const { mesh, arcs, of } of this.kinds) {
      of.forEach((w, i) => {
        w.hub.updateWorldMatrix(true, false);
        mesh.setMatrixAt(i, m.multiplyMatrices(w.hub.matrixWorld, w.model));
        const angle = w.hub.rotation.x, went = Math.abs(Math.atan2(Math.sin(angle - w.was), Math.cos(angle - w.was)));
        w.was = angle;
        const arc = arcs.getX(i), next = arc + (Math.min(MOST, went * 2) - arc) * EASE;
        arcs.setX(i, next < LEAST_TURN ? 0 : next);
      });
      mesh.instanceMatrix.needsUpdate = arcs.needsUpdate = true;
    }
  }
}
