import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { CATALOG } from '../assets/catalog.gen';
import { patch } from '@/shaders/patch';
import { rounded } from '../geometry/rounded';
import type { Vehicle } from '../traffic/Traffic';
import { vehicleBodies } from './Paintwork';
import { cabinUniforms, CABIN_GLSL, CABIN_SEEN, shine, type Seat } from './cabin';
import { hang, roundTyre, type Wheel } from './wheels';
import { shadesOf } from './groundShade';
import { hangPlates } from './plates';
import { paintedSign } from './PaintedSign';

export type KitCarId = 'Car_01' | 'Car_02' | 'Car_03' | 'Car_04' | 'Car_05';
/** Hands out a copy of a kit model, or null where there are none, as in tests */
export type Models = (id: string) => THREE.Object3D | null;

/** On the front or the back of a car, both sides alike: from x to x out from the middle, from y to y, and how round its corners are */
type Patch = [x0: number, x1: number, y0: number, y1: number, round?: number];
/** Four corners on the side of a car, as [z, y] */
type Pane = [[number, number], [number, number], [number, number], [number, number]];
interface Shape {
  /** Back and front */
  axles: [number, number];
  /** A headlight and a back lamp */
  head: [number, number, number];
  tail: [number, number, number];
  /** Where the windscreens begin */
  belt: number;
  /** Heights of the number plates, front and back */
  plates: [number, number];
  /** Lamps, grilles and chrome, which a respray leaves alone. Three at most each end */
  bare: { front: Patch[]; back: Patch[] };
  /** Lamps that go on round the corner on to the side: from z to z, from y to y */
  wrap?: { front?: Patch; back?: Patch };
  /** The side windows. Three at most */
  panes: Pane[];
  /** The driver's head: its height, its place along the car, and the same for the back seat */
  seat: [y: number, z: number, behind: number];
  /** Its picture has saw-toothed edges, better left soft */
  jagged?: boolean;
  /** No window behind the seats */
  blind?: boolean;
  /** Its own paint is pale, so anything as dark as this is trim: from, to */
  trim?: [number, number];
  /** Its own paint is dark: any other colour is laid on this much brighter */
  lift?: number;
}
const SHAPES: Record<KitCarId, Shape> = {
  Car_01: {
    jagged: true, seat: [1.26, 0.02, -0.7], axles: [-1.2, 1.41], head: [0.6, 0.62, 1.85], tail: [0.6, 0.6, -1.85], belt: 1.02, plates: [0.48, 0.69],
    bare: { front: [[0.41, 0.66, 0.58, 0.84], [0, 0.75, 0.4, 0.56]], back: [[0.5, 0.67, 0.54, 0.76], [0, 0.75, 0.36, 0.55]] },
    panes: [[[0.63, 1.09], [0.43, 1.48], [-0.22, 1.48], [-0.22, 1.09]], [[-0.3, 1.08], [-0.3, 1.48], [-0.62, 1.47], [-1.04, 1.12]]],
  },
  Car_02: { seat: [1.7, 1.12, 0.2], axles: [-1.54, 1.92], head: [0.78, 0.8, 2.6], tail: [0.88, 0.95, -2.6], belt: 1.4, plates: [0.49, 0.485], bare: { front: [[0, 1.2, 0.4, 1.1]], back: [[0, 1.2, 0.4, 0.56], [0.8, 1.2, 0.9, 1.2]] }, panes: [[[1.42, 1.51], [1.25, 1.9], [0.84, 1.9], [0.84, 1.51]], [[1.69, 1.55], [1.45, 1.85], [1.43, 1.53], [1.67, 1.52]]], blind: true },
  Car_03: {
    seat: [1.27, 0.04, -0.86], axles: [-1.34, 1.77], head: [0.66, 0.62, 2.45], tail: [0.72, 0.75, -2.5], belt: 1.1, plates: [0.52, 0.82],
    bare: { front: [[0, 0.54, 0.665, 0.885, 0.09], [0.58, 1, 0.69, 0.85, 0.03], [0.61, 0.81, 0.375, 0.445, 0.02]], back: [[0.63, 1, 0.7, 0.97]] },
    wrap: { front: [2.17, 2.7, 0.69, 0.85], back: [-2.7, -2.37, 0.7, 0.975] },
    panes: [[[0.86, 1.06], [0.42, 1.47], [-0.15, 1.47], [-0.11, 1.06]], [[-0.26, 1.08], [-0.28, 1.48], [-0.95, 1.48], [-1.07, 1.09]], [[-1.06, 1.43], [-1.14, 1.42], [-1.94, 1.11], [-1.3, 1.11]]], trim: [0.03, 0.07], lift: 2.6,
  },
  Car_04: {
    seat: [1.25, -0.04, -0.82], axles: [-1.27, 1.62], head: [0.72, 0.62, 2.55], tail: [0.75, 0.7, -2.55], belt: 1.04, plates: [0.46, 0.84],
    bare: { front: [[0, 1.05, 0.6, 0.87], [0.7, 1, 0.35, 0.46], [0, 0.22, 0.34, 0.48]], back: [[0, 1.05, 0.65, 0.91], [0.7, 1, 0.42, 0.53], [0, 0.2, 0.4, 0.62]] },
    wrap: { front: [2.09, 2.27, 0.62, 0.74], back: [-2.7, -2.33, 0.66, 0.9] },
    panes: [[[0.66, 1.03], [0.3, 1.45], [-0.3, 1.45], [-0.35, 1.03]], [[-0.42, 1.03], [-0.38, 1.45], [-0.62, 1.45], [-0.87, 1.03]]], trim: [0.16, 0.42],
  },
  Car_05: {
    seat: [1.52, 0.02, -0.88], axles: [-1.45, 1.63], head: [0.82, 0.9, 2.4], tail: [0.85, 1.05, -2.45], belt: 1.2, plates: [0.44, 0.96],
    bare: { front: [[0, 0.68, 0.95, 1.07], [0, 0.65, 0.68, 0.88], [0.68, 1.12, 0.75, 1.05]], back: [[0.88, 1.2, 0.8, 1.32], [0, 0.17, 0.86, 1.05]] },
    wrap: { front: [2.15, 2.6, 0.77, 1.06], back: [-2.6, -2.3, 0.81, 1.3] },
    panes: [[[0.78, 1.25], [0.28, 1.76], [-0.13, 1.8], [-0.13, 1.25]], [[-0.28, 1.26], [-0.27, 1.81], [-0.93, 1.81], [-1.12, 1.27]], [[-1.42, 1.3], [-1.15, 1.79], [-2.05, 1.79], [-2.3, 1.3]]],
  },
};
const TAXI = 0xffc400;
/** The mirrors stick out further than the bodywork */
const MIRRORS = 0.3;
const bodyWidth = (w: number): number => (w > 2 ? w - MIRRORS : w);

