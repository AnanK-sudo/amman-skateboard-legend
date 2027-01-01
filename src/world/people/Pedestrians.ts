import * as THREE from 'three';
import { Rig } from '@/player/anim/Rig';
import { POSES } from '@/player/anim/poses';
import { solveTwoBone } from '@/player/anim/FootIK';
import type { JointPose } from '@/player/anim/mirror';
import { library, type AssetLibrary } from '@/world/assets/AssetLibrary';
import { SKIN_CHARACTERS } from '@/player/skins';
import { Stroller, WalkMap, type Flat, type Ground } from './stroll';
import { MAX_PEOPLE, avoidState, pickCharacters, routeLength, stepAlongRoute, type PeopleLayout, type Route } from './walk';

const ANKLE_H = 0.085;
const STEP_LIFT = 0.09;
const HIP_WIDTH = 0.1;
// Planted foot travels 2 * stride per half cycle, so this rate keeps feet from sliding at walking speeds
const STRIDE_RATE = Math.PI / 0.4;
const TURN_RATE = 6;
/** Metres a second from which the rider is somebody to stop for */
const ROLLS = 2;
const ARM_DROP = 76;
/** How far people notice the skater's tricks and falls */
const REACT_RANGE = 15;

/** watch: turns to look. cheer: arms up. flinch: hands to the head */
export type Reaction = 'watch' | 'cheer' | 'flinch';
const REACT_TIME: Record<Reaction, number> = { watch: 2, cheer: 2.2, flinch: 1.4 };
const REACT_IN = 8;   // how fast the pose blends in, per second
const REACT_OUT = 4;

interface Person {
  root: THREE.Object3D;
  rig: Rig;
  route: Route | null;
  distance: number;
  /** Set for whoever finds their own way, once the map of the place is ready */
  stroller: Stroller | null;
  /** The lights they cross at, and whether they stand at the kerb for them */
  crossing: number | null;
  waiting: boolean;
  phase: number;
  state: 'walk' | 'yield';
  yaw: number;
  /** The way an idler stands when nothing is happening */
  homeYaw: number;
  time: number;
  reaction: Reaction | null;
  reactLeft: number;
  /** 0 to 1, how far the reaction pose is blended in */
  reactWeight: number;
}

const _v = new THREE.Vector3();
const _hip = new THREE.Vector3();
const _fwd = new THREE.Vector3();

function lerpAngle(a: number, b: number, t: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * Math.min(1, t);
}

export class Pedestrians {
  private readonly lib: Pick<AssetLibrary, 'instance' | 'peopleIds'>;
  private people: Person[] = [];
  private scene: THREE.Scene | null = null;
  /** Traffic lights, for whoever crosses at them */
  lights: readonly { walk: boolean }[] = [];
  /** Height of the ground, in the same space as the layout: to find the way by. Without it everybody keeps to their route */
  ground: Ground | null = null;
  private maps: WalkMap[] = [];
  private readonly lastSkater = new THREE.Vector3(Infinity, 0, 0);

  constructor(lib: Pick<AssetLibrary, 'instance' | 'peopleIds'> = library) {
    this.lib = lib;
  }

