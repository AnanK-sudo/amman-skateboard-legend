import { TRICKS, type TrickDef } from '../tricks/catalog';
import type { JointPose, Joint } from './mirror';
import { CATCH, POP_END, flipTurned } from './flipCurve';

/** Board motion for regular stance; the model flips signs for goofy */
export interface BoardPose {
  /** Turns around the board's long axis */
  flip: number;
  /** Turns around the vertical axis (shove-it) */
  shove: number;
  /** Turns end over end around the back foot (impossible) */
  wrap: number;
  /** Radians, nose up */
  pitch: number;
  /** Metres above its riding height */
  lift: number;
  /** Radians, toe edge down */
  roll: number;
}

export interface TrickKey {
  t: number;
  /** Added on top of the base pose */
  joints?: JointPose;
  frontLift?: number;
  backLift?: number;
  hipDrop?: number;
  /** Metres each foot moves off its place on the board: toward the nose, toward the toe side */
  frontKick?: Kick;
  backKick?: Kick;
}

export type Kick = [nose: number, toe: number];

export interface TrickAnimDef {
  keys: TrickKey[];
  board: (t: number) => Partial<BoardPose>;
  cameraMoment: boolean;
}

export const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp01 = (t: number): number => Math.min(Math.max(t, 0), 1);
const arc = (t: number): number => Math.sin(Math.PI * clamp01(t));


/** What the rider's own body does in each flip, at its widest. Readable with the board hidden */
interface FlipBody {
  front: Kick; back: Kick;
  frontLift: number; backLift: number;
  joints: JointPose;
}

const FLIP_BODY: Record<string, FlipBody> = {
  // Front foot flicks off the heel edge, back knee tucks, weight a little back
  kickflip: { front: [0.14, -0.26], back: [0, 0.02], frontLift: 0.18, backLift: 0.28, joints: { spine: [6, 0, 4], frontArm: [0, 14, 26], backArm: [0, 0, 18], head: [20, -10, 0], neck: [8, 0, 0] } },
  // Front foot kicks out past the toes, body leans back over the heels, arms come forward
  heelflip: { front: [0.1, 0.34], back: [0, -0.04], frontLift: 0.16, backLift: 0.24, joints: { hips: [-10, 0, 0], spine: [-12, 0, 0], frontArm: [0, -44, 4], backArm: [0, 34, -8], head: [24, -6, 0], neck: [8, 0, 0] } },
  // Back foot sweeps the tail away behind, front foot floats, shoulders open the other way
  pop_shove_it: { front: [0, 0.04], back: [-0.1, -0.28], frontLift: 0.28, backLift: 0.1, joints: { spine: [2, 24, 0], frontArm: [0, 20, 6], backArm: [0, -10, -10], head: [22, -14, 0] } },
  // The same sweep wound up much further, arms wide
  shove_it_360: { front: [0.06, 0.1], back: [-0.2, -0.4], frontLift: 0.34, backLift: 0.16, joints: { hips: [0, -14, 0], spine: [10, 42, 0], spine1: [0, 14, 0], frontArm: [0, 34, 24], backArm: [0, -30, -26], head: [20, -26, 0] } },
  // Flick and sweep together: both feet off the heel edge, chest low
  varial_flip: { front: [0.16, -0.2], back: [-0.12, -0.22], frontLift: 0.2, backLift: 0.16, joints: { hips: [10, 0, 0], spine: [22, 14, 0], frontArm: [0, -10, -12], backArm: [0, 8, -30], head: [12, -10, 0] } },
  // Back foot scoops, front leg reaches off the nose, body tall and tilted back to the tail
  tre_flip: { front: [0.34, -0.06], back: [-0.14, 0.2], frontLift: 0.2, backLift: 0.2, joints: { hips: [-4, 0, 10], spine: [-6, 12, 18], frontArm: [0, -10, 40], backArm: [0, 10, 22], head: [26, -8, -8] } },
  // Board comes up between the legs: front knee to the chest, back leg out
  hardflip: { front: [0.1, 0.12], back: [-0.26, 0.08], frontLift: 0.46, backLift: 0.1, joints: { hips: [4, 0, 14], spine: [10, 0, 14], frontArm: [0, 0, 44], backArm: [0, -14, -34], head: [18, -10, -6] } },
  // The tre flip turned inside out: front heel kicks through, back foot sweeps the other way, chest opens
  laser_flip: { front: [0.3, 0.3], back: [-0.18, -0.24], frontLift: 0.22, backLift: 0.22, joints: { hips: [-8, 0, -8], spine: [-8, -16, -10], frontArm: [0, -36, 30], backArm: [0, 26, -22], head: [26, 6, 0] } },
  // Back leg carries the board over: back knee high, front leg out of the way, folded toward the nose
  impossible: { front: [0.26, 0.2], back: [0.04, 0.12], frontLift: 0.12, backLift: 0.46, joints: { hips: [8, 0, -12], spine: [14, 0, -18], frontArm: [0, -20, -40], backArm: [0, 10, -44], head: [14, -4, 10] } },
};

