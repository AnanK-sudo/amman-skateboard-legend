import type { SkaterAnimState } from '../SkaterModel';
import type { PushPhase } from '../anim/PushCycle';
import type { Mode } from '../RiderMode';

/** Samples a second */
export const HZ = 15;
/** A jump longer than this between two samples is a teleport, metres */
const TELEPORT = 3;
/** Whole numbers to a turn */
export const TURN = 1024;
/** Turning more than this between two samples is a jump to a new angle, not a turn */
const SNAP = TURN * 0.35;

/**
 * place: metres, moves in a line. angle: goes the short way round. value: blends. step: holds until the next sample.
 * progress: runs forward, and only within one and the same trick. balance: a value, or 0 for none.
 */
type Kind = 'place' | 'angle' | 'value' | 'step' | 'progress' | 'balance';
interface Channel { kind: Kind; units: number; /** Blends only while this one stays the same */ within?: number }

/** Column of each number in a sample. The busiest come first, which keeps the file small. Append only: old files stop short */
export const C = {
  x: 0, z: 1, y: 2, yaw: 3, speed: 4, progress: 5, pushT: 6, travel: 7, trick: 8, push: 9, pitch: 10, roll: 11, spin: 12, flags: 13,
  grindBalance: 14, manualBalance: 15, shock: 16, crouch: 17, airTuck: 18, turn: 19, stride: 20, grind: 21, score: 22, mode: 23,
  fall: 24, fallT: 25, getupT: 26, mount: 27, walkSpeed: 28, stridePhase: 29,
  boardX: 30, boardY: 31, boardZ: 32, boardYaw: 33, boardPitch: 34, boardRoll: 35, boardSpeed: 36, maxSpeed: 37,
  vertT: 38, vertTurn: 39, slide: 40,
  over: 41, overT: 42,
} as const;

const angle: Channel = { kind: 'angle', units: TURN / (Math.PI * 2) };
const step: Channel = { kind: 'step', units: 1 };
const place: Channel = { kind: 'place', units: 100 };
const boardPlace: Channel = { ...place, within: C.mode };
const boardAngle: Channel = { ...angle, within: C.mode };
const balance: Channel = { kind: 'balance', units: 100 };
const value = (units: number): Channel => ({ kind: 'value', units });
const progress = (units: number, within: number): Channel => ({ kind: 'progress', units, within });

const TABLE: Record<keyof typeof C, Channel> = {
  x: place, z: place, y: place, yaw: angle, speed: value(10), progress: progress(250, C.trick), pushT: progress(100, C.push), travel: progress(100, C.push),
  trick: step, push: step, pitch: angle, roll: angle, spin: angle, flags: step,
  grindBalance: balance, manualBalance: balance, shock: value(50), crouch: value(50), airTuck: value(50), turn: value(20), stride: { kind: 'step', units: 100 },
  grind: step, score: step, mode: step,
  fall: step, fallT: progress(100, C.fall), getupT: balance, mount: progress(100, C.mode), walkSpeed: value(20), stridePhase: angle,
  boardX: boardPlace, boardY: boardPlace, boardZ: boardPlace, boardYaw: boardAngle, boardPitch: boardAngle, boardRoll: boardAngle, boardSpeed: value(10), maxSpeed: { kind: 'step', units: 10 },
  vertT: balance, vertTurn: step, slide: value(50),
  over: step, overT: { ...balance, within: 41 },
};
export const CHANNELS: readonly Channel[] = (Object.keys(C) as (keyof typeof C)[]).map((name) => TABLE[name]);
export const WIDTH = CHANNELS.length;

export const FLAG = { grounded: 1, braking: 2, grinding: 4, fakie: 8, wheelsUp: 16, otherSide: 32, /** The rider was put here: nothing leads up to it */ cut: 64 } as const;
const MODES: Mode[] = ['riding', 'bailing', 'walking', 'mounting'];
const PHASES: PushPhase[] = ['none', 'reach', 'contact', 'return'];
/** Balance and get-up are stored above this, so that 0 can mean none */
const NONE_BELOW = 101;

type Row = Int32Array | Float64Array;
interface Spot { x: number; y: number; z: number }

