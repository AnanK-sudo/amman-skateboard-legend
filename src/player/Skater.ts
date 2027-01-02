import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PushCycle, type PushPhase } from './anim/PushCycle';
import { RIDER_PROBE, STEP_HEIGHT, firstHit, groundHit, resolveWalls, sampleContact, wallToward, type Contact } from './physicsRays';
import { slopeAccel, takeoffVelocity, equivalentDrop, PUSH_MAX_PITCH, VERT_PITCH, LAUNCH_BEND } from './slope';
import { TRICKS, TRICK_LIST, withMoreTurns } from './tricks/catalog';
import { MOVES, isSignature, moveFor, moveTurned } from './tricks/moves';
import { progressWithMoreTurns } from './anim/flipCurve';
import { ManualBalance } from './tricks/ManualBalance';
import { STALLS } from './tricks/stalls';
import { judgeLanding, type LandingSnapshot } from './LandingJudge';
import type { FramingCue } from './TrickFraming';
import { NEUTRAL, type RiderTuning } from './riderStats';

export interface SkaterInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  /** How hard to turn, -1 left to 1 right, from a stick that says how much. Absent: left and right turn fully */
  steer?: number;
  /** Space held: crouch, charge the ollie, absorb a drop */
  ollieHeld: boolean;
  spinLeft: boolean;
  spinRight: boolean;
  /** J held: the flip a release would throw right now (direction keys applied), null or absent when J is up */
  flipHeld?: string | null;
  /** F held: near a wall in the air, ride along it */
  wallHeld?: boolean;
  /** F held: the lip trick for the direction held, if the coping of a ramp comes up */
  stall?: string | null;
}

/** With `steer`: turning eases off from the first speed to the second, down to this much, and follows the thumb this many seconds behind */
const STEER_CALM = { from: 5, to: 14, rate: 0.75 };
const STEER_LAG = 0.03;
/** Keys are all or nothing: the rider leans into a turn and back out of it, in about this many seconds. The stick has its own touch and keeps it */
const LEAN = { into: 0.1, out: 0.06 };
/** Brushing along a rail or something as thin: how far aside it may push the rider, metres, and the share of the speed they keep */
const GLANCE_ASIDE = [0.06, 0.12, 0.2, 0.3];
const GLANCE_KEEP = 0.97;
/** Turning less than this is going straight, as far as walls care */
const STRAIGHT = 0.05;

/** Steering help: only while turning less than this and faster than this. It turns this fast, and is happy this far beside the line, close enough to catch it */
const HELP = { under: 0.35, from: 3, rate: 0.45, beside: 0.7, look: 6 };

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
  /** The rider only turned round to come back down nose first: 1 left, -1 right, 0 anything else. Not a spin */
  airTurn: -1 | 0 | 1;
  /** Riding fakie at take-off; touching down on a ramp has already turned the stance round */
  fromFakie: boolean;
}

/** What became of a K press */
export type MoveResult = { id: string; signature: boolean } | 'short';

const MAX_SPEED = 15;
const GRAVITY = 9.82 * 2;
const HALF_HEIGHT = 0.9;
const AIRBORNE_THRESHOLD = 0.3;
const OLLIE_MIN = 5;
const OLLIE_MAX = 7.5;
const OLLIE_CHARGE = 0.4;
const FLIP_POP = 6;
/** The jump off one foot is higher than a flip's, and needs some roll */
const STEP_POP = 6.9;
/** With a hand on the board and the back foot pushing off, higher still */
const FASTPLANT_POP = 7.6;
/** The rider's own jump while the board rolls on. Something this high over the board counts as jumped */
const HIPPIE_POP = 7.3;
const HIPPIE_OVER = 0.25;
/** The ground the board rolls on may change by this much on the way, metres */
const HIPPIE_LEVEL = 0.07;
/** Up a low wall and over: what counts as one, metres, how far ahead it is seen, in seconds and at least and at most metres, and the height left over its top */
const WALLIE = { low: 0.28, high: 1.15, ahead: 0.5, least: 1.2, most: 4.5, over: 0.5, pop: 5.6 };
/** A foot on a tall wall and back the other way: seconds before the wall it starts, the pop, how far ahead the wall is seen, in seconds (about a boneless, which would end in it) and at most metres, the speed kept and the least to ride off with, and the share of the air left that the turn takes */
const WALLPLANT = { seen: 0.75, most: 8, ahead: 0.16, pop: 6.3, keep: 0.85, least: 4, turn: 0.7 };
/** Powerslides: how fast to start one and when it is over, how hard it brakes, how far round the board goes and how quickly */
const SLIDE_FROM = 5.5;
const SLIDE_UNTIL = 2.2;
const SLIDE_BRAKE = 7;
const SLIDE_TURN = THREE.MathUtils.degToRad(80);
const SLIDE_RATE = 11;
const SLIDE_MAX_PITCH = THREE.MathUtils.degToRad(15);
/** Held this long it counts as a trick */
const SLIDE_COUNTS = 0.35;
const SPIN_RATE = THREE.MathUtils.degToRad(540);
const PIPE_SPIN_RATE = THREE.MathUtils.degToRad(750);
/** With Q and E up, a spin this close to a half turn eases onto it, this fast */
const SPIN_SETTLE = THREE.MathUtils.degToRad(50);
const SETTLE_RATE = THREE.MathUtils.degToRad(260);
const EASY_SETTLE_RATE = THREE.MathUtils.degToRad(540);
/** Air above a quarter pipe floats */
const PIPE_GRAVITY = 0.65;
/** Releasing Space or J on a quarter pipe adds up to this much, however steep it is there */
const LIP_BOOST = 4.5;
/** The boost still counts this long after the wheels leave the lip */
const LIP_LATE = 0.12;
/** Shortest a double and a triple flip can take */
const FLIP_TURNS_MIN: Record<string, number> = { '2': 0.6, '3': 0.9 };
/** With less air a double turns faster, down to this share of that. One more turn that would be less done than this at the landing is not begun. A double is thrown only when it can be landed; a triple is a gamble */
const TURNS_RUSH = 0.8;
const GAMBLE: Record<string, number> = { '2': 0.86, '3': 0.77 };
/** A flip with no air left for it pops as soon as the wheels have settled for that long, and is forgotten after SOON_KEPT seconds */
const SOON_KEPT = 0.9;
const SOON_AFTER = 0.07;
/** More air than any flat ollie has: room for a backflip off a launch ramp too */
const BIG_AIR = 0.8;
/** K this long before it becomes possible still counts */
const MOVE_EARLY = 0.3;
/** On a face steeper than this K waits for the lip: a handplant */
const PLANT_PITCH = THREE.MathUtils.degToRad(20);
const PLANT_CLIMB = 0.6;
/**
 * How far the body levels out in the middle of a pipe air: a skater stays nearly square to the face, turning about the
 * deck, and only somersaults need to be upright. How long it takes, and how fast it goes from one to the other.
 */