const scaled = (p: JointPose, k: number): JointPose =>
  Object.fromEntries(Object.entries(p).map(([j, v]) => [j, v.map(x => x * k)])) as JointPose;
const kick = (k: Kick, s: number): Kick => [k[0] * s, k[1] * s];

function flipAnim(def: TrickDef): TrickAnimDef {
  const m = def.flip!;
  const b = FLIP_BODY[def.base ?? def.id];
  // Shove-its counter-rotate the shoulders against the board; a double does not wind up any further
  const shoulders = -Math.max(-1, Math.min(1, m.shove)) * 18;
  return {
    cameraMoment: true,
    keys: [
      // Wind-up: crouch, shoulders load
      { t: 0, hipDrop: 0.08, joints: { spine: [6, -shoulders * 0.5, 0] } },
      // Pop: tail snaps, front foot slides up the board, body extends
      { t: 0.12, frontLift: 0.1, hipDrop: -0.04, joints: { spine: [-4, 0, 0], frontArm: [0, 0, 14], backArm: [0, 0, -14] } },
      // Trick: the feet do what that flip needs, and the body goes with them
      { t: 0.32, frontLift: b.frontLift, backLift: b.backLift, frontKick: b.front, backKick: b.back, joints: b.joints },
      { t: 0.5, frontLift: b.frontLift, backLift: b.backLift, frontKick: b.front, backKick: b.back, joints: b.joints },
      // Gathers over the board
      { t: 0.68, frontLift: 0.24, backLift: 0.24, frontKick: kick(b.front, 0.35), backKick: kick(b.back, 0.35), joints: scaled(b.joints, 0.5) },
      // Catch: legs reach down to meet the board
      { t: CATCH, frontLift: 0.02, backLift: 0.02, hipDrop: 0.02, joints: { spine: [8, 0, 0], head: [6, 0, 0] } },
      { t: 1, hipDrop: 0.06 },
    ],
    board: t => ({
      flip: m.flip * flipTurned(t),
      shove: m.shove * flipTurned(t),
      wrap: m.wrap * flipTurned(t),
      pitch: 0.42 * arc(t / (POP_END * 2)),
      lift: 0.14 * arc((t - 0.08) / 0.8),
    }),
  };
}

const GRAB_REACH: Record<string, JointPose> = {
  'front:heel': { spine: [6, 24, -30], spine1: [0, 12, -16], frontArm: [0, 44, -72], frontForeArm: [0, 8, 0], head: [14, -10, 0] },
  'front:nose': { spine: [22, 8, -14], spine1: [10, 0, 0], frontArm: [0, -8, -82], frontForeArm: [0, -4, 0], head: [18, 6, 0] },
  'back:toe':   { spine: [26, -10, 0], spine1: [10, 0, 0], backArm: [0, 56, 70], backForeArm: [0, 10, 0], head: [16, -16, 0] },
  'back:tail':  { spine: [20, -6, 14], spine1: [8, 0, 0], backArm: [0, 14, 78], backForeArm: [0, 6, 0], head: [14, -20, 0] },
  'back:heel':  { spine: [6, -24, 30], spine1: [0, -12, 16], backArm: [0, -46, 70], backForeArm: [0, -6, 0], head: [14, -14, 0] },
};

