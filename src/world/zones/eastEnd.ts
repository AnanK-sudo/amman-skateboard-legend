import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { STEEL, createTextured } from '@/shaders/GraffitiMaterial';
import { Bank } from '../objects/Bank';
import { FloodMast, type Flood } from '../objects/FloodMast';
import { LaunchRamp } from '../objects/LaunchRamp';
import { Ledge } from '../objects/Ledge';
import { Platform } from '../objects/Platform';
import { lawn, plantTrees } from '../foliage/plants';
import { waterMaterial } from '../water/waterSurface';
import { Rail } from '../objects/Rail';
import { GARDEN, LAWNS, BASIN, BAY, BAY_ROWS, BAYS, BEDS, BENCHES, FLATBAR, JUMP, PAD, PAVED, PLANTER, PITCH, STOPS } from './layouts/connectors';
import { planeWithWorldUVs } from '../geometry/worldUV';
import type { Rect } from '../assets/place';

export const EAST_FLOODS: Flood[] = [
  { x: PITCH.x - 15.5, z: PITCH.z + 11.5, aim: [PITCH.x - 6, PITCH.z] }, { x: PITCH.x + 15.5, z: PITCH.z - 11.5, aim: [PITCH.x + 6, PITCH.z] },
  { x: 208.5, z: -14, aim: [220, -12] },
];
const GOAL = { wide: 3.2, high: 2, deep: 1 };

