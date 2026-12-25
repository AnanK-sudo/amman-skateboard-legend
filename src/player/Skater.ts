import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PushCycle, type PushPhase } from './anim/PushCycle';
import { RIDER_PROBE, STEP_HEIGHT, groundHit, resolveWalls, sampleContact, type Contact } from './physicsRays';
import { slopeAccel, takeoffVelocity, equivalentDrop, PUSH_MAX_PITCH, VERT_PITCH, LAUNCH_BEND } from './slope';
import { TRICKS, withMoreTurns } from './tricks/catalog';
import { MOVES, isSignature, moveFor, moveTurned } from './tricks/moves';
import { progressWithMoreTurns } from './anim/flipCurve';
import { ManualBalance } from './tricks/ManualBalance';
import { judgeLanding, type LandingSnapshot } from './LandingJudge';
import type { FramingCue } from './TrickFraming';

export interface SkaterInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  /** Space held: crouch, charge the ollie, absorb a drop */
  ollieHeld: boolean;
  spinLeft: boolean;
  spinRight: boolean;
  /** J held: the flip a release would throw right now (direction keys applied), null or absent when J is up */
  flipHeld?: string | null;
  /** F held: near a wall in the air, ride along it */
  wallHeld?: boolean;
}

/** A trick id from the catalog, or none */
export type TrickAnim = string;

export interface LandingEvent {
  snapshot: LandingSnapshot;
  /** Flip and grab ids thrown during the air, in order */
  airTricks: string[];
  /** Signed half turns of spin, rounded */
  halfTurns: number;
  /** Tenths of a second spent holding grabs */
  grabTicks: number;
  /** True when the air started with a plain ollie */
  ollied: boolean;
  /** True when the air started off the face of a quarter pipe */
  offPipe: boolean;
  /** Half turns that were part of a K move; they score with the move, not as a spin */
  moveTurns: number;
}

/** What became of a K press */
export type MoveResult = { id: string; signature: boolean } | 'short';

const GRAVITY = 9.82 * 2;
const HALF_HEIGHT = 0.9;
const AIRBORNE_THRESHOLD = 0.3;
const OLLIE_MIN = 5;
const OLLIE_MAX = 7.5;
const OLLIE_CHARGE = 0.4;
const FLIP_POP = 6;
const SPIN_RATE = THREE.MathUtils.degToRad(540);
const PIPE_SPIN_RATE = THREE.MathUtils.degToRad(750);
/** With Q and E up, a spin this close to a half turn eases onto it, this fast */
const SPIN_SETTLE = THREE.MathUtils.degToRad(50);
const SETTLE_RATE = THREE.MathUtils.degToRad(260);
/** Air above a quarter pipe floats */
const PIPE_GRAVITY = 0.65;
/** Releasing Space or J on a quarter pipe adds up to this much, however steep it is there */
const LIP_BOOST = 4.5;
/** The boost still counts this long after the wheels leave the lip */
const LIP_LATE = 0.12;
/** Shortest a double and a triple flip can take */
const FLIP_TURNS_MIN: Record<string, number> = { '2': 0.6, '3': 0.9 };
/** More air than any flat ollie has: room for a backflip off a launch ramp too */
const BIG_AIR = 0.8;
/** K this long before it becomes possible still counts */
const MOVE_EARLY = 0.3;
/** On a face steeper than this K waits for the lip: a handplant */
const PLANT_PITCH = THREE.MathUtils.degToRad(20);
const PLANT_CLIMB = 0.6;
/** How far the body levels out in the middle of a pipe air, and how long it takes */
const PIPE_LEVEL = 0.8;
const PIPE_LEVEL_TIME = 0.45;
const GRAB_IN = 0.12;
const MANUAL_MIN_SPEED = 0.5;
/** Good wheels on smooth ground: share of the speed lost each second, and a little more that stops a slow board in the end */
const ROLL_DRAG = 0.05;
const ROLL_LOSS = 0.12;
/** The same on slopes and in manuals */
const SLOPE_DRAG = 0.3;
/** At top speed the rider rolls until this share of it is left, then pushes again */
const PUSH_AGAIN = 0.82;
/** Cruising holds the speed it was switched on at, between these; it pushes again once this share is left */
const CRUISE_MIN = 5;
const CRUISE_MAX = 11;
const CRUISE_AGAIN = 0.85;
/** Steeper than this counts as a slope: light rolling friction, and running out of speed rolls you back */
const SLOPE_MIN = THREE.MathUtils.degToRad(3);
/** How fast the tilt eases back to level in the air, per second */
const AIR_LEVEL_RATE = 3;
/** After a pop the ground can't take the rider back for this long, so a rising slope can't swallow the ollie */
const POP_GRACE = 0.1;
/** Longest move per physics step, so a slow frame can't carry the rider through a ramp */
const MAX_STEP_TRAVEL = 0.25;
const MAX_SUBSTEPS = 8;
/** A grind line with nothing to stand on this far either side of it is a rail, not a ledge */
const RAIL_HALF_WIDTH = 0.12;
/** Sideways speed that takes the rider clear of a rail they let go of */
const RAIL_HOP_OFF = 1.5;
/** Share of a flip after which the feet are back on the board */
const FLIP_CATCH = 0.8;
/** Wall rides: how near the wall has to be, how square to it is too square, how long they last, and the lean */
const WALL_REACH = 1.15;
const WALL_ALONG = 0.45;
const WALL_TIME = 1.3;
const WALL_GRAVITY = 0.28;
const WALL_LIFT = 2.2;
const WALL_LEAN = 1.15;
const WALL_GAP = 0.06;
const WALL_PUSH = 3.2;
/** The top of a big air: rising no faster than this, falling no faster than that */
const TOP_RISE = 1.5;
const TOP_FALL = -4;
/** The hop off a tow, and how far past the top speed it may throw the rider */
const TOW_POP = 6;
const TOW_FASTEST = 1.25;
const GRIND_MIN_ENTRY = 4;
const GRIND_MIN_SPEED = 3;
/** Share of the speed a grind takes each second */
const GRIND_DRAG = 0.25;
/** How fast the heading turns onto the rail, per second */
const RAIL_TURN_RATE = 18;
/** Shift pressed this long before touchdown still counts */
const SHIFT_EARLY = 0.25;
/** A revert can be pressed this long after landing */
const REVERT_LATE = 0.3;
const REVERT_TIME = 0.3;
const MOVE_GRINDS = [moveFor('rail', false), moveFor('rail', true)];
/** Landing on a face steeper than this is landing back on a quarter pipe */
const PIPE_PITCH = THREE.MathUtils.degToRad(40);

export class Skater {
  readonly body: CANNON.Body;
  readonly maxSpeed = 15;

