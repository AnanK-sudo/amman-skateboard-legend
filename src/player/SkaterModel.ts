import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TRICKS } from './tricks/catalog';
import type * as CANNON from 'cannon-es';
import type { TrickAnim } from './Skater';
import type { PushPhase } from './anim/PushCycle';
import type { Mode } from './RiderMode';
import type { BailView } from './bail/BailBody';
import { FallPoser, type FallFrame } from './bail/FallPoser';
import { AnimStateMachine, type PoseFrame } from './anim/AnimStateMachine';
import { Rig } from './anim/Rig';
import { wallToward } from './physicsRays';
import { solveTwoBone } from './anim/FootIK';
import { bodyTurn } from './tricks/moves';
import { STANCE_YAW, stanceSign, type Stance } from './anim/mirror';
import { easeInOut } from './anim/tricks';
import { gripOf, gripPoint, type Spot } from './anim/grips';
import { WALK, walkFoot, type FootStep } from './anim/walkCycle';
import { BOARD, buildBoard, type BoardRig } from './board/BoardMesh';
import { litMaterial } from '@/shaders/GraffitiMaterial';
import { rimLit } from '@/shaders/rim';
import { assetUrl } from '@/core/assetUrl';
import { deckById } from '../world/decks';
import { makeGear, type Made } from './gear/models';
import { gearById, type Worn } from '@/progression/shop/items';
import { coffeeBag } from '@/world/objects/CoffeeCart';

export interface SkaterAnimState {
  mode: Mode;
  /** Feet position and heading of the body */
  feet: THREE.Vector3;
  yaw: number;
  speed: number;
  maxSpeed: number;
  isGrounded: boolean;
  shock: number;
  trick: TrickAnim;
  trickProgress: number;
  /** A K move turning the body while `trick` is the board flipping under it, see Skater.somersault */
  somersault?: { id: string; t: number } | null;
  pushState: { phase: PushPhase; phaseT: number; contactTravel: number; stride: number };
  turn: number;
  braking: boolean;
  grinding: boolean;
  grindType: string | null;
  crouch: number;
  airTuck?: number;
  /** An air off a pipe, see Skater.vertAir */
  vertAir?: { t: number; turn: number } | null;
  powerslide?: number;
  manualBalance: number | null;
  grindBalance?: number | null;
  /** Signed radians of spin this air */
  spinAngle: number;
  fakie: boolean;
  /** Surface tilt under the board along the heading, radians, positive nose up */
  slopePitch: number;
  /** Surface tilt across the heading, radians, positive with the right side lower */
  slopeRoll: number;
  /** The fall to draw while bailing */
  bail: BailView | null;
  mountProgress: number;
  walkSpeed: number;
  stridePhase: number;
  /** The free board while not riding */
  board: { position: THREE.Vector3; yaw: number; pitch: number; roll: number; wheelsUp: boolean; speed: number };
}

const ANKLE_H     = WALK.ANKLE;   // ankle bone above the sole
const HEEL_OFFSET = 0.04;    // ankle sits behind the toes, toward the heel edge
const PLANT_SIDE  = 0.24;    // push foot lands this far out on the toe side
const PLANT_AHEAD = 0.25;    // and just ahead of the front truck
const HIP_WIDTH   = 0.1;
const UP = new THREE.Vector3(0, 1, 0);
/** Height a somersault turns about */
const BODY_CENTRE = 0.85;
/** Nobody turns faster than this, radians a second */
const FASTEST_TURN = 25;
/** Most the body leans into a turn, radians, at this speed and over, and how fast it goes over */
const LEAN = { most: 0.3, at: 11, rate: 9 };
/** The rider leans back from a wall their head would be in: air left between, most lean in radians, and how fast they straighten again */
const SHY = { gap: 0.05, most: 0.6, rate: 6 };
/** Nor rides faster than this, metres a second */
const FASTEST_TRAVEL = 40;
/** The wrist sits this far above the coping */
const HAND_ABOVE = 0.07;

/** Reaching for the board: how much of the arm is used, the furthest the hips go down for it, air left under the seat, the furthest the back bends, a finger joint, and how fast a hand that lets go early comes off */
const GRAB = { arm: 0.97, drop: 0.34, air: 0.03, bend: 1.7, curl: 0.75, rate: 8 };
const HANDS = ['front', 'back'] as const;
/** In a flip the hips stay this share of a leg above the feet, once the feet are this far up off the board, metres */
const LEG_FOLD = { least: 0.42, lift: 0.14 };

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _e1 = new THREE.Euler();
const _q2 = new THREE.Quaternion();