/** One frame of the rider as a row of numbers, in the units of the file but not rounded yet. `word` gives a name its number */
export function writeRow(out: Float64Array, s: SkaterAnimState, score: number, origin: Spot, word: (text: string) => number): void {
  const put = (c: number, v: number) => { out[c] = Number.isFinite(v) ? v * CHANNELS[c].units : 0; };
  const maybe = (c: number, v: number | null | undefined) => { out[c] = v == null ? 0 : NONE_BELOW + v * CHANNELS[c].units; };
  const riding = s.mode === 'riding';
  out.fill(0);
  put(C.x, s.feet.x - origin.x);
  put(C.y, s.feet.y - origin.y);
  put(C.z, s.feet.z - origin.z);
  put(C.yaw, s.yaw);
  put(C.pitch, s.slopePitch);
  put(C.roll, s.slopeRoll);
  put(C.speed, s.speed);
  put(C.maxSpeed, s.maxSpeed);
  put(C.score, score);
  put(C.mode, Math.max(0, MODES.indexOf(s.mode)));
  let flags = (s.isGrounded ? FLAG.grounded : 0) | (s.braking ? FLAG.braking : 0) | (s.grinding ? FLAG.grinding : 0) | (s.fakie ? FLAG.fakie : 0);
  if (riding) {
    put(C.spin, s.spinAngle);
    put(C.progress, s.trickProgress);
    put(C.trick, word(s.trick));
    put(C.grind, word(s.grindType ?? ''));
    put(C.push, Math.max(0, PHASES.indexOf(s.pushState.phase)));
    if (s.pushState.phase !== 'none') {
      put(C.pushT, s.pushState.phaseT);
      put(C.travel, s.pushState.contactTravel);
      put(C.stride, s.pushState.stride);
    }
    put(C.shock, s.shock);
    put(C.crouch, s.crouch);
    put(C.airTuck, s.airTuck ?? 0);
    put(C.turn, s.turn);
    maybe(C.manualBalance, s.manualBalance);
    maybe(C.grindBalance, s.grindBalance);
    maybe(C.vertT, s.vertAir?.t);
    put(C.vertTurn, s.vertAir?.turn ?? 0);
    put(C.slide, s.powerslide ?? 0);
    put(C.over, word(s.somersault?.id ?? ''));
    maybe(C.overT, s.somersault?.t);
  } else {
    put(C.trick, word('none'));
    put(C.mount, s.mountProgress);
    put(C.walkSpeed, s.walkSpeed);
    put(C.stridePhase, s.stridePhase);
    const b = s.board;
    put(C.boardX, b.position.x - origin.x);
    put(C.boardY, b.position.y - origin.y);
    put(C.boardZ, b.position.z - origin.z);
    put(C.boardYaw, b.yaw);
    put(C.boardPitch, b.pitch);
    put(C.boardRoll, b.roll);
    put(C.boardSpeed, b.speed);
    if (b.wheelsUp) flags |= FLAG.wheelsUp;
    if (s.bail) {
      put(C.fall, word(s.bail.fall));
      put(C.fallT, s.bail.fallT);
      maybe(C.getupT, s.bail.getupT);
      if (s.bail.side < 0) flags |= FLAG.otherSide;
    }
  }
  out[C.flags] = flags;
}

