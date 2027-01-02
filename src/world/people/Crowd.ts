import * as THREE from 'three';
import { Rig } from '@/player/anim/Rig';
import type { JointPose } from '@/player/anim/mirror';
import { library, type AssetLibrary } from '@/world/assets/AssetLibrary';
import { SKIN_CHARACTERS } from '@/player/skins';
import { patch } from '@/shaders/patch';
import type { Reaction } from './Pedestrians';
import { bodyOf, settle } from './bearing';

/** Where one of the crowd stands. rotY: the way they look when nothing happens */
export interface Spot { x: number; y: number; z: number; rotY: number }

/** Different people in it, on a phone and on a computer. Each is one draw however many times they stand there */
const KINDS = { phone: 8, desktop: 14 };
/** How far a trick or a fall is noticed: a crowd came to watch, so further than somebody passing by */
const REACT_RANGE = 34;
/** Seconds each lasts, and how fast it comes and goes */
const REACT_TIME: Record<Reaction, number> = { watch: 1.6, cheer: 3.2, flinch: 1.5 };
const REACT_IN = 9, REACT_OUT = 3.5, TURN_RATE = 4;
/** They make room for a rider this close, and by this much at most */
const ROOM = 1.3;

const CHEER: JointPose = { spine: [-6, 0, 0], head: [-10, 0, 0], frontArm: [0, -14, 62], frontForeArm: [0, -8, 22], backArm: [0, 14, -62], backForeArm: [0, 8, -22] };
const FLINCH: JointPose = { spine: [-12, 0, 0], head: [12, 0, 0], frontArm: [0, -40, 34], frontForeArm: [0, -100, 62], backArm: [0, 40, -34], backForeArm: [0, 100, -62] };

interface Member { spot: Spot; kind: number; slot: number; own: number; yaw: number; cheer: number; flinch: number; left: number; reaction: Reaction | null; aside: THREE.Vector2 }

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/** The corners of a character as posed now, at its full size */
function posed(mesh: THREE.SkinnedMesh): Float32Array {
  const from = mesh.geometry.attributes.position, out = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i++) mesh.getVertexPosition(i, _p).applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  return out;
}