export interface KitCarConfig { id: KitCarId; position: THREE.Vector3; /** Over its own paint */ tint?: number; taxi?: boolean; /** Which number is on its plates */ plate?: number }

/** One of the kit's cars, driven: its wheels turn and its body rides on them */
export class KitCar implements Vehicle {
  readonly mesh = new THREE.Group();
  readonly bodies: CANNON.Body[];
  readonly axles: [number, number];
  readonly engine = 1.25;
  readonly lamps: Vehicle['lamps'];
  readonly sprung = new THREE.Group();
  readonly wheels: Wheel[] = [];

  constructor({ id, position, tint, taxi = false, plate = 0 }: KitCarConfig, world: CANNON.World, models: Models) {
    const { axles, head, tail } = SHAPES[id], [w, h, d] = CATALOG[`cars/${id}`].size;
    this.axles = axles;
    this.lamps = { head, tail };
    this.mesh.name = taxi ? 'taxi' : 'car';
    this.mesh.position.copy(position);
    this.mesh.add(this.sprung);
    this.bodies = vehicleBodies([[-d / 2, d / 2, h]], bodyWidth(w), position, 0, world);
    const model = models(`cars/${id}`);
    if (!model) return;
    const { car, wheels } = fitOut(model, id, taxi ? TAXI : tint, plate, plate);
    this.mesh.add(car);
    this.mesh.updateMatrixWorld(true);
    for (const { tyre, x, z, radius, half } of wheels) {
      tyre.position.set(0, 0, 0);
      this.wheels.push(hang(this.mesh, tyre, x, z, radius, half, z > 0));
    }
    this.sprung.attach(car);
    if (taxi) this.sprung.add(roofSign(h));
  }
}