/** The original skater: FBX in centimetres, scaled to meters and stood on its soles */
export async function loadOriginalSkater(): Promise<THREE.Object3D> {
  const fbx = await new FBXLoader().loadAsync(assetUrl('models/skater.fbx'));
  fbx.scale.setScalar(0.01);
  fbx.animations = [];
  fbx.updateMatrixWorld(true);
  fbx.position.y -= new THREE.Box3().setFromObject(fbx).min.y;
  // Lit like the riders from the library
  fbx.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const dress = (m: THREE.Material) => rimLit(litMaterial(m));
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(dress) : dress(mesh.material);
    mesh.receiveShadow = true;
  });
  return fbx;
}

export class SkaterModel {
  readonly group: THREE.Group;
  /** Spins and grind turns: body only; the board follows it while riding */
  private pivot: THREE.Group;
  /** Turns the body sideways for the stance */
  private stanceRoot: THREE.Group;
  /** Bail falls, turned about the hips by the FallPoser */
  private bodyTilt: THREE.Group;
  /** The board lives in the scene so it can leave the rider */
  private boardRoot: THREE.Group;
  private boardGroup: THREE.Group;
  private readonly grips: Record<'front' | 'back', { spot: Spot; weight: number; wrist: THREE.Vector3; left: THREE.Vector3; out: THREE.Vector3; closed: boolean }> = {
    front: { spot: 'toe', weight: 0, wrist: new THREE.Vector3(), left: new THREE.Vector3(), out: new THREE.Vector3(), closed: false }, back: { spot: 'toe', weight: 0, wrist: new THREE.Vector3(), left: new THREE.Vector3(), out: new THREE.Vector3(), closed: false },
  };
  /** Pitch and lift; the feet follow this */
  private boardPitch: THREE.Group;
  /** Flips, shove-its, wraps and carve roll; the feet do not follow this */
  private boardFlip: THREE.Group;
  private board: BoardRig;
  private frontMarker = new THREE.Object3D();
  private backMarker  = new THREE.Object3D();

  private machine = new AnimStateMachine();
  private rig: Rig | null = null;
  private readonly rigs = new WeakMap<THREE.Object3D, Rig>();
  private character: THREE.Object3D | null = null;
  private tintMaterials: THREE.MeshStandardMaterial[] = [];
  private tint: number | null = null;
  private baseStance: Stance = 'regular';
  private stance: Stance = 'regular';
  private frame: PoseFrame | null = null;
  private readonly fallPoser = new FallPoser();
  private falling = false;
  private lastFacing = 0;
  private turning = 0;
  private leaning = 0;
  /** Lean away from a wall, world axis times radians */
  private readonly shying = new THREE.Vector3();
  /** Radians the rider has turned over the board */
  private bodyYaw = 0;
  /** Hippie jump: height of the ground the board rolls on, and metres it is below the rider */
  private rollsAt = 0;
  private below = 0;
  /** Metres this rider needs to be higher in a handplant for their arm to be nearly straight */
  private plantLift = 0;
  private bag: THREE.Group | null = null;
  private bagOn = false;
  private worn: Worn = {};
  /** What hangs on this rider now */
  private gear: THREE.Object3D[] = [];
  private _loaded = false;

  /** For the pose lab: poses without weight, as they were before the springs */
  set stiff(on: boolean) { this.machine.stiff = on; }

  /** What this rider's falls can hit. Left out, as for a ghost, falls play as authored */
  solid: CANNON.World | null = null;
  private readonly travel = new THREE.Vector3();
  private readonly lastFeet = new THREE.Vector3();

  get loaded() { return this._loaded; }
  /** Middle of the board as drawn, in the world */
  boardAt(out: THREE.Vector3): THREE.Vector3 { return this.boardFlip.getWorldPosition(out); }
  get cameraMoment(): boolean { return this.frame?.cameraMoment ?? false; }
  /** +1 when the chest faces the right of travel (regular), -1 for goofy */
  get chestSide(): number { return stanceSign(this.stance); }

  /** Head height of this rider standing straight, metres; null with no model yet */
  get tall(): number | null { return this.rig?.tall ?? null; }

  /** For the rider's own view: where the head is, how board and body lie (nose along +Z). False with no model yet */
  eyes(head: THREE.Vector3, body: THREE.Quaternion, turn: number): boolean {
    const bone = this.character?.getObjectByName('mixamorigHead');
    if (!bone) return false;
    bone.getWorldPosition(head);
    body.copy(this.group.quaternion).multiply(_q1.setFromAxisAngle(UP, turn));
    return true;
  }