/** Grabs with a foot off: where each foot goes, and what the free arm does */
const FEET_OFF: Record<string, { front?: Kick; back?: Kick; frontLift?: number; backLift?: number; joints: JointPose }> = {
  // Front leg kicked out ahead past the nose, back arm up behind
  judo: { front: [0.42, 0.24], frontLift: 0.06, joints: { backArm: [0, -10, -38] } },
  // Back leg stretched down and away behind the tail
  benihana: { back: [-0.42, -0.12], backLift: -0.16, joints: { frontArm: [0, 0, 40] } },
  // Both off, one ahead and one behind, as if walking on air
  airwalk: { front: [0.34, 0.26], back: [-0.34, -0.26], frontLift: 0.04, backLift: 0.04, joints: { backArm: [0, -10, -30] } },
};

function grabAnim(def: TrickDef): TrickAnimDef {
  const reach = GRAB_REACH[`${def.grab!.hand}:${def.grab!.spot}`];
  // Method tweaks the board up behind the back
  const off = FEET_OFF[def.id];
  const hold = off ? { joints: { ...reach, ...off.joints }, frontKick: off.front, backKick: off.back, frontLift: off.frontLift, backLift: off.backLift } : { joints: reach };
  const tweak = def.id === 'method' ? 1 : 0;
  // Knees come up first (0 to 0.15), then the hand reaches (to 0.25); 0.25 to 0.75 is the hold
  return {
    cameraMoment: true,
    keys: [
      { t: 0 },
      { t: 0.15, hipDrop: 0.02, joints: { spine: [10, 0, 0] } },
      { t: 0.25, hipDrop: 0.02, ...hold },
      { t: 0.75, hipDrop: 0.02, ...hold },
      { t: 1 },
    ],
    board: t => {
      const up = Math.min(1, arc(t) * 1.6);
      return { lift: 0.36 * up, roll: (-0.15 - 0.45 * tweak) * up, pitch: 0.12 * tweak * up };
    },
  };
}

/** A pose held from a fifth of the way in to four fifths, with the board tucked up under the rider */
function heldMove(joints: JointPose, lift: number, board: (t: number) => Partial<BoardPose> = () => ({})): TrickAnimDef {
  return {
    cameraMoment: true,
    keys: [{ t: 0, hipDrop: 0.06 }, { t: 0.2, joints }, { t: 0.74, joints }, { t: 0.9, hipDrop: 0.04, joints: { spine: [8, 0, 0] } }, { t: 1, hipDrop: 0.06 }],
    board: t => ({ lift: lift * Math.min(1, arc(t) * 1.6), ...board(t) }),
  };
}

/** Back arm straight up past the head, which is down onto the coping; the front hand holds the board */
const PLANTED: JointPose = { spine: [-10, 0, 0], backArm: [0, 0, -84], frontArm: [0, 44, -60], frontForeArm: [0, 10, 0], head: [-24, 0, 0], neck: [-10, 0, 0] };
/** Both feet jump clear so the board can work underneath */
const jumpClear = (lift: number, joints: JointPose, board: (t: number) => Partial<BoardPose>): TrickAnimDef => ({
  cameraMoment: true,
  keys: [
    { t: 0, hipDrop: 0.08 }, { t: 0.2, frontLift: lift, backLift: lift, joints }, { t: 0.7, frontLift: lift, backLift: lift, joints },
    { t: 0.88, frontLift: 0.02, backLift: 0.02, hipDrop: 0.04 }, { t: 1, hipDrop: 0.06 },
  ],
  board,
});