  private world: CANNON.World;
  // Forward is +Z rotated by yaw, matching the model and the camera. PI heads toward -Z, where the zones were built.
  private _yaw = Math.PI;
  private _speed = 0;
  private _turnInput = 0;
  private _braking = false;
  private pushThrust = 28;   // only while the push foot is on the ground
  private brakeForce = 15;
  private turnSpeed = 2.5;
  private push = new PushCycle();
  private isPushing = false;
  /** Rolling out from top speed */
  private rollingOut = false;
  /** The speed cruising holds, or null when it is off */
  private cruiseSpeed: number | null = null;
  private cruisePush = false;

  private groundY = 0;
  private verticalVel = 0;
  private airborne = false;
  private landingShock = 0;
  private peakFeetY = 0;
  /** Surface under the board along the heading and across it, radians (see Contact) */
  private pitch = 0;
  private roll = 0;
  private _slopePitch = 0;
  private _slopeRoll = 0;
  /** The wall being ridden: its normal, and which side of the rider it is on (1 right) */
  private wall: { x: number; z: number; side: 1 | -1; time: number } | null = null;
  /** One wall ride an air */
  private wallSpent = false;
  private popGrace = 0;
  /** Sideways speed in the air after letting go of a rail */
  private driftX = 0;
  private driftZ = 0;

  private charge = 0;
  /** Which key is charging the pop: the first one held on the ground owns it, the other is ignored until release */
  private chargeOwner: 'space' | 'j' | null = null;
  private wasOllieHeld = false;
  private wasFlipHeld = false;
  /** The flip a held J will throw on release */
  private heldFlip: string | null = null;
  /** This air started from a J pop (camera finishes its swing at the pop pace) */
  private jPopped = false;
  private flipPopPending = false;
  private _crouched = false;

  // Air bookkeeping
  private _spinAngle = 0;
  private airTricks: string[] = [];
  private ollied = false;
  private offPipe = false;
  private _airTuck = 0;
  private caught: string | null = null;
  /** The big moment of this air: waiting, ready for main to take, or gone */
  private bigMoment: 'waiting' | 'ready' | 'gone' = 'gone';
  private grabTicksTotal = 0;
  private airTime = 0;
  /** Pitch of the face the rider left, which is the pitch they come back to */
  private facePitch = 0;
  /** A pop charge carried past the lip, waiting for a late release */
  private lateBoost = 0;

  // K moves
  private moveId: string | null = null;
  private moveTimer = 0;
  private moveDuration = 1;
  /** 1 turns left, -1 right */
  private moveSide = 1;
  private movedTurns = 0;
  private queuedMove: { signature: boolean; twist: number; left: number; plant: boolean } | null = null;
  private moveResult: MoveResult | null = null;
  private plantY: number | null = null;

  // Animation-facing trick state
  private flipId: string | null = null;
  private flipTimer = 0;
  private flipDuration = 0.5;
  private ollieTimer = -1;
  private ollieDuration = 0.5;
  private grabId: string | null = null;
  private grabHeldNow = false;
  private grabTimer = 0;
  private grabReleaseTimer = -1;
  private manualId: string | null = null;
  private balance = new ManualBalance();
  /** W and S only lean once they have been up since the manual began: W is usually still held from pushing */
  private leanReady = { plus: false, minus: false };
  /** Manuals already done in this combo; each makes the next a little harder. Set by main */
  manualLevel = 0;
  /** Shift pressed in the air, waiting for the landing */
  private queuedShift: { id: string; left: number } | null = null;
  private landedOnPipe = false;
  private revertLeft = 0;
  private revertTimer = -1;
  /** Manuals, reverts and grinds that began, for main to score after any landing */
  private started: string[] = [];
  private _fakie = false;
  private _grindType: string | null = null;
  /** Direction of travel along the rail */
  private railYaw = 0;
  /** Side to hop off to: 1 right of travel, -1 left */
  private railSide = 1;
  private heldSide = 0;
  private grindFailed = false;
  private towed = false;

  private pendingLanding: LandingEvent | null = null;
  private pendingWallHit: { before: number; after: number } | null = null;
  private manualFailed = false;

  private _positionVec = new THREE.Vector3();

  /** Where falling out of the world puts the rider back */
  readonly home = { x: 0, y: 0, z: 0 };

  constructor(world: CANNON.World, spawn?: { x: number; y: number; z: number }) {
    if (spawn) Object.assign(this.home, { x: spawn.x, y: spawn.y, z: spawn.z });
    this.world = world;
    this.body = new CANNON.Body({
      type: CANNON.Body.KINEMATIC,
      shape: new CANNON.Box(new CANNON.Vec3(0.3, 0.9, 0.15)),
      position: new CANNON.Vec3(spawn?.x ?? 0, spawn?.y ?? 1, spawn?.z ?? 0),
      fixedRotation: true,
      // Own group, so the wall and ground rays (mask 1) never hit the skater's own box
      collisionFilterGroup: 2,
      collisionFilterMask: 1,
    });
    world.addBody(this.body);
  }

  get yaw(): number { return this._yaw; }
  get speed(): number { return this._speed; }
  get isGrounded(): boolean { return !this.airborne; }
  get isAirborne(): boolean { return this.airborne; }
  /** Metres per second up, while airborne */
  get verticalSpeed(): number { return this.verticalVel; }
  get pushing(): boolean { return this.isPushing; }
  /** Holding a speed by itself: a push now and then, no key held */
  get cruising(): boolean { return this.cruiseSpeed !== null; }
  get pushState(): { phase: PushPhase; phaseT: number; contactTravel: number; stride: number } {
    return { phase: this.push.phase, phaseT: this.push.phaseT, contactTravel: this.push.contactTravel, stride: this.push.stride };
  }
  get shock(): number { return this.landingShock; }
  get turnInput(): number { return this._turnInput; }
  get braking(): boolean { return this._braking; }
  /** 0 to 1 while Space is held on the ground (ollie charge) or in the air (bracing for the landing) */
  get crouch(): number { return this._crouched ? Math.max(0.5, Math.min(this.charge / OLLIE_CHARGE, 1)) : 0; }
  get crouched(): boolean { return this._crouched; }
  /** Signed radians of spin this air; left is positive */
  get spinAngle(): number { return this._spinAngle + this.revertSpin + this.moveSpin; }
  private get moveSpin(): number {
    const turning = this.moveId ? (MOVES[this.moveId].halfTurns ?? 0) * moveTurned(this.moveTimer / this.moveDuration) : 0;
    return Math.PI * (this.movedTurns + turning * this.moveSide);
  }
  private get gravity(): number { return this.offPipe ? GRAVITY * PIPE_GRAVITY : GRAVITY; }
  /** Seconds until the board is back at the height of the ground below */
  private get flightLeft(): number {
    const height = Math.max(0, this.body.position.y - HALF_HEIGHT - this.groundY);
    return (this.verticalVel + Math.sqrt(this.verticalVel ** 2 + 2 * this.gravity * height)) / this.gravity;
  }
  /** 0 a small hop to 1 a big air, from the speed this air started with */
  get airTuck(): number { return this.airborne ? this._airTuck : 0; }
  get fakie(): boolean { return this._fakie; }
  get grabHeld(): boolean { return this.grabHeldNow; }
  get manualBalance(): number | null { return this.manualId ? this.balance.value : null; }
  get manualTrick(): string | null { return this.manualId; }
  /** Needle while grinding, -1 left to 1 right */
  get grindBalance(): number | null { return this._grindType !== null ? this.balance.value : null; }
  /** On the face of a bank or a quarter pipe */
  get onRamp(): boolean { return !this.airborne && this._grindType === null && Math.max(Math.abs(this.pitch), Math.abs(this.roll)) > PUSH_MAX_PITCH; }
  /** False in the middle of a flip, grab or spin, where catching a rail would be a bail */
  get readyToGrind(): boolean { return !this.airborne || judgeLanding({ ...this.landingState(), dropHeight: 0 }).clean; }
  private get revertSpin(): number { return this.revertTimer < 0 ? 0 : Math.PI * (1 - THREE.MathUtils.smoothstep(this.revertTimer / REVERT_TIME, 0, 1)); }
  get grindType(): string | null { return this._grindType; }
  /** Board tilt for the model: the surface pitch on the ground, easing level in the air (positive nose up) */
  get slopePitch(): number { return this._slopePitch; }
  /** Board tilt across the heading, positive with the right side lower */
  get slopeRoll(): number { return this._slopeRoll; }
  get position(): THREE.Vector3 {
    const p = this.body.position;
    return this._positionVec.set(p.x, p.y, p.z);
  }

