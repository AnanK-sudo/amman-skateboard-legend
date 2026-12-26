import { ManualBalance } from '../tricks/ManualBalance';
import { NEUTRAL, type RiderTuning } from '../riderStats';
import { toLocal, type Traffic, type VehicleState } from '@/world/traffic/Traffic';

export interface TowRider { x: number; z: number; feetY: number; yaw: number; speed: number; /** On the ground and not in the middle of anything */ ready: boolean }
export interface TowKeys { hold: boolean; pop: boolean; left: boolean; right: boolean }
type Spot = ReturnType<Traffic['spot']>;
/** Whether a rider can stand at the second place, coming from the first */
export type Clear = (from: { x: number; z: number }, to: { x: number; z: number }) => boolean;

export type TowStep =
  | { state: 'free' }
  /** started: the vehicle rolls, for the first time since it was grabbed or on from a stop. corner: got round one. Both for one frame */
  | { state: 'towed'; at: Spot; grabbed: boolean; started: 'first' | 'again' | null; corner: boolean; earned: number }
  /** boost above 0: slung out into the air */
  | { state: 'released'; boost: number }
  | { state: 'lost' };

/** Where a hand reaches the bumper: behind the back of the vehicle, a bit along its side, and past its width */
const REACH_BACK = 2.2;
const REACH_ALONG = 1.2;
const REACH_SIDE = 1.1;
/** The prompt comes up this much earlier */
const PROMPT_BACK = 6;
const FEET_MAX = 0.5;
/** Going the way the vehicle goes, more or less. Slower than this the heading does not matter */
const SAME_WAY = 0.35;
const HEADING_FROM = 1.5;
/** Middle of the rider to the bumper; no part of the vehicle ever comes closer than KEEP_OFF */
const BEHIND = 0.62;
const KEEP_OFF = 0.42;
/** How far out the needle takes the rider, as a share of half the width */
const SWAY = 0.6;
/** Per second: how fast the rider is drawn to their place, and swings out before the jump */
const DRAW_IN = 7;
const SWING = 11;
/** Clear of the side when jumping off */
const SIDE_CLEAR = 0.55;
const SWUNG = 0.12;
/** Radians away from the vehicle at the jump */
const SPREAD = 0.14;
/** Balance runs slower than in a grind, and only as fast as the vehicle: FULL_SPEED is the full pace */
const BALANCE_PACE = 0.7;
const FULL_SPEED = 6;
/** Seconds after which holding on gets no harder: a lift goes right across town */
const TIRES_FOR = 8;
/** Corners pull the rider outward, by this much per radian */
const CORNER_PULL = 0.3;
/** Points a metre, and what is left of it once the lift gets long */
const EARN_METRE = 5;
const EARN_LONG = 1.5;
const LONG = 100;
/** The trick begins when the vehicle rolls, and again after every stop */
const ROLLING = 2;
const STOPPED = 0.3;
/** Radians turned for a corner */
const CORNER = 1.2;
/** Speed thrown on top of the vehicle's, growing with the seconds held while rolling */
const SLING_MIN = 4;
const SLING_MAX = 10;
const SLING_TIME = 4;

const turn = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Holding on to the bumper of a vehicle. Decides when, where and for how long; the skater only goes where it is put */
export class Skitch {
  private car: VehicleState | null = null;
  private readonly balance: ManualBalance;
  /** Who is holding on */
  rider: RiderTuning = NEUTRAL;
  /** Place in the vehicle's own space */
  private across = 0;
  private along = 0;
  private rolling = false;
  private held = 0;
  /** Metres since it was grabbed */
  private went = 0;
  private turned = 0;
  private lastYaw = 0;
  /** Side the rider swings out to for the jump: 1 left, -1 right */
  private side: 1 | -1 | 0 = 0;
  /** F has to come up before it grabs again */
  private spent = false;
  private leanReady = { left: false, right: false };
  /** A bumper is near enough to say so */
  inReach = false;

  constructor(random?: () => number) { this.balance = new ManualBalance(random, TIRES_FOR); }

  get active(): boolean { return this.car !== null; }
  /** What is being held on to */
  get vehicle(): VehicleState | null { return this.car; }
  /** Moving: the combo stays open */
  get linking(): boolean { return this.car !== null && this.rolling; }
  /** Needle, -1 left to 1 right */
  get needle(): number | null { return this.car ? this.balance.value : null; }