const ANIMS: Record<string, TrickAnimDef> = {
  // The back hand holds the board to the feet while the front foot steps down in front and jumps
  boneless: {
    cameraMoment: true,
    keys: [
      { t: 0, hipDrop: 0.2, frontKick: [-0.04, 0.3], frontLift: -0.1, joints: GRAB_REACH['back:toe'] },
      { t: 0.14, hipDrop: 0.04, frontKick: [-0.08, 0.34], frontLift: -0.34, backLift: 0.02, joints: GRAB_REACH['back:toe'] },
      { t: 0.34, frontKick: [0, 0.3], frontLift: 0.02, joints: { ...GRAB_REACH['back:toe'], frontArm: [0, 0, 34] } },
      { t: 0.6, frontKick: [0, 0.06], frontLift: 0.12, joints: { ...GRAB_REACH['back:toe'], frontArm: [0, 0, 30] } },
      { t: 0.8, hipDrop: 0.02, joints: { spine: [10, 0, 0] } },
      { t: 1, hipDrop: 0.06 },
    ],
    board: t => ({ lift: 0.34 * arc((t - 0.04) / 0.9), roll: -0.3 * arc(t), pitch: 0.1 * arc(t) }),
  },
  // The front foot steps off behind, the back foot scoops the tail and the board comes round to meet both
  no_comply: {
    cameraMoment: true,
    keys: [
      { t: 0, hipDrop: 0.16, frontKick: [-0.02, -0.26], frontLift: -0.08, joints: { spine: [6, 18, 0] } },
      { t: 0.16, hipDrop: 0, frontKick: [-0.1, -0.32], frontLift: -0.32, backLift: 0.06, joints: { spine: [0, -16, 0], frontArm: [0, 10, 24], backArm: [0, -20, -20], head: [22, 0, 0] } },
      { t: 0.42, frontKick: [-0.04, -0.28], frontLift: 0.1, backLift: 0.26, joints: { spine: [6, -24, 0], frontArm: [0, 20, 20], backArm: [0, -24, -24], head: [24, 0, 0] } },
      { t: 0.68, frontKick: [0, -0.06], frontLift: 0.2, backLift: 0.2, joints: { spine: [8, -8, 0], head: [16, 0, 0] } },
      { t: CATCH, frontLift: 0.02, backLift: 0.02, hipDrop: 0.02 },
      { t: 1, hipDrop: 0.06 },
    ],
    board: t => ({ shove: -0.5 * flipTurned(t), pitch: 0.6 * arc(t / 0.5), lift: 0.12 * arc(t) }),
  },
  // The other foot: front hand on the nose, the back foot stamps down beside the tail and throws the rider up
  fastplant: {
    cameraMoment: true,
    keys: [
      { t: 0, hipDrop: 0.2, backKick: [0.04, 0.3], backLift: -0.1, joints: GRAB_REACH['front:nose'] },
      { t: 0.14, hipDrop: 0.04, backKick: [0.06, 0.34], backLift: -0.34, frontLift: 0.02, joints: GRAB_REACH['front:nose'] },
      { t: 0.36, backKick: [-0.2, 0.34], backLift: -0.1, joints: { ...GRAB_REACH['front:nose'], backArm: [0, 0, -40] } },
      { t: 0.62, backKick: [-0.06, 0.12], backLift: 0.1, joints: { ...GRAB_REACH['front:nose'], backArm: [0, 0, -34] } },
      { t: 0.82, hipDrop: 0.02, joints: { spine: [10, 0, 0] } },
      { t: 1, hipDrop: 0.06 },
    ],
    board: t => ({ lift: 0.34 * arc((t - 0.04) / 0.9), roll: 0.1 * arc(t), pitch: 0.24 * arc(t) }),
  },
  // Both feet straight up off the board, knees to the chest and arms high. The board stays on the ground: see SkaterModel
  hippie: {
    cameraMoment: true,
    keys: [
      { t: 0, hipDrop: 0.16, joints: { spine: [10, 0, 0] } },
      { t: 0.16, hipDrop: -0.04, joints: { spine: [-6, 0, 0], frontArm: [0, 0, 46], backArm: [0, 0, -46] } },
      { t: 0.42, frontLift: 0.3, backLift: 0.3, joints: { spine: [16, 0, 0], frontArm: [0, 0, 60], backArm: [0, 0, -60], head: [20, 0, 0] } },
      { t: 0.6, frontLift: 0.26, backLift: 0.26, joints: { spine: [14, 0, 0], frontArm: [0, 0, 52], backArm: [0, 0, -52], head: [24, 0, 0] } },
      { t: 0.86, joints: { spine: [8, 0, 0], frontArm: [0, 0, 20], backArm: [0, 0, -20], head: [16, 0, 0] } },
      { t: 1, hipDrop: 0.1 },
    ],
    board: () => ({}),
  },
  // The nose goes up the face, the wheels slap it, and the rider floats over the top
  wallie: {
    cameraMoment: true,
    keys: [
      { t: 0, hipDrop: 0.08, joints: { spine: [-8, 0, 10] } },
      { t: 0.2, frontLift: 0.04, backLift: 0.02, hipDrop: 0.02, joints: { spine: [-4, 0, 16], frontArm: [0, 0, 44], backArm: [0, 0, 20], head: [10, -12, 0] } },
      { t: 0.5, frontLift: 0.04, backLift: 0.04, hipDrop: 0.04, joints: { spine: [8, 0, -6], frontArm: [0, 0, 44], backArm: [0, 0, -44], head: [18, 0, 0] } },
      { t: 0.84, hipDrop: 0.04 },
      { t: 1, hipDrop: 0.06 },
    ],
    board: t => ({ pitch: 0.75 * arc(t / 0.5) - 0.22 * arc((t - 0.45) / 0.45), lift: 0.14 * arc(t) }),
  },
  // The front foot goes up onto the wall and pushes; the back hand brings the board round with the rider
  wallplant: {
    cameraMoment: true,
    keys: [
      { t: 0, hipDrop: 0.1, joints: GRAB_REACH['back:toe'] },
      { t: 0.18, frontKick: [0.34, 0.1], frontLift: 0.3, hipDrop: 0.04, joints: { ...GRAB_REACH['back:toe'], frontArm: [0, 0, 40] } },
      { t: 0.36, frontKick: [0.4, 0.1], frontLift: 0.24, joints: { ...GRAB_REACH['back:toe'], frontArm: [0, 0, 50] } },
      { t: 0.62, frontKick: [0.04, 0.08], frontLift: 0.14, joints: { ...GRAB_REACH['back:toe'], frontArm: [0, 0, 34] } },
      { t: 0.84, hipDrop: 0.02, joints: { spine: [10, 0, 0] } },
      { t: 1, hipDrop: 0.06 },
    ],
    board: t => ({ lift: 0.3 * arc((t - 0.04) / 0.9), pitch: 0.3 * arc(t / 0.6), roll: -0.2 * arc(t) }),
  },
  // Front foot kicked straight off the nose, the back one brings the board along
  ollie_north: {
    cameraMoment: true,
    keys: [
      { t: 0, hipDrop: 0.04 },
      { t: 0.3, frontKick: [0.5, 0.1], frontLift: 0.1, hipDrop: 0.02, joints: { spine: [-10, 0, 14], frontArm: [0, -10, 30], backArm: [0, 0, -44], head: [16, -10, 0] } },
      { t: 0.62, frontKick: [0.5, 0.1], frontLift: 0.06, hipDrop: 0.02, joints: { spine: [-8, 0, 12], frontArm: [0, -10, 30], backArm: [0, 0, -44], head: [18, -10, 0] } },
      { t: 0.88, hipDrop: 0.03 },
      { t: 1, hipDrop: 0.06 },
    ],
    board: t => ({ pitch: 0.3 * arc(t), lift: 0.16 * arc(t) }),
  },
  // The other way: back foot stretched out past the tail, the nose held down by the front one
  ollie_south: {
    cameraMoment: true,
    keys: [
      { t: 0, hipDrop: 0.04 },
      { t: 0.3, backKick: [-0.5, 0.06], backLift: 0.08, hipDrop: 0.02, joints: { spine: [12, 0, -16], frontArm: [0, 0, 44], backArm: [0, 10, -20], head: [12, 0, 8] } },
      { t: 0.62, backKick: [-0.5, 0.06], backLift: 0.04, hipDrop: 0.02, joints: { spine: [12, 0, -14], frontArm: [0, 0, 44], backArm: [0, 10, -20], head: [14, 0, 8] } },
      { t: 0.88, hipDrop: 0.03 },
      { t: 1, hipDrop: 0.06 },
    ],
    board: t => ({ pitch: -0.3 * arc(t), lift: 0.16 * arc(t) }),
  },
  // Tight, chin in, back hand on the board
  backflip: heldMove({ ...GRAB_REACH['back:toe'], frontArm: [0, 0, 30], head: [-20, 0, 0] }, 0.36),
  // Chin to the chest, rolled up into a ball over the nose
  front_flip: heldMove({ ...GRAB_REACH['back:toe'], spine: [40, -6, 0], frontArm: [0, 30, -20], head: [30, 0, 0] }, 0.4),
  // Arms thrown across the chest, the way a diver starts a twist
  barrel_roll: heldMove({ ...GRAB_REACH['front:heel'], backArm: [0, 50, 40], backForeArm: [0, 30, 0], head: [8, 24, 0] }, 0.36),
  // Laid out long off the wall, eyes looking for the ground
  wall_flip: heldMove({ spine: [-16, 0, 0], frontArm: [0, 0, 34], backArm: [0, 0, -34], head: [-26, 0, 0] }, 0.2),
  // Front hand on the heel edge, looking over the shoulder into the spin
  mctwist: heldMove({ ...GRAB_REACH['front:heel'], backArm: [0, -20, -30], head: [4, 40, 0], neck: [0, 18, 0] }, 0.34, t => ({ roll: -0.25 * arc(t) })),
  // Both hands in, as small as it goes
  seven_hills: heldMove({ spine: [34, 0, 0], spine1: [14, 0, 0], frontArm: [0, 48, -66], frontForeArm: [0, 20, 0], backArm: [0, 56, 70], backForeArm: [0, 10, 0], head: [10, 0, 0] }, 0.42),
  amman_900: heldMove({ ...GRAB_REACH['back:toe'], frontArm: [0, 40, -40], frontForeArm: [0, 50, 0], head: [10, 46, 0], neck: [0, 18, 0] }, 0.38),
  handplant: heldMove(PLANTED, 0.26),
  // The board pulled back behind, held from the heel edge
  andrecht: heldMove({ ...PLANTED, ...GRAB_REACH['front:heel'], backArm: [0, 0, -84], head: [-20, 0, 0] }, 0.28, t => ({ roll: -0.4 * arc(t), pitch: -0.2 * arc(t) })),
  // The other hand down, knees bent the other way
  eggplant: heldMove({ spine: [-4, 0, 10], frontArm: [0, 0, 84], backArm: [0, 50, 64], backForeArm: [0, 10, 0], head: [-24, 0, 0], neck: [-10, 0, 0] }, 0.34, t => ({ pitch: 0.25 * arc(t) })),
  citadel_plant: heldMove({ ...PLANTED, spine: [-16, 0, -14], frontArm: [0, 0, 20], frontForeArm: [0, 0, 0] }, 0.1, t => ({ pitch: 0.35 * arc(t) })),
  body_varial: jumpClear(0.3, { frontArm: [0, 40, -30], backArm: [0, 40, 30], spine: [4, 20, 0], head: [10, 24, 0] }, t => ({ lift: 0.08 * arc(t) })),
  qahwa_flip: jumpClear(0.36, { frontArm: [0, 50, -20], backArm: [0, 50, 20], spine: [8, 24, 0], head: [14, 30, 0] }, t => ({ flip: 3 * flipTurned(t), lift: 0.12 * arc(t), pitch: 0.3 * arc(t / 0.36) })),
  ollie: {
    cameraMoment: false,
    keys: [
      { t: 0, hipDrop: 0.08 },
      { t: 0.15, frontLift: 0.12, hipDrop: -0.06, joints: { spine: [-6, 0, 0], frontArm: [0, 0, 12], backArm: [0, 0, -12] } },
      { t: 0.5, frontLift: 0.08, backLift: 0.08, hipDrop: 0.1 },
      { t: 1 },
    ],
    board: t => ({ pitch: 0.38 * arc(t / 0.4), lift: 0.06 * arc(t) }),
  },
  manual: {
    cameraMoment: false,
    keys: [{ t: 0 }, { t: 0.2, frontLift: 0.05, joints: { spine: [-6, 0, 8] } }, { t: 0.8, frontLift: 0.05, joints: { spine: [-6, 0, 8] } }, { t: 1 }],
    board: t => ({ pitch: 0.3 * Math.min(1, arc(t) * 1.8) }),
  },
  // Back foot holds the tail down, front one hangs out past the nose
  one_foot_manual: {
    cameraMoment: false,
    keys: [{ t: 0 }, { t: 0.2, frontKick: [0.32, -0.26], frontLift: 0.2, joints: { spine: [-10, 0, 10], frontArm: [0, 0, 40], backArm: [0, 0, -30] } }, { t: 0.8, frontKick: [0.32, -0.26], frontLift: 0.2, joints: { spine: [-10, 0, 10], frontArm: [0, 0, 40], backArm: [0, 0, -30] } }, { t: 1 }],
    board: t => ({ pitch: 0.34 * Math.min(1, arc(t) * 1.8) }),
  },
  one_foot_nose: {
    cameraMoment: false,
    keys: [{ t: 0 }, { t: 0.2, backKick: [-0.34, -0.1], backLift: 0.2, joints: { spine: [18, 0, -12], hips: [6, 0, -6], frontArm: [0, 0, 36], backArm: [0, 0, -36] } }, { t: 0.8, backKick: [-0.34, -0.1], backLift: 0.2, joints: { spine: [18, 0, -12], hips: [6, 0, -6], frontArm: [0, 0, 36], backArm: [0, 0, -36] } }, { t: 1 }],
    board: t => ({ pitch: -0.32 * Math.min(1, arc(t) * 1.8) }),
  },
  nose_manual: {
    cameraMoment: false,
    keys: [{ t: 0 }, { t: 0.2, backLift: 0.05, joints: { spine: [12, 0, -10], hips: [6, 0, -6] } }, { t: 0.8, backLift: 0.05, joints: { spine: [12, 0, -10], hips: [6, 0, -6] } }, { t: 1 }],
    board: t => ({ pitch: -0.3 * Math.min(1, arc(t) * 1.8) }),
  },
};