  /** The point under the board: on the ground, a step above it, or on a grind line */
  get feet(): THREE.Vector3 {
    const p = this.body.position;
    return new THREE.Vector3(p.x, p.y - HALF_HEIGHT, p.z);
  }

  /** The trick the animation should show */
  get trick(): TrickAnim {
    if (this.manualId) return this.manualId;
    if (this.moveId) return this.moveId;
    if (this.grabId) return this.grabId;
    if (this.flipId) return this.flipId;
    if (this.ollieTimer >= 0) return 'ollie';
    return 'none';
  }

  get trickProgress(): number {
    if (this.manualId) return 0.5;
    if (this.moveId) return Math.min(this.moveTimer / this.moveDuration, 1);
    if (this.grabId) {
      if (this.grabReleaseTimer >= 0) return 0.75 + 0.25 * Math.min(this.grabReleaseTimer / GRAB_IN, 1);
      return Math.min(this.grabTimer / GRAB_IN, 1) * 0.25 + (this.grabTimer > GRAB_IN ? 0.25 : 0);
    }
    if (this.flipId) return Math.min(this.flipTimer / this.flipDuration, 1);
    if (this.ollieTimer >= 0) return Math.min(this.ollieTimer / this.ollieDuration, 1);
    return 0;
  }

  /** Cruising on or off. On, it keeps about the speed the rider has now; W sets a new one and S ends it */
  toggleCruise(): boolean {
    this.cruiseSpeed = this.cruiseSpeed === null ? THREE.MathUtils.clamp(this._speed, CRUISE_MIN, CRUISE_MAX) : null;
    this.cruisePush = false;
    return this.cruising;
  }

  /** Whether cruising wants a push now */
  private cruisePushes(input: SkaterInput): boolean {
    if (this.cruiseSpeed === null) return false;
    if (input.backward && !this.airborne && !input.forward && this.manualId === null) { this.cruiseSpeed = null; return false; }
    if (input.forward) this.cruiseSpeed = THREE.MathUtils.clamp(this._speed, CRUISE_MIN, CRUISE_MAX);
    if (this._speed >= this.cruiseSpeed) this.cruisePush = false;
    else if (this._speed < this.cruiseSpeed * CRUISE_AGAIN) this.cruisePush = true;
    // Not while getting ready to jump
    return this.cruisePush && !this._crouched;
  }

  // ── Trick commands ─────────────────────────────────────────────────────────

  /** J again in the middle of a flip: one more turn, and it takes longer */
  addFlipTurn(): boolean {
    const more = this.flipId && this.flipTimer < this.flipDuration * FLIP_CATCH ? withMoreTurns(this.flipId) : null;
    if (!more) return false;
    const from = Number(more.slice(-1)) - 1;
    const progress = progressWithMoreTurns(this.flipTimer / this.flipDuration, from, from + 1);
    this.flipDuration = Math.max(this.flipDuration * 1.1, FLIP_TURNS_MIN[more.slice(-1)]);
    this.flipTimer = progress * this.flipDuration;
    this.flipId = more;
    this.airTricks[this.airTricks.length - 1] = more;
    return true;
  }

  /**
   * K: the move for where the rider is, now or within a moment. On the way up a quarter pipe it waits
   * for the lip. consumeMove says what came of it.
   */
  pressMove(signature: boolean, twist: number): void {
    if (this.manualId || this.moveId || this.towed) return;
    if (this._grindType !== null) {
      if (MOVE_GRINDS.includes(this._grindType)) return;
      const id = moveFor('rail', signature);
      this._grindType = id;
      this.started.push(id);
      this.moveResult = { id, signature };
      return;
    }
    const plant = !this.airborne && this.pitch > PLANT_PITCH;
    this.queuedMove = { signature, twist, left: MOVE_EARLY, plant };
  }

  consumeMove(): MoveResult | null { const r = this.moveResult; this.moveResult = null; return r; }

  /** Starts the waiting K move if there is the air for it */
  private tryMove(): void {
    const q = this.queuedMove!;
    if (this.flipId) return;
    this.queuedMove = null;
    const left = this.flightLeft;
    const place = this.offPipe || left > BIG_AIR ? (q.twist ? 'bigAirTwist' : 'bigAir') : 'ollie';
    const id = moveFor(place, q.signature);
    const { min, max } = MOVES[id];
    if (left * 0.97 < min) { this.moveResult = 'short'; return; }
    this.beginMove(id, THREE.MathUtils.clamp(left * 0.9, min, max), q.twist);
  }

  private beginMove(id: string, duration: number, side: number): void {
    this.grabId = null;
    this.grabHeldNow = false;
    this.moveId = id;
    this.moveTimer = 0;
    this.moveDuration = duration;
    this.moveSide = side || 1;
    this.airTricks.push(id);
    this.moveResult = { id, signature: isSignature(id) };
  }

  private endMove(): void {
    if (!this.moveId) return;
    this.movedTurns += (MOVES[this.moveId].halfTurns ?? 0) * this.moveSide;
    this.moveId = null;
    this.plantY = null;
  }

