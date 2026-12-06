import * as THREE from 'three';
import { Rig } from '@/player/anim/Rig';
import { POSES } from '@/player/anim/poses';
import { solveTwoBone } from '@/player/anim/FootIK';
import type { JointPose } from '@/player/anim/mirror';
import { library, type AssetLibrary } from '@/world/assets/AssetLibrary';
import { MAX_PEOPLE, avoidState, pickCharacters, stepAlongRoute, type PeopleLayout, type Route } from './walk';

const ANKLE_H = 0.085;
const STEP_LIFT = 0.09;
const HIP_WIDTH = 0.1;
// Planted foot travels 2 * stride per half cycle, so this rate keeps feet from sliding at walking speeds
const STRIDE_RATE = Math.PI / 0.4;
const TURN_RATE = 6;

interface Person {
  root: THREE.Object3D;
  rig: Rig;
  armZ: number;
  route: Route | null;
  distance: number;
  phase: number;
  state: 'walk' | 'yield';
  yaw: number;
  time: number;
}

const _v = new THREE.Vector3();
const _hip = new THREE.Vector3();
const _fwd = new THREE.Vector3();

// PSX characters rest in A-pose at varying angles; the skater poses assume a T-pose, so measure the droop
function restArmDropDeg(root: THREE.Object3D): number {
  const arm = root.getObjectByName('mixamorigLeftArm');
  const fore = root.getObjectByName('mixamorigLeftForeArm');
  if (!arm || !fore) return 0;
  const a = root.worldToLocal(arm.getWorldPosition(new THREE.Vector3()));
  const b = root.worldToLocal(fore.getWorldPosition(new THREE.Vector3()));
  const d = b.sub(a).normalize();
  return THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(-d.y, -1, 1)));
}

function lerpAngle(a: number, b: number, t: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * Math.min(1, t);
}

export class Pedestrians {
  private readonly lib: Pick<AssetLibrary, 'instance' | 'peopleIds'>;
  private people: Person[] = [];
  private scene: THREE.Scene | null = null;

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
    const ids = pickCharacters(slots.map((s) => s.character), this.lib.peopleIds());
    slots.forEach((slot, i) => {
      const id = ids[i];
      const root = id ? this.lib.instance(id) : null;
      if (!root) return;
      scene.add(root);
      root.updateMatrixWorld(true);
      const rig = new Rig(root);
      const person: Person = {
        root, rig, armZ: Math.max(0, 76 - restArmDropDeg(root)),
        route: slot.walker?.route ?? null, distance: slot.walker?.offset ?? 0,
        phase: i * 1.7, state: 'walk', yaw: slot.idler?.rotY ?? 0, time: i,
      };
      if (slot.idler) root.position.set(slot.idler.x, slot.idler.y ?? 0, slot.idler.z);
      root.rotation.y = person.yaw;
      this.people.push(person);
    });
    return this.people.length;
  }

  update(dt: number, skater: THREE.Vector3): void {
    for (const p of this.people) {
      p.time += dt;
      const dist = Math.hypot(p.root.position.x - skater.x, p.root.position.z - skater.z);
      let speed = 0;
      if (p.route) {
        p.state = avoidState(p.state, dist);
        if (p.state === 'walk') {
          speed = p.route.speed;
          p.distance += speed * dt;
          const { pos, heading } = stepAlongRoute(p.route, p.distance);
          p.root.position.set(pos[0], pos[1], pos[2]);
          p.yaw = lerpAngle(p.yaw, heading, dt * TURN_RATE);
        } else {
          p.yaw = lerpAngle(p.yaw, Math.atan2(skater.x - p.root.position.x, skater.z - p.root.position.z), dt * TURN_RATE);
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
  }

  private pose(p: Person, speed: number): void {
    const swing = Math.sin(p.phase) * Math.min(speed / 1.6, 1.4) * 22;
    const base = speed > 0 ? POSES.walk.joints : { spine: [2, 0, 0], head: [Math.sin(p.time * 0.5) * 4, Math.sin(p.time * 0.3) * 12, 0] };
    const joints: JointPose = {
      ...base,
      frontArm: [0, swing, -p.armZ], frontForeArm: [0, -12, 0],
      backArm: [0, swing, p.armZ], backForeArm: [0, 12, 0],
      spine: [base.spine?.[0] ?? 0, swing * 0.15, 0],
    } as JointPose;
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
