import * as THREE from 'three';
import { VIEWS, type CameraView } from './cameraViews';

export type CameraMode = 'ride' | 'walk' | 'bail';

/** How far round a trick is shown from, standing still and flat out, where the landing is further ahead. Measured with tools/shots/tricks.ts */
const SWOOP_SWING    = { slow: THREE.MathUtils.degToRad(58), fast: THREE.MathUtils.degToRad(44) };
/** Low, so there is daylight between the feet and the board */
const SWOOP_PITCH    = -0.04;
// Critically damped follow: settles in about 4/omega seconds
const FOLLOW_OMEGA: Record<CameraMode, number> = { ride: 8, walk: 3, bail: 0 };
const LOOK_SENSITIVITY = 0.004;
// Free-look offsets fade at this rate once the button is released (about 1.2 s to settle)
const LOOK_RETURN = 1 / 0.4;

/** The look-at point eases after the rider, but never trails by more than this (high air) */
const LOOK_MAX_TRAIL = 0.5;
/** Close up even that takes the rider out of the picture: no more than this share of the way to them */
const LOOK_MAX_SHARE = 0.12;

/** The camera aims this much lower for a trick, which lifts the board clear of the balance bar and the combo, and this far ahead of the rider, so the landing is in the picture. The higher up, the lower still: this much for each metre, up to this many */
const TRICK_AIM = { down: 0.34, ahead: 0.6, perMetre: 0.13, metres: 1.5 };
/** Rider and board apart, see FollowCamera.split: metres back, more for each metre of rider over the usual, metres down, and how fast it gets there */
const SPLIT = { back: 1.1, tall: 1.8, down: 0.42, rate: 9 };
/** Head height of a rider the distances are made for. A bigger one is shown from further off, a smaller one from nearer, between these shares */
const TALL = { usual: 1.5, least: 0.94, most: 1.25 };

/** How far in front of a blocking surface the camera stops, and how close to the rider it may come before it goes up over them */
const OCCLUDED_GAP = 0.25;
const OCCLUDED_MIN = 0.8;
/** With less room than this behind the rider the camera looks round what is there */
const ROOM = 2.8;
/** With less than this it also climbs, by the first of these angles that has it, or the one with most. Otherwise it only comes closer */
const TIGHT = 1.5;
const CLIMBS = [0.25, 0.5, 0.75, 1.05];
/** Nearer to the rider than `from` the lens widens, up to `fov` at `to`, so they still fit, and from above it aims a little higher to keep their head in. How fast it does, and how fast the camera goes back out */
const NEAR = { from: 2.4, to: 1.2, fov: 80, rate: 8, out: 5, aim: 0.15 };
/** Before it climbs it looks round the side of what is there, by as much as this. The way it has gone already comes first */
const DODGES = [0.4, 0.8];
const DODGE_RATE = 4;
/** With the rider's back to a wall even a climb has less room than this, and sees only the top of their head: round beside them, or in a corner to their front, and quickly */
const OVER_ROOM = 2.1;
const WIDE_DODGES = [1.2, 1.6, 2.4];
const WIDE_RATE = 10;
/** Nearer than OCCLUDED_MIN the camera would be in the rider, and staying out there would put it in the wall: it goes up over their head by this much */
const OVERHEAD = { up: 1.5, from: 0.3, rate: 22 };
/** Something this near beside the camera fills the picture: it moves off it, once that has lasted this long */
const BESIDE = 1;
const BESIDE_FOR = 0.35;
/** Never so steep that nothing but ground is in the picture */
const STEEPEST = 1.15;
const CLIMB_RATE = 9;
/** Going up it hurries: a ramp comes up behind the rider in a fifth of a second */
const CLIMB_FAST = 22;

/** A picture narrower than it is high has no room at the sides: the trick swing is down to this share at the first shape, whole at the second */
const NARROW = { share: 0.45, at: 0.5, whole: 1.2 };
/** Widest lens at all, degrees */
const WIDEST = 95;