  spawn(scene: THREE.Scene, layout: PeopleLayout): number {
    this.clear();
    this.scene = scene;
    const slots = [
      ...layout.walkers.map((w) => ({ character: w.character, walker: w, idler: null })),
      ...layout.idlers.map((i) => ({ character: i.character, walker: null, idler: i })),
    ].slice(0, MAX_PEOPLE);
    const ids = pickCharacters(slots.map((s) => s.character), this.lib.peopleIds().filter((id) => !SKIN_CHARACTERS.has(id)));
    const taken = layout.idlers.map(({ x, z }) => ({ x, z })), maps = new Map<object, WalkMap>();
    const mapOf = (area: NonNullable<PeopleLayout['walkers'][number]['roam']>) => { if (!maps.has(area)) maps.set(area, new WalkMap(area, this.ground!, taken)); return maps.get(area)!; };
    slots.forEach((slot, i) => {
      const id = ids[i];
      const root = id ? this.lib.instance(id) : null;
      if (!root) return;
      scene.add(root);
      root.updateMatrixWorld(true);
      const rig = new Rig(root);
      root.traverse((o) => {
        const mesh = o as THREE.SkinnedMesh;
        if (!mesh.isSkinnedMesh) return;
        // Measured once, so with room for every pose they will strike
        mesh.computeBoundingSphere();
        mesh.boundingSphere!.radius *= 1.7;
      });
      const person: Person = {
        root, rig,
        route: slot.walker?.route ?? null, distance: slot.walker?.offset ?? 0,
        stroller: slot.walker?.roam && this.ground ? new Stroller(mapOf(slot.walker.roam), slot.walker.route.speed, i + 1) : null,
        crossing: slot.walker?.crossing ?? null, waiting: slot.walker?.crossing !== undefined,
        phase: i * 1.7, state: 'walk', yaw: slot.idler?.rotY ?? 0, homeYaw: slot.idler?.rotY ?? 0, time: i,
        reaction: null, reactLeft: 0, reactWeight: 0,
      };
      if (slot.idler) root.position.set(slot.idler.x, slot.idler.y ?? 0, slot.idler.z);
      root.rotation.y = person.yaw;
      this.people.push(person);
    });
    this.maps = [...maps.values()];
    return this.people.length;
  }

  /** Everyone near enough reacts; returns how many. A glance never cuts a cheer or a flinch short */
  react(kind: Reaction, at: THREE.Vector3): number {
    let n = 0;
    for (const p of this.people) {
      if (Math.hypot(p.root.position.x - at.x, p.root.position.z - at.z) > REACT_RANGE) continue;
      n++;
      if (kind === 'watch' && p.reactLeft > 0 && p.reaction !== 'watch') continue;
      p.reaction = kind;
      // Not all on the same beat
      p.reactLeft = REACT_TIME[kind] + (p.phase % 0.4);
    }
    return n;
  }

  /** Those out on a crossing, for the traffic to stop for. offset: as in spots */
  onRoad(offset: { x: number; y: number; z: number }): { x: number; y: number; z: number }[] {
    return this.people.filter((p) => p.crossing !== null && !p.waiting).map(({ root: { position: p } }) => ({ x: p.x + offset.x, y: p.y + offset.y, z: p.z + offset.z }));
  }

  /** Where everybody stands, always in the same order. offset: of the region, for world space */
  spots(offset: { x: number; y: number; z: number }): { x: number; y: number; z: number }[] {
    return this.people.map(({ root: { position: p } }) => ({ x: p.x + offset.x, y: p.y + offset.y, z: p.z + offset.z }));
  }

  update(dt: number, skater: THREE.Vector3): void {
    this.maps.find((m) => !m.ready)?.look();
    // They go round a rider who stands about, and stop for one who rolls past
    const rolling = this.lastSkater.distanceTo(skater) > ROLLS * dt;
    this.lastSkater.copy(skater);
    for (const p of this.people) {
      p.time += dt;
      const dist = Math.hypot(p.root.position.x - skater.x, p.root.position.z - skater.z);
      let speed = 0;
      const toSkater = Math.atan2(skater.x - p.root.position.x, skater.z - p.root.position.z);
      p.reactLeft = Math.max(0, p.reactLeft - dt);
      const reacting = p.reactLeft > 0;
      p.reactWeight += ((reacting ? 1 : 0) - p.reactWeight) * Math.min(1, (reacting ? REACT_IN : REACT_OUT) * dt);
      if (reacting) {
        p.yaw = lerpAngle(p.yaw, toSkater, dt * TURN_RATE);
      } else if (!p.route) {
        p.yaw = lerpAngle(p.yaw, p.homeYaw, dt * TURN_RATE);
      } else {
        const roams = p.stroller?.map.ready ? p.stroller : null;
        p.state = roams && !rolling ? 'walk' : avoidState(p.state, dist);
        // No lights to go by yet: stay on the pavement
        if (p.waiting && this.lights[p.crossing!]?.walk) p.waiting = false;
        if (p.state === 'walk' && roams) {
          const others: Flat[] = this.people.filter((o) => o !== p).map((o) => o.root.position);
          roams.update(dt, p.root.position, [...others, skater]);
          speed = roams.speed;
          if (speed > 0) p.yaw = lerpAngle(p.yaw, roams.heading, dt * TURN_RATE);
        } else if (p.state === 'walk') {
          if (!p.waiting) {
            speed = p.route.speed;
            const over = routeLength(p.route) / 2, was = Math.floor(p.distance / over);
            p.distance += speed * dt;
            // On the far side, already facing back
            if (p.crossing !== null && Math.floor(p.distance / over) > was) { p.waiting = true; p.distance = (was + 1) * over + 1e-3; }
          }
          const { pos, heading } = stepAlongRoute(p.route, p.distance);
          p.root.position.set(pos[0], pos[1], pos[2]);
          p.yaw = lerpAngle(p.yaw, heading, dt * TURN_RATE);
        } else {
          p.yaw = lerpAngle(p.yaw, toSkater, dt * TURN_RATE);
        }
      }
      p.root.rotation.y = p.yaw;
      p.phase += speed > 0 ? dt * STRIDE_RATE : 0;
      this.pose(p, speed);
    }
  }