interface FittedWheel { tyre: THREE.Object3D; x: number; z: number; radius: number; half: number }

/** The pack's bodies are a thousand triangles or so, corners and all. Each is made this many times finer along every edge, and curved */
const FINER = 3;
const SMOOTH = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** By the kit's own tyre */
const ROUND = new WeakMap<THREE.BufferGeometry, THREE.Mesh>();

/**
 * A kit car made ready for the road, in a group standing at the origin and facing +Z: its paint, its number plates, and its wheels put right.
 * The pack's tyres have twelve corners, stand unevenly under some cars, one axle a little askew or one side further in than the other, and some have only an outside
 */
export function fitOut(model: THREE.Object3D, id: KitCarId, paint: number | undefined, plate: number, driver?: number): { car: THREE.Group; wheels: FittedWheel[] } {
  const car = new THREE.Group(), shape = SHAPES[id], [, high, long] = CATALOG[`cars/${id}`].size, tyres: THREE.Mesh[] = [], body: THREE.Mesh[] = [];
  car.add(model);
  car.updateMatrixWorld(true);
  model.traverse((o) => { if ((o as THREE.Mesh).isMesh) (/^tire/i.test(o.name) || /^tire/i.test(o.parent?.name ?? '') ? tyres : body).push(o as THREE.Mesh); });
  for (const part of body) {
    if (!SMOOTH.has(part.geometry)) SMOOTH.set(part.geometry, rounded(part.geometry, FINER));
    part.geometry = SMOOTH.get(part.geometry)!;
  }
  for (const part of body) part.material = painted(part, id, paint, shape, high, long, driver);
  const found = tyres.map((tyre) => { const box = new THREE.Box3().setFromObject(tyre, true); return { tyre, at: box.getCenter(new THREE.Vector3()), radius: (box.max.y - box.min.y) / 2, half: (box.max.x - box.min.x) / 2 }; });
  // Outside to its left, whichever side of the car it is for
  const like = found[0];
  if (like) {
    car.attach(like.tyre);
    like.tyre.position.sub(like.at);
    if (!ROUND.has(like.tyre.geometry)) ROUND.set(like.tyre.geometry, roundTyre(like.tyre, like.radius));
  }
  const wheels = found.map(({ tyre: old, at }) => {
    const pair = found.filter((o) => at.z > 0 === o.at.z > 0), side = Math.sign(at.x), { radius, half } = like;
    const x = side * Math.max(...pair.map((o) => Math.abs(o.at.x))), z = pair.reduce((sum, o) => sum + o.at.z, 0) / pair.length;
    const tyre = ROUND.get(like.tyre.geometry)!.clone();
    old.removeFromParent();
    if (side < 0) tyre.rotation.y = Math.PI;
    tyre.position.set(x, radius, z);
    car.add(tyre);
    return { tyre, x, z, radius, half };
  });
  hangPlates(car, ...shape.plates, plate);
  return { car, wheels };
}

/** What people drive in Amman: mostly white, silver and dark, now and then a colour. Undefined is the kit's own paint */
const PARKED: Record<KitCarId, (number | undefined)[]> = {
  Car_01: [undefined, 0xb9975f, 0xd9d3c0, 0x9aa58c],
  Car_02: [undefined],
  Car_03: [undefined, 0x4d5f74, 0x8d3a35, 0xb9b4a4],
  Car_04: [undefined, 0x6d7f8c, 0xb7ab90, 0x4b5a4a],
  Car_05: [undefined, 0x3a3f45, 0x8d3a35, 0x7c8791],
};

/** The traffic has the plates before these */
const PARKED_FROM = 24, PARKED_PLATES = 40;
let parked = 0;

/** One left at the kerb. Its paint goes by where it stands, so it is the same car every time */
export function parkedCar(model: THREE.Object3D, id: KitCarId, x: number, z: number): THREE.Group {
  const n = Math.abs(Math.round(x * 7 + z * 13)), paints = PARKED[id];
  const { car, wheels } = fitOut(model, id, paints[n % paints.length], PARKED_FROM + (parked++ % PARKED_PLATES)), [w, , d] = CATALOG[`cars/${id}`].size;
  car.userData.shades = shadesOf(bodyWidth(w), -d / 2, d / 2, wheels);
  return car;
}