/** Big moves: the camera drops below the rider and comes in close with a wide view, so they fill it against the sky */
const HERO_PITCH = -0.5;
const HERO_DISTANCE = 2.3;
/** Through the rider's eyes: degrees of lens, metres in front of the head, radians the gaze drops, and how fast it follows the body */
const EYES = { fov: 82, speedFov: 10, ahead: 0.13, above: 0.07, down: 0.16, rate: 14 };
const HALF_TURN = new THREE.Quaternion(0, 1, 0, 0);
const HERO_FOV = 10;
/** Off something huge: up over the rider and further back, so the landing is in the picture. Slow in, slow out */
const DIVE = { pitch: 0.34, back: 1.6, rate: 3 };
/** Over a quarter pipe the landing is almost straight below: further over, and sooner. A trick's own low, close shot is undone on the way */
const DROP = { pitch: 0.6, back: 1.6, rate: 7, trickPitch: 0.16, trickBack: 0.4, aim: 0.7 };
/** On a rail: further back, aimed this far ahead of the rider, so the end of it is in the picture */
const GRIND = { back: 0.45, ahead: 0.9, rate: 5 };
/** A long combo draws the camera in a little: metres for each of these many tricks reached */
const COMBO_AT = [3, 5];
const COMBO_IN = 0.15;
const COMBO_RATE = 2;
// Quick: it runs in slow motion, so on screen it takes twice as long
const HERO_RATE = 16;
/** Degrees the view tightens on a hard landing, and how fast it lets go, per second */
const KICK_FOV = 5;
const KICK_RATE = 9;

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();

export class FollowCamera {
  readonly camera: THREE.PerspectiveCamera;
  // Target is the body centre (0.9 m above the feet); look at hip height so the whole body is framed
  private lookOffset = new THREE.Vector3(0, 0.1, 0);
  private lookSmooth = 8;

  private cameraYaw = 0;
  /**
   * Distance from 'from' to the first solid thing on the way to 'to', or null when clear.
   * Set by the game, so the camera never ends up inside a ramp or a wall behind the rider.
   */
  occluder: ((from: THREE.Vector3, to: THREE.Vector3) => number | null) | null = null;
  private yawVelocity = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private looking = false;