  /** Pops if grounded; ignored while another flip is still turning */
  startFlip(id: string, popVelocity = FLIP_POP): boolean {
    if (this.flipId || this.manualId || this.grabId || this.moveId) return false;
    if (!this.airborne) this.pop(popVelocity, false);
    this.flipId = id;
    this.flipTimer = 0;
    this.flipDuration = this.stretchedDuration();
    this.airTricks.push(id);
    return true;
  }

  startGrab(id: string): boolean {
    if (!this.airborne || this.grabId || this.flipId || this.moveId) return false;
    this.grabId = id;
    this.grabHeldNow = true;
    this.grabTimer = 0;
    this.grabReleaseTimer = -1;
    this.airTricks.push(id);
    return true;
  }

  releaseGrab(): void {
    if (this.grabId && this.grabHeldNow) {
      this.grabHeldNow = false;
      this.grabReleaseTimer = 0;
    }
  }

  startManual(id: string): boolean {
    if (this.airborne || this.manualId || this._speed < MANUAL_MIN_SPEED) return false;
    this.manualId = id;
    this.balance.start(this.manualLevel);
    this.leanReady = { plus: false, minus: false };
    return true;
  }

  /**
   * Shift: sets a manual down, or starts one. In the air it waits for the landing, and just before or
   * after landing back on a quarter pipe it is a revert.
   */
  pressShift(manualId: string): void {
    if (this.endManual() || this._grindType !== null || this.towed) return;
    if (this.airborne) this.queuedShift = { id: manualId, left: SHIFT_EARLY };
    else if (this.revertLeft > 0) this.revert();
    else if (this.startManual(manualId)) this.started.push(manualId);
  }

  /** The board turns around under the same direction of travel */
  private revert(): void {
    this.revertLeft = 0;
    this.revertTimer = 0;
    this._fakie = !this._fakie;
    this.started.push('revert');
  }

  consumeStarted(): string[] { const s = this.started; this.started = []; return s; }

  /** Sets the wheels back down and rides on; false when there is no manual to end */
  endManual(): boolean {
    if (!this.manualId) return false;
    this.manualId = null;
    return true;
  }

  // ── Tow: somebody else moves the rider, see player/city/Skitch ──

  /** Holding on to a vehicle */
  get towing(): boolean { return this.towed; }

  startTow(): void {
    this.towed = true;
    this.manualId = null;
    this.queuedShift = null;
    this.queuedMove = null;
    this.chargeOwner = null;
    this.charge = 0;
    this.pendingWallHit = null;
  }

  /** Each frame: where the vehicle has the rider now */
  followTow(point: { x: number; z: number }, yaw: number, speed: number): void {
    const y = groundHit(this.world, point.x, point.z, this.body.position.y - HALF_HEIGHT + STEP_HEIGHT)?.y ?? 0;
    this.body.position.set(point.x, y + HALF_HEIGHT, point.z);
    this.groundY = y;
    this._yaw = yaw;
    this._speed = speed;
  }

  /** boost: thrown forward and into the air with this much more speed; 0 just lets go */
  endTow(boost = 0): void {
    if (!this.towed) return;
    this.towed = false;
    this._crouched = false;
    // Keys still down from the tow need a fresh press
    this.wasOllieHeld = false;
    this.wasFlipHeld = true;
    if (boost <= 0) return;
    this._speed = Math.min(this._speed + boost, this.maxSpeed * TOW_FASTEST);
    this.pop(TOW_POP, true);
  }

  private stepTowed(delta: number): void {
    this.isPushing = false;
    this.push.update(delta, this._speed, false, false);
    this._turnInput = 0;
    this._braking = false;
    this._crouched = true;
    this.pitch = this.roll = this._slopePitch = this._slopeRoll = 0;
    this.landingShock = Math.max(0, this.landingShock - delta * 4);
    this.revertLeft = 0;
    if (this.revertTimer >= 0 && (this.revertTimer += delta) >= REVERT_TIME) this.revertTimer = -1;
  }

  setGrinding(type: string | null): void { this._grindType = type; }

  /** Locks onto a grind line; at is where the board touches it and the way the rider will travel */
  startGrind(type: string, at: { position: { x: number; y: number; z: number }; yaw: number }): void {
    this.wall = null;
    const across = Math.sin(this._yaw) * -Math.cos(at.yaw) + Math.cos(this._yaw) * Math.sin(at.yaw);
    this.railSide = across < -1e-6 ? -1 : 1;
    this.railYaw = at.yaw;
    this.manualId = null;
    this.queuedShift = null;
    this._grindType = type;
    this.rideRail(at.position);
    if (this.airborne) {
      this.groundY = at.position.y;
      this.touchDown(null);
    }
    this._speed = Math.max(GRIND_MIN_ENTRY, this._speed);
    this.balance.start();
    this.leanReady = { plus: false, minus: false };
    this.started.push(type);
  }

  /** Holds the board on a grind line; point is where it touches. yaw: the way the line runs there, for lines that bend */
  rideRail(point: { x: number; y: number; z: number }, yaw = this.railYaw): void {
    this._yaw += Math.atan2(Math.sin(yaw - this.railYaw), Math.cos(yaw - this.railYaw));
    this.railYaw = yaw;
    this.body.position.set(point.x, point.y + HALF_HEIGHT, point.z);
  }

  /** The grind is over. A ledge can be ridden on from here; a rail can't, so the rider hops off to the side they head for, or hold */
  leaveRail(): void {
    this._grindType = null;
    this._yaw = this.railYaw;
    const { x, y, z } = this.feet;
    // Right of travel
    const ax = -Math.cos(this.railYaw), az = Math.sin(this.railYaw);
    const standable = [-RAIL_HALF_WIDTH, RAIL_HALF_WIDTH].some((s) =>
      y - (groundHit(this.world, x + ax * s, z + az * s, y + STEP_HEIGHT)?.y ?? 0) <= STEP_HEIGHT);
    if (standable && !(this.airborne && this.heldSide !== 0)) return;
    const side = this.heldSide || this.railSide;
    if (!this.airborne) this.leaveGround(0);
    this.driftX = ax * side * RAIL_HOP_OFF;
    this.driftZ = az * side * RAIL_HOP_OFF;
    // Clear of the pipe, so the first frame of the fall doesn't land back on it
    this.body.position.x += ax * side * RAIL_HALF_WIDTH / 2;
    this.body.position.z += az * side * RAIL_HALF_WIDTH / 2;
  }

