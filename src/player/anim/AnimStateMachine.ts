import type { TrickAnim } from '../Skater';
import type { PushPhase } from './PushCycle';
import type { Mode } from '../RiderMode';
import type { BailView } from '../bail/BailBody';
import { sampleFall, sampleGetup } from '../bail/falls';
import { TRICKS } from '../tricks/catalog';
import { JOINTS, mirrorPose, type Joint, type JointPose, type Stance, type Vec3 } from './mirror';
import { POSES, CARVE_TOE, CRUISE } from './poses';
import { walkBody } from './walkCycle';
import { inVertAir, onRamp, rampWeight } from './rampPose';
import { STALLS } from '../tricks/stalls';
import { BodySprings } from './springs';
import { animFor, sampleTrick, type BoardPose, type Kick } from './tricks';

export type BaseState =
  | 'idle' | 'charge' | 'push' | 'ride' | 'carve' | 'brake' | 'pop' | 'air' | 'land'
  | 'grind' | 'manual' | 'bail' | 'getup' | 'walk' | 'mount';

export interface AnimInput {
  mode: Mode;
  speed: number;
  maxSpeed: number;
  grounded: boolean;
  pushPhase: PushPhase;
  /** +1 left, -1 right */
  turn: number;
  braking: boolean;
  grinding: boolean;
  grindType: string | null;
  /** The fall to draw while bailing */
  bail: BailView | null;
  mountProgress: number;
  walkSpeed: number;
  /** Radians through the walk cycle */
  stridePhase: number;
  trick: TrickAnim;
  trickProgress: number;
  /** Landing impact 0 to 1 */
  shock: number;
  /** Space held: 0 to 1 */
  crouch: number;
  /** How high this air goes, 0 a small hop to 1 a big one: the knees come up with it */
  airTuck?: number;
  /** Manual needle -1 (back) to 1 (front), or null */
  manualBalance: number | null;
  /** Grind needle -1 (left) to 1 (right), or null */
  grindBalance?: number | null;
  /** Tilt of the ground along the heading, radians, positive climbing */
  slope?: number;
  /** An air off a pipe: the share of it done, and which way the rider turns round in it; null for any other air */
  vertAir?: { t: number; turn: number } | null;
  /** Powersliding: 1 chest first, -1 back first, 0 not */
  powerslide?: number;
  /** Radians a second the body is turning, positive to the left; leave out where nobody knows */
  turning?: number;
  /** Effective stance: fakie riding passes the mirrored stance */
  stance: Stance;
}

export interface PoseFrame {
  state: BaseState;
  /** Stance-correct (already mirrored for goofy) */
  joints: JointPose;
  hipDrop: number;
  /** Metres each foot rises off the deck */
  frontLift: number;
  backLift: number;
  /** Authored for regular; the model applies the stance sign */
  /** Metres off each foot's place on the board: toward the nose, toward the toe side */
  frontKick: Kick;
  backKick: Kick;
  board: BoardPose;
  /** Turns of body and board around the vertical while grinding (boardslides) */
  grindYaw: number;
  /** Metres the rider and board sit back along the board while grinding (nose and tail slides) */
  grindSlide: number;
  /** 0 to 1: the board turned over for a darkslide */
  dark: number;
  /** Metres the hips are off the middle of the board, toward the tail */
  hipShift: number;
  cameraMoment: boolean;
  /** 0 to 1, how far the body has turned toward the push stance */
  pushWeight: number;
  /** Radians the body turns from sideways toward travel (regular sense) */
  bodyYaw: number;
  /** Extra radians the front foot turns toward the nose */
  frontFootYaw: number;
  /** 1 riding sideways, 0 facing the way the body moves (walking, falling) */
  stand: number;
}

const POP_TIME  = 0.12;
/** How hard a pop shakes the body, where the hardest landing is 1 */
const POP_JOLT  = 0.3;
const LAND_TIME = 0.25;
const MOVING    = 0.5;
/** How fast the board swings from one grind into the next, per second */
const RAIL_SWAP = 16;
const PUSH_BODY_YAW = 65 * Math.PI / 180;
const PUSH_FOOT_YAW = 25 * Math.PI / 180;