  update(dt: number, rider: TowRider, keys: TowKeys, traffic: Traffic, clear: Clear = () => true): TowStep {
    if (!keys.hold) this.spent = false;
    let grabbed = false;
    if (!this.car) {
      const at = this.find(rider, traffic.vehicles);
      if (!at || !keys.hold || this.spent) return { state: 'free' };
      this.grab(at, rider);
      traffic.hold(at);
      grabbed = true;
    }
    const car = this.car!;
    if (!keys.hold) { this.letGo(traffic); this.spent = false; return { state: 'released', boost: 0 }; }

    // ── The vehicle rolls and stops ──
    let started: 'first' | 'again' | null = null;
    if (this.rolling && car.speed < STOPPED) this.rolling = false;
    else if (!this.rolling && car.speed > ROLLING) { this.rolling = true; started = this.held > 0 ? 'again' : 'first'; this.turned = 0; }
    if (this.rolling) { this.held += dt; this.went += car.speed * dt; }
    const yawed = turn(this.lastYaw, car.yaw);
    this.lastYaw = car.yaw;
    const before = Math.abs(this.turned);
    this.turned += yawed;
    const corner = this.rolling && before < CORNER && Math.abs(this.turned) >= CORNER;
    // On to the next one
    if (corner) this.turned = 0;

    // ── Balance ──
    if (!keys.left) this.leanReady.left = true;
    if (!keys.right) this.leanReady.right = true;
    const lean = (keys.right && this.leanReady.right ? 1 : 0) - (keys.left && this.leanReady.left ? 1 : 0);
    this.balance.nudge(yawed * CORNER_PULL);
    if (this.balance.update(dt * BALANCE_PACE * Math.min(1, car.speed / FULL_SPEED), lean, this.rider)) { this.letGo(traffic); return { state: 'lost' }; }
    if (keys.pop && this.side === 0) this.side = this.sideToJump(car, lean, yawed / dt, traffic, clear);

    // ── Place ──
    const out = car.half + SIDE_CLEAR;
    const toAcross = this.side === 0 ? -this.balance.value * car.half * SWAY : this.side * out;
    this.across += (toAcross - this.across) * Math.min(1, (this.side === 0 ? DRAW_IN : SWING) * dt);
    this.along += (car.back - BEHIND - this.along) * Math.min(1, DRAW_IN * dt);
    this.keepOff(car);
    const swung = this.side !== 0 && Math.abs(this.across - toAcross) < SWUNG;
    if (swung && !keys.pop) {
      const boost = SLING_MIN + (SLING_MAX - SLING_MIN) * Math.min(1, this.held / SLING_TIME);
      this.letGo(traffic);
      return { state: 'released', boost };
    }
    const at = traffic.spot(car, this.across, this.along, dt);
    // About to jump: along the vehicle and a little away from it
    if (this.side !== 0) at.yaw = car.yaw + this.side * SPREAD;
    return { state: 'towed', at, grabbed, started, corner, earned: this.rolling ? car.speed * dt * (this.went > LONG ? EARN_LONG : EARN_METRE) : 0 };
  }

  /** Lets go, whatever the reason: a fall, a retry, a menu, another part of town */
  letGo(traffic: Traffic | null): void {
    if (this.car) this.spent = true;
    this.car = null;
    this.inReach = false;
    traffic?.hold(null);
  }

  private grab(car: VehicleState, rider: TowRider): void {
    this.car = car;
    ({ across: this.across, along: this.along } = toLocal(car, rider));
    this.balance.start();
    this.rolling = false;
    this.held = this.went = this.turned = this.side = 0;
    this.lastYaw = car.yaw;
    // Still held from steering up to it
    this.leanReady = { left: false, right: false };
  }

  /** The vehicle whose bumper can be reached; also sets the prompt */
  private find(rider: TowRider, vehicles: readonly VehicleState[]): VehicleState | null {
    this.inReach = false;
    if (!rider.ready || Math.abs(rider.feetY) > FEET_MAX) return null;
    for (const v of vehicles) {
      const { across, along } = toLocal(v, rider);
      if (Math.abs(across) > v.half + REACH_SIDE || along > v.back + REACH_ALONG || along < v.back - PROMPT_BACK) continue;
      if (rider.speed > HEADING_FROM && Math.cos(turn(v.yaw, rider.yaw)) < SAME_WAY) continue;
      this.inReach = true;
      if (along > v.back - REACH_BACK) return v;
    }
    return null;
  }

  /** The side asked for; else away from a corner, else the middle of the road, unless something is there */
  private sideToJump(car: VehicleState, lean: number, turning: number, traffic: Traffic, clear: Clear): 1 | -1 {
    const want = lean !== 0 ? (lean > 0 ? -1 : 1) : turning > 0.05 ? -1 : 1;
    const open = (side: number) => clear(traffic.spot(car, this.across, this.along, 0), traffic.spot(car, side * (car.half + SIDE_CLEAR), this.along, 0));
    return open(want) || !open(-want) ? want : -want as 1 | -1;
  }

  /** From beside the vehicle to behind it goes round the corner of it, not through */
  private keepOff(car: VehicleState): void {
    const side = Math.sign(this.across) || 1, sideways = car.half + KEEP_OFF - Math.abs(this.across), back = this.along - (car.back - KEEP_OFF);
    if (sideways <= 0 || back <= 0) return;
    if (sideways < back) this.across += side * sideways;
    else this.along -= back;
  }
}
