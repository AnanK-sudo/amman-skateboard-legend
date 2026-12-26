import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { STEEL } from '@/shaders/GraffitiMaterial';
import { FloodMast, type Flood } from '../objects/FloodMast';
import { Ledge } from '../objects/Ledge';
import { BAY, BAY_ROWS, BAYS, BENCHES, PITCH, STOPS } from './layouts/connectors';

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

  // Kerbs between the rows, and benches along the pitch, all of them good to grind
  for (const s of STOPS) own(new Ledge({ position: new THREE.Vector3(s.x, 0, s.z), length: s.length, height: 0.34, width: 0.5 }, world));
  for (const s of BENCHES) own(new Ledge({ position: new THREE.Vector3(s.x, 0, s.z), length: s.length, height: 0.46, width: 0.6 }, world));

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
