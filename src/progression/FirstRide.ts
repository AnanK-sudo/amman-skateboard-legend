import type { Place } from '@/world/streets';

export interface RideStep {
  /** What to do, for keys and for thumbs. Names in brackets become the player's own keys or buttons */
  keys: string;
  thumbs: string;
  /** Instead of those, once a combo is open */
  open?: { keys: string; thumbs: string };
  /** A combo stays open this many times as long: the usual time is short for who has never banked one */
  slow?: number;
  /** What finishes it, as main.ts notes it down */
  did?: string;
  /** Where to do it: a ring and a light stand there */
  at?: Place;
  /** Riding into the ring finishes it */
  reach?: boolean;
  /** Being in the air here finishes it */
  over?: Place;
}

/** How near the middle of a ring counts as in it */
export const RING = 2.5;
/** As `RING`, for a place to fly over */
const OVER = 3.2;
/** Seconds of riding after which a step nobody manages makes way for the next */
const PATIENCE = 75;
/** Seconds between a step done and the next one */
const BREATH = 0.7;
/** The Skate Park, where the lesson is given: further out it waits */
const PARK = { x: 150, z: -7.5, r: 42 };
const KEY = 'anan_skate_first_ride';

/** Where the lesson begins: open ground ahead, the first ring in the picture */
export const LESSON_START = { x: 147, z: 0, yaw: Math.PI / 2 };

/** In the Skate Park, in the order a beginner needs them. Places are in the world */
export const FIRST_RIDE: RideStep[] = [
  { keys: 'Hold [W] to push off', thumbs: 'Left thumb: push up to roll', at: { x: 159.8, z: -2 }, did: 'push' },
  { keys: 'Steer into the ring with [A] [D]', thumbs: 'Slide sideways to steer into the ring', at: { x: 159.8, z: -2 }, reach: true },
  { keys: 'Hold [Space], let go to jump', thumbs: 'Hold [Space], let go to jump', did: 'ollie' },
  { keys: 'Press [J] for a kickflip, without [W]', thumbs: 'Tap [J] for a kickflip', did: 'flip' },
  { keys: 'Get up speed with [W] and fly off the ramp in the light', thumbs: 'Push up for speed and fly off the ramp', at: { x: 150.5, z: 7.5 }, over: { x: 162.5, z: 7.5 } },
  { keys: 'Roll along the rail in the light and hold [F]', thumbs: 'Roll along the rail and hold [F]', at: { x: 160.8, z: -4.5 }, did: 'grind' },
  { keys: 'Do two different tricks in a row: they multiply', thumbs: 'Two tricks in a row multiply', slow: 2, did: 'combo' },
  { keys: 'Do a trick, then [Enter] to bank the points', thumbs: 'Do a trick, then tap its points to bank them', open: { keys: 'Now [Enter]', thumbs: 'Now tap the points' }, slow: 3, did: 'bank' },
];

/** The first two minutes: one thing to do at a time, at a marked spot, until the player can skate. Given once, and again when asked for */
export class FirstRide {
  private step = 0;
  private wait = 0;
  private tried = 0;
  /** Steps the player managed */
  managed = 0;

  /** seasoned: has skated before, and is not taught unasked */
  constructor(private readonly did: Set<string>, seasoned: boolean, private readonly steps: RideStep[] = FIRST_RIDE) {
    try { this.step = Number(localStorage.getItem(KEY) ?? (seasoned ? steps.length : 0)) || 0; } catch { this.step = seasoned ? steps.length : 0; }
  }

  get active(): boolean { return this.step < this.steps.length; }
  /** From one */
  get number(): number { return Math.min(this.step + 1, this.steps.length); }
  get count(): number { return this.steps.length; }
  /** The step to show now: none between two of them */
  get now(): RideStep | null { return this.wait > 0 ? null : this.steps[this.step] ?? null; }

  restart(): void {
    this.managed = 0;
    this.go(0);
  }

  skip(): void { this.go(this.steps.length); }

  /** Whether the lesson can go on where the rider is */
  near(at: Place): boolean { return Math.hypot(at.x - PARK.x, at.z - PARK.z) < PARK.r; }

  /** Call while riding in the park. Says what just happened */
  update(dt: number, at: Place, airborne: boolean): 'done' | 'passed' | 'finished' | null {
    const step = this.steps[this.step];
    if (!step) return null;
    if ((this.wait -= dt) > 0) return null;
    const within = (p: Place | undefined, r: number) => p !== undefined && Math.hypot(at.x - p.x, at.z - p.z) < r;
    const done = (step.did !== undefined && this.did.has(step.did)) || (step.reach === true && within(step.at, RING)) || (airborne && within(step.over, OVER));
    if (!done && (this.tried += dt) < PATIENCE) return null;
    if (done) this.managed++;
    this.go(this.step + 1);
    return this.active ? done ? 'done' : 'passed' : 'finished';
  }

  private go(step: number): void {
    this.step = step;
    this.wait = step === 0 ? 0 : BREATH;
    this.tried = 0;
    // Done by luck before it was asked for does not count
    const did = this.steps[step]?.did;
    if (did) this.did.delete(did);
    try { localStorage.setItem(KEY, String(step)); } catch { /* given again next time */ }
  }
}