  clear(): void {
    if (this.scene) for (const p of this.people) this.scene.remove(p.root);
    this.people = [];
    this.maps = [];
  }

  private blendReaction(p: Person, joints: JointPose): void {
    const bounce = Math.abs(Math.sin(p.time * 9 + p.phase));
    const poses: Record<Reaction, JointPose> = {
      watch: { head: [-4, 0, 0] },
      cheer: {
        spine: [-6, 0, 0], head: [-10, 0, 0],
        frontArm: [0, -14, 46 + bounce * 22], frontForeArm: [0, -8, 22], backArm: [0, 14, -46 - bounce * 22], backForeArm: [0, 8, -22],
      },
      flinch: {
        spine: [-12, 0, 0], head: [12, 0, 0],
        frontArm: [0, -40, 34], frontForeArm: [0, -100, 62], backArm: [0, 40, -34], backForeArm: [0, 100, -62],
      },
    };
    for (const [joint, to] of Object.entries(poses[p.reaction!]) as [keyof JointPose, [number, number, number]][]) {
      const from = joints[joint] ?? [0, 0, 0];
      joints[joint] = [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * p.reactWeight) as [number, number, number];
    }
  }

  private pose(p: Person, speed: number): void {
    const swing = Math.sin(p.phase) * Math.min(speed / 1.6, 1.4) * 22;
    const base = speed > 0 ? POSES.walk.joints : { spine: [2, 0, 0], head: [Math.sin(p.time * 0.5) * 4, Math.sin(p.time * 0.3) * 12, 0] };
    const joints: JointPose = {
      ...base,
      frontArm: [0, swing, -ARM_DROP], frontForeArm: [0, -12, 0],
      backArm: [0, swing, ARM_DROP], backForeArm: [0, 12, 0],
      spine: [base.spine?.[0] ?? 0, swing * 0.15, 0],
    } as JointPose;
    if (p.reaction && p.reactWeight > 0.01) this.blendReaction(p, joints);
    p.rig.applyPose(joints);
    p.rig.setHipDrop(speed > 0 ? POSES.walk.hipDrop : 0.01 + Math.sin(p.time * 1.4) * 0.01);
    p.root.updateMatrixWorld(true);
    if (speed <= 0) { p.rig.resetLegs(); return; }
    const stride = Math.min(speed / 1.6, 1.8) * 0.32;
    _fwd.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const { upper, lower } = p.rig.legLengths();
    for (const limb of ['front', 'back'] as const) {
      const phase = p.phase + (limb === 'front' ? 0 : Math.PI);
      _v.set((limb === 'front' ? 1 : -1) * HIP_WIDTH, ANKLE_H + Math.max(0, Math.sin(phase)) * STEP_LIFT, Math.cos(phase) * stride);
      const target = p.root.localToWorld(_v.clone());
      const hip = p.rig.hipWorld(limb, _hip);
      const { knee, ankle } = solveTwoBone(hip, target, _fwd, upper, lower);
      p.rig.aimLeg(limb, knee, ankle, _fwd, p.rig.restFootWorld(limb, new THREE.Quaternion()));
    }
  }
}
