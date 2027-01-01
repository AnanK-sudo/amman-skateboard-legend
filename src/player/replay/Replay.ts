import * as THREE from 'three';
import type { SkaterAnimState } from '../SkaterModel';
import { ReplayCamera, type Shot } from './ReplayCamera';
import type { Prop, ReplayTape, Take } from './ReplayTape';

/** The rider's springs need this long to be where they were, seconds, in steps of this */
const SETTLE = 0.5;
const SETTLE_STEP = 1 / 30;
/** How far the tripod looks ahead for a place to stand, and how often */
const AHEAD = 2.4;
const AHEAD_STEP = 0.3;
const MIDDLE = 0.9;

export interface Model {
  group: THREE.Object3D;
  update(delta: number, look: SkaterAnimState): void;
  eyes(head: THREE.Vector3, body: THREE.Quaternion, turn: number): boolean;
  headless: boolean;
}

/** What is heard and thrown up again while it plays */
export interface ReplayEffects {
  pop(): void;
  flip(): void;
  land(at: THREE.Vector3): void;
  fall(): void;
  grinding(dt: number, look: SkaterAnimState): void;
}

const blank = (): SkaterAnimState => ({
  mode: 'riding', feet: new THREE.Vector3(), yaw: 0, speed: 0, maxSpeed: 1, isGrounded: true, shock: 0,
  trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0 },
  turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
  bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
  board: { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
});

/** Plays a take with the game's own rider, while the game stands still */
export class Replay {
  readonly look = blank();
  take: Take | null = null;
  time = 0;
  speed = 1;
  playing = false;
  private cars: readonly Prop[] = [];
  /** Where the cars stood when the game stopped */
  private parked: [number, number, number][] = [];
  private was = { grounded: true, trick: 'none', mode: 'riding' };
  private readonly ahead = blank();
  private readonly shot: Shot = { middle: new THREE.Vector3(), feet: new THREE.Vector3(), yaw: 0, board: new THREE.Quaternion(), head: null };
  private readonly head = { at: new THREE.Vector3(), way: new THREE.Quaternion() };

  constructor(private readonly tape: ReplayTape, private readonly model: Model, readonly camera: ReplayCamera, private readonly effects: ReplayEffects) {}

  /** False when there is nothing to show */
  open(cars: readonly Prop[]): boolean {
    this.take = this.tape.take();
    if (!this.take) return false;
    this.cars = cars;
    this.parked = cars.map((c) => [c.position.x, c.position.z, c.rotation.y]);
    this.playing = true;
    this.seek(this.take.from);
    return true;
  }

  /** Everything back to where the game stopped */
  close(): void {
    // Through the whole of a fall under way, so that the body lies as it did
    this.settle(this.tape.now);
    this.cars.forEach((c, i) => { [c.position.x, c.position.z, c.rotation.y] = this.parked[i]; });
    this.model.headless = false;
    this.playing = false;
    this.take = null;
  }

  get middle(): THREE.Vector3 { return this.shot.middle; }
  get ended(): boolean { return this.take !== null && this.time >= this.take.to; }

  seek(time: number): void {
    const { from, to } = this.take!;
    this.time = Math.max(from, Math.min(to, time));
    this.settle(this.time);
    this.camera.cut();
  }

  /** dt: real seconds */
  update(dt: number, cam: THREE.PerspectiveCamera): void {
    const { take } = this;
    if (!take) return;
    if (this.playing) {
      const step = Math.min(dt * this.speed, take.to - this.time), from = this.look.feet.clone();
      this.time += step;
      this.show(step);
      this.hearAndSee(step);
      // Across a jump to another place
      if (from.distanceTo(this.look.feet) > 3) this.camera.cut();
      if (this.time >= take.to - 1e-6) { this.time = take.to; this.playing = false; }
    }
    this.aim(dt, cam);
  }

  private aim(dt: number, cam: THREE.PerspectiveCamera): void {
    const { shot, look, model } = this;
    shot.feet.copy(look.feet);
    shot.middle.set(0, MIDDLE, 0).applyQuaternion(model.group.quaternion).add(look.feet);
    shot.yaw = look.yaw;
    shot.board.copy(model.group.quaternion);
    shot.head = model.eyes(this.head.at, this.head.way, look.spinAngle) ? this.head : null;
    model.headless = this.camera.view === 'eyes' && shot.head !== null;
    this.camera.update(dt, cam, shot, () => this.path());
  }

  /** The middle of the rider over the next seconds */
  private path(): THREE.Vector3[] {
    const out: THREE.Vector3[] = [], end = Math.min(this.take!.to, this.time + AHEAD);
    for (let t = this.time + AHEAD_STEP; t <= end; t += AHEAD_STEP) {
      this.tape.read(t, this.ahead);
      out.push(this.ahead.feet.clone().setY(this.ahead.feet.y + MIDDLE));
    }
    return out;
  }

  private show(step: number): void {
    this.tape.read(this.time, this.look);
    this.model.update(step, this.look);
    this.tape.readCars(this.time, this.cars);
  }

  /** The body depends on the moments before: run up to this one, and to a fall from before it began */
  private settle(time: number): void {
    const fell = this.tape.fallStart(time), from = Math.max(0, Math.min(time - SETTLE, fell === null ? Infinity : fell - 0.1));
    for (let t = from; t < time; t += SETTLE_STEP) {
      this.tape.read(t, this.look);
      this.model.update(SETTLE_STEP, this.look);
    }
    this.tape.read(time, this.look);
    this.model.update(SETTLE_STEP, this.look);
    this.tape.readCars(time, this.cars);
    this.remember();
  }

  private remember(): void { this.was = { grounded: this.look.isGrounded, trick: this.look.trick, mode: this.look.mode }; }

  private hearAndSee(step: number): void {
    const { look, was, effects } = this, riding = look.mode === 'riding';
    if (riding) {
      if (was.grounded && !look.isGrounded) effects.pop();
      if (!was.grounded && look.isGrounded) effects.land(look.feet);
      if (look.trick !== was.trick && look.trick !== 'none') effects.flip();
    } else if (look.mode === 'bailing' && was.mode === 'riding') effects.fall();
    effects.grinding(step, look);
    this.remember();
  }
}
