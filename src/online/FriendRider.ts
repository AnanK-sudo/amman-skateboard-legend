import * as THREE from 'three';
import { SkaterModel, type SkaterAnimState } from '@/player/SkaterModel';
import { FALLS, type FallId } from '@/player/bail/falls';
import type { FreshRider } from '@/player/ghost/GhostPlayer';
import { WIDTH, between, fallIn, readRow } from '@/player/ghost/channels';
import { WORDS, type Hello, type Sample } from './wire';

/** Shown this far in the past, in milliseconds, so the next moment is nearly always here already */
export const BEHIND = 160;
/** Further out than this from now, it jumps there instead of catching up */
const LOST = 700;
const FAR = 170;
/** Seconds without news after which they are in a menu or gone, and no longer stand there */
const SILENT = 4;
/** From this far on a mark hangs over them */
const MARKED = 9;
const ORIGIN = { x: 0, y: 0, z: 0 };

const still = (): SkaterAnimState => ({
  mode: 'riding', feet: new THREE.Vector3(), yaw: 0, speed: 0, maxSpeed: 1, isGrounded: true, shock: 0,
  trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0 },
  turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
  bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
  board: { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
});

/** The friend's skater as their game tells it. Only a picture: the two cannot bump into each other */
export class FriendRider {
  readonly root = new THREE.Scene();
  private readonly model: SkaterModel;
  private readonly samples: Sample[] = [];
  private readonly mark = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0x4fd1c5, toneMapped: false }));
  private clock = 0;
  private silent = 0;
  private dressed = '';
  private readonly row = new Float64Array(WIDTH);
  private readonly told = still();
  readonly look = still();

  constructor(scene: THREE.Scene, private readonly fresh: FreshRider) {
    this.root.name = 'friend';
    this.root.visible = false;
    scene.add(this.root);
    this.model = new SkaterModel(this.root);
    this.mark.name = 'friend-mark';
    this.root.add(this.mark);
  }

  /** They are riding now, near or far */
  get live(): boolean { return this.samples.length > 0 && this.silent < SILENT; }

  /** Where they last said they were, also while this game stands still */
  get spot(): { x: number; y: number; z: number; yaw: number } | null {
    const last = this.samples[this.samples.length - 1];
    if (!last) return null;
    this.row.set(last.row);
    readRow(this.row, WORDS, ORIGIN, this.told);
    return { ...this.told.feet, yaw: this.told.yaw };
  }

  dress({ skin, stance, deck, worn }: Hello): void {
    this.model.setStance(stance);
    this.model.setDeck(deck);
    this.model.setGear(worn);
    if (this.dressed === skin) return;
    this.dressed = skin;
    this.fresh(skin).then((root) => { if (this.dressed === skin) this.model.setCharacter(root, false); }).catch((e) => console.warn('[friend] no rider', e));
  }

  add(s: Sample): void {
    const last = this.samples[this.samples.length - 1];
    if (last && s.t <= last.t) return;
    if (!last) this.clock = s.t - BEHIND;
    this.samples.push(s);
    this.silent = 0;
    if (this.samples.length > 60) this.samples.shift();
  }

  update(delta: number, eye: THREE.Vector3): void {
    const last = this.samples[this.samples.length - 1];
    if (!last || !this.model.loaded) { this.root.visible = false; return; }
    this.clock += delta * 1000;
    this.silent += delta;
    const off = last.t - BEHIND - this.clock;
    // Runs a touch faster or slower to stay as far behind as it should
    this.clock = Math.abs(off) > LOST ? last.t - BEHIND : Math.min(this.clock + off * Math.min(1, 2 * delta), last.t);
    while (this.samples.length > 2 && this.samples[1].t <= this.clock) this.samples.shift();
    const a = this.samples[0], b = this.samples[1] ?? a;
    const f = b.t > a.t ? THREE.MathUtils.clamp((this.clock - a.t) / (b.t - a.t), 0, 1) : 0;
    between(f >= 1 ? b.row : a.row, b.row, f >= 1 ? 0 : f, this.row);
    readRow(this.row, WORDS, ORIGIN, this.look);
    const fall = fallIn(this.row, WORDS);
    this.look.bail = fall && { ...fall, fall: fall.fall in FALLS ? fall.fall as FallId : 'stumble' };
    const away = this.look.feet.distanceTo(eye);
    this.root.visible = this.silent < SILENT && away < FAR;
    this.mark.visible = away > MARKED;
    this.mark.position.copy(this.look.feet).y += 2.3;
    this.mark.scale.setScalar(Math.max(1, away / 25));
    if (this.root.visible) this.model.update(delta, this.look);
  }

  hide(): void { this.root.visible = false; }

  leave(): void {
    this.samples.length = 0;
    this.root.visible = false;
  }
}
