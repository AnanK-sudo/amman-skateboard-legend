import * as THREE from 'three';
import { SkaterModel, type SkaterAnimState } from '../SkaterModel';
import { FALLS, type FallId } from '../bail/falls';
import { C, HZ, WIDTH, between, fallIn, readRow } from './channels';
import { seconds, type Recording } from './ghostFormat';

const TINT = 0x9ad7ea;
const OPACITY = 0.42;
/** Gone this close to the rider or to the line from the camera to them, whole again at FULL, metres */
const NEAR = 1.5;
const FULL = 3;
/** Too far away to be worth posing, metres */
const FAR = 120;
const CHEST = 0.9;

/** An own copy of a rider, in its rest pose */
export type FreshRider = (skin: string) => Promise<THREE.Object3D>;

/** Rides a recording as a see-through skater. Only a picture: nothing in the game can meet it */
export class GhostPlayer {
  private readonly root = new THREE.Scene();
  private readonly model: SkaterModel;
  /** The ghost's own, on every part of it: the live rider's materials are never touched */
  private readonly material = new THREE.MeshLambertMaterial({ color: TINT, emissive: TINT, emissiveIntensity: 0.18, transparent: true, opacity: 0 });
  private readonly riders = new Map<string, Promise<THREE.Object3D>>();
  /** The rider asked for last, and the one it has on */
  private wanted = '';
  private run: Recording | null = null;
  private skinOn = '';
  /** Drawn once already, so the graphics card has it: the first time costs a moment, best spent standing at the start */
  private warm = false;
  private readonly a = new Float64Array(WIDTH);
  private rowA: Int32Array | null = null;
  private rowB: Int32Array | null = null;
  private rowAt = -1;
  private readonly look: SkaterAnimState = {
    mode: 'riding', feet: new THREE.Vector3(), yaw: 0, speed: 0, maxSpeed: 1, isGrounded: true, shock: 0,
    trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0 },
    turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
    bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
    board: { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
  };
  private origin = { x: 0, y: 0, z: 0 };
  private readonly chest = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly sight = new THREE.Line3();

  constructor(scene: THREE.Scene, private readonly fresh: FreshRider) {
    this.root.name = 'ghost';
    this.root.visible = false;
    scene.add(this.root);
    this.model = new SkaterModel(this.root);
    this.paint();
  }

  get visible(): boolean { return this.root.visible && this.material.opacity > 0; }

  start(run: Recording | null, origin: { x: number; y: number; z: number }): void {
    this.run = run;
    this.origin = { x: origin.x, y: origin.y, z: origin.z };
    this.rowAt = -1;
    this.hide();
    if (run) this.model.setStance(run.stance === 'goofy' ? 'goofy' : 'regular');
  }

  hide(): void { this.root.visible = false; }

  /** Moves it to where it was this many seconds into its run. `eye` and `rider`: what it must not get in the way of */
  update(time: number, delta: number, eye: THREE.Vector3, rider: THREE.Vector3): void {
    const run = this.run;
    if (!run || time >= seconds(run)) { this.hide(); return; }
    this.dress(run);
    if (this.skinOn !== run.skin) return;

    const at = Math.max(0, time * HZ), i = Math.floor(at);
    if (i !== this.rowAt) {
      this.rowAt = i;
      this.rowA = run.rows.subarray(i * WIDTH, (i + 1) * WIDTH);
      this.rowB = run.rows.subarray((i + 1) * WIDTH, (i + 2) * WIDTH);
    }
    between(this.rowA!, this.rowB!, at - i, this.a);
    readRow(this.a, run.words, this.origin, this.look);
    const fall = fallIn(this.a, run.words);
    this.look.bail = fall && { ...fall, fall: fall.fall in FALLS ? fall.fall as FallId : 'stumble' };

    const opacity = this.opacityAt(eye, rider);
    if (opacity < 0) { this.hide(); return; }
    this.model.update(delta, this.look);
    this.material.opacity = opacity;
    this.root.visible = opacity > 0 || !this.warm;
    this.warm = true;
  }

  /** Points it had at that moment; after its end, what it finished with */
  scoreAt(time: number): number {
    const run = this.run;
    if (!run) return 0;
    const i = Math.floor(time * HZ);
    return i >= run.samples - 1 ? run.score : run.rows[Math.max(0, i) * WIDTH + C.score];
  }

  /** Below zero when it is too far off to pose at all */
  private opacityAt(eye: THREE.Vector3, rider: THREE.Vector3): number {
    this.chest.copy(this.look.feet).setY(this.look.feet.y + CHEST);
    if (this.chest.distanceTo(rider) > FAR) return -1;
    this.sight.set(eye, this.target.copy(rider).setY(rider.y + CHEST));
    const d = this.sight.closestPointToPoint(this.chest, true, this.target).distanceTo(this.chest);
    return OPACITY * THREE.MathUtils.clamp((d - NEAR) / (FULL - NEAR), 0, 1);
  }

  /** Puts the rider of the recording on, once. Copies are kept, so a restart builds nothing */
  private dress(run: Recording): void {
    if (this.wanted === run.skin) return;
    const skin = this.wanted = run.skin;
    let rider = this.riders.get(skin);
    if (!rider) this.riders.set(skin, rider = this.fresh(skin));
    rider.then((root) => {
      if (this.wanted !== skin) return;
      this.model.setCharacter(root, false);
      this.paint();
      this.skinOn = skin;
      this.warm = false;
    }).catch((e) => console.warn('[ghost] no rider for it', e));
  }

  private paint(): void {
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = this.material;
      mesh.castShadow = mesh.receiveShadow = false;
    });
  }
}