const approach = (cur: number, target: number, rate: number, dt: number): number =>
  cur + (target - cur) * (1 - Math.exp(-rate * dt));

function addInto(out: Record<Joint, Vec3>, pose: JointPose, weight = 1): void {
  for (const j of Object.keys(pose) as Joint[]) {
    const v = pose[j]!;
    out[j] = [out[j][0] + v[0] * weight, out[j][1] + v[1] * weight, out[j][2] + v[2] * weight];
  }
}

/** Metres the board and feet come up toward the hips at the top of a big air */
const TUCK_LIFT = 0.16;

/** Folded down for speed: chest on the knees, front hand low by the board, back arm trailing. From the first speed to the second */
const TUCK = {
  from: 15.5, full: 19, hipDrop: 0.2,
  joints: { hips: [8, 0, 0], spine: [20, 0, 0], spine1: [10, 0, 0], neck: [-10, 0, 0], head: [-16, 0, 0], frontArm: [0, 34, -30], backArm: [0, -34, 6] } as JointPose,
};
const clamp01 = (t: number): number => Math.min(Math.max(t, 0), 1);

function zeroPose(): Record<Joint, Vec3> {
  const p = {} as Record<Joint, Vec3>;
  for (const j of JOINTS) p[j] = [0, 0, 0];
  return p;
}

export class AnimStateMachine {
  /** Glide to every pose without any weight, to compare with in the pose lab */
  stiff = false;
  private airTime  = 0;
  private landTime = Infinity;
  private wasGrounded = true;
  private time = 0;

  private joints = zeroPose();
  private readonly springs = new BodySprings();
  private lastShock = 0;
  private lastTurning = 0;
  private hipDrop = POSES.idle.hipDrop;
  private frontLift = 0;
  private backLift = 0;
  private frontKick: Kick = [0, 0];
  private backKick: Kick = [0, 0];
  private roll = 0;
  private pitch = 0;
  private pushWeight = 0;
  private stand = 1;
  private walkWeight = 0;
  /** Seconds of just rolling along */
  private rolling = 0;
  private dark = 0;
  private tuck = 0;
  private hipShift = 0;
  private onRail = false;
  /** Turn, slide, pitch and roll of a board on a rail, so that changing from one grind to the next is a move and not a jump */
  private railBoard: [number, number, number, number] = [0, 0, 0, 0];
  /** Pitch, roll, lift and slide of a board on the coping, easing in and out */
  private stallBoard: [number, number, number, number] = [0, 0, 0, 0];