  /** After a clean landing: a 180 or 540 rides out fakie, and a Shift pressed just before it takes effect */
  landClean(halfTurns: number): void {
    if (Math.abs(halfTurns) % 2 === 1) this._fakie = !this._fakie;
    this._spinAngle = 0;
    this.movedTurns = 0;
    if (this._grindType !== null) return;
    this.revertLeft = this.landedOnPipe ? REVERT_LATE : 0;
    const shift = this.queuedShift;
    this.queuedShift = null;
    if (shift) this.pressShift(shift.id);
  }

  /** Back on the board after a bail, or after a zone switch */
  reset(feet: { x: number; y: number; z: number }, yaw: number): void {
    this.body.position.set(feet.x, feet.y + HALF_HEIGHT, feet.z);
    this._yaw = yaw;
    this._speed = 0;
    this.verticalVel = 0;
    this.airborne = false;
    this.groundY = feet.y;
    this.pitch = this.roll = this._slopePitch = this._slopeRoll = 0;
    this._fakie = false;
    this.clearHeld();
  }

  /** Drops held grabs, charges, manuals and pending events (zone switches, bails) */
  clearHeld(): void {
    this.towed = false;
    this.wall = null;
    this.wallSpent = false;
    this.flipId = null;
    this.grabId = null;
    this.grabHeldNow = false;
    this.manualId = null;
    this.ollieTimer = -1;
    this.charge = 0;
    this.chargeOwner = null;
    this.wasOllieHeld = false;
    // A J still held after a bail or zone switch needs a fresh press to charge again
    this.wasFlipHeld = true;
    this.heldFlip = null;
    this.jPopped = false;
    this.flipPopPending = false;
    this._crouched = false;
    this.cruiseSpeed = null;
    this.driftX = this.driftZ = 0;
    this._spinAngle = 0;
    this.airTricks = [];
    this.grabTicksTotal = 0;
    this.pendingLanding = null;
    this.pendingWallHit = null;
    this.manualFailed = false;
    this.grindFailed = false;
    this.queuedShift = null;
    this.revertLeft = 0;
    this.revertTimer = -1;
    this.started = [];
    this.caught = null;
    this.bigMoment = 'gone';
    this.moveId = null;
    this.movedTurns = 0;
    this.queuedMove = null;
    this.moveResult = null;
    this.plantY = null;
    this.lateBoost = 0;
  }

  /** The flip whose board the feet just caught, once */
  consumeCatch(): string | null { const c = this.caught; this.caught = null; return c; }
  /** True once, at the top of a spinning flip or grab off a quarter pipe */
  consumeBigMoment(): boolean { const r = this.bigMoment === 'ready'; if (r) this.bigMoment = 'gone'; return r; }
  consumeLanding(): LandingEvent | null { const e = this.pendingLanding; this.pendingLanding = null; return e; }
  consumeWallHit(): { before: number; after: number } | null { const e = this.pendingWallHit; this.pendingWallHit = null; return e; }
  /** True once, on the frame a J release popped a flip off the ground (pop sound and swoosh) */
  consumeFlipPop(): boolean { const f = this.flipPopPending; this.flipPopPending = false; return f; }

  /** What the trick camera should do this frame (main adds 'off' for bails and walking) */
  get framingCue(): FramingCue {
    if (this._grindType !== null) return 'grind';
    if (this.chargeOwner === 'j') return 'charge';
    if (this.airborne && this.airTricks.length > 0) return this.jPopped ? 'popped' : 'air';
    return 'none';
  }

  consumeGrindFail(): boolean { const f = this.grindFailed; this.grindFailed = false; return f; }
  consumeManualFail(): boolean { const f = this.manualFailed; this.manualFailed = false; return f; }

  /** Riding along a wall right now */
  get wallRiding(): boolean { return this.wall !== null; }

  // ── Update ─────────────────────────────────────────────────────────────────

