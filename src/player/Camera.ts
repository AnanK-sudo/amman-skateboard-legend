import * as THREE from 'three';

export type CameraMode = 'ride' | 'walk' | 'bail';

const SWOOP_DISTANCE = 3.0;
const SWOOP_SWING    = THREE.MathUtils.degToRad(40);
const SWOOP_PITCH    = 0.12;
// Critically damped follow: settles in about 4/omega seconds
const FOLLOW_OMEGA: Record<CameraMode, number> = { ride: 8, walk: 3, bail: 0 };
const WALK_DISTANCE = 3.5;
const LOOK_SENSITIVITY = 0.004;
// Free-look offsets fade at this rate once the button is released (about 1.2 s to settle)
const LOOK_RETURN = 1 / 0.4;

/** The look-at point eases after the rider, but never trails by more than this (high air) */
const LOOK_MAX_TRAIL = 0.5;
/** How fast the trick swing changes sides (chest side flips on a landed 180): per second, from one side to the other in 0.5 s */
const SWING_SIDE_RATE = 4;

/** How far in front of a blocking surface the camera stops, and how close to the rider it may come */
const OCCLUDED_GAP = 0.25;
const OCCLUDED_MIN = 0.8;
/** With less room than this behind the rider the camera climbs over them, by the first of these angles that has it, or the one with most */
const ROOM = 1.9;
const CLIMBS = [0.35, 0.7, 1.05];
const CLIMB_RATE = 9;

/** Big moves: the camera drops below the rider and comes in close with a wide view, so they fill it against the sky */
const HERO_PITCH = -0.5;
const HERO_DISTANCE = 2.3;
const HERO_FOV = 10;
// Quick: it runs in slow motion, so on screen it takes twice as long
const HERO_RATE = 16;
/** Degrees the view tightens on a hard landing, and how fast it lets go, per second */
const KICK_FOV = 5;
const KICK_RATE = 9;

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

  private pitch = 0.2;
  private basePitch = 0.2;
  private baseDistance = 4.2;
  private distance = 4.2;
  // Trick swing on top of the heading, radians (kept for getCameraYaw)
  private swingYaw = 0;
  /** Side the swing goes to, easing toward the rider's chest side so a stance change never cuts */
  private swingSide = 1;
  private lastMode: CameraMode = 'ride';
  private lastFraming = 0;
  private currentLookTarget = new THREE.Vector3();
  private baseFov = 60;
  private fov = 60;
  /** Low and wide while a big move is in the air */
  hero = false;
  private heroAt = 0;
  private kicked = 0;
  /** Extra pitch while there is no room behind the rider */
  private climb = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 1000);
  }

  /** Straight to behind the rider, after they were moved */
  snap(target: THREE.Vector3, yaw: number): void {
    this.cameraYaw = yaw + Math.PI;
    this.yawVelocity = this.lookYaw = this.lookPitch = this.heroAt = this.kicked = this.climb = 0;
    this.distance = this.baseDistance;
    this.currentLookTarget.copy(target).add(this.lookOffset);
  }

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
  getCameraYaw(): number { return this.cameraYaw + this.swingYaw + this.lookYaw; }

  /** Where the camera is looking */
  get lookPoint(): THREE.Vector3 { return this.currentLookTarget; }

  /**
   * framing: 0 behind, 1 swung fully to the chest side for a trick (paced by TrickFraming).
   * chestSide: +1 when the rider faces the right of travel (regular), -1 for goofy
   */
  update(
    delta: number, target: THREE.Vector3, speed = 0, maxSpeed = 15, followYaw = 0,
    framing = 0, chestSide = 1, mode: CameraMode = 'ride',
  ): void {
    const speedRatio = mode === 'ride' ? Math.min(speed / maxSpeed, 1) : 0;
    const f = mode === 'ride' ? Math.min(Math.max(framing, 0), 1) : 0;
    if (mode === 'bail' && this.lastMode !== 'bail') {
      // The bail camera holds still: keep the trick swing and pull-in it had, rather than cutting back behind
      this.cameraYaw += this.swingYaw;
      this.swingYaw = 0;
      this.distance += (SWOOP_DISTANCE - this.distance) * this.lastFraming;
    }
    this.lastMode = mode;
    this.lastFraming = f;
    if (f === 0) this.swingSide = chestSide;
    else this.swingSide += Math.sign(chestSide - this.swingSide) * Math.min(Math.abs(chestSide - this.swingSide), SWING_SIDE_RATE * delta);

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

    this.swingYaw = SWOOP_SWING * this.swingSide * f;
    // Pitch eases quickly (it held still through a bail); the swing itself is paced by framing
    if (mode !== 'bail') {
      const pitchTarget = this.basePitch + (SWOOP_PITCH - this.basePitch) * f;
      this.pitch += (pitchTarget - this.pitch) * (1 - Math.exp(-10 * delta));
    }

    this.heroAt += ((this.hero && mode === 'ride' ? 1 : 0) - this.heroAt) * (1 - Math.exp(-HERO_RATE * delta));
    this.kicked *= Math.exp(-KICK_RATE * delta);

    const chaseDist = mode === 'walk' ? WALK_DISTANCE : this.baseDistance + speedRatio * 1.5;
    if (mode !== 'bail') this.distance += (chaseDist - this.distance) * (1 - Math.exp(-3 * delta));
    const framed = this.distance + (SWOOP_DISTANCE - this.distance) * f;
    const distance = framed + (HERO_DISTANCE - framed) * this.heroAt;

    const targetFov = this.baseFov + speedRatio * 10;
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-4 * delta));
    this.camera.fov = this.fov + HERO_FOV * this.heroAt - this.kicked;
    this.camera.updateProjectionMatrix();

    const yaw = this.cameraYaw + this.swingYaw + this.lookYaw;
    const level = this.pitch + this.lookPitch + HERO_PITCH * this.heroAt;
    const place = (pitch: number) => this.camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      target.y + Math.sin(pitch) * distance,
      target.z + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    let wanted = 0, room = -1;
    for (const c of [0, ...CLIMBS]) {
      const r = this.occluder?.(target, place(level + c)) ?? Infinity;
      if (r > room) { room = r; wanted = c; }
      if (r >= ROOM) break;
    }
    this.climb += (wanted - this.climb) * (1 - Math.exp(-CLIMB_RATE * delta));
    place(level + this.climb);
    const blocked = this.occluder?.(target, this.camera.position) ?? null;
    if (blocked !== null) {
      // Just in front of whatever is in the way, but never into the rider
      const keep = Math.max(OCCLUDED_MIN, blocked - OCCLUDED_GAP) / distance;
      this.camera.position.sub(target).multiplyScalar(Math.min(1, keep)).add(target);
    }

    const lookAt = target.clone().add(this.lookOffset);
    this.currentLookTarget.lerp(lookAt, 1 - Math.exp(-this.lookSmooth * delta));
    const trail = this.currentLookTarget.distanceTo(lookAt);
    if (trail > LOOK_MAX_TRAIL) this.currentLookTarget.sub(lookAt).multiplyScalar(LOOK_MAX_TRAIL / trail).add(lookAt);
    this.camera.lookAt(this.currentLookTarget);
  }
}