  update(dt: number, inp: AnimInput): PoseFrame {
    this.time += dt;
    const riding = inp.mode === 'riding';
    if (riding && inp.grounded) {
      if (!this.wasGrounded) this.landTime = 0;
      else this.landTime += dt;
      this.airTime = 0;
    } else if (riding) {
      this.airTime = this.wasGrounded ? 0 : this.airTime + dt;
    }
    this.wasGrounded = !riding || inp.grounded;

    const state = this.pickState(inp);
    const speedRatio = Math.min(inp.speed / inp.maxSpeed, 1);
    const toeSide = inp.stance === 'regular' ? -inp.turn : inp.turn;

    // ── Target pose ──
    // A fall ends standing in the walk pose; until then the FallPoser places the hips and limbs
    const baseKey = state === 'carve' ? 'ride' : state === 'getup' || state === 'bail' ? 'walk' : state;
    const target = zeroPose();
    addInto(target, POSES[baseKey].joints);
    let hipDrop = POSES[baseKey].hipDrop;
    let frontLift = 0, backLift = 0;
    let frontKick: Kick = [0, 0], backKick: Kick = [0, 0];
    let standTarget = 1;

    if (state === 'ride' || state === 'carve' || state === 'idle') hipDrop += speedRatio * 0.08;
    if (state === 'carve') addInto(target, CARVE_TOE, toeSide);
    // Nothing to do but roll: the rider stands up and loosens, the slower the more. Fast, they stay low
    this.rolling = state === 'ride' ? this.rolling + dt : 0;
    if (this.rolling > 0) {
      const ease = Math.min(this.rolling / 1.2, 1) * (1 - Math.max(0, speedRatio - 0.6) / 0.4);
      const shift = Math.sin(this.rolling * 0.9) * ease, breath = Math.sin(this.rolling * 1.7) * ease;
      addInto(target, CRUISE, ease);
      addInto(target, { hips: [0, 0, shift * 2.5], spine: [breath, shift * 3, -shift * 3], frontArm: [0, 0, breath * 3], backArm: [0, 0, -breath * 3], head: [0, shift * 8, 0] });
      hipDrop -= 0.05 * ease;
    }
    if (state === 'land') hipDrop += inp.shock * 0.22;
    const ramp = inp.grounded && riding ? rampWeight(inp.slope ?? 0) : 0;
    if (ramp > 0 && (state === 'ride' || state === 'carve' || state === 'land' || state === 'push' || state === 'charge')) {
      const r = onRamp(inp.slope!);
      // Crouched for a pop the legs stay folded; a landing stays as low as it hit
      if (state !== 'charge') hipDrop = hipDrop + ((state === 'land' ? Math.max(r.hipDrop, hipDrop * 0.8) : r.hipDrop) - hipDrop) * ramp;
      addInto(target, r.joints, ramp * (state === 'charge' ? 0.4 : 1));
    }
    // Faster than anyone pushes: folded down out of the wind, the front hand by the board
    const tuck = state === 'ride' || state === 'carve' ? clamp01((inp.speed - TUCK.from) / (TUCK.full - TUCK.from)) : 0;
    this.tuck = approach(this.tuck, tuck, 5, dt);
    if (riding && inp.grounded && this.tuck > 0.01) {
      addInto(target, TUCK.joints, this.tuck);
      hipDrop = Math.max(hipDrop, POSES.ride.hipDrop + 0.08) + TUCK.hipDrop * this.tuck;
    }
    const vert = !inp.grounded && riding && (state === 'pop' || state === 'air') ? inp.vertAir ?? null : null;
    if (vert) {
      const v = inVertAir(vert.t, vert.turn);
      hipDrop = v.hipDrop;
      addInto(target, v.joints);
    }
    if (state === 'charge') hipDrop = 0.12 + 0.22 * inp.crouch;
    if (state === 'push') {
      // Arms counter-swing against the pushing leg
      const swing = inp.pushPhase === 'contact' ? 1 : inp.pushPhase === 'reach' ? -1 : 0;
      addInto(target, { frontArm: [0, -24 * swing, 0], backArm: [0, -24 * swing, 0], spine: [4 * swing, 0, 0] });
    }
    if (state === 'grind') {
      const sway = Math.sin(this.time * 3.1) * 3;
      addInto(target, { spine: [0, 0, sway], frontArm: [0, 0, sway * 1.5], backArm: [0, 0, sway * 1.5] });
      // Falling to the chest side folds the rider forward, to the back side straightens them; the arms swing against it
      const toe = (inp.grindBalance ?? 0) * (inp.stance === 'regular' ? 1 : -1);
      addInto(target, { hips: [toe * 10, 0, 0], spine: [toe * 14, 0, 0], frontArm: [toe * 30, 0, -10 * Math.abs(toe)], backArm: [toe * 30, 0, 10 * Math.abs(toe)] });
      hipDrop += 0.14 * inp.crouch;
    }
    if (state === 'manual') {
      // The body leans with the balance needle, arms flail against it
      const lean = (inp.manualBalance ?? 0) * 14;
      addInto(target, { spine: [lean, 0, -lean * 0.5], frontArm: [0, 0, -lean * 1.4], backArm: [0, 0, -lean * 1.4] });
    }
    const slide = inp.grounded && riding ? inp.powerslide ?? 0 : 0;
    if (slide !== 0) {
      // Weight back against the way it goes: over the heels chest first, over the toes back first
      const k = Math.abs(slide);
      addInto(target, { hips: [-22 * slide, 0, 0], spine: [slide > 0 ? 14 * k : -8 * k, 0, 0], frontArm: [0, -20 * slide, 34 * k], backArm: [0, 20 * slide, -34 * k], head: [0, slide > 0 ? -60 * k : 50 * k, 0] });
      hipDrop += 0.1 * k;
    }
    if (state === 'idle') hipDrop += Math.sin(this.time * 1.4) * 0.01;
    if (state === 'walk' || state === 'getup' || state === 'mount' || state === 'bail') standTarget = 0;
    if (state === 'bail' || state === 'getup') {
      const { fall, side, fallT, getupT } = inp.bail!;
      const up = getupT === null ? null : sampleGetup(fall, getupT, side);
      const bend = (up ?? sampleFall(fall, fallT, side)).joints;
      // Falls go to a side of the world, not of the stance: undo the goofy mirror applied at the end
      addInto(target, inp.stance === 'regular' ? bend : mirrorPose(bend), 1 - (up?.standWeight ?? 0));
    }

    const trickDef = riding && inp.trick !== 'none' && state !== 'grind' ? animFor(inp.trick) : null;
    const board: BoardPose = { flip: 0, shove: 0, wrap: 0, pitch: 0, lift: 0, roll: 0 };
    if (trickDef) {
      const s = sampleTrick(trickDef, inp.trickProgress);
      addInto(target, s.joints);
      frontLift += s.frontLift;
      backLift += s.backLift;
      frontKick = s.frontKick;
      backKick = s.backKick;
      hipDrop += s.hipDrop;
      Object.assign(board, trickDef.board(inp.trickProgress));
      if (!inp.grounded && inp.trick !== 'hippie') board.lift += TUCK_LIFT * (inp.airTuck ?? 0) * Math.sin(Math.PI * Math.min(inp.trickProgress, 1));
    }
    let grindYaw = 0, grindSlide = 0, dark = 0, hipShift = 0;
    const g = state === 'grind' && inp.grindType ? TRICKS[inp.grindType]?.grind : undefined;
    if (g) {
      // Locking on is at once, as the rail holds it; from one grind to another the board swings over
      const to = [g.yaw, g.slide, g.pitch, g.roll], k = this.onRail ? 1 - Math.exp(-RAIL_SWAP * dt) : 1;
      this.railBoard = this.railBoard.map((v, i) => v + (to[i] - v) * k) as [number, number, number, number];
      [grindYaw, grindSlide] = this.railBoard;
      board.pitch += this.railBoard[2];
      board.roll += this.railBoard[3];
      dark = g.dark ? 1 : 0;
    }
    this.onRail = g !== undefined;

    const stall = state === 'grind' && inp.grindType ? STALLS[inp.grindType] : undefined;
    if (stall) {
      board.pitch += stall.pitch;
      board.roll += stall.roll;
      board.lift += stall.lift;
      grindYaw = stall.yaw;
      grindSlide = -stall.slide;
      hipShift = stall.hips;
      hipDrop += stall.hipDrop - POSES.grind.hipDrop;
      addInto(target, stall.joints);
    }
    // The board of a stall settles onto the coping with the body, not at once
    const settle = (c: number, t: number): number => approach(c, t, 16, dt);
    this.stallBoard = [settle(this.stallBoard[0], stall ? board.pitch : 0), settle(this.stallBoard[1], stall ? board.roll : 0), settle(this.stallBoard[2], stall ? board.lift : 0), settle(this.stallBoard[3], stall ? grindSlide : 0)];
    if (stall) { [board.pitch, board.roll, board.lift, grindSlide] = this.stallBoard; }
    else if (riding && state !== 'grind') { board.pitch += this.stallBoard[0]; board.roll += this.stallBoard[1]; board.lift += this.stallBoard[2]; grindSlide = this.stallBoard[3]; }
    this.hipShift = approach(this.hipShift, hipShift, 14, dt);

    this.dark = approach(this.dark, dark, 14, dt);
    if (this.dark < 0.01) this.dark = 0;

    // ── Smooth toward target ──
    const fast = trickDef || state === 'pop' || state === 'land' || state === 'bail' || state === 'charge';
    const rate = fast || vert || ramp > 0.5 ? 22 : 10;
    this.weigh(inp, state);
    if (riding && !this.stiff) {
      this.springs.follow(this.joints, target, rate, trickDef !== null || stall !== undefined, dt);
      // Springing up out of a landing, the legs still cannot be longer than they are
      this.hipDrop = Math.max(this.springs.sink(this.hipDrop, hipDrop, rate, dt), Math.min(hipDrop, POSES.idle.hipDrop) - 0.02);
    } else {
      // Falls and steps place the hands and feet on the ground, where a swing would put them through it
      this.springs.still();
      for (const j of JOINTS) {
        const c = this.joints[j], t = target[j];
        this.joints[j] = [approach(c[0], t[0], rate, dt), approach(c[1], t[1], rate, dt), approach(c[2], t[2], rate, dt)];
      }
      this.hipDrop = approach(this.hipDrop, hipDrop, rate, dt);
    }
    this.frontLift = approach(this.frontLift, frontLift, 20, dt);
    this.backLift  = approach(this.backLift, backLift, 20, dt);
    const glide = (c: Kick, t: Kick): Kick => [approach(c[0], t[0], 20, dt), approach(c[1], t[1], 20, dt)];
    this.frontKick = glide(this.frontKick, frontKick);
    this.backKick  = glide(this.backKick, backKick);
    this.roll      = approach(this.roll, state === 'carve' ? toeSide * 0.18 : 0, 8, dt);
    this.pitch     = approach(this.pitch, state === 'brake' ? -0.08 : 0, 8, dt);
    // The turn toward travel builds while the foot reaches, and the pivot back to sideways takes about 0.3 s
    this.pushWeight = approach(this.pushWeight, state === 'push' ? 1 : 0, state === 'push' ? 9 : 7, dt);
    this.stand = state === 'mount' ? inp.mountProgress : approach(this.stand, standTarget, state === 'bail' ? 14 : 8, dt);

    // On the wheels' trailing edge, the leading one light
    board.roll += this.roll - 0.1 * slide;
    board.pitch += this.pitch;

    // Added after the smoothing, which would make the arms and hips trail the feet
    this.walkWeight = approach(this.walkWeight, state === 'walk' ? 1 : 0, 10, dt);
    const gait = walkBody(inp.stridePhase, inp.walkSpeed);
    const joints = { ...this.joints };
    addInto(joints, gait.joints, this.walkWeight);
    return {
      state,
      joints: inp.stance === 'regular' ? joints : mirrorPose(joints),
      hipDrop: this.hipDrop + gait.hipDrop * this.walkWeight,
      frontLift: this.frontLift,
      backLift: this.backLift,
      frontKick: this.frontKick,
      backKick: this.backKick,
      board,
      grindYaw,
      grindSlide,
      dark: this.dark,
      hipShift: this.hipShift,
      cameraMoment: riding && (inp.grinding || (trickDef?.cameraMoment ?? false)),
      pushWeight: this.pushWeight,
      bodyYaw: this.pushWeight * PUSH_BODY_YAW,
      frontFootYaw: this.pushWeight * PUSH_FOOT_YAW,
      stand: this.stand,
    };
  }