  update(delta: number, input: SkaterInput): void {
    const fastest = Math.max(Math.abs(this._speed), Math.abs(this.verticalVel));
    const steps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil((fastest * delta) / MAX_STEP_TRAVEL)));
    for (let i = 0; i < steps; i++) this.step(delta / steps, input);
  }

  private step(delta: number, input: SkaterInput): void {
    if (this.towed) { this.stepTowed(delta); return; }
    const inManual = this.manualId !== null;
    const onRail = this._grindType !== null;
    // On a rail the line steers, and A and D balance
    this.heldSide = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const turnInput = onRail ? 0 : -this.heldSide;
    this._turnInput = turnInput;
    this._braking = input.backward && !input.forward && !inManual && !onRail;
    this._yaw += turnInput * this.turnSpeed * delta;
    if (onRail) {
      const off = Math.atan2(Math.sin(this.railYaw - this._yaw), Math.cos(this.railYaw - this._yaw));
      this._yaw += off * Math.min(1, RAIL_TURN_RATE * delta);
    }

    // ── Speed ──
    const onSurface = !this.airborne && this._grindType === null;
    const onSlope = onSurface && Math.abs(this.pitch) > SLOPE_MIN;
    // Nobody can push up a transition, or off a rail
    const asked = input.forward && !input.backward;
    const wantPush = (this.cruisePushes(input) || asked) && onSurface && !inManual && this.pitch <= PUSH_MAX_PITCH;
    this.rollingOut = asked && this._speed >= this.maxSpeed * (this.rollingOut ? PUSH_AGAIN : 0.98);
    const thrusting = this.push.update(delta, this._speed, wantPush, this.rollingOut);
    this.isPushing = this.push.phase !== 'none';
    if (onRail) {
      this._speed = Math.max(GRIND_MIN_SPEED, this._speed * (1 - GRIND_DRAG * delta));
    } else if (thrusting) {
      this._speed = Math.min(this._speed + this.pushThrust * delta, this.maxSpeed);
    } else if (this._braking) {
      this._speed = Math.max(this._speed - this.brakeForce * delta, 0);
    } else {
      // A skateboard rolls: letting go of W is cruising, not braking. On slopes gravity decides how far up a face you get
      if (!this.airborne) this._speed = inManual || onSlope ? this._speed * (1 - SLOPE_DRAG * delta) : Math.max(0, this._speed * (1 - ROLL_DRAG * delta) - ROLL_LOSS * delta);
      if (this._speed < 0.01 && !onSlope) this._speed = 0;
    }
    // With K pressed for a handplant the climb is easier, so an ordinary run-up makes the lip
    if (onSurface) this._speed += slopeAccel(this.pitch) * (this.queuedMove?.plant ? PLANT_CLIMB : 1) * delta;
    if (this._speed < 0) {
      if (onSlope) {
        // Out of speed on a slope: roll back down it, riding backward, which is fakie
        this._yaw += Math.PI;
        this._fakie = !this._fakie;
        this._speed = -this._speed;
        this.pitch = -this.pitch;
        this.roll = -this.roll;
      } else {
        this._speed = 0;
      }
    }

    if (this.wall) this.rideWall(delta, input);
    else if (input.wallHeld && this.airborne && !onRail) this.catchWall();

    // ── Walls ──
    const forward = new CANNON.Vec3(Math.sin(this._yaw), 0, Math.cos(this._yaw));
    // Speed runs along the surface; only its level part moves us across the map
    const level = onSurface ? Math.cos(this.pitch) : 1;
    const feetY = this.body.position.y - HALF_HEIGHT;
    // The grind line carries the rider; see rideRail
    const travel = onRail ? 0 : this._speed * level * delta;
    const wantX = forward.x * travel, wantZ = forward.z * travel;
    const [dx, dz] = resolveWalls(this.world, this.body.position.x, feetY, this.body.position.z, wantX, wantZ, RIDER_PROBE);
    // Keep only the speed that survived the wall: head-on stops, a glancing hit slides on
    const wanted = Math.hypot(wantX, wantZ);
    if (wanted > 0.001) {
      const before = this._speed;
      this._speed *= Math.hypot(dx, dz) / wanted;
      if (this._speed < before * 0.9) this.pendingWallHit = { before, after: this._speed };
    }
    this.body.position.x += dx;
    this.body.position.z += dz;
    if (this.driftX !== 0 || this.driftZ !== 0) {
      const [sx, sz] = resolveWalls(this.world, this.body.position.x, feetY, this.body.position.z, this.driftX * delta, this.driftZ * delta, RIDER_PROBE);
      this.body.position.x += sx;
      this.body.position.z += sz;
    }

    // ── Ground ──
    const groundBefore = this.groundY;
    // The pipe is too thin to find by ray from a rider who has drifted off its line; a grind holds them on it anyway
    const hit = onRail ? null : sampleContact(this.world, this.body.position.x, this.body.position.z, this._yaw, this.body.position.y + 2);
    this.groundY = onRail ? feetY : hit?.y ?? 0;
    // A flat top more than a step above the feet is a ledge we clipped into, not ground to snap up onto.
    // If the ground under the old position is just as high we were already embedded (e.g. spawned
    // inside a platform), so let the snap lift us out instead of pinning us in place.
    if (!this.airborne && hit && this.groundY - feetY > STEP_HEIGHT && hit.ny > 0.95) {
      const back = groundHit(this.world, this.body.position.x - dx, this.body.position.z - dz, this.body.position.y + 2);
      const embedded = back !== null && back.y - feetY > STEP_HEIGHT;
      if (!embedded) {
        this.body.position.x -= dx;
        this.body.position.z -= dz;
        this.groundY = groundBefore;
        this._speed = 0;
      }
    }
    const feetHeight = this.groundY + HALF_HEIGHT;
    const prevPitch = this.pitch;
    this.pitch = hit?.pitch ?? 0;
    this.roll = hit?.roll ?? 0;

    // ── Pop charge: hold Space (ollie) or J (flip) to crouch, release to pop ──
    // Before the takeoff check, so a pop released on the frame the rider reaches a lip still counts
    const jHeld = input.flipHeld != null;
    if (jHeld) this.heldFlip = input.flipHeld!;
    if (this.chargeOwner === null && !this.airborne) {
      if (jHeld && !this.wasFlipHeld) this.chargeOwner = 'j';
      else if (input.ollieHeld) this.chargeOwner = 'space';
    }
    const ownerHeld = this.chargeOwner === 'j' ? jHeld : this.chargeOwner === 'space' && input.ollieHeld;
    if (ownerHeld && !this.airborne) this.charge += delta;
    this._crouched = input.ollieHeld || (this.chargeOwner === 'j' && jHeld);
    const popVelocity = OLLIE_MIN + (OLLIE_MAX - OLLIE_MIN) * Math.min(this.charge / OLLIE_CHARGE, 1);
    if (this.chargeOwner === 'space' && this.wasOllieHeld && !input.ollieHeld && !this.airborne && this.charge > 0) {
      this.manualId = null;
      this.pop(popVelocity, true);
    }
    if (this.chargeOwner === 'j' && this.wasFlipHeld && !jHeld && this.heldFlip) {
      if (!this.airborne) {
        this.manualId = null;
        if (this.startFlip(this.heldFlip, popVelocity)) {
          this.jPopped = true;
          this.flipPopPending = true;
        }
      } else {
        // Rolled off a ledge while charging: the flip goes in the air, with no pop
        this.startFlip(this.heldFlip);
      }
    }
    // Let go just past the lip: the boost still counts
    if (this.lateBoost > 0) {
      if (this.airTime > LIP_LATE) this.lateBoost = 0;
      else if (!ownerHeld && this.airborne) { this.verticalVel += this.lateBoost; this.setTuck(); this.lateBoost = 0; }
    }
    if (!ownerHeld) { this.chargeOwner = null; this.charge = 0; }
    if (!jHeld) this.heldFlip = null;
    this.wasOllieHeld = input.ollieHeld;
    this.wasFlipHeld = jHeld;

    // ── Takeoff: only where the ground drops away (a lip, a ledge) or bends over hard (a coping) ──
    if (!this.airborne && !onRail) {
      const along = Math.hypot(dx, dz);
      const surfaceAhead = feetY + along * Math.tan(prevPitch);
      const dropped = surfaceAhead - this.groundY > STEP_HEIGHT;
      const bent = prevPitch - this.pitch > LAUNCH_BEND;
      if (dropped || bent) {
        const v = takeoffVelocity(this._speed, prevPitch);
        this.leaveGround(v.vertical);
        this._speed = v.horizontal;
        if (prevPitch > VERT_PITCH) {
          this.leftPipe(prevPitch);
          if (this.charge > 0) this.lateBoost = this.lipBoost(popVelocity);
          // Vert air: stay over the face, so the rider comes back down onto it and not onto the deck
          this.body.position.x -= dx;
          this.body.position.z -= dz;
        }
        this.body.position.y = surfaceAhead + HALF_HEIGHT;
        if (this.offPipe && this.queuedMove?.plant && this.charge === 0) this.beginPlant();
      }
    }

    // ── Vertical ──
    if (this.queuedMove && !this.queuedMove.plant && (this.queuedMove.left -= delta) < 0) this.queuedMove = null;
    // Rolled back down, or off onto the deck, without reaching the lip
    if (this.queuedMove?.plant && !this.airborne && this.pitch < PLANT_PITCH) this.queuedMove = null;
    if (this.airborne) {
      this.airTime += delta;
      if (this.queuedMove && this.popGrace <= 0) this.tryMove();
      this.verticalVel -= this.gravity * (this.wall ? WALL_GRAVITY : 1) * delta;
      if (this.plantY !== null) { this.verticalVel = 0; this.body.position.y = this.plantY; }
      this.body.position.y += this.verticalVel * delta;
      this.peakFeetY = Math.max(this.peakFeetY, this.body.position.y - HALF_HEIGHT);
      this.spin(delta, (input.spinLeft ? 1 : 0) - (input.spinRight ? 1 : 0));
      const showing = this.moveId !== null || (this.airTricks.length > 0 && Math.abs(this._spinAngle) > Math.PI * 1.25);
      if (this.bigMoment === 'waiting' && showing && this.verticalVel < TOP_RISE && this.verticalVel > TOP_FALL) this.bigMoment = 'ready';
      if (this.queuedShift && (this.queuedShift.left -= delta) < 0) this.queuedShift = null;
      if (this.plantY !== null) {
        // Held on the coping, at the height of the face: not a landing
      } else if (this.popGrace > 0) {
        this.popGrace -= delta;
        if (this.body.position.y < feetHeight) this.body.position.y = feetHeight;
      } else if (onRail || this.body.position.y <= feetHeight) {
        this.body.position.y = feetHeight;
        this.touchDown(hit);
      }
    } else if (this.body.position.y - feetHeight > AIRBORNE_THRESHOLD) {
      this.leaveGround(0);
    } else {
      this.body.position.y = feetHeight;
    }
    this.landingShock = Math.max(0, this.landingShock - delta * 4);
    if (this.airborne && this.offPipe) {
      // Over the top the body levels out, and it is back along the face in time to land on it
      const k = THREE.MathUtils.smoothstep(Math.min(this.airTime, this.plantY !== null ? this.airTime : this.flightLeft) / PIPE_LEVEL_TIME, 0, 1);
      const aim = this.facePitch * (1 - PIPE_LEVEL * k);
      this._slopePitch += (aim - this._slopePitch) * Math.min(1, 16 * delta);
      this._slopeRoll -= this._slopeRoll * Math.min(1, AIR_LEVEL_RATE * delta);
    } else if (this.airborne) {
      const k = Math.min(1, AIR_LEVEL_RATE * delta);
      this._slopePitch -= this._slopePitch * k;
      this._slopeRoll += ((this.wall ? -this.wall.side * WALL_LEAN : 0) - this._slopeRoll) * (this.wall ? Math.min(1, 14 * delta) : k);
    } else if (this._grindType !== null) {
      this._slopePitch = this._slopeRoll = 0;
    } else {
      this._slopePitch = this.pitch;
      this._slopeRoll = this.roll;
    }

    // ── Trick timers ──
    if (this.moveId && (this.moveTimer += delta) >= this.moveDuration) this.endMove();
    if (this.flipId) {
      const before = this.flipTimer;
      this.flipTimer += delta;
      const at = this.flipDuration * FLIP_CATCH;
      if (before < at && this.flipTimer >= at) this.caught = this.flipId;
      if (this.flipTimer >= this.flipDuration) this.flipId = null;
    }
    if (this.ollieTimer >= 0) {
      this.ollieTimer += delta;
      if (this.ollieTimer >= this.ollieDuration) this.ollieTimer = -1;
    }
    if (this.grabId) {
      if (this.grabHeldNow) {
        this.grabTimer += delta;
        if (this.grabTimer > GRAB_IN) this.grabTicksTotal += delta * 10;
      } else {
        this.grabReleaseTimer += delta;
        if (this.grabReleaseTimer >= GRAB_IN) { this.grabId = null; this.grabReleaseTimer = -1; }
      }
    }
    if (this.manualId) {
      const lean = this.lean(input.forward, input.backward);
      if (this._speed < MANUAL_MIN_SPEED) this.manualId = null;
      else if (this.balance.update(delta, lean)) {
        this.manualId = null;
        this.manualFailed = true;
      }
    }
    if (this._grindType !== null && this.balance.update(delta, this.lean(input.right, input.left))) this.grindFailed = true;
    if (!this.airborne) this.revertLeft = Math.max(0, this.revertLeft - delta);
    if (this.revertTimer >= 0 && (this.revertTimer += delta) >= REVERT_TIME) this.revertTimer = -1;

    if (this.body.position.y < -10) {
      this.body.position.set(this.home.x, this.home.y + 1, this.home.z);
      this._speed = 0;
      this.verticalVel = 0;
      this.airborne = false;
    }
  }

  /** Balance input; a key still held from before the trick counts only once it has been let go */
  private lean(plus: boolean, minus: boolean): number {
    if (!plus) this.leanReady.plus = true;
    if (!minus) this.leanReady.minus = true;
    return (plus && this.leanReady.plus ? 1 : 0) - (minus && this.leanReady.minus ? 1 : 0);
  }

  /** The face of a wall that far to one side, if it is one: upright, and taller than the rider's chest */
  private wallBeside(side: 1 | -1, reach: number): { x: number; z: number; gap: number } | null {
    const { x, y, z } = this.feet, rx = -Math.cos(this._yaw) * side, rz = Math.sin(this._yaw) * side;
    const found = [0.35, 1.5].map((h) => {
      const res = new CANNON.RaycastResult();
      this.world.raycastClosest(new CANNON.Vec3(x, y + h, z), new CANNON.Vec3(x + rx * reach, y + h, z + rz * reach), { skipBackfaces: true }, res);
      return res.hasHit && Math.abs(res.hitNormalWorld.y) < 0.15 ? { x: res.hitNormalWorld.x, z: res.hitNormalWorld.z, gap: res.distance } : null;
    });
    const [low, high] = found;
    return low && high && Math.abs(low.gap - high.gap) < 0.15 ? low : null;
  }

  private catchWall(): void {
    if (this.wallSpent || this.offPipe || this.flipId || this.grabId || this.moveId || this._speed < GRIND_MIN_ENTRY) return;
    for (const side of [1, -1] as const) {
      const w = this.wallBeside(side, WALL_REACH / WALL_ALONG);
      if (!w) continue;
      const facing = Math.sin(this._yaw) * w.x + Math.cos(this._yaw) * w.z;
      // Leaving it, or straight into it
      if (facing > 0.1 || facing < -Math.sqrt(1 - WALL_ALONG ** 2) || w.gap * Math.sqrt(1 - facing ** 2) > WALL_REACH) continue;
      // Along the wall, the way the rider was going
      this._yaw = Math.atan2(-w.z * side, w.x * side);
      this.wall = { x: w.x, z: w.z, side, time: 0 };
      this.wallSpent = true;
      this.verticalVel = THREE.MathUtils.clamp(this.verticalVel, WALL_LIFT, WALL_LIFT * 1.8);
      this._spinAngle = 0;
      this.started.push('wallride');
      return;
    }
  }

  private rideWall(delta: number, input: SkaterInput): void {
    const wall = this.wall!, w = this.wallBeside(wall.side, WALL_REACH + 0.6);
    wall.time += delta;
    const jump = input.ollieHeld && !this.wasOllieHeld;
    if (!w || jump || !input.wallHeld || wall.time > WALL_TIME || !this.airborne) {
      this.wall = null;
      const push = jump ? WALL_PUSH : 1;
      this.driftX = wall.x * push;
      this.driftZ = wall.z * push;
      if (jump && this.airborne) { this.verticalVel = FLIP_POP; this.ollied = true; }
      return;
    }
    // Drawn in until the wheels are on it
    const off = (w.gap - RIDER_PROBE.radius - WALL_GAP) * Math.min(1, 12 * delta);
    this.body.position.x -= wall.x * off;
    this.body.position.z -= wall.z * off;
  }

  private pop(velocity: number, ollie: boolean): void {
    // The pop pushes off the board, along the surface normal, on top of the speed along the surface.
    // Off kickers and banks it takes none of the speed away, so the gap behind them can be cleared
    const p = this.airborne || this._grindType !== null ? 0 : this.pitch;
    const horizontal = this._speed * Math.cos(p) - (p > 0 && p < PIPE_PITCH ? 0 : velocity * Math.sin(p));
    const up = velocity * Math.cos(p);
    this.leaveGround(this._speed * Math.sin(p) + (p > PIPE_PITCH ? Math.max(up, this.lipBoost(velocity)) : up));
    // On vert the push off the wall would throw the rider out over the flat: keep them over the face
    this._speed = p > VERT_PITCH ? 0 : Math.max(0, horizontal);
    if (p > VERT_PITCH) this.leftPipe(p);
    if (this._grindType !== null) this.leaveRail();
    this.popGrace = POP_GRACE;
    this.ollied = ollie;
    this.ollieTimer = 0;
    this.ollieDuration = this.stretchedDuration();
  }

  /** Vert air, with room for a big moment */
  private leftPipe(pitch: number): void {
    this.offPipe = true;
    this.bigMoment = 'waiting';
    this.facePitch = pitch;
    this.setTuck();
  }

  private lipBoost(popVelocity: number): number { return LIP_BOOST * (popVelocity / OLLIE_MAX); }

  /** K on the way up: one hand on the coping, then back down the face */
  private beginPlant(): void {
    const id = moveFor('lip', this.queuedMove!.signature);
    const side = this.queuedMove!.twist;
    this.queuedMove = null;
    this.plantY = this.body.position.y;
    this.verticalVel = 0;
    this.beginMove(id, MOVES[id].max, side);
  }

  /** Q and E turn the rider; let go near a half turn and it settles onto it. A K move does its own turning */
  private spin(delta: number, dir: number): void {
    if (dir !== 0 && !this.moveId) {
      this._spinAngle += dir * (this.offPipe ? PIPE_SPIN_RATE : SPIN_RATE) * delta;
      return;
    }
    const off = Math.round(this._spinAngle / Math.PI) * Math.PI - this._spinAngle;
    if (this.moveId || Math.abs(off) < SPIN_SETTLE) this._spinAngle += Math.sign(off) * Math.min(Math.abs(off), SETTLE_RATE * delta);
  }

  /** A short ollie rises about 0.6 m, a full one 1.4 m */
  private setTuck(): void {
    this._airTuck = THREE.MathUtils.clamp((Math.max(0, this.verticalVel) ** 2 / (2 * this.gravity) - 0.6) / 1.2, 0, 1);
  }

  private leaveGround(velocity: number): void {
    this.wallSpent = false;
    this.offPipe = false;
    this.bigMoment = 'gone';
    this.caught = null;
    this.verticalVel = velocity;
    this.setTuck();
    this.airTime = 0;
    this.lateBoost = 0;
    this.moveId = null;
    this.movedTurns = 0;
    this.plantY = null;
    this.airborne = true;
    this.peakFeetY = this.body.position.y - HALF_HEIGHT;
    this._spinAngle = 0;
    this.airTricks = [];
    this.ollied = false;
    this.jPopped = false;
    this.grabTicksTotal = 0;
    this.queuedShift = null;
    this.revertLeft = 0;
    this.revertTimer = -1;
  }

  private touchDown(contact: Contact | null): void {
    this.wall = null;
    // Falling speed from the height fallen (exact for a ballistic arc), or the real speed if still rising
    const vy = this.verticalVel < 0 ? -Math.sqrt(2 * this.gravity * Math.max(0, this.peakFeetY - this.groundY)) : this.verticalVel;
    const fx = Math.sin(this._yaw), fz = Math.cos(this._yaw);
    const drop = contact
      ? equivalentDrop(fx * this._speed, vy, fz * this._speed, contact.nx, contact.ny, contact.nz)
      : equivalentDrop(fx * this._speed, vy, fz * this._speed, 0, 1, 0);
    this.landingShock = Math.min(1, Math.sqrt(2 * GRAVITY * drop) * 0.08);
    // Keep the part of the air velocity that runs along the surface
    const p = contact?.pitch ?? 0;
    const alongSurface = this._speed * Math.cos(p) + vy * Math.sin(p);

    this.landedOnPipe = Math.abs(p) > PIPE_PITCH;
    const snapshot = { ...this.landingState(), dropHeight: drop };
    this.endMove();
    this.pendingLanding = {
      snapshot,
      airTricks: [...this.airTricks],
      halfTurns: Math.round(this._spinAngle / Math.PI),
      grabTicks: Math.floor(this.grabTicksTotal),
      ollied: this.ollied,
      offPipe: this.offPipe,
      moveTurns: this.movedTurns,
    };
    this.verticalVel = 0;
    this.airborne = false;
    this.driftX = this.driftZ = 0;
    if (alongSurface < 0) {
      // Came back down a face we went up: now riding down it backward, which is fakie
      this._yaw += Math.PI;
      this._fakie = !this._fakie;
    }
    this._speed = Math.abs(alongSurface);
    this.pitch = alongSurface < 0 ? -p : p;
    this.flipId = null;
    this.grabId = null;
    this.grabHeldNow = false;
    this.ollieTimer = -1;
  }

  private landingState(): Omit<LandingSnapshot, 'dropHeight'> {
    const residual = this._spinAngle - Math.round(this._spinAngle / Math.PI) * Math.PI;
    const flipUnfinished = this.flipId !== null && this.flipTimer < this.flipDuration;
    return {
      flipProgress: this.moveId ? this.moveTimer / this.moveDuration : flipUnfinished ? this.flipTimer / this.flipDuration : null,
      grabHeld: this.grabHeldNow,
      spinResidualDeg: THREE.MathUtils.radToDeg(residual),
      crouched: this._crouched,
    };
  }

  /** Most of the remaining flight, so flips and the ollie fill the jump */
  private stretchedDuration(): number {
    return Math.min(Math.max(this.flightLeft * 0.85, 0.35), 0.8);
  }
}

export function trickName(id: string): string {
  return TRICKS[id]?.name ?? id;
}