  /** The head is folded away while the camera is in it */
  set headless(on: boolean) { this.character?.getObjectByName('mixamorigHead')?.scale.setScalar(on ? 0.001 : 1); }

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    // Heading first, then the slope under the board: pitch about the rider's side axis, roll about the heading
    this.group.rotation.order = 'YXZ';
    scene.add(this.group);

    this.pivot = new THREE.Group();
    this.pivot.name = 'trickPivot';
    this.pivot.rotation.order = 'YXZ';
    this.group.add(this.pivot);

    this.stanceRoot = new THREE.Group();
    this.stanceRoot.name = 'stanceRoot';
    this.pivot.add(this.stanceRoot);

    this.bodyTilt = new THREE.Group();
    this.stanceRoot.add(this.bodyTilt);

    // Board frame: long axis is boardFlip local X with the nose at -X; boardRoot travels +Z
    this.boardRoot = new THREE.Group();
    this.boardRoot.name = 'boardRoot';
    scene.add(this.boardRoot);
    this.boardGroup = new THREE.Group();
    this.boardGroup.rotation.y = Math.PI / 2;
    this.boardRoot.add(this.boardGroup);
    this.boardPitch = new THREE.Group();
    this.boardGroup.add(this.boardPitch);
    this.boardFlip = new THREE.Group();
    this.boardFlip.name = 'boardFlip';
    this.boardPitch.add(this.boardFlip);
    this.board = buildBoard(deckById('default'));
    this.boardFlip.add(this.board.root);
    this.boardPitch.add(this.frontMarker, this.backMarker);
    this.setStance('regular');
  }

  /** Puts a rider on the board; a character seen before keeps its rig, whose rest pose its bones no longer hold */
  setCharacter(root: THREE.Object3D, tintable: boolean): void {
    // Rig first: it throws on a skeleton without the driven bones, and the current rider must survive that
    const rig = this.rigs.get(root) ?? new Rig(root);
    this.rigs.set(root, rig);
    if (this.character) this.bodyTilt.remove(this.character);
    this.character = root;
    this.tintMaterials = [];
    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      // Its bounds are taken once, in the first pose it is seen in: rolling out of that pose it would blink away
      mesh.frustumCulled = false;
      if (!tintable) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if ((m as THREE.MeshStandardMaterial).color) this.tintMaterials.push(m as THREE.MeshStandardMaterial);
      }
    });
    if (this.tint !== null) this.setBodyColor(this.tint);
    this.bodyTilt.add(root);
    root.updateMatrixWorld(true);
    this.rig = rig;
    rig.setStance(this.stance);
    this.wearBag();
    this.dress();
    this._loaded = true;
  }

  setStance(stance: Stance): void {
    this.baseStance = stance;
    this.applyStance(stance);
  }

  /** The square bag of somebody who delivers */
  setBag(on: boolean): void {
    if (on) this.bag ??= coffeeBag();
    this.bagOn = on;
    this.wearBag();
    this.dress();
  }

  /** Things from the shop */
  setGear(worn: Worn): void {
    this.worn = { ...worn };
    this.dress();
  }

  private dress(): void {
    for (const g of this.gear) g.removeFromParent();
    this.gear = [];
    const rig = this.rig;
    if (!rig) return;
    for (const id of Object.values(this.worn)) {
      // One thing on the back at a time, and work comes first
      if (!id || (this.bagOn && gearById(id)?.place === 'back')) continue;
      const made: Made | null = makeGear(id, rig.fit('head'), rig.fit('neck'));
      if (!made) continue;
      rig.wear(made.joint, made.thing, ...made.at);
      this.gear.push(made.thing);
    }
  }

  private wearBag(): void {
    if (!this.bag) return;
    if (this.bagOn && this.rig) this.rig.wear('spine2', this.bag, 0, 0.03, -0.21);
    else this.bag.removeFromParent();
  }

  setDeck(id: string): void { this.board.setDeck(deckById(id)); }

  /** Tints the original skater (Customize presets); textured riders keep their own colours */
  setBodyColor(hex: number): void {
    this.tint = hex;
    for (const m of this.tintMaterials) m.color.setHex(hex);
  }

  private applyStance(stance: Stance): void {
    this.stance = stance;
    const heel = HEEL_OFFSET * stanceSign(stance);
    this.frontMarker.position.set(-BOARD.TRUCK_X, BOARD.DECK_TOP + ANKLE_H, heel);
    this.backMarker.position.set(BOARD.TRUCK_X, BOARD.DECK_TOP + ANKLE_H, heel);
    this.rig?.setStance(stance);
  }

  update(delta: number, state: SkaterAnimState) {
    const bail = state.mode === 'bailing' ? state.bail : null;
    // Before the stance, which a landing can flip on the same frame
    if (bail && !this.falling && this.rig) this.fallPoser.begin(this.fallFrame(this.rig, state), this.solid && this.travel);
    this.falling = bail !== null;
    this.feelTravel(state, delta);

    // Riding fakie looks exactly like the opposite stance
    const effective: Stance = state.fakie === (this.baseStance === 'regular') ? 'goofy' : 'regular';
    if (effective !== this.stance) this.applyStance(effective);
    const sign = stanceSign(this.stance);
    const riding = state.mode === 'riding';

    this.feelTurn(state, riding, delta);
    const f = this.machine.update(delta, {
      mode: state.mode, speed: state.speed, maxSpeed: state.maxSpeed, grounded: state.isGrounded,
      pushPhase: state.pushState.phase, turn: state.turn, braking: state.braking,
      grinding: state.grinding, grindType: state.grindType,
      bail, mountProgress: state.mountProgress,
      walkSpeed: state.walkSpeed, stridePhase: state.stridePhase,
      trick: state.trick, trickProgress: state.trickProgress, shock: state.shock, crouch: state.crouch, airTuck: state.airTuck,
      manualBalance: state.manualBalance, grindBalance: state.grindBalance, stance: this.stance,
      slope: state.slopePitch, vertAir: state.vertAir, powerslide: state.powerslide,
      turning: this.turning,
    });
    this.frame = f;

    this.group.position.copy(state.feet);
    // Local +Z is forward, so a nose-up pitch is a negative turn about X; local -X is the right side
    this.group.rotation.set(-state.slopePitch, state.yaw, state.slopeRoll);
    const turn = !riding ? bodyTurn('none', 0) : state.somersault ? bodyTurn(state.somersault.id, state.somersault.t) : bodyTurn(state.trick, state.trickProgress);
    const heading = riding ? state.spinAngle + f.grindYaw * Math.PI * 2 * sign : 0;
    // The nose points along the pivot's +Z
    const slide = riding ? -f.grindSlide : 0;
    // Somersaults go about the middle of the body: the way it is heading for a flip, over its side for a lay-over
    this.pivot.quaternion.setFromEuler(_e1.set(-turn.pitch, 0, turn.roll, 'XYZ')).multiply(_q1.setFromAxisAngle(UP, heading));
    this.pivot.position.set(0, -BODY_CENTRE, 0).applyQuaternion(this.pivot.quaternion);
    this.pivot.position.x += Math.sin(heading) * slide;
    this.pivot.position.y += BODY_CENTRE + turn.raise + this.plantLift * turn.plant;
    this.pivot.position.z += Math.cos(heading) * slide;
    this.bodyYaw = turn.body * sign;
    // In a fall the poser turns the body from however it was riding
    const stand = bail ? 0 : f.stand;
    this.stanceRoot.rotation.y = stand * (STANCE_YAW[this.stance] + f.bodyYaw * sign) + this.bodyYaw;
    this.stanceRoot.position.y = BOARD.DECK_TOP * stand;
    this.stanceRoot.position.z = riding ? -f.hipShift : 0;
    this.bodyTilt.position.set(0, 0, 0);
    this.bodyTilt.quaternion.identity();
    this.lean(state, riding && !bail, delta);

    if (state.isGrounded) this.rollsAt = state.feet.y;
    this.below = riding && state.trick === 'hippie' ? Math.max(0, state.feet.y - this.rollsAt) : 0;
    this.placeBoard(f, state, sign, delta);

    if (!this.rig) return;
    this.rig.applyPose(f.joints);
    this.rig.setHipDrop(f.hipDrop);
    this.group.updateMatrixWorld(true);
    this.boardRoot.updateMatrixWorld(true);
    // A trick that turns the body over has its own way past a wall
    if (!bail && turn.pitch === 0 && turn.roll === 0) this.shyFromWall(delta);
    else this.shying.set(0, 0, 0);

    if (bail) { this.fallPoser.apply(bail, this.fallFrame(this.rig, state), this.solid && { world: this.solid, dt: delta }); return; }
    if (f.state === 'walk') {
      this.walkFoot('front', state);
      this.walkFoot('back', state);
      return;
    }
    if (f.state === 'mount') {
      this.mountFoot('front', state);
      this.mountFoot('back', state);
      return;
    }
    this.clearLegs(f, state);
    this.holdBoard(state, f, delta);
    this.rideFoot('front', f, state);
    this.rideFoot('back', f, state);
    this.closeHands();
    if (turn.plant > 0) this.plantHand(state.somersault?.id === 'eggplant' || state.trick === 'eggplant' ? 'front' : 'back', state.feet, turn.plant, delta);
    else this.plantLift = 0;
  }

  /** With the feet up off a flipping board, the body goes up too: the knees fold only so far, or a short rider's foot ends in their own hips */
  private clearLegs(f: PoseFrame, state: SkaterAnimState): void {
    if (f.state === 'grind' || !TRICKS[state.trick]?.flip) return;
    const rig = this.rig!, { upper, lower } = rig.legLengths(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.pivot.getWorldQuaternion(_q1));
    let raise = 0;
    for (const limb of ['front', 'back'] as const) {
      const off = THREE.MathUtils.smoothstep(limb === 'front' ? f.frontLift : f.backLift, 0, LEG_FOLD.lift);
      const gap = rig.hipWorld(limb, new THREE.Vector3()).sub(this.footTarget(limb, f)).dot(up);
      raise = Math.max(raise, off * ((upper + lower) * LEG_FOLD.least - gap));
    }
    if (raise <= 0) return;
    rig.setHipDrop(f.hipDrop - raise);
    this.group.updateMatrixWorld(true);
  }

  /** Which hands are on the board and where. The hips go down as far as the arm is short, before the feet are placed */
  private holdBoard(state: SkaterAnimState, f: PoseFrame, delta: number): void {
    const rig = this.rig!, { upper, lower } = rig.armLengths(), reach = (upper + lower) * GRAB.arm;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.bodyTilt.getWorldQuaternion(_q1));
    let drop = 0, held = 0;
    for (const hand of HANDS) {
      const g = this.grips[hand], want = f.state === 'grind' ? null : gripOf(state.trick, state.trickProgress, hand);
      if (want) { g.spot = want.spot; g.weight = want.weight; } else g.weight = Math.max(0, g.weight - GRAB.rate * delta);
      if (g.weight <= 0) continue;
      held = Math.max(held, g.weight);
      if (want) {
        const { wrist, out } = gripPoint(g.spot, hand, rig.hand), side = this.stance === 'regular' ? 1 : -1;
        this.boardFlip.localToWorld(g.wrist.set(wrist[0], wrist[1], wrist[2] * side));
        g.out.set(out[0], out[1], out[2] * side).applyQuaternion(this.boardFlip.getWorldQuaternion(_q2));
        this.bodyTilt.worldToLocal(g.left.copy(g.wrist));
      } else this.bodyTilt.localToWorld(g.wrist.copy(g.left)); // Let go: from where it was on the body, however the board moves on
      // Straight down by d, the shoulder is an arm's length from the board
      const gap = rig.shoulderWorld(hand, new THREE.Vector3()).sub(g.wrist), high = gap.dot(up), beside = gap.lengthSq() - high * high;
      drop = Math.max(drop, g.weight * Math.min(GRAB.drop, high - Math.sqrt(Math.max(0, reach * reach - beside))));
    }
    if (held <= 0) return;
    // Not through the deck, where a short rider's tuck alone would take them: what the hips cannot give, the back does
    const deck = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0).applyQuaternion(this.boardFlip.getWorldQuaternion(_q2)), this.boardFlip.localToWorld(new THREE.Vector3(0, BOARD.DECK_TOP, 0)));
    const level = Math.max(0.3, deck.normal.dot(up)), tilt = Math.sqrt(1 - Math.min(1, level * level)) * rig.seat;
    const room = (rig.hipsOver(deck) - rig.seat - tilt - GRAB.air) / level;
    rig.setHipDrop(f.hipDrop + Math.min(drop, room < 0 ? room * held : room));
    this.group.updateMatrixWorld(true);
    for (const hand of HANDS) if (this.grips[hand].weight > 0) rig.leanTo(hand, this.grips[hand].wrist, reach, GRAB.bend, this.grips[hand].weight);
  }

  private closeHands(): void {
    const rig = this.rig!, { upper, lower } = rig.armLengths();
    for (const hand of HANDS) {
      const g = this.grips[hand];
      if (g.weight <= 0) { if (g.closed) { rig.closeFingers(hand, _v1, 0); g.closed = false; } continue; }
      // The elbow goes back and out past its own side of the body, clear of the knees
      const away = new THREE.Vector3(0, 0, hand === 'front' ? 1 : -1).applyQuaternion(this.pivot.getWorldQuaternion(_q1));
      const pole = this.pole().negate().addScaledVector(away, 0.9).normalize();
      const { knee: elbow, ankle: wrist } = solveTwoBone(rig.shoulderWorld(hand, new THREE.Vector3()), g.wrist, pole, upper, lower);
      rig.aimArm(hand, elbow, wrist, pole, g.weight);
      // Fingers over the edge and round under it
      const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.boardFlip.getWorldQuaternion(_q1));
      const round = new THREE.Vector3().crossVectors(g.out, down).normalize();
      rig.pointHand(hand, down.addScaledVector(g.out, -0.2).normalize(), g.weight);
      rig.closeFingers(hand, round, GRAB.curl * g.weight);
      g.closed = true;
    }
  }

  /** Into the turn, about the feet: the faster, the further, as on a bicycle. The feet stay on the board */
  private lean(state: SkaterAnimState, riding: boolean, delta: number): void {
    const carving = riding && state.isGrounded && !state.grinding && !state.powerslide;
    const want = carving ? state.turn * LEAN.most * Math.min(1, state.speed / LEAN.at) : 0;
    this.leaning = riding ? this.leaning + (want - this.leaning) * (1 - Math.exp(-LEAN.rate * delta)) : 0;
    if (Math.abs(this.leaning) < 1e-4) return;
    // About the way the board points, seen from a body standing sideways on it. Turning left leans to +X
    _v1.set(0, 0, 1).applyAxisAngle(UP, -this.stanceRoot.rotation.y);
    this.bodyTilt.quaternion.setFromAxisAngle(_v1, -this.leaning);
  }

  /** The ride stops a body's width from a wall, but a crouch or a push puts the head further out than that: lean it back out, about the feet */
  private shyFromWall(delta: number): void {
    if (!this.solid) return;
    const up = _v1.copy(UP).applyQuaternion(this.group.quaternion), head = new THREE.Vector3(), feet = this.group.position;
    const size = this.rig!.headBall(head) + SHY.gap, tall = Math.max(0.5, _v2.subVectors(head, feet).dot(up));
    const spine = up.clone().multiplyScalar(tall).add(feet), out = head.clone().sub(spine), far = out.length();
    const want = new THREE.Vector3();
    if (far > 1e-3) {
      const wall = wallToward(this.solid, spine, head.clone().addScaledVector(out, size / far));
      // How deep the head is in it, square to the wall
      const deep = wall ? size - _v2.subVectors(head, wall.at).dot(wall.normal) : 0;
      if (wall && deep > 0) want.crossVectors(up, wall.normal).normalize().multiplyScalar(Math.min(SHY.most, Math.asin(Math.min(1, deep / tall))));
    }
    // Away at once, back gently
    if (want.length() >= this.shying.length()) this.shying.copy(want);
    else this.shying.lerp(want, 1 - Math.exp(-SHY.rate * delta));
    const by = this.shying.length();
    if (by < 1e-4) return;
    const axis = _v2.copy(this.shying).divideScalar(by).applyQuaternion(this.stanceRoot.getWorldQuaternion(_q2).invert());
    this.bodyTilt.quaternion.premultiply(_q1.setFromAxisAngle(axis, by));
    this.group.updateMatrixWorld(true);
  }

  /** The speed a fall starts with: from the frame before, as the hit itself has already taken it away */
  private feelTravel(state: SkaterAnimState, delta: number): void {
    if (delta <= 0) return;
    _v1.subVectors(state.feet, this.lastFeet).divideScalar(delta);
    this.lastFeet.copy(state.feet);
    // Being put somewhere else is no movement
    if (_v1.length() < FASTEST_TRAVEL) this.travel.copy(_v1);
  }

  /** How fast the body turns, steering and spinning together. Worked out here, so a ghost has it too */
  private feelTurn(state: SkaterAnimState, riding: boolean, delta: number): void {
    const facing = state.yaw + (riding ? state.spinAngle : 0), by = facing - this.lastFacing;
    this.lastFacing = facing;
    if (!riding || delta <= 0) { this.turning = 0; return; }
    const rate = Math.atan2(Math.sin(by), Math.cos(by)) / delta;
    // Landing fakie and being put somewhere else turn the heading at once, which is no movement
    if (Math.abs(rate) < FASTEST_TURN) this.turning += (rate - this.turning) * (1 - Math.exp(-25 * delta));
  }

  /** A hand holds the coping, which is where the feet left it */
  private plantHand(hand: 'front' | 'back', lip: THREE.Vector3, weight: number, delta: number): void {
    const rig = this.rig!;
    const shoulder = rig.shoulderWorld(hand, new THREE.Vector3());
    const { upper, lower } = rig.armLengths();
    // Riders come in many sizes: settle onto the height that suits this arm
    this.plantLift += (lip.y + HAND_ABOVE + (upper + lower) * 0.92 - shoulder.y) * Math.min(1, 10 * delta);
    const pole = this.pole().negate();
    const { knee: elbow, ankle: wrist } = solveTwoBone(shoulder, lip.clone().addScaledVector(UP, HAND_ABOVE), pole, upper, lower);
    rig.aimArm(hand, elbow, wrist, pole, weight);
  }

  private fallFrame(rig: Rig, state: SkaterAnimState): FallFrame {
    const still = { ...state, walkSpeed: 0 };
    return {
      group: this.group, tilt: this.bodyTilt, rig, stance: this.stance,
      standFeet: { front: this.walkFootLocal('front', still), back: this.walkFootLocal('back', still) },
    };
  }

  private placeBoard(f: PoseFrame, state: SkaterAnimState, sign: number, delta: number): void {
    if (state.mode === 'riding') {
      this.pivot.updateWorldMatrix(true, false);
      this.pivot.matrixWorld.decompose(this.boardRoot.position, this.boardRoot.quaternion, _v1);
      this.board.roll(state.speed * delta);
    } else {
      const b = state.board;
      // A wheels-up board flips back over during the first part of the hop on
      const upside = b.wheelsUp ? (state.mode === 'mounting' ? 1 - Math.min(state.mountProgress / 0.4, 1) : 1) : 0;
      // Lies along the surface: heading, then slope, as for the rider
      this.boardRoot.quaternion.setFromEuler(_e1.set(-b.pitch, b.yaw, b.roll, 'YXZ'));
      this.boardRoot.position.copy(b.position).addScaledVector(_v1.copy(UP).applyQuaternion(this.boardRoot.quaternion), upside * (BOARD.DECK_TOP + 0.03));
      this.boardRoot.quaternion.multiply(_q1.setFromAxisAngle(new THREE.Vector3(0, 0, 1), upside * Math.PI));
      this.board.roll(b.speed * delta);
    }

    this.boardPitch.position.y = f.board.lift - this.below;
    this.boardPitch.rotation.z = -f.board.pitch;
    // Impossible: wrap end over end around the back foot
    const wrap = f.board.wrap * Math.PI * 2 * sign;
    const pivotX = BOARD.TRUCK_X, pivotY = BOARD.DECK_TOP;
    this.boardFlip.position.set(pivotX - (pivotX * Math.cos(wrap) - pivotY * Math.sin(wrap)), pivotY - (pivotX * Math.sin(wrap) + pivotY * Math.cos(wrap)), 0);
    // Chest side is board local -Z for regular; a negative roll there drops the toe edge
    if (f.dark > 0) this.boardFlip.position.y += BOARD.DECK_TOP * f.dark;
    this.boardFlip.rotation.set((f.board.flip + f.dark / 2) * Math.PI * 2 * sign - f.board.roll * sign, f.board.shove * Math.PI * 2 * sign, wrap);
    this.board.setSteer(f.board.roll * 0.5 * sign);
    this.board.setDip(state.mode === 'riding' ? state.shock * 0.008 : 0);
  }

  private pole(): THREE.Vector3 {
    return _v1.set(0, 0, 1).applyQuaternion(this.stanceRoot.getWorldQuaternion(_q2)).normalize().clone();
  }

  private aim(limb: 'front' | 'back', target: THREE.Vector3, footRot: THREE.Quaternion): void {
    const rig = this.rig!;
    const pole = this.pole();
    const hip = rig.hipWorld(limb, _v2);
    const { upper, lower } = rig.legLengths();
    const { knee, ankle } = solveTwoBone(hip, target, pole, upper, lower);
    rig.aimLeg(limb, knee, ankle, pole, footRot);
  }

  /** Where the pose wants a foot, in the world */
  private footTarget(limb: 'front' | 'back', f: PoseFrame): THREE.Vector3 {
    const marker = limb === 'front' ? this.frontMarker : this.backMarker;
    const lift = (limb === 'front' ? f.frontLift : f.backLift) + this.below;
    const kick = limb === 'front' ? f.frontKick : f.backKick;
    // The nose is the pivot's +Z and the toes are on the chest side
    // In the pivot's frame, so the feet stay with a rider who is leaning, upside down, or turning over the board
    const local = this.pivot.worldToLocal(marker.getWorldPosition(new THREE.Vector3()));
    if (this.bodyYaw !== 0) local.applyAxisAngle(UP, this.bodyYaw);
    return this.pivot.localToWorld(local.add(_v1.set(-stanceSign(this.stance) * kick[1], lift, kick[0])));
  }

  private rideFoot(limb: 'front' | 'back', f: PoseFrame, state: SkaterAnimState): void {
    const target = this.footTarget(limb, f);
    const footRot = this.rig!.restFootWorld(limb, new THREE.Quaternion());

    const push = state.pushState;
    if (limb === 'back' && push.phase !== 'none') {
      this.pushFootTarget(push, target);
    } else {
      // Feet ride the board's pitch: rotate from the neutral board frame to the pitched one
      const neutral = this.boardGroup.getWorldQuaternion(_q1);
      const pitched = this.boardPitch.getWorldQuaternion(_q2);
      footRot.premultiply(pitched.multiply(neutral.invert()));
    }
    if (limb === 'front' && f.frontFootYaw > 0.001) {
      footRot.premultiply(_q1.setFromAxisAngle(UP, f.frontFootYaw * stanceSign(this.stance)));
    }
    this.aim(limb, target, footRot);
  }

  /** Back foot path while pushing, in the pivot frame (travel +Z); the planted foot stays fixed on the ground */
  private pushFootTarget(push: SkaterAnimState['pushState'], out: THREE.Vector3): void {
    const deck = this.pivot.worldToLocal(out.clone());
    const chestX = -stanceSign(this.stance);
    const plant = new THREE.Vector3(chestX * PLANT_SIDE, ANKLE_H, PLANT_AHEAD);
    const end = plant.clone().setZ(PLANT_AHEAD - push.stride);
    const t = easeInOut(push.phaseT);
    let p: THREE.Vector3;
    switch (push.phase) {
      case 'reach':
        p = deck.clone().lerp(plant, t);
        p.y += 0.12 * Math.sin(Math.PI * push.phaseT);
        break;
      case 'contact':
        p = plant.clone().setZ(PLANT_AHEAD - push.contactTravel);
        break;
      default:
        p = end.clone().lerp(deck, t);
        p.y += 0.16 * Math.sin(Math.PI * push.phaseT);
    }
    out.copy(this.pivot.localToWorld(p));
  }

  private walkStep(limb: 'front' | 'back', state: SkaterAnimState): FootStep {
    return walkFoot(state.stridePhase + (limb === 'front' ? 0 : Math.PI), state.walkSpeed);
  }

  /** Walk cycle ankle in the body frame (facing +Z) */
  private walkFootLocal(limb: 'front' | 'back', state: SkaterAnimState): THREE.Vector3 {
    const step = this.walkStep(limb, state);
    const side = (limb === 'front' ? 1 : -1) * stanceSign(this.stance) * HIP_WIDTH;
    return new THREE.Vector3(side, step.height, step.along);
  }

  private walkFoot(limb: 'front' | 'back', state: SkaterAnimState): void {
    const target = this.group.localToWorld(this.walkFootLocal(limb, state));
    const footRot = this.rig!.restFootWorld(limb, new THREE.Quaternion());
    // Heel up is a turn about the body's own side axis
    const side = _v1.set(1, 0, 0).applyQuaternion(this.group.getWorldQuaternion(_q2));
    footRot.premultiply(_q1.setFromAxisAngle(side, this.walkStep(limb, state).pitch));
    this.aim(limb, target, footRot);
  }

  /** Front foot steps onto its bolt in the first half, then the back foot hops on */
  private mountFoot(limb: 'front' | 'back', state: SkaterAnimState): void {
    const t = state.mountProgress;
    const u = limb === 'front' ? Math.min(t / 0.5, 1) : Math.max(0, (t - 0.5) / 0.5);
    const from = this.group.localToWorld(this.walkFootLocal(limb, { ...state, walkSpeed: 0 }));
    const onBoard = (limb === 'front' ? this.frontMarker : this.backMarker).getWorldPosition(new THREE.Vector3());
    const target = from.lerp(onBoard, easeInOut(u)).addScaledVector(UP, Math.sin(Math.PI * u) * 0.14);
    this.aim(limb, target, this.rig!.restFootWorld(limb, new THREE.Quaternion()));
  }
}