/** The other way: fills `out`, which keeps its own vectors. Numbers of names come back through `words` */
export function readRow(row: Row, words: readonly string[], origin: Spot, out: SkaterAnimState): void {
  const get = (c: number) => row[c] / CHANNELS[c].units;
  const maybe = (c: number) => (row[c] < 1 ? null : (row[c] - NONE_BELOW) / CHANNELS[c].units);
  const flags = row[C.flags];
  out.mode = MODES[row[C.mode]] ?? 'riding';
  out.feet.set(get(C.x) + origin.x, get(C.y) + origin.y, get(C.z) + origin.z);
  out.yaw = get(C.yaw);
  out.slopePitch = upright(get(C.pitch));
  out.slopeRoll = upright(get(C.roll));
  out.speed = get(C.speed);
  out.maxSpeed = get(C.maxSpeed) || 1;
  out.isGrounded = (flags & FLAG.grounded) !== 0;
  out.braking = (flags & FLAG.braking) !== 0;
  out.grinding = (flags & FLAG.grinding) !== 0;
  out.fakie = (flags & FLAG.fakie) !== 0;
  out.spinAngle = get(C.spin);
  out.trick = words[row[C.trick]] || 'none';
  out.trickProgress = get(C.progress);
  out.grindType = words[row[C.grind]] || null;
  out.pushState.phase = PHASES[row[C.push]] ?? 'none';
  out.pushState.phaseT = get(C.pushT);
  out.pushState.contactTravel = get(C.travel);
  out.pushState.stride = get(C.stride);
  out.shock = get(C.shock);
  out.crouch = get(C.crouch);
  out.airTuck = get(C.airTuck);
  out.turn = get(C.turn);
  out.manualBalance = maybe(C.manualBalance);
  out.grindBalance = maybe(C.grindBalance);
  const vertT = maybe(C.vertT);
  out.vertAir = vertT === null ? null : { t: vertT, turn: row[C.vertTurn] };
  out.powerslide = get(C.slide);
  const overT = maybe(C.overT);
  out.somersault = overT === null ? null : { id: words[row[C.over]] ?? '', t: overT };
  out.mountProgress = get(C.mount);
  out.walkSpeed = get(C.walkSpeed);
  out.stridePhase = get(C.stridePhase);
  const b = out.board;
  b.position.set(get(C.boardX) + origin.x, get(C.boardY) + origin.y, get(C.boardZ) + origin.z);
  b.yaw = get(C.boardYaw);
  b.pitch = upright(get(C.boardPitch));
  b.roll = upright(get(C.boardRoll));
  b.speed = get(C.boardSpeed);
  b.wheelsUp = (flags & FLAG.wheelsUp) !== 0;
}

/** The fall in a row, or null */
export function fallIn(row: Row, words: readonly string[]): { fall: string; side: 1 | -1; fallT: number; getupT: number | null } | null {
  if (MODES[row[C.mode]] !== 'bailing') return null;
  return {
    fall: words[row[C.fall]] ?? '', side: row[C.flags] & FLAG.otherSide ? -1 : 1,
    fallT: row[C.fallT] / CHANNELS[C.fallT].units, getupT: row[C.getupT] < 1 ? null : (row[C.getupT] - NONE_BELOW) / CHANNELS[C.getupT].units,
  };
}

/** The same angle in whole units from 0 to TURN - 1 */
export const wrap = (units: number): number => ((Math.round(units) % TURN) + TURN) % TURN;
/** The short way round, -TURN/2 to TURN/2 */
export const shortWay = (units: number): number => units - TURN * Math.round(units / TURN);
/** A tilt read back as 350 degrees is 10 the other way */
const upright = (rad: number): number => Math.atan2(Math.sin(rad), Math.cos(rad));

/** What was between two samples, `f` of the way from a to b. Across a teleport or a retry it waits at a */
export function between(a: Row, b: Row, f: number, out: Float64Array): void {
  const far = Math.hypot(b[C.x] - a[C.x], b[C.y] - a[C.y], b[C.z] - a[C.z]) > TELEPORT * place.units;
  if (far || b[C.flags] & FLAG.cut) { for (let c = 0; c < WIDTH; c++) out[c] = a[c]; return; }
  // A landing that turns the stance round takes the spin back at the same moment: the two only make sense together
  const turned = ((a[C.flags] ^ b[C.flags]) & FLAG.fakie) !== 0;
  for (let c = 0; c < WIDTH; c++) {
    const { kind, within } = CHANNELS[c], from = a[c];
    let d = b[c] - from;
    if (kind === 'angle') d = Math.abs(shortWay(d)) > SNAP ? 0 : shortWay(d);
    if (kind === 'step' || (within !== undefined && a[within] !== b[within]) || (kind === 'progress' && d < 0)
      || (kind === 'balance' && (from < 1 || b[c] < 1)) || (c === C.spin && turned)) d = 0;
    out[c] = from + d * f;
  }
}