const PIPE_LEVEL = { turn: 0.34, straight: 0.4, spin: 0.45, move: 0.8 };
const PIPE_LEVEL_TIME = 0.45;
const PIPE_LEVEL_RATE = 6;
/** The shares of an air off a pipe between which the rider turns round, and how early S has to be held to stay fakie */
const AIR_TURN_FROM = 0.06;
const AIR_TURN_TO = 0.88;
const STRAIGHT_UNTIL = 0.3;
/** Pumping: share of the speed gained for every radian a transition bends under a rider holding W */
const PUMP = 0.075;
const PUMP_FROM = THREE.MathUtils.degToRad(8);
/** Lip tricks: a face at least this steep, ridden this square to the coping, caught this close to it */
const LIP_PITCH = THREE.MathUtils.degToRad(40);
const LIP_SQUARE = 0.77;
const LIP_REACH = 0.42;
/** Out of the air the coping is caught a little above it too */
const LIP_ABOVE = 0.2;
/** Shortest stall, the harder each second makes the needle, the speed down the face after it, and the hop out of it */
const STALL_MIN = 0.3;
const DROP_SPEED = 2.2;
const HOP_OUT = 6.2;
/** From the deck or the coping onto the face: how long the body takes to follow the board, and how slow it has to be */
const DROP_IN_TIME = 0.3;
const DROP_IN_MAX = 7;
/** Just past the coping, where the wheels meet the face */
const OVER_LIP = 0.03;
const GRAB_IN = 0.12;
/** A trick after another in the same air: how much air a flip and a grab need, what is kept for the landing, and how much faster the first may finish */
const CHAIN_FLIP = 0.28;
/** The quickest a flip goes round, off the ground right at the foot of a ramp */
const FLIP_FASTEST = 0.18;
const CHAIN_GRAB = 0.3;
const CHAIN_SPARE = 0.05;
/** Seconds between two looks at the ground ahead of a jump */
const LOOK_STEP = 1 / 60;
/** Metres over the ground ahead that still count as touching it */
const SKIM = 0.04;
const HURRY_MOST = 2.2;
/** Shortest time between two grinds on the same rail */
const SWAP_AFTER = 0.25;
/** Walls one air can go between */
const WALLS_AN_AIR = 3;
const GRINDS = TRICK_LIST.filter((t) => t.family === 'grind' && t.dir).map((t) => t.id);
const MANUAL_MIN_SPEED = 0.5;
/** Good wheels on smooth ground: share of the speed lost each second, and a little more that stops a slow board in the end */
const ROLL_DRAG = 0.05;
const ROLL_LOSS = 0.12;
/** The same on slopes and in manuals */
const SLOPE_DRAG = 0.3;
/** Faster than anyone can push, the rider folds down out of the wind: from the first speed to the second the slope takes less, down to this */
const TUCK_FROM = 15, TUCK_AT = 18.5;
const TUCK_DRAG = 0.17;
/** And past this the wind takes this much more a second for every metre a second over, so a long hill has a top speed */
const WIND_FROM = 20, WIND = 0.045;
/** Thrown off a ramp this fast and this steeply the air floats, as it does over a quarter pipe: room for more than one trick */
const FLOAT_SPEED = 17, FLOAT_UP = 7.5;
/** The ramp does the throwing: a pop at its lip adds this share, or the rider would fly past the landing */
const FLOAT_POP = 0.65;
/** And it goes where it was aimed: steering up there does this share of what it does on the ground */
const FLOAT_STEER = 0.2;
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
/** Share of the speed ankle-deep water takes each second */
const WATER_DRAG = 0.55;
/** Longest move per physics step, so a slow frame can't carry the rider through a ramp */
const MAX_STEP_TRAVEL = 0.25;
const MAX_SUBSTEPS = 8;
/** A grind line with nothing to stand on this far either side of it is a rail, not a ledge */
const RAIL_HALF_WIDTH = 0.12;
/** Sideways speed that takes the rider clear of a rail they let go of */
const RAIL_HOP_OFF = 1.5;
/** Share of a flip after which the feet are back on the board */
const FLIP_CATCH = 0.8;
/** Running into something: the share of the speed that comes back, at most, and how fast the roll back dies out. Slower than BUMP_FROM is just leaning on it */
const BUMP = 0.3, BUMP_MAX = 2.4, BUMP_FADE = 4.5, BUMP_FROM = 2;
/** Radians per second a rider who keeps pushing is turned along what is in the way, and how far past it */
const SHY_RATE = 3, SHY_PAST = 0.12;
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
/** Falling faster than this, metres a second, the top of a big move is over */
const SHOW_UNTIL = -1;
/** From above, the body hides the feet and the board: with a flip or a grab on, the camera stays beside the rider until they rise no faster than this */
const SHOW_RISING = 7;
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
  /** Who is riding: their stats and trait. Can change at any time */
  rider: RiderTuning = NEUTRAL;
  get maxSpeed(): number { return MAX_SPEED * this.rider.speed; }

  private world: CANNON.World;
  // Forward is +Z rotated by yaw, matching the model and the camera. PI heads toward -Z, where the zones were built.
  private _yaw = Math.PI;
  private _speed = 0;
  private _turnInput = 0;
  /** `steer` as the wheels have it by now */
  private steered = 0;
  /** With keys: how far the rider has leaned into the turn, -1 to 1 */
  private leaned = 0;
  private _braking = false;
  private pushThrust = 28;   // only while the push foot is on the ground
  private brakeForce = 15;
  private turnSpeed = 2.5;
  private push = new PushCycle();
  private isPushing = false;
  /** Rolling out from top speed */
  private rollingOut = false;
  /** For thumbs: spins stop at the last half turn there is still time for, and always ease onto one when let go */
  easySpin = false;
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
  /** The walls ridden in this air; never the same one twice running */
  private walls: { x: number; z: number }[] = [];
  private popGrace = 0;
  /** Sideways speed in the air after letting go of a rail */
  private driftX = 0;
  /** Rolling back off something just hit */
  private bumpX = 0;
  private bumpZ = 0;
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
  private floating = false;
  private moveTimer = 0;
  private moveDuration = 1;
  /** 1 turns left, -1 right */
  private moveSide = 1;
  private movedTurns = 0;
  private queuedMove: { signature: boolean; twist: number; forward: boolean; left: number; plant: boolean } | null = null;
  private moveResult: MoveResult | null = null;
  private plantY: number | null = null;

  /** Powerslide: which way the board is turned across, how far round it is (-1 to 1), and for how long */
  private slideSide = 0;
  private slideAt = 0;
  private slideTime = 0;

  // Ramps
  /** Finds the coping near a point; set by main */
  findCoping: ((p: { x: number; y: number; z: number }, reach: number) => { x: number; y: number; z: number; yaw: number } | null) | null = null;
  /** With `steer`: finds the rail a rider is making for, to line them up with it. Null helps nobody; set by main */
  findLine: ((p: { x: number; y: number; z: number }, yaw: number) => { yaw: number; aside: number } | null) | null = null;
  /** The side of travel the chest is on, 1 right (regular): it decides which turn is the natural one. Set by main */
  chest: 1 | -1 = 1;
  /** Which way this pipe air turns round by itself, 0 when it does not */
  private airTurn: -1 | 0 | 1 = 0;
  private fromFakie = false;
  private level = 0;
  /** Level direction out of the last steep face */
  private faceX = 0;
  private faceZ = 0;
  private stall: { id: string; time: number; x: number; y: number; z: number } | null = null;
  /** F has to be let go before the coping is caught again */
  private stallSpent = false;
  /** Dropping in: seconds left, and the tilt, turn and height it eases from */
  private drop = { left: 0, pitch: 0, turn: 0, height: 0 };

  // Animation-facing trick state
  private flipId: string | null = null;
  private flipTimer = 0;
  private flipDuration = 0.5;
  /** Asked for while another trick was still going: starts as soon as the feet, or the hand, are free */
  private nextTrick: { id: string; grab: boolean; tapped: boolean } | null = null;
  /** How much faster the flip before it finishes */
  private hurry = 1;
  private chained = false;
  /** Pressed too late for this air: the next pop. left: seconds on the ground until it goes */
  /** A low wall ahead that the rider is about to go up: a point on its face, and its top */
  private wallie: { x: number; z: number; top: number; from: number; /** Too tall to go over: the way off it, for a wallplant */ off?: { x: number; z: number } } | null = null;
  /** Turning round after a wallplant: how far there was to go, and how long it takes */
  private turnBack: { from: number; time: number; takes: number } | null = null;
  /** Seconds into a hippie jump at which something has been jumped; 0 for nothing in the way */
  private overAt = 0;
  private soon: { id: string; left: number; kept: number } | null = null;
  private swapLeft = 0;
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
  /** Through standing water, which holds the wheels back */
  wading = false;
  get speed(): number { return this._speed; }
  get isGrounded(): boolean { return !this.airborne; }
  get isAirborne(): boolean { return this.airborne; }
  /** Metres from the board down to what is under it, but 0 over a quarter pipe */
  get height(): number { return this.airborne && !this.offPipe ? Math.max(0, this.feet.y - this.groundY) : 0; }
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
  get spinAngle(): number { return this._spinAngle + this.revertSpin + this.moveSpin + this.drop.turn * this.dropLeft + this.slideAt * SLIDE_TURN; }
  /** Powersliding: how far the board is across, 1 with the chest facing the way of travel, -1 with the back */
  get powerslide(): number { return this.slideAt * this.chest; }
  private get moveSpin(): number {
    const turning = this.moveId ? (MOVES[this.moveId].halfTurns ?? 0) * moveTurned(this.moveTimer / this.moveDuration) : 0;
    return Math.PI * (this.movedTurns + turning * this.moveSide);
  }
  /** 1 at the start of dropping in, easing to 0 */
  private get dropLeft(): number { return THREE.MathUtils.smoothstep(this.drop.left / DROP_IN_TIME, 0, 1); }
  /** The lip trick being held */
  get stallTrick(): string | null { return this.stall?.id ?? null; }
  /** Heading for a coping square on, on the face or above it: F means a lip trick there, not a grind along it */
  get lipBound(): boolean {
    const steep = this.airborne ? this.offPipe : this.pitch > LIP_PITCH;
    return steep && -(Math.sin(this._yaw) * this.faceX + Math.cos(this._yaw) * this.faceZ) > LIP_SQUARE;
  }
  /** An air off a pipe: how much of it is done, and the way the rider turns round in it (1 with the chest toward the coping, -1 with the back) */
  get vertAir(): { t: number; turn: number } | null {
    if (!this.airborne || !this.offPipe || this.moveId) return null;
    return { t: this.airTime / Math.max(0.01, this.airTime + this.flightLeft), turn: this.airTurn * this.chest };
  }
  private get gravity(): number { return this.offPipe || this.floating ? GRAVITY * PIPE_GRAVITY * this.rider.pipeGravity : GRAVITY; }
  /** 0 to 1: how far the rider is folded down for speed */
  get speedTuck(): number { return this.airborne ? 0 : THREE.MathUtils.smoothstep(this._speed, TUCK_FROM, TUCK_AT); }
  /** In the air off something fast and big, so the camera shows the way down */
  get floats(): boolean { return this.airborne && this.floating; }
  /** Over the lip of a quarter pipe, with the landing below worth showing. A somersault is shown off until its top, a flip or a grab while still on the way up */
  get overLanding(): boolean {
    const showing = this.moveId !== null ? SHOW_UNTIL : this.flipId !== null || this.grabId !== null ? SHOW_RISING : Infinity;
    return this.airborne && this.offPipe && this.verticalVel <= showing;
  }
  /** Seconds until the board is back at the height of the ground below */
  private get flightLeft(): number {
    const height = Math.max(0, this.body.position.y - HALF_HEIGHT - this.groundY);
    return (this.verticalVel + Math.sqrt(this.verticalVel ** 2 + 2 * this.gravity * height)) / this.gravity;
  }
  /** The same, unless ground rising ahead, such as a ramp, meets the wheels sooner. Rays, so only for when a trick is pressed */
  private landsIn(): number {
    const level = this.flightLeft;
    if (this.offPipe || this.wall || this._speed < 1) return level;
    const feet = this.body.position.y - HALF_HEIGHT, sin = Math.sin(this._yaw), cos = Math.cos(this._yaw);
    for (let t = LOOK_STEP; t < level; t += LOOK_STEP) {
      const x = this.body.position.x + sin * this._speed * t, z = this.body.position.z + cos * this._speed * t;
      // A little low, as the steps of the real fall are: skimming a ramp counts as meeting it
      const y = feet + this.verticalVel * t - (this.gravity * t * (t + LOOK_STEP)) / 2 - SKIM, hit = groundHit(this.world, x, z, y + 2);
      if (!hit || hit.y <= y || hit.y < this.groundY + SKIM) continue;
      // The side of a box or a ledge is a wall, not a landing
      return hit.normalY > 0.95 && hit.y - y > STEP_HEIGHT ? level : t - LOOK_STEP;
    }
    return level;
  }
  /** 0 a small hop to 1 a big air, from the speed this air started with */
  get airTuck(): number { return this.airborne ? this._airTuck : 0; }
  get fakie(): boolean { return this._fakie; }
  get grabHeld(): boolean { return this.grabHeldNow; }
  get manualBalance(): number | null { return this.manualId ? this.balance.value : null; }
  get manualTrick(): string | null { return this.manualId; }
  /** Needle while grinding, -1 left to 1 right */
  get grindBalance(): number | null { return this._grindType !== null ? this.balance.value : null; }
  /** Needle in a lip trick, -1 left to 1 right */
  get stallBalance(): number | null { return this.stall ? this.balance.value : null; }
  /** On the face of a bank or a quarter pipe */
  get onRamp(): boolean { return !this.airborne && this._grindType === null && Math.max(Math.abs(this.pitch), Math.abs(this.roll)) > PUSH_MAX_PITCH; }
  /** False in the middle of a flip, grab or spin, where catching a rail would be a bail */
  get readyToGrind(): boolean { return !this.airborne || judgeLanding({ ...this.landingState(), dropHeight: 0 }, this.rider).clean; }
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

  /** The same for drawing: dropping in, the board is a moment behind */
  get drawnFeet(): THREE.Vector3 {
    const f = this.feet;
    f.y += this.drop.height * this.dropLeft;
    return f;
  }

  /** The point under the board: on the ground, a step above it, or on a grind line */
  get feet(): THREE.Vector3 {
    const p = this.body.position;
    return new THREE.Vector3(p.x, p.y - HALF_HEIGHT, p.z);
  }

  /** The trick the animation should show */
  get trick(): TrickAnim {
    if (this.manualId) return this.manualId;
    if (this.moveId && !this.flipId) return this.moveId;
    if (this.grabId) return this.grabId;
    if (this.flipId) return this.flipId;
    if (this.ollieTimer >= 0) return 'ollie';
    return 'none';
  }

  get trickProgress(): number {
    if (this.manualId) return 0.5;
    if (this.moveId && !this.flipId) return Math.min(this.moveTimer / this.moveDuration, 1);
    if (this.grabId) {
      if (this.grabReleaseTimer >= 0) return 0.75 + 0.25 * Math.min(this.grabReleaseTimer / GRAB_IN, 1);
      return Math.min(this.grabTimer / GRAB_IN, 1) * 0.25 + (this.grabTimer > GRAB_IN ? 0.25 : 0);
    }
    if (this.flipId) return Math.min(this.flipTimer / this.flipDuration, 1);
    if (this.ollieTimer >= 0) return Math.min(this.ollieTimer / this.ollieDuration, 1);
    return 0;
  }

  /** The K move turning the body while the board flips under it, which `trick` shows then */
  get somersault(): { id: string; t: number } | null {
    return this.moveId && this.flipId ? { id: this.moveId, t: Math.min(this.moveTimer / this.moveDuration, 1) } : null;
  }

  /** Cruising on or off. On, it keeps about the speed the rider has now; W sets a new one and S ends it */
  toggleCruise(): boolean {
    this.cruiseSpeed = this.cruiseSpeed === null ? THREE.MathUtils.clamp(this._speed, CRUISE_MIN, CRUISE_MAX) : null;
    this.cruisePush = false;
    return this.cruising;
  }

  /** The turn the wheels are in, a little behind the thumb and calmer at speed */
  private easeSteer(want: number, delta: number): number {
    const calm = 1 - (1 - STEER_CALM.rate) * THREE.MathUtils.clamp((this._speed - STEER_CALM.from) / (STEER_CALM.to - STEER_CALM.from), 0, 1);
    this.steered += (want * calm - this.steered) * (1 - Math.exp(-delta / STEER_LAG));
    if (want === 0 && Math.abs(this.steered) < 0.004) this.steered = 0;
    return this.steered;
  }

  /** Keys lean the rider over, and the lean is what turns. In the air the body twists at once, there is nothing to lean on */
  private leanInto(want: number, delta: number): number {
    const deeper = want !== 0 && want * this.leaned >= 0;
    this.leaned += (want - this.leaned) * (this.airborne ? 1 : 1 - Math.exp(-delta / (deeper ? LEAN.into : LEAN.out)));
    if (Math.abs(want - this.leaned) < 0.02) this.leaned = want;
    return this.leaned;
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
    const more = !this.nextTrick && this.flipId && this.flipTimer < this.flipDuration * FLIP_CATCH ? withMoreTurns(this.flipId) : null;
    if (!more) return false;
    const from = Number(more.slice(-1)) - 1;
    const progress = progressWithMoreTurns(this.flipTimer / this.flipDuration, from, from + 1);
    const calm = Math.max(this.flipDuration * 1.1, FLIP_TURNS_MIN[more.slice(-1)]), left = this.landsIn() - 1 / 60, two = from === 1;
    // As long as it takes to be done just before the wheels land
    const duration = THREE.MathUtils.clamp((left - CHAIN_SPARE) / Math.max(1 - progress, 1e-3), two ? calm * TURNS_RUSH : calm, calm);
    if (progress + left / duration < GAMBLE[more.slice(-1)]) return false;
    this.flipDuration = duration;
    this.flipTimer = progress * duration;
    this.flipId = more;
    this.airTricks[this.airTricks.length - 1] = more;
    return true;
  }

  /**
   * J in the air. A flip at once if the feet are free; the same flip again, or J alone, adds a turn to the one going;
   * another one is thrown as soon as this one is caught. aimed: a direction was held
   */
  pressFlip(id: string, aimed: boolean): 'now' | 'next' | 'later' | null {
    // One without the time for it would be a fall, and throw away what is already landed
    if (!this.flipId && this.airborne && !this.wall && this.landsIn() < CHAIN_FLIP) return this.popSoon(id);
    if (this.startFlip(id)) return 'now';
    // The board is on the ground: that flip comes with the feet back on it
    if (this.hippie) { this.popSoon(id); return 'next'; }
    const going = this.flipId && (TRICKS[this.flipId].base ?? this.flipId);
    if ((!aimed || going === id) && this.addFlipTurn()) return 'now';
    return this.chain(id, false) ? 'next' : this.popSoon(id);
  }

  /** The press is not lost: that flip comes off the ground, right after the landing */
  private popSoon(id: string): 'later' | null {
    if (!this.airborne || this.wall) return null;
    this.soon = { id, left: SOON_AFTER, kept: SOON_KEPT };
    return 'later';
  }

  /** In the air if it fits after all, or the rider rolled off a lip with it waiting; else off the ground. A steep face is waited out */
  private playSoon(onRail: boolean, delta: number): void {
    const soon = this.soon!;
    // On a rail or in a manual something else has begun
    if (onRail || this.manualId || (soon.kept -= delta) <= 0) { this.soon = null; return; }
    if (this.airborne) {
      if (this.wall || this.flipId || this.grabId || this.nextTrick || this.landsIn() < CHAIN_FLIP + CHAIN_SPARE) return;
      this.soon = null;
      this.startFlip(soon.id);
      return;
    }
    if ((soon.left -= delta) > 0 || Math.abs(this.pitch) > PIPE_PITCH) return;
    this.soon = null;
    if (this.startFlip(soon.id)) this.jPopped = this.flipPopPending = true;
  }

  /** L in the air: now, or as soon as the feet have caught the board */
  pressGrab(id: string): boolean { return this.startGrab(id) || this.chain(id, true); }

  /** Lines a trick up behind the one going, if there is the air for both: it never costs the landing */
  private chain(id: string, grab: boolean): boolean {
    if (!this.airborne || this.wall || this.nextTrick || (!this.flipId && !this.grabId) || (this.moveId && grab)) return false;
    const before = this.flipId ? Math.max(0, this.flipDuration * FLIP_CATCH - this.flipTimer) : GRAB_IN - Math.max(0, this.grabReleaseTimer);
    const room = this.landsIn() - CHAIN_SPARE - (grab ? CHAIN_GRAB : CHAIN_FLIP);
    if (room < before / (this.flipId ? HURRY_MOST : 1)) return false;
    this.hurry = this.flipId ? Math.max(1, before / Math.max(room, 1e-3)) : 1;
    this.releaseGrab();
    this.nextTrick = { id, grab, tapped: false };
    return true;
  }

  private playNext(): void {
    const next = this.nextTrick;
    this.nextTrick = null;
    this.hurry = 1;
    if (!next) return;
    this.chained = next.grab ? this.startGrab(next.id) : this.startFlip(next.id);
    if (next.tapped) this.releaseGrab();
  }

  /** True once, when a trick that was waiting for the one before it has begun */
  consumeChained(): boolean { const c = this.chained; this.chained = false; return c; }

  /** L on a rail: over into another grind, without leaving it. null: whichever comes next */
  swapGrind(to: string | null): boolean {
    const now = this._grindType;
    if (now === null || this.airborne || this.swapLeft > 0) return false;
    const id = to && to !== now ? to : GRINDS[(GRINDS.indexOf(now) + 1) % GRINDS.length];
    this._grindType = id;
    this.swapLeft = SWAP_AFTER;
    // The weight comes back over the board. The key that chose the grind does not lean yet
    this.balance.nudge(-this.balance.value / 2);
    this.leanReady = { plus: false, minus: false };
    this.started.push(id);
    return true;
  }

  /** L, or Q and E, in a manual: half way round on two wheels and down onto the other pair */
  pivot(): boolean {
    if (!this.manualId || this.revertTimer >= 0) return false;
    this.manualId = this.manualId === 'manual' || this.manualId === 'one_foot_manual' ? 'nose_manual' : 'manual';
    this.revertTimer = 0;
    this._fakie = !this._fakie;
    this.balance.start(this.manualLevel + 1, this.rider.manualCalm);
    this.leanReady = { plus: false, minus: false };
    this.started.push('pivot');
    return true;
  }

  /** K in a manual: the free foot comes off, or goes back on */
  private footOff(): void {
    if (this.revertTimer >= 0) return;
    const off = { manual: 'one_foot_manual', nose_manual: 'one_foot_nose', one_foot_manual: 'manual', one_foot_nose: 'nose_manual' }[this.manualId!]!;
    this.manualId = off;
    if (!off.startsWith('one')) return;
    this.balance.nudge(-this.balance.value / 2);
    this.started.push(off);
  }

  /**
   * K: the move for where the rider is, now or within a moment. On the way up a quarter pipe it waits
   * for the lip. consumeMove says what came of it.
   */
  pressMove(signature: boolean, twist: number, forward = false): void {
    if (this.manualId) { this.footOff(); return; }
    if (this.moveId || this.stall || this.towed || this.hippie) return;
    if (this.wall) {
      this.leaveWall(true);
      const { min, max } = MOVES.wall_flip, time = this.flightLeft * 0.9;
      if (time < min) this.moveResult = 'short';
      else this.beginMove('wall_flip', Math.min(time, max), 0);
      return;
    }
    if (this._grindType !== null) {
      if (MOVE_GRINDS.includes(this._grindType)) return;
      const id = moveFor('rail', signature);
      this._grindType = id;
      this.started.push(id);
      this.moveResult = { id, signature };
      return;
    }
    const plant = !this.airborne && this.pitch > PLANT_PITCH;
    this.queuedMove = { signature, twist, forward, left: !this.airborne && this.pitch > SLOPE_MIN ? MOVE_EARLY * 3 : MOVE_EARLY, plant };
  }

  consumeMove(): MoveResult | null { const r = this.moveResult; this.moveResult = null; return r; }

  /** Starts the waiting K move if there is the air for it */
  private tryMove(): void {
    const q = this.queuedMove!;
    if (this.flipId) return;
    this.queuedMove = null;
    const left = this.flightLeft;
    const place = this.offPipe || left > BIG_AIR ? (q.forward ? (q.twist ? 'bigAirRoll' : 'bigAirForward') : q.twist ? 'bigAirTwist' : 'bigAir') : q.forward ? 'ollieForward' : q.twist ? 'ollieSide' : 'ollie';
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
  startFlip(id: string, popVelocity = FLIP_POP * this.rider.pop): boolean {
    // In a somersault the board can flip as well
    if (this.flipId || this.manualId || this.grabId || (this.moveId && !(this.airborne && (MOVES[this.moveId].flips || MOVES[this.moveId].rolls)))) return false;
    // Kicked off the wall with it
    if (this.wall) this.leaveWall(true);
    if (!this.airborne) this.pop(popVelocity, false);
    this.flipId = id;
    this.flipTimer = 0;
    this.hurry = 1;
    this.flipDuration = THREE.MathUtils.clamp(this.landsIn() * 0.85, FLIP_FASTEST, 0.8);
    this.airTricks.push(id);
    return true;
  }

  /** L on the ground: off one foot and up. Not on a face, or with a pop charged: that L is an early grab */
  startStep(id: string): boolean {
    if (this.airborne || this.stall || this.towed || this._grindType !== null || this.charge > 0 || Math.abs(this.pitch) > SLIDE_MAX_PITCH) return false;
    const wall = this.lowWallAhead();
    if (wall) { this.wallie = wall; return false; }
    if (id !== 'hippie') return this.startFlip(id, (id === 'fastplant' ? FASTPLANT_POP : STEP_POP) * this.rider.pop);
    const path = this.boardPath();
    // The board would not get through: on foot over it, board in hand
    if (!path) return this.startFlip('boneless', STEP_POP * this.rider.pop);
    if (!this.startFlip(id, HIPPIE_POP * this.rider.pop)) return false;
    this.flipDuration = (2 * HIPPIE_POP * this.rider.pop) / GRAVITY;
    this.overAt = path.overAt;
    return true;
  }

  /** Off the board, which rolls on below */
  get hippie(): boolean { return this.flipId === 'hippie'; }

  /** Where the board goes while the rider jumps: level and clear all the way, or null. overAt: when the last thing over it is behind the rider */
  private boardPath(): { overAt: number } | null {
    const { x, y, z } = this.feet, sin = Math.sin(this._yaw), cos = Math.cos(this._yaw);
    const v = HIPPIE_POP * this.rider.pop, time = (2 * v) / GRAVITY, far = this._speed * time + 0.4;
    for (const side of [-0.12, 0, 0.12]) for (const h of [0.08, 0.2]) {
      const fx = x - cos * side, fz = z + sin * side;
      if (firstHit(this.world, { x: fx, y: y + h, z: fz }, { x: fx + sin * far, y: y + h, z: fz + cos * far }) !== null) return null;
    }
    let overAt = 0;
    for (let d = 0.04; d < far; d += 0.04) {
      const px = x + sin * d, pz = z + cos * d;
      const low = groundHit(this.world, px, pz, y + 0.25)?.y ?? 0;
      if (Math.abs(low - y) > HIPPIE_LEVEL) return null;
      if ((groundHit(this.world, px, pz, y + 1.6)?.y ?? 0) - y < HIPPIE_OVER) continue;
      // Coming down on it is no landing
      if (d > far - 0.8) return null;
      overAt = d / Math.max(this._speed, 0.1);
    }
    return { overAt };
  }

  /** A ledge, a box or a low wall straight ahead, near enough to go up it now */
  private lowWallAhead(): typeof this.wallie {
    const { x, y, z } = this.feet, sin = Math.sin(this._yaw), cos = Math.cos(this._yaw);
    if (this._speed < MANUAL_MIN_SPEED) return null;
    const near = THREE.MathUtils.clamp(this._speed * WALLIE.ahead, WALLIE.least, WALLIE.most), reach = Math.max(near, Math.min(WALLPLANT.most, this._speed * WALLPLANT.seen));
    const from = new THREE.Vector3(x, y + 0.2, z), wall = wallToward(this.world, from, new THREE.Vector3(x + sin * reach, y + 0.2, z + cos * reach));
    if (!wall || wall.normal.x * sin + wall.normal.z * cos > -0.6) return null;
    const top = groundHit(this.world, wall.at.x + sin * 0.06, wall.at.z + cos * 0.06, y + 1.7)?.y ?? 0;
    if (top - y < WALLIE.low || top - y > WALLIE.high) {
      const tall = wallToward(this.world, new THREE.Vector3(x, y + 1.3, z), new THREE.Vector3(x + sin * (reach + 0.1), y + 1.3, z + cos * (reach + 0.1)));
      return tall && Math.abs(wall.normal.y) < 0.1 && this._speed >= 3 ? { x: wall.at.x, z: wall.at.z, top: y, from: 0, off: { x: wall.normal.x, z: wall.normal.z } } : null;
    }
    if (Math.hypot(wall.at.x - x, wall.at.z - z) > near) return null;
    return { x: wall.at.x, z: wall.at.z, top, from: 0 };
  }

  /** Metres along the heading to the face of that wall */
  private toWallie(): number {
    const w = this.wallie!;
    return (w.x - this.body.position.x) * Math.sin(this._yaw) + (w.z - this.body.position.z) * Math.cos(this._yaw);
  }

  /** Rolls up to the wall, then up its face and off the top, however late the key came */
  private stepWallie(): void {
    const w = this.wallie!, left = this.toWallie(), y = this.body.position.y - HALF_HEIGHT;
    if (!this.airborne) {
      if (left < -0.5 || left > WALLPLANT.most + 0.5 || this._speed < 0.5 || this._grindType !== null || this.manualId) { this.wallie = null; return; }
      if (w.off) {
        if (left > RIDER_PROBE.radius + this._speed * WALLPLANT.ahead) return;
        if (!this.startFlip('wallplant', WALLPLANT.pop * this.rider.pop)) { this.wallie = null; return; }
        this.flipDuration = (2 * WALLPLANT.pop * this.rider.pop) / GRAVITY * 0.95;
        this.jPopped = this.flipPopPending = true;
        return;
      }
      const up = Math.max(WALLIE.pop, Math.sqrt(2 * GRAVITY * (w.top - y + WALLIE.over)));
      const rise = (up - Math.sqrt(Math.max(0, up * up - 2 * GRAVITY * (w.top - y)))) / GRAVITY;
      if (left > RIDER_PROBE.radius + this._speed * rise) return;
      w.from = Math.max(left, RIDER_PROBE.radius + 0.05);
      if (this.startFlip('wallie', up)) this.jPopped = this.flipPopPending = true;
      else this.wallie = null;
      return;
    }
    if (w.off) {
      if (left > RIDER_PROBE.radius + 0.1 + this._speed / 60) return;
      // The foot is on the wall: off it again the way a ball would go, and the body comes round after
      const sin = Math.sin(this._yaw), cos = Math.cos(this._yaw), into = sin * w.off.x + cos * w.off.z;
      const yaw = Math.atan2(sin - 2 * into * w.off.x, cos - 2 * into * w.off.z), from = Math.atan2(Math.sin(this._yaw - yaw), Math.cos(this._yaw - yaw));
      this._yaw = yaw;
      this._speed = Math.max(WALLPLANT.least, this._speed * WALLPLANT.keep);
      this._spinAngle = from;
      this.turnBack = { from, time: 0, takes: Math.max(0.15, this.flightLeft * WALLPLANT.turn) };
      this.wallie = null;
      return;
    }
    // Late on the key: the wheels are on the face already, and it carries them up
    const k = THREE.MathUtils.clamp(1 - (left - RIDER_PROBE.radius) / Math.max(w.from - RIDER_PROBE.radius, 0.05), 0, 1);
    this.body.position.y = Math.max(this.body.position.y, y + HALF_HEIGHT, HALF_HEIGHT + w.top * k + (y * (1 - k)));
    if (left < -0.3) this.wallie = null;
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
    if (this.nextTrick?.grab) this.nextTrick.tapped = true;
    if (this.grabId && this.grabHeldNow) {
      this.grabHeldNow = false;
      this.grabReleaseTimer = 0;
    }
  }

  startManual(id: string): boolean {
    if (this.airborne || this.manualId || this.stall || this._speed < MANUAL_MIN_SPEED) return false;
    this.manualId = id;
    this.balance.start(this.manualLevel, this.rider.manualCalm);
    this.leanReady = { plus: false, minus: false };
    return true;
  }

  /**
   * Shift: sets a manual down, or starts one. In the air it waits for the landing, and just before or
   * after landing back on a quarter pipe it is a revert. 'revert' asks for one anywhere.
   */
  pressShift(manualId: string): void {
    if (this.endManual() || this._grindType !== null || this.stall || this.towed) return;
    if (this.airborne) this.queuedShift = { id: manualId, left: SHIFT_EARLY };
    else if (this.revertLeft > 0 || manualId === 'revert') this.revert();
    else if (this.startManual(manualId)) this.started.push(manualId);
  }

  /** The board turns around under the same direction of travel */
  private revert(): void {
    if (this.revertTimer >= 0 || this._speed < MANUAL_MIN_SPEED) return;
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
    this.slideSide = this.slideAt = 0;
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
    this.revertLeft = this.landedOnPipe ? REVERT_LATE * this.rider.revertLate : 0;
    const shift = this.queuedShift;
    this.queuedShift = null;
    if (shift) this.pressShift(shift.id);
  }

  /** Back on the board after a bail, or after a zone switch */
  /** speed: already rolling, m/s */
  reset(feet: { x: number; y: number; z: number }, yaw: number, speed = 0): void {
    this.body.position.set(feet.x, feet.y + HALF_HEIGHT, feet.z);
    this._yaw = yaw;
    this._speed = speed;
    this.verticalVel = 0;
    this.airborne = false;
    this.groundY = feet.y;
    this.steered = 0;
    this.leaned = 0;
    this.pitch = this.roll = this._slopePitch = this._slopeRoll = 0;
    this._fakie = false;
    this.clearHeld();
  }

  /** Drops held grabs, charges, manuals and pending events (zone switches, bails) */
  clearHeld(): void {
    this.slideSide = this.slideAt = this.slideTime = 0;
    this.stall = null;
    this.stallSpent = true;
    this.airTurn = 0;
    this.drop.left = 0;
    this.towed = false;
    this.wall = null;
    this.walls = [];
    this.nextTrick = null;
    this.soon = null;
    this.wallie = this.turnBack = null;
    this.overAt = 0;
    this.hurry = 1;
    this.chained = false;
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
    this.driftX = this.driftZ = this.bumpX = this.bumpZ = 0;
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
    if (this._grindType !== null || this.stall) return 'grind';
    // Rolling up to a wall, the camera is already on its way round
    if (this.chargeOwner === 'j' || (this.wallie && !this.airborne)) return 'charge';
    if (this.airborne && this.airTricks.length > 0) return this.jPopped ? 'popped' : 'air';
    if (this.manualId) return 'manual';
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
    this.drop.left = Math.max(0, this.drop.left - delta);
    this.swapLeft = Math.max(0, this.swapLeft - delta);
    if (!input.stall) this.stallSpent = false;
    if (this.stall) { this.holdStall(delta, input); return; }
    if (input.stall && this.catchCoping(input.stall)) return;
    if (this.towed) { this.stepTowed(delta); return; }
    const inManual = this.manualId !== null;
    const onRail = this._grindType !== null;
    // On a rail the line steers, and A and D balance
    this.heldSide = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const canSlide = !this.airborne && !onRail && !inManual && input.backward && !input.forward && Math.abs(this.pitch) < SLIDE_MAX_PITCH;
    if (this.slideSide === 0 && canSlide && this.heldSide !== 0 && this._speed > SLIDE_FROM) { this.slideSide = -this.heldSide; this.slideTime = 0; }
    else if (this.slideSide !== 0 && (!canSlide || this._speed < SLIDE_UNTIL)) this.slideSide = 0;
    this.slideAt += (this.slideSide - this.slideAt) * Math.min(1, SLIDE_RATE * delta);
    if (this.slideSide === 0 && Math.abs(this.slideAt) < 0.01) this.slideAt = 0;
    if (this.slideSide !== 0) {
      const before = this.slideTime;
      this.slideTime += delta;
      if (before < SLIDE_COUNTS && this.slideTime >= SLIDE_COUNTS) this.started.push('powerslide');
    }
    // Sideways the wheels do not steer
    const turnInput = onRail || this.slideSide !== 0 || this.hippie || this.wallie ? (this.leaned = 0) : input.steer === undefined ? this.leanInto(-this.heldSide, delta) : -this.easeSteer(input.steer, delta);
    this._turnInput = turnInput;
    // With a stick, down in the air is on the way to a trick
    this._braking = input.backward && !input.forward && !inManual && !onRail && !(this.airborne && input.steer !== undefined);
    // Seconds of air at this speed would carry a rider off the side of any landing
    this._yaw += turnInput * this.turnSpeed * (this.floats ? FLOAT_STEER : 1) * delta;
    const helped = input.steer !== undefined && this.findLine !== null && Math.abs(turnInput) < HELP.under;
    if (helped && !this.airborne && !onRail && !inManual && !this._braking && this._speed > HELP.from) this.lineUp(turnInput, delta);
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
      this._speed = Math.max(GRIND_MIN_SPEED, this._speed * (1 - GRIND_DRAG * this.rider.grindDrag * delta));
    } else if (thrusting) {
      this._speed = Math.min(this._speed + this.pushThrust * this.rider.speed * delta, this.maxSpeed);
    } else if (this._braking) {
      this._speed = Math.max(this._speed - (this.slideSide !== 0 ? SLIDE_BRAKE : this.brakeForce) * delta, 0);
    } else {
      // A skateboard rolls: letting go of W is cruising, not braking. On slopes gravity decides how far up a face you get
      if (!this.airborne) this._speed = inManual || onSlope ? this._speed * (1 - (SLOPE_DRAG + (TUCK_DRAG - SLOPE_DRAG) * this.speedTuck + WIND * Math.max(0, this._speed - WIND_FROM)) * delta) : this.rolled(delta * this.rider.rolling);
      if (this.wading && !this.airborne) this._speed *= 1 - WATER_DRAG * delta;
      if (this._speed < 0.01 && !onSlope) this._speed = 0;
    }
    // With K pressed for a handplant the climb is easier, so an ordinary run-up makes the lip
    if (onSurface) this._speed += slopeAccel(this.pitch) * (this.queuedMove?.plant || (input.stall && this.lipBound) ? PLANT_CLIMB : 1) * delta;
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

    if (this.wallie) this.stepWallie();

    // ── Walls ──
    const forward = new CANNON.Vec3(Math.sin(this._yaw), 0, Math.cos(this._yaw));
    // Speed runs along the surface; only its level part moves us across the map
    const level = onSurface ? Math.cos(this.pitch) : 1;
    const feetY = this.body.position.y - HALF_HEIGHT;
    // The grind line carries the rider; see rideRail
    const travel = onRail ? 0 : this._speed * level * delta;
    const wantX = forward.x * travel, wantZ = forward.z * travel;
    // Going up a low wall, it is not in the way
    const [dx, dz] = resolveWalls(this.world, this.body.position.x, this.wallie && this.airborne ? Math.max(feetY, this.wallie.top) : feetY, this.body.position.z, wantX, wantZ, RIDER_PROBE);
    // Keep only the speed that survived the wall: head-on stops, a glancing hit slides on
    const wanted = Math.hypot(wantX, wantZ);
    if (wanted > 0.001) {
      const before = this._speed;
      this._speed *= Math.hypot(dx, dz) / wanted;
      if (this._speed < before * 0.9) this.pendingWallHit = { before, after: this._speed };
      // Straight into the face of it: what the wall took out of the movement
      const nx = (wantX - dx) / wanted, nz = (wantZ - dz) / wanted, into = Math.hypot(nx, nz);
      if (into > 0.7 && before > BUMP_FROM) {
        const back = Math.min(BUMP_MAX, before * BUMP);
        this.bumpX = (-nx / into) * back;
        this.bumpZ = (-nz / into) * back;
        this.landingShock = Math.max(this.landingShock, Math.min(0.8, before / 9));
      }
      if (into > 0.05 && onSurface && input.forward && !input.backward && (helped || Math.abs(turnInput) < STRAIGHT)) this.shyFrom(Math.atan2(nx, nz), delta);
    }
    this.body.position.x += dx;
    this.body.position.z += dz;
    if (this.driftX !== 0 || this.driftZ !== 0) {
      const [sx, sz] = resolveWalls(this.world, this.body.position.x, feetY, this.body.position.z, this.driftX * delta, this.driftZ * delta, RIDER_PROBE);
      this.body.position.x += sx;
      this.body.position.z += sz;
    }

    if (this.bumpX !== 0 || this.bumpZ !== 0) {
      const [bx, bz] = resolveWalls(this.world, this.body.position.x, feetY, this.body.position.z, this.bumpX * delta, this.bumpZ * delta, RIDER_PROBE);
      this.body.position.x += bx;
      this.body.position.z += bz;
      const fade = Math.exp(-BUMP_FADE * delta);
      this.bumpX *= fade;
      this.bumpZ *= fade;
      if (onRail || Math.hypot(this.bumpX, this.bumpZ) < 0.05) this.bumpX = this.bumpZ = 0;
    }

    // ── Ground ──
    const groundBefore = this.groundY;
    // The pipe is too thin to find by ray from a rider who has drifted off its line; a grind holds them on it anyway
    let hit = onRail ? null : sampleContact(this.world, this.body.position.x, this.body.position.z, this._yaw, this.body.position.y + 2);
    this.groundY = onRail ? feetY : hit?.y ?? 0;
    // A flat top more than a step above the feet is a ledge we clipped into, not ground to snap up onto.
    // If the ground under the old position is just as high we were already embedded (e.g. spawned
    // inside a platform), so let the snap lift us out instead of pinning us in place.
    if (!this.airborne && hit && this.groundY - feetY > STEP_HEIGHT && hit.ny > 0.95) {
      const back = groundHit(this.world, this.body.position.x - dx, this.body.position.z - dz, this.body.position.y + 2);
      const embedded = back !== null && back.y - feetY > STEP_HEIGHT;
      const past = embedded ? null : this.slipPast(feetY);
      if (past) {
        // Brushed along something thin, such as a rail: it pushes the rider aside, it does not stop them
        hit = past;
        this.groundY = past.y;
        this._speed *= GLANCE_KEEP;
      } else if (!embedded) {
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
    if (hit && !this.airborne && Math.abs(this.pitch) > PIPE_PITCH) {
      const n = Math.hypot(hit.nx, hit.nz) || 1;
      this.faceX = hit.nx / n;
      this.faceZ = hit.nz / n;
    }
    // Standing up through the bend of a transition: it bends the same way going up and coming down
    const bend = this.pitch - prevPitch;
    if (onSurface && !this.airborne && (input.forward || this.cruising) && !this._crouched && bend > 0 && bend < LAUNCH_BEND && Math.max(Math.abs(this.pitch), Math.abs(prevPitch)) > PUMP_FROM) this._speed *= 1 + PUMP * bend;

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
    const popVelocity = (OLLIE_MIN + (OLLIE_MAX - OLLIE_MIN) * Math.min(this.charge / OLLIE_CHARGE, 1)) * this.rider.pop;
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
        this.pressFlip(this.heldFlip, true);
      }
    }
    if (this.soon) this.playSoon(onRail, delta);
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
      if ((dropped || bent) && this.dropsIn(hit, feetY)) {
        this.touchFace(feetY, hit!.y);
      } else if (dropped || bent) {
        const v = takeoffVelocity(this._speed, prevPitch);
        this.leaveGround(v.vertical);
        this._speed = v.horizontal;
        if (prevPitch > VERT_PITCH) {
          this.leftPipe(prevPitch, input);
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
    // Pressed at the foot of the face: still meant for the lip
    if (this.queuedMove && !this.airborne && this.pitch > PLANT_PITCH) this.queuedMove.plant = true;
    // Rolled back down, or off onto the deck, without reaching the lip
    if (this.queuedMove?.plant && !this.airborne && this.pitch < PLANT_PITCH) this.queuedMove = null;
    if (this.airborne) {
      this.airTime += delta;
      if (this.queuedMove && this.popGrace <= 0) this.tryMove();
      this.verticalVel -= this.gravity * (this.wall ? WALL_GRAVITY : 1) * delta;
      if (this.plantY !== null) { this.verticalVel = 0; this.body.position.y = this.plantY; }
      this.body.position.y += this.verticalVel * delta;
      this.peakFeetY = Math.max(this.peakFeetY, this.body.position.y - HALF_HEIGHT);
      this.spin(delta, (input.spinLeft ? 1 : 0) - (input.spinRight ? 1 : 0), input.backward);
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
      const level = this.moveId ? PIPE_LEVEL.move : this.airTurn !== 0 ? PIPE_LEVEL.turn : Math.abs(this._spinAngle) > 0.5 ? PIPE_LEVEL.spin : PIPE_LEVEL.straight;
      this.level += (level - this.level) * Math.min(1, PIPE_LEVEL_RATE * delta);
      const aim = this.facePitch * (1 - this.level * k);
      this._slopePitch += (aim - this._slopePitch) * Math.min(1, 16 * delta);
      this._slopeRoll -= this._slopeRoll * Math.min(1, AIR_LEVEL_RATE * delta);
    } else if (this.airborne) {
      const k = Math.min(1, AIR_LEVEL_RATE * delta);
      this._slopePitch -= this._slopePitch * k;
      this._slopeRoll += ((this.wall ? -this.wall.side * WALL_LEAN : 0) - this._slopeRoll) * (this.wall ? Math.min(1, 14 * delta) : k);
    } else if (this._grindType !== null) {
      this._slopePitch = this._slopeRoll = 0;
    } else {
      this._slopePitch = this.pitch + (this.drop.pitch - this.pitch) * this.dropLeft;
      this._slopeRoll = this.roll;
    }

    // ── Trick timers ──
    if (this.moveId && (this.moveTimer += delta) >= this.moveDuration) this.endMove();
    if (this.flipId) {
      const before = this.flipTimer;
      this.flipTimer += delta * this.hurry;
      const at = this.flipDuration * FLIP_CATCH;
      if (before < at && this.flipTimer >= at) this.caught = this.flipId;
      if (this.flipTimer >= (this.nextTrick ? at : this.flipDuration)) { this.flipId = null; this.playNext(); }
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
        if (this.grabReleaseTimer >= GRAB_IN) { this.grabId = null; this.grabReleaseTimer = -1; this.playNext(); }
      }
    }
    if (this.manualId) {
      const lean = this.lean(input.forward, input.backward);
      if (this._speed < MANUAL_MIN_SPEED) this.manualId = null;
      else if (this.balance.update(delta, lean, this.rider)) {
        this.manualId = null;
        this.manualFailed = true;
      }
    }
    if (this._grindType !== null && this.balance.update(delta, this.lean(input.right, input.left), this.rider)) this.grindFailed = true;
    if (!this.airborne) this.revertLeft = Math.max(0, this.revertLeft - delta);
    if (this.revertTimer >= 0 && (this.revertTimer += delta) >= REVERT_TIME) this.revertTimer = -1;

    if (this.body.position.y < -10) {
      this.body.position.set(this.home.x, this.home.y + 1, this.home.z);
      this._speed = 0;
      this.verticalVel = 0;
      this.airborne = false;
    }
  }

  /** Turns the rider along what they are pushing against, the shorter way round. wall: the way straight into it */
  private shyFrom(wall: number, delta: number): void {
    const off = Math.atan2(Math.sin(this._yaw - wall), Math.cos(this._yaw - wall)), side = off < 0 ? -1 : 1;
    this._yaw += side * Math.min(SHY_RATE * delta, Math.max(0, Math.PI / 2 + SHY_PAST - Math.abs(off)));
  }

  /** Moves a rider who drifted into something thin out to its nearer side; null, and no move, where there is no ground to ride beside it */
  private slipPast(feetY: number): Contact | null {
    const { x, y, z } = this.body.position, rx = -Math.cos(this._yaw), rz = Math.sin(this._yaw);
    for (const by of GLANCE_ASIDE) for (const side of [1, -1]) {
      const px = x + rx * by * side, pz = z + rz * by * side;
      const c = sampleContact(this.world, px, pz, this._yaw, y + 2);
      if (!c || Math.abs(c.y - feetY) > STEP_HEIGHT || resolveWalls(this.world, x, feetY, z, px - x, pz - z, RIDER_PROBE).every((d) => d === 0)) continue;
      this.body.position.x = px;
      this.body.position.z = pz;
      return c;
    }
    return null;
  }

  /** Towards the rail ahead, unless they are steering away from it */
  private lineUp(turnInput: number, delta: number): void {
    const line = this.findLine!(this.feet, this._yaw);
    if (!line) return;
    const want = line.yaw + Math.atan2(Math.sign(line.aside) * Math.max(0, Math.abs(line.aside) - HELP.beside), HELP.look);
    const off = Math.atan2(Math.sin(want - this._yaw), Math.cos(want - this._yaw));
    if (off * turnInput < 0) return;
    this._yaw += Math.sign(off) * Math.min(Math.abs(off), HELP.rate * delta);
  }

  /** Rolling slowly off the deck of a ramp: down the face with it, not out over it */
  private dropsIn(hit: Contact | null, feetY: number): boolean {
    if (!hit || this._speed > DROP_IN_MAX || this.charge > 0 || hit.ny > Math.cos(LIP_PITCH)) return false;
    const f = this.feet, line = this.findCoping?.({ x: f.x, y: feetY, z: f.z }, LIP_REACH);
    // Outward, down the face, and not sideways off its end
    return !!line && Math.sin(this._yaw) * hit.nx + Math.cos(this._yaw) * hit.nz > 0.3;
  }

  private touchFace(fromY: number, y: number): void {
    this.drop = { left: DROP_IN_TIME, pitch: this._slopePitch, turn: 0, height: fromY - y };
    this.body.position.y = y + HALF_HEIGHT;
    this.started.push('drop_in');
  }

  /** Near a coping with F held: the board stops on it. From below on the way up, or out of the air on the way down */
  private catchCoping(id: string): boolean {
    if (this.stallSpent || this.manualId || this.moveId || this.flipId || this.grabHeldNow || !STALLS[id] || !this.lipBound) return false;
    if (this.airborne && this.verticalVel > 0) return false;
    const f = this.feet, line = this.findCoping?.(f, LIP_REACH * 2);
    if (!line) return false;
    const above = f.y - line.y;
    if (Math.hypot(line.x - f.x, line.z - f.z) > LIP_REACH || above < -LIP_REACH || above > LIP_ABOVE) return false;
    // Square to the coping, into the deck. Turning about the deck in the air, the rider is part of the way round already
    const spun = this._spinAngle - Math.round(this._spinAngle / (Math.PI * 2)) * Math.PI * 2;
    const into = [line.yaw + Math.PI / 2, line.yaw - Math.PI / 2].sort((a, b) => Math.cos(b - this._yaw) - Math.cos(a - this._yaw))[0];
    const turn = spun - this.stallTurn(id);
    this.drop = { left: DROP_IN_TIME, pitch: this._slopePitch, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), height: 0 };
    this._yaw = into;
    this.stall = { id, time: 0, x: line.x, y: line.y, z: line.z };
    this.stallSpent = true;
    this.airborne = this.offPipe = false;
    this.airTurn = 0;
    this._spinAngle = this.movedTurns = 0;
    this.airTricks = [];
    this.ollieTimer = -1;
    this.verticalVel = this._speed = 0;
    this.pitch = this.roll = 0;
    this.charge = 0;
    this.chargeOwner = null;
    this.isPushing = false;
    this.push = new PushCycle();
    this.queuedMove = null;
    this.lateBoost = 0;
    this.balance.start(this.manualLevel);
    this.leanReady = { plus: false, minus: false };
    this.landingShock = 0.5;
    this.started.push(id);
    return true;
  }

  /** Radians the model turns board and rider in this stall */
  private stallTurn(id: string): number { return STALLS[id].yaw * Math.PI * 2 * this.chest; }

  /** On the coping: balance, until F is let go (back in), or a jump off it */
  private holdStall(delta: number, input: SkaterInput): void {
    const st = this.stall!, p = this.body.position;
    st.time += delta;
    this.heldSide = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this._turnInput = 0;
    this._braking = false;
    const k = Math.min(1, 20 * delta);
    p.x += (st.x - p.x) * k;
    p.z += (st.z - p.z) * k;
    p.y += (st.y + HALF_HEIGHT - p.y) * k;
    this.groundY = st.y;
    this._slopePitch -= this._slopePitch * Math.min(1, 14 * delta);
    this._slopeRoll = 0;
    this.landingShock = Math.max(0, this.landingShock - delta * 4);

    const jHeld = input.flipHeld != null;
    if (jHeld) this.heldFlip = input.flipHeld!;
    this._crouched = input.ollieHeld || jHeld;
    if (this._crouched) this.charge += delta;
    const hop = (this.wasOllieHeld && !input.ollieHeld) || (this.wasFlipHeld && !jHeld);
    const flip = this.wasFlipHeld && !jHeld ? this.heldFlip : null;
    this.wasOllieHeld = input.ollieHeld;
    this.wasFlipHeld = jHeld;
    if (hop && this.charge > 0) { this.hopOut(flip); return; }
    if (!input.stall && st.time >= STALL_MIN) { this.dropBackIn(); return; }
    if (this.balance.update(delta, this.lean(input.right, input.left), this.rider)) this.manualFailed = true;
  }

  /** Off the coping and down the face: turned round to ride forward, or backward from the tricks that end that way */
  private dropBackIn(): void {
    const { id } = this.stall!, out = this.leaveCoping();
    this._yaw += Math.PI;
    if (STALLS[id].fakie) this._fakie = !this._fakie;
    const turn = STALLS[id].fakie ? 0 : this.stallTurn(id) - Math.PI;
    const hit = sampleContact(this.world, out.x, out.z, this._yaw, out.y + 1);
    const y = Math.min(out.y, hit?.y ?? out.y);
    this.body.position.set(out.x, y + HALF_HEIGHT, out.z);
    this.groundY = y;
    this.pitch = hit?.pitch ?? 0;
    this.roll = 0;
    this._speed = DROP_SPEED;
    this.drop = { left: DROP_IN_TIME, pitch: 0, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), height: out.y - y };
  }

  /** Space or J: up off the coping, and round to come back down the face */
  private hopOut(flip: string | null): void {
    const { id } = this.stall!, from = this.stallTurn(id), out = this.leaveCoping();
    this.body.position.x = out.x;
    this.body.position.z = out.z;
    this.leaveGround(HOP_OUT);
    this.leftPipe(VERT_PITCH, null);
    this._slopePitch = 0;
    this.popGrace = POP_GRACE;
    // Turned past half already: the short way on from here
    if (Math.abs(from) > 0.1) this.airTurn = from > 0 ? 1 : -1;
    this.drop = { left: DROP_IN_TIME, pitch: 0, turn: Math.atan2(Math.sin(from), Math.cos(from)), height: 0 };
    this.ollied = true;
    this.ollieTimer = 0;
    this.ollieDuration = this.stretchedDuration();
    if (flip && this.startFlip(flip)) { this.jPopped = true; this.flipPopPending = true; }
  }

  /** Ends the stall; returns the spot just past the coping, over the face */
  private leaveCoping(): { x: number; y: number; z: number } {
    const { x, y, z } = this.stall!;
    this.stall = null;
    this.charge = 0;
    this._crouched = false;
    return { x: x - Math.sin(this._yaw) * OVER_LIP, y, z: z - Math.cos(this._yaw) * OVER_LIP };
  }

  /** The speed left after that long rolling on the flat */
  private rolled(delta: number): number { return Math.max(0, this._speed * (1 - ROLL_DRAG * delta) - ROLL_LOSS * delta); }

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
    if (this.walls.length >= WALLS_AN_AIR || this.offPipe || this.flipId || this.grabId || this.moveId || this._speed < GRIND_MIN_ENTRY) return;
    for (const side of [1, -1] as const) {
      const w = this.wallBeside(side, WALL_REACH / WALL_ALONG);
      const last = this.walls[this.walls.length - 1];
      if (!w || (last && last.x * w.x + last.z * w.z > 0.5)) continue;
      const facing = Math.sin(this._yaw) * w.x + Math.cos(this._yaw) * w.z;
      // Leaving it, or straight into it
      if (facing > 0.1 || facing < -Math.sqrt(1 - WALL_ALONG ** 2) || w.gap * Math.sqrt(1 - facing ** 2) > WALL_REACH) continue;
      // Along the wall, the way the rider was going
      this._yaw = Math.atan2(-w.z * side, w.x * side);
      this.wall = { x: w.x, z: w.z, side, time: 0 };
      this.walls.push({ x: w.x, z: w.z });
      this.driftX = this.driftZ = 0;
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
    if (!w || jump || !input.wallHeld || wall.time > WALL_TIME * this.rider.wallTime || !this.airborne) {
      this.leaveWall(jump);
      return;
    }
    // Drawn in until the wheels are on it
    const off = (w.gap - RIDER_PROBE.radius - WALL_GAP) * Math.min(1, 12 * delta);
    this.body.position.x -= wall.x * off;
    this.body.position.z -= wall.z * off;
  }

  /** jump: kicked off it, up and away */
  private leaveWall(jump: boolean): void {
    const { x, z } = this.wall!, push = jump ? WALL_PUSH : 1;
    this.wall = null;
    this.driftX = x * push;
    this.driftZ = z * push;
    if (jump && this.airborne) { this.verticalVel = FLIP_POP * this.rider.pop; this.ollied = true; }
  }

  private pop(velocity: number, ollie: boolean): void {
    // The pop pushes off the board, along the surface normal, on top of the speed along the surface.
    // Off kickers and banks it takes none of the speed away, so the gap behind them can be cleared
    const p = this.airborne || this._grindType !== null ? 0 : this.pitch;
    const horizontal = this._speed * Math.cos(p) - (p > 0 && p < PIPE_PITCH ? 0 : velocity * Math.sin(p));
    const thrown = this._speed * Math.sin(p);
    const up = velocity * Math.cos(p) * (this._speed > FLOAT_SPEED && thrown > FLOAT_UP && p < PIPE_PITCH ? FLOAT_POP : 1);
    this.leaveGround(thrown + (p > PIPE_PITCH ? Math.max(up, this.lipBoost(velocity)) : up));
    // On vert the push off the wall would throw the rider out over the flat: keep them over the face
    this._speed = p > VERT_PITCH ? 0 : Math.max(0, horizontal);
    if (p > VERT_PITCH) this.leftPipe(p, null);
    if (this._grindType !== null) this.leaveRail();
    this.popGrace = POP_GRACE;
    this.ollied = ollie;
    this.ollieTimer = 0;
    this.ollieDuration = this.stretchedDuration();
  }

  /** Vert air, with room for a big moment */
  private leftPipe(pitch: number, input: SkaterInput | null): void {
    this.offPipe = true;
    this.level = PIPE_LEVEL.turn;
    // The way the rider steers at the lip; with nothing held, with the back to the coping
    const steer = input ? (input.left ? 1 : 0) - (input.right ? 1 : 0) : this._turnInput;
    this.airTurn = steer !== 0 ? (steer > 0 ? 1 : -1) : this.chest === 1 ? -1 : 1;
    this.bigMoment = 'waiting';
    this.facePitch = pitch;
    this.setTuck();
  }

  private lipBoost(popVelocity: number): number { return LIP_BOOST * (popVelocity / OLLIE_MAX); }

  /** K on the way up: one hand on the coping, then back down the face */
  private beginPlant(): void {
    const { signature, twist: side, forward } = this.queuedMove!;
    const id = moveFor(forward ? 'lipForward' : side ? 'lipSide' : 'lip', signature);
    this.queuedMove = null;
    this.plantY = this.body.position.y;
    this.verticalVel = 0;
    this.beginMove(id, MOVES[id].max, side);
  }

  /** Q and E turn the rider; let go near a half turn and it settles onto it. A K move does its own turning */
  private spin(delta: number, dir: number, straight = false): void {
    if (this.turnBack) {
      const b = this.turnBack;
      b.time += delta;
      this._spinAngle = b.from * (1 - THREE.MathUtils.smoothstep(b.time / b.takes, 0, 1));
      if (b.time >= b.takes) this.turnBack = null;
      return;
    }
    if (this.flipId === 'wallplant') return;
    if (this.airTurn !== 0) {
      const t = this.airTime / Math.max(0.01, this.airTime + this.flightLeft);
      if (dir !== 0 || this.moveId || this.queuedMove || (straight && t < STRAIGHT_UNTIL)) this.airTurn = 0;
      else {
        // Round about the deck like the hand of a clock, so the nose that went up comes down first
        const to = this.airTurn * Math.PI * THREE.MathUtils.smootherstep(t, AIR_TURN_FROM, AIR_TURN_TO);
        if (Math.abs(to) > Math.abs(this._spinAngle)) this._spinAngle = to;
        return;
      }
    }
    if (dir !== 0 && !this.moveId && !this.hippie && !(this.easySpin && !this.timeToSpin(dir))) {
      this._spinAngle += dir * (this.offPipe ? PIPE_SPIN_RATE : SPIN_RATE) * this.rider.spin * delta;
      return;
    }
    const off = Math.round(this._spinAngle / Math.PI) * Math.PI - this._spinAngle;
    if (this.moveId || this.easySpin || Math.abs(off) < SPIN_SETTLE) this._spinAngle += Math.sign(off) * Math.min(Math.abs(off), (this.easySpin ? EASY_SETTLE_RATE : SETTLE_RATE) * delta);
  }

  /** Whether the next half turn that way can still be finished before the ground */
  private timeToSpin(dir: number): boolean {
    const turned = this._spinAngle * dir / Math.PI, left = Math.ceil(turned + 0.02) - turned;
    return left * Math.PI < (this.offPipe ? PIPE_SPIN_RATE : SPIN_RATE) * this.rider.spin * (this.flightLeft - 0.05);
  }

  /** A short ollie rises about 0.6 m, a full one 1.4 m */
  private setTuck(): void {
    this._airTuck = THREE.MathUtils.clamp((Math.max(0, this.verticalVel) ** 2 / (2 * this.gravity) - 0.6) / 1.2, 0, 1);
  }

  private leaveGround(velocity: number): void {
    this.floating = !this.airborne && this._speed > FLOAT_SPEED && velocity > FLOAT_UP;
    this.slideSide = this.slideAt = 0;
    this.fromFakie = this._fakie;
    this.walls = [];
    this.nextTrick = null;
    this.hurry = 1;
    this.offPipe = false;
    this.airTurn = 0;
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
    if (this.overAt > 0 && this.airTime > this.overAt) this.airTricks = this.airTricks.map((id) => (id === 'hippie' ? 'hippie_over' : id));
    this.overAt = 0;
    this.wallie = this.turnBack = null;
    this.endMove();
    this.pendingLanding = {
      snapshot,
      airTricks: [...this.airTricks],
      halfTurns: Math.round(this._spinAngle / Math.PI),
      grabTicks: Math.floor(this.grabTicksTotal),
      ollied: this.ollied,
      offPipe: this.offPipe,
      moveTurns: this.movedTurns,
      fromFakie: this.fromFakie,
      airTurn: this.offPipe && Math.abs(Math.round(this._spinAngle / Math.PI)) === 1 ? this.airTurn : 0,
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
    this.nextTrick = null;
    this.hurry = 1;
    this.grabId = null;
    this.grabHeldNow = false;
    this.ollieTimer = -1;
  }

  private landingState(): Omit<LandingSnapshot, 'dropHeight'> {
    const residual = this._spinAngle - Math.round(this._spinAngle / Math.PI) * Math.PI;
    const flipUnfinished = this.flipId !== null && this.flipTimer < this.flipDuration;
    return {
      flipProgress: this.moveId ? Math.min(this.moveTimer / this.moveDuration, flipUnfinished ? this.flipTimer / this.flipDuration : 1) : flipUnfinished ? this.flipTimer / this.flipDuration : null,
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