const PAINTS = new Map<string, THREE.MeshStandardMaterial>();

/** Who is in it: the driver and now and then somebody else, or empty seats when it is parked */
function seatsOf(id: KitCarId, driver?: number): Seat[] {
  const [y, z, behind] = SHAPES[id].seat, x = bodyWidth(CATALOG[`cars/${id}`].size[0]) * 0.225, sits = (n: number, every: number) => (driver !== undefined && (driver + n) % every === 0 ? driver * 3 + n : null);
  return [{ x, y, z, who: driver ?? null }, { x: -x, y: y - 0.02, z, who: sits(1, 2) }, ...[-1, 1].map((s) => ({ x: s * x, y: y - 0.02, z: behind, who: sits(s + 1, 3) }))];
}

/** Its material in another colour, or its own where there is none, with a cabin behind the glass, keeping what was added to the shader. What the kit painted dark stays so, tyres and side windows, and the windscreens, which lean back above the belt, are glass */
function painted(part: THREE.Mesh, id: KitCarId, color: number | undefined, { belt, bare, wrap = {}, panes, trim = [0.1, 0.22], lift = 1 }: Shape, top: number, long: number, driver?: number): THREE.MeshStandardMaterial {
  const geo = part.geometry, of = part.material as THREE.MeshStandardMaterial;
  // Where each corner is on the car, which it keeps when parked cars are merged into the scenery
  if (!geo.attributes.car) {
    const { position } = geo.attributes, at = new Float32Array(position.count * 3), p = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) p.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld).toArray(at, i * 3);
    geo.setAttribute('car', new THREE.BufferAttribute(at, 3));
    // And which way each face of it leans
    const { flat } = geo.attributes, leans = new Float32Array(position.count * 3), turn = new THREE.Matrix3().getNormalMatrix(part.matrixWorld);
    for (let i = 0; i < position.count; i++) p.fromBufferAttribute(flat, i).applyMatrix3(turn).normalize().toArray(leans, i * 3);
    geo.setAttribute('lean', new THREE.BufferAttribute(leans, 3));
  }
  const key = [id, of.uuid, color, driver].join(), known = PAINTS.get(key);
  if (known) return known;
  const mat = of.clone();
  PAINTS.set(key, mat);
  mat.userData.car = true;
  mat.onBeforeCompile = of.onBeforeCompile;
  mat.customProgramCacheKey = of.customProgramCacheKey;
  // Lacquer over paint
  mat.roughness = 0.3;
  if (color !== undefined) mat.color.set(color).multiplyScalar(lift);
  // Each as its middle and half its size. Front ones first, then back ones; an empty one covers nothing
  const EMPTY: Patch = [9, 9.01, 9, 9.01], six = [bare.front, bare.back].flatMap((end) => [0, 1, 2].map((i) => end[i] ?? EMPTY)), sides = [wrap.front ?? EMPTY, wrap.back ?? EMPTY];
  const box = ([a, b, c, d]: Patch) => (a ? new THREE.Vector4((a + b) / 2, (c + d) / 2, (b - a) / 2, (d - c) / 2) : new THREE.Vector4(0, (c + d) / 2, b, (d - c) / 2));
  // Each pane as its four edges: a point is inside where it is on the inner side of all of them
  const edges = panes.flatMap((pane) => {
    const mz = pane.reduce((sum, [z]) => sum + z, 0) / 4, my = pane.reduce((sum, [, y]) => sum + y, 0) / 4;
    return pane.map(([z, y], i) => {
      const [z2, y2] = pane[(i + 1) % 4], long = Math.hypot(z2 - z, y2 - y) || 1, n = new THREE.Vector3((y2 - y) / long, -(z2 - z) / long, 0);
      n.z = -(n.x * z + n.y * y);
      return n.x * mz + n.y * my + n.z < 0 ? n.negate() : n;
    });
  });
  while (edges.length < 12) edges.push(new THREE.Vector3(0, 0, -1));
  const [w] = CATALOG[`cars/${id}`].size, along = panes.flat().map(([z]) => z);
  const room = { half: bodyWidth(w) / 2 - 0.05, back: Math.min(...along, SHAPES[id].seat[1] - 0.5), front: Math.max(...along, SHAPES[id].seat[1] + 0.6) + 0.2, belt: belt + 0.03, roof: top, seats: seatsOf(id, driver), blind: SHAPES[id].blind };
  return patch(mat, color === undefined ? 'car-glass' : 'car-paint', (shader) => {
    Object.assign(shader.uniforms, cabinUniforms(room), {
      glassFrom: { value: new THREE.Vector2(belt, top) }, crispness: { value: SHAPES[id].jagged ? 0.3 : 1.1 }, trimAt: { value: new THREE.Vector2(...trim) }, bareFrom: { value: long / 2 - 0.6 },
      bareAt: { value: [...six, ...sides].map(box) }, bareRound: { value: [...six, ...sides].map((p) => p[4] ?? 0.012) }, paneEdges: { value: edges },
    });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 car, lean; varying vec3 vCarP, vLean;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarP = car; vLean = lean;');
    shader.fragmentShader = shine(shader.fragmentShader.replace('#include <common>', `#include <common>
uniform vec2 glassFrom, trimAt; uniform float crispness; uniform vec4 bareAt[8]; uniform float bareRound[8]; uniform float bareFrom; uniform vec3 paneEdges[12]; varying vec3 vCarP, vLean;
      float inPatch(int i, vec2 p) { vec4 b = bareAt[i]; vec2 d = abs(p - b.xy) - b.zw + bareRound[i]; return 1.0 - smoothstep(-0.006, 0.006, length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - bareRound[i]); }
      float inPane(int i, vec2 p) { float d = 9.0; for (int k = 0; k < 4; k++) d = min(d, dot(paneEdges[i * 4 + k], vec3(p, 1.0))); return smoothstep(-0.006, 0.006, d); }`)
      .replace('void main() {', `${CABIN_GLSL}\nvoid main() {`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        // Up close a picture this small is stretched soft: what sets each spot apart from what is round it is brought out again
        vec2 stretch = fwidth(vMapUv) * vec2(textureSize(map, 0));
        vec3 crisp = (sampledDiffuseColor.rgb - textureLod(map, vMapUv, 1.6).rgb) * crispness * (1.0 - smoothstep(0.3, 1.0, max(stretch.x, stretch.y)));
        vec3 bare = clamp(sampledDiffuseColor.rgb + crisp, 0.0, 1.0);
        diffuseColor.rgb = diffuse * bare;
      #else
        vec3 bare = vec3(1.0);
      #endif
      vec3 carN = vLean / max(length(vLean), 1e-4);
      float vHigh = vCarP.y;
      float ends = smoothstep(0.3, 0.4, abs(carN.z)) * (1.0 - smoothstep(0.93, 0.96, abs(carN.y))) * smoothstep(glassFrom.x - 0.02, glassFrom.x + 0.02, vHigh) * step(vHigh, glassFrom.y - 0.05);
      if (abs(carN.x) > 0.5) for (int i = 0; i < 3; i++) ends = max(ends, inPane(i, vCarP.zy));
      ${color === undefined ? '' : `float light = dot(bare, vec3(0.3, 0.6, 0.1)), high = smoothstep(glassFrom.x - 0.02, glassFrom.x + 0.02, vHigh);
      float dark = 1.0 - smoothstep(mix(trimAt.x, 0.24, high), mix(trimAt.y, 0.36, high), light);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, mix(bare, vec3(light * 0.45), high), dark), light * vec3(0.2, 0.23, 0.26), ends);
      if (abs(vCarP.z) > bareFrom) {
        float unpainted = 0.0;
        if (abs(carN.z) > 0.25) {
          int from = vCarP.z > 0.0 ? 0 : 3;
          for (int i = 0; i < 3; i++) unpainted = max(unpainted, inPatch(from + i, vec2(abs(vCarP.x), vCarP.y)));
        } else if (abs(carN.x) > 0.5) unpainted = max(inPatch(6, vCarP.zy), inPatch(7, vCarP.zy));
        diffuseColor.rgb = mix(diffuseColor.rgb, bare, unpainted);
      }`}
      float cabGlass = ends;${CABIN_SEEN}`));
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