/** Either side of the circle at the end of town: a car park to the north, the neighbourhood's football pitch to the south. World coordinates */
export function eastEnd(world: CANNON.World, put: (mesh: THREE.Object3D, body?: CANNON.Body) => void): void {
  const own = (o: { mesh: THREE.Object3D; body: CANNON.Body }) => { world.removeBody(o.body); put(o.mesh, o.body); };

  // === The bays: one mesh for all the lines ===
  const paint = new THREE.MeshStandardMaterial({ color: 0xd9d4c6, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), lines: THREE.Matrix4[] = [];
  for (const z of BAY_ROWS) for (let i = 0; i <= BAYS.count; i++) lines.push(new THREE.Matrix4().makeTranslation(BAYS.x + i * BAY.wide, 0.03, z));
  const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, BAY.deep).rotateX(-Math.PI / 2), paint, lines.length);
  lines.forEach((m, i) => marks.setMatrixAt(i, m));
  marks.receiveShadow = true;
  put(marks);

  // === Round the pitch: paving to walk on, a path from the circle, and planters under the trees with walls to grind and sit on ===
  const slab = (r: Rect, y: number, material: THREE.Material) => {
    const m = new THREE.Mesh(planeWithWorldUVs(r.w, r.d), material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(r.x, y, r.z);
    m.receiveShadow = true;
    put(m);
  };
  const paving = createTextured('sidewalk', 2, 0xf2e8d5), earth = createTextured('stucco', 3, 0x94866c);
  for (const r of PAVED) slab(r, 0.012, paving);
  const { wall, earth: full, thick } = PLANTER;
  for (const { x, z, w, d } of BEDS) {
    const at = (dx: number, dz: number) => new THREE.Vector3(x + dx, 0, z + dz);
    for (const s of [-1, 1]) {
      own(new Ledge({ position: at(0, s * d / 2), length: w + thick, height: wall, width: thick }, world));
      own(new Ledge({ position: at(s * w / 2, 0), length: d - thick, height: wall, width: thick, rotation: Math.PI / 2 }, world));
    }
    slab({ x, z, w: w - thick, d: d - thick }, full, earth);
    const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    body.addShape(new CANNON.Box(new CANNON.Vec3((w - thick) / 2, full / 2, (d - thick) / 2)));
    body.position.set(x, full / 2, z);
    put(new THREE.Object3D(), body);
  }

  // === The garden round the basin ===
  for (const l of LAWNS) if (l.y === 0) slab(l, 0.02, earth);
  put(lawn(LAWNS, 9));
  put(plantTrees(GARDEN));
  for (const { x, z, kind } of GARDEN) {
    const r = kind === 'palm' ? 0.26 : 0.2, trunk = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(r, 1.2, r)) });
    trunk.position.set(x, 1.2, z);
    put(new THREE.Object3D(), trunk);
  }

  // === The basin: walls to grind, and a walk across it with a piece missing to jump ===
  {
    const { x, z, w, d, water, walk } = BASIN, high = PLANTER.wall, way = (d - walk.gap) / 2;
    for (const s of [-1, 1]) {
      own(new Ledge({ position: new THREE.Vector3(x + s * (w / 2), 0, z), length: d - thick, height: high, width: thick, rotation: Math.PI / 2 }, world));
      // Either side of the walk, which carries on over the wall
      const part = (w + thick - walk.wide) / 2;
      for (const t of [-1, 1]) own(new Ledge({ position: new THREE.Vector3(x + t * (walk.wide + part) / 2, 0, z + s * (d / 2)), length: part, height: high, width: thick }, world));
      own(new Platform({ position: new THREE.Vector3(x, 0, z + s * (walk.gap / 2 + way / 2 + thick / 4)), width: walk.wide, height: high, depth: way + thick / 2 }, world));
      own(new Bank({ position: new THREE.Vector3(x, 0, z + s * (d / 2 + thick / 2 + 1.2)), width: walk.wide, height: high, depth: 2.4, rotation: s > 0 ? 0 : Math.PI }, world));
    }
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(w - thick, d - thick).rotateX(-Math.PI / 2), waterMaterial());
    surface.position.set(x, water, z);
    surface.receiveShadow = true;
    put(surface);
  }
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 2), new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.5 }));
  ball.position.set(PITCH.x - 6.4, 0.14, PITCH.z + 1.7);
  ball.castShadow = true;
  put(ball);

  // Kerbs between the rows, and benches along the pitch, all of them good to grind
  for (const s of STOPS) own(new Ledge({ position: new THREE.Vector3(s.x, 0, s.z), length: s.length, height: 0.34, width: 0.5 }, world));
  for (const s of BENCHES) own(new Ledge({ position: new THREE.Vector3(s.x, 0, s.z), length: s.length, height: 0.46, width: 0.6 }, world));

  // === The car park at night belongs to whoever skates it: a kicker in front of the beetle, and a pad and a rail in line down the far aisle ===
  own(new LaunchRamp({ position: new THREE.Vector3(JUMP.x, 0, JUMP.z), width: 2.5, height: JUMP.height, lipAngleDeg: 28, rotation: Math.PI / 2 }, world));
  own(new Platform({ position: new THREE.Vector3(PAD.x, 0, PAD.z), width: PAD.long, height: 0.2, depth: 2.4 }, world));
  own(new Rail({ position: new THREE.Vector3(FLATBAR.x, 0, FLATBAR.z), length: FLATBAR.long, height: 0.38 }, world));

  // === Goals ===
  const { wide, high, deep } = GOAL, pipe = (from: [number, number, number], to: [number, number, number], r = 0.045) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), way = b.clone().sub(a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, way.length() + r, 8), STEEL);
    m.position.copy(a).lerp(b, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
    m.castShadow = true;
    return m;
  };
  for (const side of [-1, 1]) {
    const goal = new THREE.Group(), w = wide / 2;
    for (const z of [-w, w]) goal.add(pipe([0, 0, z], [0, high, z]), pipe([0, high, z], [deep, 0, z], 0.025), pipe([0, 0.03, z], [deep, 0.03, z], 0.025));
    goal.add(pipe([0, high, -w], [0, high, w]), pipe([deep, 0.03, -w], [deep, 0.03, w], 0.025));
    // The net: a few cords each way
    for (let i = 1; i < 8; i++) goal.add(pipe([0, high, -w + (i / 8) * wide], [deep, 0, -w + (i / 8) * wide], 0.008));
    for (let i = 1; i < 6; i++) goal.add(pipe([deep * i / 6, high * (1 - i / 6), -w], [deep * i / 6, high * (1 - i / 6), w], 0.008));
    goal.position.set(PITCH.x + side * (PITCH.w / 2 - 0.4), 0, PITCH.z);
    goal.rotation.y = side < 0 ? Math.PI : 0;
    // Posts, and the foot of the net: a rider in the mouth of the goal is caught by it
    const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    for (const z of [-w, w]) body.addShape(new CANNON.Box(new CANNON.Vec3(0.06, high / 2, 0.06)), new CANNON.Vec3(0, high / 2, z));
    body.addShape(new CANNON.Box(new CANNON.Vec3(0.05, 0.5, w)), new CANNON.Vec3(deep * 0.8, 0.5, 0));
    body.position.set(goal.position.x, 0, goal.position.z);
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), goal.rotation.y);
    put(goal, body);
  }
  for (const f of EAST_FLOODS) own(new FloodMast(f, world));
}