/** Arms and a hop are mixed on the graphics card out of three poses, so a whole crowd costs no bones */
function crowdMaterial(mat: THREE.Material): THREE.Material {
  return patch(mat.clone(), 'crowd', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 cheering;\nattribute vec3 flinching;\nattribute vec3 mood;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed = mix(mix(transformed, cheering, mood.x), flinching, mood.y);
      transformed.y += mood.z;`);
  });
}

/** Who stands where: each place gets whoever is furthest from it so far, so nobody sees the same face twice at a glance */
export function spread(spots: readonly Spot[], kinds: number): number[] {
  const who: number[] = [], stands = new Array<number>(kinds).fill(0);
  spots.forEach((s, i) => {
    let best = 0, most = -1;
    for (let k = 0; k < kinds; k++) {
      let near = 40;
      for (let j = 0; j < i; j++) if (who[j] === k) near = Math.min(near, Math.hypot(spots[j].x - s.x, spots[j].z - s.z));
      const worth = near - stands[k] * 0.01;
      if (worth > most) { most = worth; best = k; }
    }
    who.push(best);
    stands[best]++;
  });
  return who;
}

/** People who came to watch: they stand along the edge, turn to the rider, cheer big tricks and wince at falls */
export class Crowd {
  private members: Member[] = [];
  private meshes: THREE.InstancedMesh[] = [];
  /** The meshes each kind of person is made of */
  private kinds: THREE.InstancedMesh[][] = [];
  private time = 0;
  private settled = false;

  constructor(private readonly lib: Pick<AssetLibrary, 'instance' | 'peopleIds'> = library) {}

  get count(): number { return this.members.length; }

  /** Returns how many came: none without the people models, as on GitHub Pages */
  spawn(scene: THREE.Object3D, places: readonly Spot[], phone = false): number {
    this.clear();
    // Every third one stays at home on a phone
    const spots = phone ? places.filter((_, i) => i % 3 !== 1) : places, most = phone ? KINDS.phone : KINDS.desktop;
    const all = this.lib.peopleIds().filter((id) => !SKIN_CHARACTERS.has(id)), step = Math.max(1, Math.floor(all.length / most));
    const roots = all.filter((_, i) => i % step === 0).slice(0, most).map((id) => this.lib.instance(id)).filter((r) => r !== null);
    if (!roots.length) return 0;
    const slots = roots.map(() => 0), kinds = spread(spots, roots.length);
    this.members = spots.map((spot, i) => {
      const kind = kinds[i];
      return { spot, kind, slot: slots[kind]++, own: (i * 0.618) % 1, yaw: spot.rotY, cheer: 0, flinch: 0, left: 0, reaction: null, aside: new THREE.Vector2() };
    });
    this.kinds = roots.map((root, kind) => slots[kind] ? this.bake(root, slots[kind], kind) : []);
    this.meshes = this.kinds.flat();
    this.settled = false;
    this.place();
    for (const m of this.meshes) { m.computeBoundingSphere(); m.boundingSphere!.radius += 1.5; scene.add(m); }
    return this.count;
  }

  /** Whoever is near enough reacts; returns how many */
  react(kind: Reaction, at: THREE.Vector3): number {
    let n = 0;
    for (const p of this.members) {
      if (Math.hypot(p.spot.x - at.x, p.spot.z - at.z) > REACT_RANGE) continue;
      n++;
      if (kind === 'watch' && p.left > 0) continue;
      p.reaction = kind;
      p.left = REACT_TIME[kind] * (0.75 + p.own * 0.5);
    }
    if (n) this.settled = false;
    return n;
  }

  /** rider: in the same space as the spots */
  update(dt: number, rider: THREE.Vector3): void {
    if (!this.members.length) return;
    this.time += dt;
    let busy = false;
    for (const p of this.members) {
      p.left = Math.max(0, p.left - dt);
      const on = p.left > 0 ? p.reaction : null;
      // For an ordinary trick about one in three puts their hands up, half way
      const cheer = on === 'cheer' ? 1 : on === 'watch' && p.own < 0.35 ? 0.55 : 0, flinch = on === 'flinch' ? 1 : 0;
      p.cheer += (cheer - p.cheer) * Math.min(1, (cheer > p.cheer ? REACT_IN : REACT_OUT) * dt);
      p.flinch += (flinch - p.flinch) * Math.min(1, (flinch > p.flinch ? REACT_IN : REACT_OUT) * dt);
      const dx = rider.x - p.spot.x, dz = rider.z - p.spot.z, far = Math.hypot(dx, dz);
      const want = far < REACT_RANGE ? Math.atan2(dx, dz) : p.spot.rotY, off = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
      p.yaw += off * Math.min(1, TURN_RATE * (0.6 + p.own * 0.8) * dt);
      const room = Math.max(0, ROOM - far) / Math.max(far, 0.2);
      p.aside.lerp(_aside.set(-dx * room, -dz * room), Math.min(1, 12 * dt));
      if (p.cheer > 0.004 || p.flinch > 0.004 || Math.abs(off) > 0.004 || p.aside.lengthSq() > 1e-5) busy = true;
    }
    if (!busy && this.settled) return;
    this.settled = !busy;
    this.place();
  }

  clear(): void {
    for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); }
    this.meshes = [];
    this.kinds = [];
    this.members = [];
  }

  private bake(root: THREE.Object3D, count: number, kind: number): THREE.InstancedMesh[] {
    root.position.set(0, 0, 0);
    root.rotation.y = 0;
    root.updateMatrixWorld(true);
    const rig = new Rig(root), skins: THREE.SkinnedMesh[] = [];
    root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skins.push(o as THREE.SkinnedMesh); });
    const shapes = [null, CHEER, FLINCH].map((pose) => {
      // Everybody has their own way to stand, and moves their feet for nothing
      const gait = { speed: 0, phase: 0, bearing: kind, time: 3 + kind * 15, busy: pose ? 1 : 0 }, body = bodyOf(gait);
      rig.applyPose({ ...body.joints, ...pose });
      rig.setHipDrop(body.hipDrop);
      root.updateMatrixWorld(true);
      settle(rig, root, gait);
      root.updateMatrixWorld(true);
      return skins.map((s) => { s.skeleton.update(); return posed(s); });
    });
    return skins.map((skin, i) => {
      const geo = new THREE.BufferGeometry(), { uv, color } = skin.geometry.attributes;
      geo.setIndex(skin.geometry.index);
      for (const g of skin.geometry.groups) geo.addGroup(g.start, g.count, g.materialIndex);
      if (uv) geo.setAttribute('uv', uv);
      if (color) geo.setAttribute('color', color);
      geo.setAttribute('position', new THREE.BufferAttribute(shapes[0][i], 3));
      geo.setAttribute('cheering', new THREE.BufferAttribute(shapes[1][i], 3));
      geo.setAttribute('flinching', new THREE.BufferAttribute(shapes[2][i], 3));
      geo.computeVertexNormals();
      geo.setAttribute('mood', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const mesh = new THREE.InstancedMesh(geo, Array.isArray(skin.material) ? skin.material.map(crowdMaterial) : crowdMaterial(skin.material), count);
      mesh.name = 'crowd';
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }

  private place(): void {
    for (const p of this.members) {
      const beat = Math.abs(Math.sin(this.time * (7.5 + p.own * 2) + p.own * 9)), size = 0.94 + p.own * 0.1;
      _m.compose(_p.set(p.spot.x + p.aside.x, p.spot.y, p.spot.z + p.aside.y), _q.setFromAxisAngle(_up, p.yaw), _s.setScalar(size));
      for (const mesh of this.kinds[p.kind]) {
        mesh.setMatrixAt(p.slot, _m);
        // Hands pump as they cheer, and the keenest leave the ground
        (mesh.geometry.attributes.mood as THREE.InstancedBufferAttribute).setXYZ(p.slot, p.cheer * (0.72 + 0.28 * beat), p.flinch, p.cheer * beat * 0.16 * p.own);
      }
    }
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = mesh.geometry.attributes.mood.needsUpdate = true;
  }
}

const _aside = new THREE.Vector2();