  /** What the ride does to a loose body: landings and pops jolt it, a spin that starts or stops leaves the arms behind */
  private weigh(inp: AnimInput, state: BaseState): void {
    const hit = inp.shock - this.lastShock;
    this.lastShock = inp.shock;
    if (hit > 0.05) this.springs.jolt(Math.min(hit, 1));
    if (state === 'pop' && this.airTime === 0) this.springs.jolt(POP_JOLT);
    const turning = inp.turning ?? 0, change = turning - this.lastTurning;
    this.lastTurning = turning;
    this.springs.turned((inp.stance === 'regular' ? change : -change) * 180 / Math.PI);
  }

  private pickState(inp: AnimInput): BaseState {
    if (inp.mode === 'bailing' && inp.bail) return inp.bail.getupT === null ? 'bail' : 'getup';
    if (inp.mode === 'walking') return 'walk';
    if (inp.mode === 'mounting') return 'mount';
    if (inp.grinding) return 'grind';
    if (!inp.grounded) return this.airTime < POP_TIME ? 'pop' : 'air';
    if (this.landTime < LAND_TIME) return 'land';
    if (inp.pushPhase !== 'none') return 'push';
    if (inp.manualBalance !== null) return 'manual';
    if (inp.crouch > 0) return 'charge';
    if (inp.braking && inp.speed > MOVING) return 'brake';
    if (inp.turn !== 0 && inp.speed > MOVING) return 'carve';
    if (inp.speed > MOVING) return 'ride';
    return 'idle';
  }
}
