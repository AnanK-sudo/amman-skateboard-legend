import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import type { Skater } from './Skater';
import type { Board } from './board/Board';
import type { Walker, WalkInput } from './Walker';
import type { BailReason } from './LandingJudge';
import { BailBody, type BailView } from './bail/BailBody';

export type Mode = 'riding' | 'bailing' | 'walking' | 'mounting';

export interface ModeInput {
  walk: WalkInput;
  /** E pressed this frame */
  mount: boolean;
}

const MOUNT_TIME = 0.5;
const MOUNT_RADIUS = 1.2;
const WALKING = 0.3;
const RESPAWN_DELAY = 3;
const OUT_OF_REACH = 1.5;

/** Who drives the body: the skater, the bail fall, the walker, or the hop back on */
export class RiderMode {
  private _mode: Mode = 'riding';
  private timer = 0;
  private readonly body = new BailBody();
  private respawnTimer = 0;
  private mountYaw = 0;
  private mountFrom = new THREE.Vector3();

  constructor(
    private readonly skater: Skater,
    readonly board: Board,
    readonly walker: Walker,
    private readonly random: () => number = Math.random,
  ) {}

  get mode(): Mode { return this._mode; }
  /** The fall to draw; null unless bailing */
  get bailView(): BailView | null { return this._mode === 'bailing' ? this.body.view : null; }
  /** Where the fallen body is (its feet point on the surface) */
  get riderFeet(): THREE.Vector3 { return this.body.position; }
  get mountProgress(): number { return this._mode === 'mounting' ? Math.min(this.timer / MOUNT_TIME, 1) : 0; }
  get canMount(): boolean {
    if (this._mode !== 'walking') return false;
    const d = Math.hypot(this.board.position.x - this.walker.position.x, this.board.position.z - this.walker.position.z);
    const slow = Math.hypot(this.board.velocity.x, this.board.velocity.z) < 0.3;
    const up = this.board.position.y - this.walker.position.y;
    // Up on a ledge it is still in reach; past that it comes back by itself
    return d <= MOUNT_RADIUS && slow && up > -0.5 && up <= OUT_OF_REACH;
  }

  /** impactSpeed: the speed before a wall hit, when the hit has already taken it away */
  bail(reason: BailReason, impactSpeed = this.skater.speed): void {
    if (this._mode !== 'riding') return;
    const feet = this.skater.feet;
    const { slopePitch: pitch, slopeRoll: roll, spinAngle: spin } = this.skater;
    const offRail = this.skater.grindType !== null;
    const speed = this.skater.speed;
    const yaw = this.skater.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const side = (this.random() - 0.5) * 4;
    const spinSign = this.random() < 0.5 ? -1 : 1;

    this.board.launch(
      feet,
      new THREE.Vector3(fx * speed * 1.1 + fz * side, Math.min(speed * 0.25, 2.5), fz * speed * 1.1 - fx * side),
      yaw + spin,
      spinSign * (2 + this.random() * 4),
      this.random() < 0.3,
      // The same slope, seen along a board that has turned under the rider
      pitch * Math.cos(spin) + roll * Math.sin(spin), roll * Math.cos(spin) - pitch * Math.sin(spin),
    );
    this.body.start({
      feet, yaw, speed: impactSpeed, reason, side: this.random() < 0.5 ? -1 : 1,
      pitch, roll, offRail, pace: this.skater.rider.getUp, air: this.skater.isAirborne ? { rise: this.skater.verticalSpeed } : undefined,
    });
    this.skater.clearHeld();
    this.enter('bailing');
  }

  resetToSpawn(feet: { x: number; y: number; z: number }, yaw: number, speed = 0): void {
    this.skater.reset(feet, yaw, speed);
    this.enter('riding');
  }

  update(dt: number, input: ModeInput, cameraYaw: number, world: CANNON.World): void {
    this.timer += dt;
    switch (this._mode) {
      case 'riding':
        return;

      case 'bailing': {
        this.board.update(dt, world);
        this.body.update(dt, world);
        if (this.body.done) {
          this.walker.place(this.body.position, this.body.yaw);
          this.enter('walking');
        }
        return;
      }

      case 'walking': {
        this.walker.update(dt, input.walk, cameraYaw, world);
        this.board.update(dt, world);
        const unreachable = this.board.lost || (this.board.settled && this.board.position.y - this.walker.position.y > OUT_OF_REACH);
        this.respawnTimer = unreachable ? this.respawnTimer + dt : 0;
        if (this.respawnTimer >= RESPAWN_DELAY) {
          const ahead = new THREE.Vector3(Math.sin(this.walker.yaw), 0, Math.cos(this.walker.yaw)).multiplyScalar(0.8);
          this.board.placeAt(this.walker.position.clone().add(ahead), this.walker.yaw, world);
          this.respawnTimer = 0;
        }
        const toBoard = (this.board.position.x - this.walker.position.x) * Math.sin(this.walker.yaw) + (this.board.position.z - this.walker.position.z) * Math.cos(this.walker.yaw);
        // Walking up to the board is asking for it; walking away from it is not
        if (this.canMount && (input.mount || (this.walker.speed > WALKING && toBoard > 0))) {
          // Ride off from whichever end of the board is closer to the way the walker faces
          const d = Math.atan2(Math.sin(this.walker.yaw - this.board.yaw), Math.cos(this.walker.yaw - this.board.yaw));
          this.mountYaw = Math.abs(d) <= Math.PI / 2 ? this.board.yaw : this.board.yaw + Math.PI;
          this.mountFrom.copy(this.walker.position);
          this.enter('mounting');
        }
        return;
      }

      case 'mounting':
        if (this.timer >= MOUNT_TIME) {
          this.board.wheelsUp = false;
          this.skater.reset(this.board.position, this.mountYaw);
          this.enter('riding');
        }
        return;
    }
  }

  /** Feet, heading and surface tilt of the body for the model */
  pose(): { feet: THREE.Vector3; yaw: number; pitch: number; roll: number } {
    switch (this._mode) {
      case 'bailing': return { feet: this.body.position, yaw: this.body.yaw, pitch: this.body.pitch, roll: this.body.roll };
      case 'walking': return { feet: this.walker.position, yaw: this.walker.yaw, pitch: 0, roll: 0 };
      case 'mounting': {
        const t = this.mountProgress;
        return { feet: this.mountFrom.clone().lerp(this.board.position, t), yaw: this.walker.yaw + angleDiff(this.walker.yaw, this.mountYaw) * t, pitch: 0, roll: 0 };
      }
      default: {
        return { feet: this.skater.drawnFeet, yaw: this.skater.yaw, pitch: this.skater.slopePitch, roll: this.skater.slopeRoll };
      }
    }
  }

  private enter(mode: Mode): void {
    this._mode = mode;
    this.timer = 0;
  }
}

function angleDiff(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