  private _view: CameraView = 'far';
  /** The chase the view stands for; the rider's eyes fall back to the close one off the board */
  private shape = VIEWS.far;
  private pitch = this.shape.pitch;
  private distance = this.shape.distance;
  private readonly gaze = new THREE.Quaternion();
  private inEyes = false;
  // Trick swing on top of the heading, radians (kept for getCameraYaw)
  private swingYaw = 0;
  /** Side the swing goes to: behind the rider's back, where no knee is in front of the feet. Once out it stays there, whatever the stance does */
  private swingSide = 1;
  private sideYaw = 0;
  private restSide = 1;
  private lastMode: CameraMode = 'ride';
  private lastFraming = 0;
  private currentLookTarget = new THREE.Vector3();
  private fov = this.shape.fov;
  /** Low and wide while a big move is in the air */
  hero = false;
  private heroAt = 0;
  /** Looking down on the way to a far landing */
  dive = false;
  private diveAt = 0;
  /** Looking down at the face of a quarter pipe from over its lip */
  drop = false;
  private dropAt = 0;
  /** The rider has jumped off the board: far enough back for both, and looking between them */
  split = false;
  private splitAt = 0;
  /** Looking along a rail */
  grind = false;
  private grindAt = 0;
  /** Tricks in the combo so far */
  combo = 0;
  private comboAt = 0;
  private kicked = 0;
  /** Extra pitch while there is no room behind the rider */
  private climb = 0;
  /** Share of its distance the camera is at, less than 1 with something in the way, and how far the lens has widened for it */
  private reach = 1;
  private nearAt = 0;
  /** From the settings: degrees wider, and radians higher up */
  widen = 0;
  raise = 0;
  /** Head height of the rider, metres */
  tall = TALL.usual;
  /** Metres the board is above the ground it will land on; 0 over a ramp, which has its own shot */
  height = 0;
  /** Extra yaw to look round something, and seconds with something close on one side */
  private dodge = 0;
  private hemmed = 0;
  /** Looking round from beside the rider, and share of OVERHEAD.up it has gone up */
  private wide = false;
  private lifted = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 1000);
  }

  get view(): CameraView { return this._view; }
  set view(v: CameraView) {
    this._view = v;
    this.shape = VIEWS[v === 'eyes' ? 'close' : v];
  }

  /**
   * The rider's own view, after update(): head is where their head is, body how the board and body lie, nose along +Z.
   * Tilts with the ramp, so the sky, the turn and the way down are what a skater sees.
   */
  throughEyes(delta: number, head: THREE.Vector3, body: THREE.Quaternion, speedRatio: number): void {
    _q.copy(body).multiply(HALF_TURN).multiply(_q2.setFromEuler(_e.set(-EYES.down - this.lookPitch, this.lookYaw, 0, 'YXZ')));
    if (this.inEyes) this.gaze.slerp(_q, 1 - Math.exp(-EYES.rate * delta));
    else this.gaze.copy(_q);
    this.inEyes = true;
    this.camera.quaternion.copy(this.gaze);
    this.camera.position.set(0, EYES.above, -EYES.ahead).applyQuaternion(this.gaze).add(head);
    this.camera.fov = EYES.fov + EYES.speedFov * Math.min(1, speedRatio) + this.widen / 2 - this.kicked;
    this.camera.updateProjectionMatrix();
  }

  /** Straight to behind the rider, after they were moved */
  snap(target: THREE.Vector3, yaw: number): void {
    this.cameraYaw = yaw + Math.PI;
    this.yawVelocity = this.lookYaw = this.lookPitch = this.heroAt = this.diveAt = this.dropAt = this.grindAt = this.comboAt = this.kicked = this.climb = this.nearAt = this.dodge = this.hemmed = this.lifted = 0;
    this.wide = false;
    this.distance = this.shape.distance;
    this.reach = 1;
    this.inEyes = false;
    this.currentLookTarget.copy(target).add(this.lookOffset);
  }

  /** How far round to swing for a clear view of the rider, 0 when there is one. room: metres to what is in the way, from so far round and so far aside */
  private wayRound(delta: number, room: (round: number, aside: number, up?: number) => number): number {
    const first = this.dodge < 0 ? -1 : 1;
    if (room(0, 0) < ROOM) {
      this.hemmed = 0;
      for (const by of DODGES) for (const side of [first, -first]) if (room(side * by, 0) === Infinity) { this.wide = false; return side * by; }
      // Once round it stays there until there is room again straight behind, not only from above
      this.wide = this.wide ? room(0, 0) < TIGHT : CLIMBS.every((c) => room(0, 0, c) < OVER_ROOM);
      if (this.wide) for (const by of WIDE_DODGES) for (const side of [first, -first]) if (room(side * by, 0) === Infinity) return side * by;
      return 0;
    }
    this.wide = false;
    const right = room(0, BESIDE) < Infinity, left = room(0, -BESIDE) < Infinity;
    this.hemmed = right !== left ? Math.min(BESIDE_FOR, this.hemmed + delta) : 0;
    return this.hemmed >= BESIDE_FOR ? (right ? -1 : 1) * DODGES[0] : 0;
  }

  private get trickDistance(): number { return this.shape.trick * THREE.MathUtils.clamp(this.tall / TALL.usual, TALL.least, TALL.most); }

  /** A short push in on a hard landing */
  kick(): void { this.kicked = KICK_FOV; }

  /** Hold-to-look (right mouse). The mouse never steers the camera otherwise */
  freeLook(active: boolean, dx: number, dy: number): void {
    this.looking = active;
    if (!active) return;
    this.lookYaw -= dx * LOOK_SENSITIVITY;
    this.lookPitch = Math.max(-0.15, Math.min(0.8, this.lookPitch + dy * LOOK_SENSITIVITY));
  }

  /** Orbit angle: the camera sits at target + (sin, cos) of this times the distance */
  getCameraYaw(): number { return this.cameraYaw + this.swingYaw + this.lookYaw + this.dodge; }

  /** Where the camera is looking */
  get lookPoint(): THREE.Vector3 { return this.currentLookTarget; }

  /**
   * framing: 0 behind, 1 swung fully to the side for a trick (paced by TrickFraming).
   * chestSide: +1 when the rider faces the right of travel (regular), -1 for goofy
   */
  update(
    delta: number, target: THREE.Vector3, speed = 0, maxSpeed = 15, followYaw = 0,
    framing = 0, chestSide = 1, mode: CameraMode = 'ride',
  ): void {
    if (this._view !== 'eyes' || mode !== 'ride') this.inEyes = false;
    const shape = this.shape, speedRatio = mode === 'ride' ? Math.min(speed / maxSpeed, 1) : 0;
    const f = mode === 'ride' ? Math.min(Math.max(framing, 0), 1) : 0;
    if (mode === 'bail' && this.lastMode !== 'bail') {
      // The bail camera holds still: keep the trick swing and pull-in it had, rather than cutting back behind
      this.cameraYaw += this.swingYaw;
      this.swingYaw = 0;
      this.distance += (this.trickDistance - this.distance) * this.lastFraming;
    }
    this.lastMode = mode;
    this.lastFraming = f;
    // The film view rides on the chest side already, and shows its tricks from there
    if (f === 0) this.swingSide = shape.side > 0 ? chestSide : -chestSide;

    if (!this.looking) {
      const k = Math.exp(-LOOK_RETURN * delta);
      this.lookYaw *= k;
      this.lookPitch *= k;
    }

    // Behind the body (travel is +Z rotated by yaw). The spring follows the heading only;
    // the trick swing goes on top, so its pace is the framing's, not the spring's
    const omega = FOLLOW_OMEGA[mode];
    if (omega > 0) {
      const desired = followYaw + Math.PI;
      const diff = Math.atan2(Math.sin(desired - this.cameraYaw), Math.cos(desired - this.cameraYaw));
      this.yawVelocity += (omega * omega * diff - 2 * omega * this.yawVelocity) * delta;
      this.cameraYaw += this.yawVelocity * delta;
    } else {
      this.yawVelocity = 0;
    }

    // The view's own turn to the side eases in and out with the mode; a trick swings the rest of the way
    if (mode !== 'bail') this.sideYaw += ((mode === 'ride' ? shape.side : 0) - this.sideYaw) * (1 - Math.exp(-5 * delta));
    if (f === 0 && this.sideYaw > 0.001) this.restSide += (chestSide - this.restSide) * (1 - Math.exp(-5 * delta));
    else if (shape.side > 0) this.restSide = this.swingSide;
    const narrow = NARROW.share + (1 - NARROW.share) * THREE.MathUtils.smoothstep(this.camera.aspect, NARROW.at, NARROW.whole);
    this.swingYaw = this.sideYaw * this.restSide + (Math.max(THREE.MathUtils.lerp(SWOOP_SWING.slow, SWOOP_SWING.fast, speedRatio) * narrow, this.sideYaw) - this.sideYaw) * this.swingSide * f;
    // Pitch eases quickly (it held still through a bail); the swing itself is paced by framing
    if (mode !== 'bail') {
      const pitchTarget = shape.pitch + (Math.min(SWOOP_PITCH, shape.pitch) - shape.pitch) * f;
      this.pitch += (pitchTarget - this.pitch) * (1 - Math.exp(-10 * delta));
    }

    this.heroAt += ((this.hero && mode === 'ride' ? 1 : 0) - this.heroAt) * (1 - Math.exp(-HERO_RATE * delta));
    this.diveAt += ((this.dive && mode === 'ride' ? 1 : 0) - this.diveAt) * (1 - Math.exp(-DIVE.rate * delta));
    this.dropAt += ((this.drop && mode === 'ride' ? 1 : 0) - this.dropAt) * (1 - Math.exp(-DROP.rate * delta));
    this.splitAt += ((this.split && mode === 'ride' ? 1 : 0) - this.splitAt) * (1 - Math.exp(-SPLIT.rate * delta));
    this.grindAt += ((this.grind && mode === 'ride' ? 1 : 0) - this.grindAt) * (1 - Math.exp(-GRIND.rate * delta));
    this.comboAt += ((mode === 'ride' ? COMBO_AT.filter((n) => this.combo >= n).length : 0) - this.comboAt) * (1 - Math.exp(-COMBO_RATE * delta));
    this.kicked *= Math.exp(-KICK_RATE * delta);

    const chaseDist = mode === 'walk' ? shape.walk : shape.distance + speedRatio * shape.speedDistance;
    if (mode !== 'bail') this.distance += (chaseDist - this.distance) * (1 - Math.exp(-3 * delta));
    const framed = this.distance + (this.trickDistance - this.distance) * f - COMBO_IN * this.comboAt + GRIND.back * this.grindAt + (SPLIT.back + SPLIT.tall * Math.max(0, this.tall - TALL.usual)) * this.splitAt;
    const distance = framed + (Math.min(HERO_DISTANCE, framed) - framed) * this.heroAt + DIVE.back * this.diveAt + (DROP.back + DROP.trickBack * f) * this.dropAt;

    const targetFov = shape.fov + this.widen + speedRatio * shape.speedFov;
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-4 * delta));

    const yaw = this.cameraYaw + this.swingYaw + this.lookYaw;
    const level = this.pitch + (shape.pitch > 0 ? this.raise : 0) + this.lookPitch + HERO_PITCH * this.heroAt + DIVE.pitch * this.diveAt + (DROP.pitch + DROP.trickPitch * f) * this.dropAt;
    const place = (pitch: number, round = 0, aside = 0) => this.camera.position.set(
      target.x + Math.sin(yaw + round) * Math.cos(pitch) * distance + Math.cos(yaw + round) * aside,
      target.y + Math.sin(pitch) * distance,
      target.z + Math.cos(yaw + round) * Math.cos(pitch) * distance - Math.sin(yaw + round) * aside,
    );
    const round = mode === 'ride' && this.occluder ? this.wayRound(delta, (y, aside, up = 0) => this.occluder!(target, place(level + Math.min(up, Math.max(0, STEEPEST - level)), y, aside)) ?? Infinity) : 0;
    if (mode !== 'ride') this.wide = false;
    this.dodge += (round - this.dodge) * (1 - Math.exp(-(this.wide ? WIDE_RATE : DODGE_RATE) * delta));
    let wanted = 0, room = -1;
    for (const up of [0, ...CLIMBS]) {
      const c = Math.min(up, Math.max(0, STEEPEST - level));
      const r = this.occluder?.(target, place(level + c, round)) ?? Infinity;
      if (r > room) { room = r; wanted = c; }
      if (r >= TIGHT) break;
    }
    this.climb += (wanted - this.climb) * (1 - Math.exp(-(wanted > this.climb ? CLIMB_FAST : CLIMB_RATE) * delta));
    place(level + this.climb, this.dodge);
    const blocked = this.occluder?.(target, this.camera.position) ?? null;
    // Just in front of whatever is in the way, never in it. In at once, back out gently
    const free = blocked === null ? distance : Math.max(blocked / 2, blocked - OCCLUDED_GAP);
    const keep = Math.min(1, free / distance);
    this.reach = Math.min(keep, this.reach + (1 - this.reach) * (1 - Math.exp(-NEAR.out * delta)));
    if (this.reach > 0.995) this.reach = 1;
    if (this.reach < 1) this.camera.position.sub(target).multiplyScalar(this.reach).add(target);
    const over = 1 - THREE.MathUtils.smoothstep(distance * this.reach, OVERHEAD.from, OCCLUDED_MIN);
    this.lifted += (over - this.lifted) * (1 - Math.exp(-OVERHEAD.rate * delta));
    if (this.lifted > 0.001) {
      const under = this.camera.position.clone();
      this.camera.position.y += OVERHEAD.up * this.lifted;
      const roof = this.occluder?.(under, this.camera.position) ?? null;
      if (roof !== null) this.camera.position.y = under.y + Math.max(0, roof - OCCLUDED_GAP);
    }
    const near = this.reach < 1 && mode === 'ride' ? 1 - THREE.MathUtils.smoothstep(distance * this.reach, NEAR.to, NEAR.from) : 0;
    this.nearAt += (near - this.nearAt) * (1 - Math.exp(-NEAR.rate * delta));
    const lens = Math.min(WIDEST, this.fov + HERO_FOV * this.heroAt);
    this.camera.fov = lens + Math.max(0, NEAR.fov - lens) * this.nearAt - this.kicked;
    this.camera.updateProjectionMatrix();

    const lookAt = target.clone().add(this.lookOffset);
    this.currentLookTarget.lerp(lookAt, 1 - Math.exp(-this.lookSmooth * delta));
    const trail = this.currentLookTarget.distanceTo(lookAt);
    const most = Math.min(LOOK_MAX_TRAIL, LOOK_MAX_SHARE * this.camera.position.distanceTo(lookAt));
    if (trail > most) this.currentLookTarget.sub(lookAt).multiplyScalar(most / trail).add(lookAt);
    const { x, y, z } = this.currentLookTarget;
    const ahead = Math.max(GRIND.ahead * this.grindAt, TRICK_AIM.ahead * f * (1 - Math.max(this.heroAt, this.dropAt)));
    this.camera.lookAt(x + Math.sin(followYaw) * ahead, y + NEAR.aim * this.nearAt * Math.min(1, this.climb / CLIMBS[1]) - (TRICK_AIM.down + (DROP.aim - TRICK_AIM.down) * this.dropAt + TRICK_AIM.perMetre * Math.min(this.height, TRICK_AIM.metres)) * f * (1 - this.heroAt) - Math.max(0, SPLIT.down - Math.max(0, this.tall - TALL.usual) / 2) * this.splitAt, z + Math.cos(followYaw) * ahead);
  }
}