for (const def of Object.values(TRICKS)) {
  if (def.family === 'flip') ANIMS[def.id] = flipAnim(def);
  if (def.family === 'grab') ANIMS[def.id] = grabAnim(def);
}

export function animFor(id: string): TrickAnimDef | null {
  return ANIMS[id] ?? null;
}

export interface TrickSample {
  joints: JointPose;
  frontLift: number;
  backLift: number;
  hipDrop: number;
  frontKick: Kick;
  backKick: Kick;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

export function sampleTrick(def: TrickAnimDef, t: number): TrickSample {
  const keys = def.keys;
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = smooth(clamp01((t - a.t) / Math.max(b.t - a.t, 1e-6)));
  const mix = (x = 0, y = 0) => x + (y - x) * u;

  const joints: JointPose = {};
  const names = new Set([...Object.keys(a.joints ?? {}), ...Object.keys(b.joints ?? {})]) as Set<Joint>;
  for (const j of names) {
    const ja = a.joints?.[j] ?? [0, 0, 0];
    const jb = b.joints?.[j] ?? [0, 0, 0];
    joints[j] = [mix(ja[0], jb[0]), mix(ja[1], jb[1]), mix(ja[2], jb[2])];
  }
  const foot = (x: Kick = [0, 0], y: Kick = [0, 0]): Kick => [mix(x[0], y[0]), mix(x[1], y[1])];
  return {
    joints, frontLift: mix(a.frontLift, b.frontLift), backLift: mix(a.backLift, b.backLift), hipDrop: mix(a.hipDrop, b.hipDrop),
    frontKick: foot(a.frontKick, b.frontKick), backKick: foot(a.backKick, b.backKick),
  };
}
