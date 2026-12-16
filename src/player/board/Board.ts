import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { BOARD_PROBE, STEP_HEIGHT, contactUnder, findWall, sampleContact } from '../physicsRays';
import { SLOPE_GRAVITY } from '../slope';

const ROLL_FRICTION = 0.35;     // along the board, wheels down
const SIDE_FRICTION = 6;        // across the board, wheels down: wheels don't slide sideways
const SCRAPE_FRICTION = 3;      // upside down or on its side
const SPIN_DAMPING = 2.5;
const RESTITUTION = 0.4;
/** Hits harder than this, m/s, bounce and spin the board; a softer one is it leaning on the wall */
const BOUNCE_SPEED = 0.5;
const SETTLE_SPEED = 0.05;
/** Steeper than this the board rolls or scrapes down; gentler, it stops like on the flat, so streets keep it */
const ROLL_SLOPE = THREE.MathUtils.degToRad(10);
const TILT_RATE = 15;
/** Moved less than this in STUCK_TIME on a steep slope: a wall or ledge holds it, so it has settled */
const STUCK_DISTANCE = 0.1;
const STUCK_TIME = 1;

/** The board on its own after a bail: slides, bounces off walls, rolls down slopes, settles */
export class Board {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  /** Heading of the nose, same convention as the skater's yaw */
  yaw = 0;
  yawRate = 0;
  /** Tilt of the surface under it along and across its heading, signed as in sampleContact */
  pitch = 0;
  roll = 0;
  wheelsUp = false;
  settled = false;
  grounded = false;
  private readonly heldAt = new THREE.Vector3();
  private heldFor = 0;

  get lost(): boolean { return this.position.y < -10; }

  launch(position: THREE.Vector3, velocity: THREE.Vector3, yaw: number, yawRate: number, wheelsUp: boolean, pitch = 0, roll = 0): void {
    this.position.copy(position);
    this.velocity.copy(velocity);
    this.yaw = yaw;
    this.yawRate = yawRate;
    this.wheelsUp = wheelsUp;
    this.settled = false;
    this.grounded = false;
    this.pitch = pitch;
    this.roll = roll;
    this.heldAt.copy(position);
    this.heldFor = 0;
  }

  /** Put it down at rest, wheels down (respawn next to the walker), lying along the ground when given the world */
  placeAt(position: THREE.Vector3, yaw: number, world?: CANNON.World): void {
    this.launch(position, new THREE.Vector3(), yaw, 0, false);
    this.settled = true;
    this.grounded = true;
    const ground = world ? sampleContact(world, position.x, position.z, yaw, position.y + 0.5) : null;
    this.pitch = ground?.pitch ?? 0;
    this.roll = ground?.roll ?? 0;
  }

  update(dt: number, world: CANNON.World): void {
    if (this.settled || this.lost) return;

    // Walls: reflect the horizontal velocity off any face in the way
    const dx = this.velocity.x * dt, dz = this.velocity.z * dt;
    const n = findWall(world, this.position.x, this.position.y, this.position.z, dx, dz, BOARD_PROBE);
    if (n) {
      const into = this.velocity.x * n.x + this.velocity.z * n.z;
      if (into < 0) {
        const hit = into < -BOUNCE_SPEED;
        const stop = hit ? 1 + RESTITUTION : 1;
        this.velocity.x -= stop * into * n.x;
        this.velocity.z -= stop * into * n.z;
        if (hit) this.yawRate += into * 0.3;
      }
    }
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.yaw += this.yawRate * dt;

    // Zone floors are planes at y = 0, which cannon's ray test misses away from the origin; the skater uses the same fallback
    const contact = contactUnder(world, this.position.x, this.position.y, this.position.z, this.yaw, this.position.y + 0.5);
    const ground = contact?.y ?? 0;
    const steep = contact !== null && Math.acos(Math.min(1, contact.ny)) > ROLL_SLOPE;
    const wasGrounded = this.grounded;
    this.velocity.y -= SLOPE_GRAVITY * dt;
    this.position.y += this.velocity.y * dt;
    // Rolling down a face, the ground drops away under the board each frame; stay on it
    this.grounded = this.position.y <= ground || (wasGrounded && steep && this.position.y - ground <= STEP_HEIGHT);
    const k = 1 - Math.exp(-TILT_RATE * dt);
    this.pitch += ((this.grounded && contact ? contact.pitch : 0) - this.pitch) * k;
    this.roll += ((this.grounded && contact ? contact.roll : 0) - this.roll) * k;
    if (this.grounded) {
      this.position.y = ground;
      this.velocity.y = this.velocity.y < -3 ? -this.velocity.y * 0.25 : 0;
      if (steep) {
        this.velocity.x += SLOPE_GRAVITY * contact!.ny * contact!.nx * dt;
        this.velocity.z += SLOPE_GRAVITY * contact!.ny * contact!.nz * dt;
      }
      this.applyFriction(dt);
      const still = Math.hypot(this.velocity.x, this.velocity.z) < SETTLE_SPEED && this.velocity.y === 0;
      if (steep ? this.held(dt) : still) {
        this.pitch = contact?.pitch ?? 0;
        this.roll = contact?.roll ?? 0;
        this.velocity.set(0, 0, 0);
        this.yawRate = 0;
        this.settled = true;
      }
    }
  }

  /** Jammed against something, gravity keeps giving it speed it can't use */
  private held(dt: number): boolean {
    if (this.position.distanceTo(this.heldAt) > STUCK_DISTANCE) {
      this.heldAt.copy(this.position);
      this.heldFor = 0;
      return false;
    }
    this.heldFor += dt;
    return this.heldFor >= STUCK_TIME;
  }

  private applyFriction(dt: number): void {
    this.yawRate *= Math.exp(-SPIN_DAMPING * dt);
    if (this.wheelsUp) {
      const k = Math.exp(-SCRAPE_FRICTION * dt);
      this.velocity.x *= k;
      this.velocity.z *= k;
      return;
    }
    // Wheels down: rolls freely along the nose, grips sideways
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const along = this.velocity.x * fx + this.velocity.z * fz;
    const across = this.velocity.x * fz - this.velocity.z * fx;
    const a = along * Math.exp(-ROLL_FRICTION * dt);
    const c = across * Math.exp(-SIDE_FRICTION * dt);
    this.velocity.x = a * fx + c * fz;
    this.velocity.z = a * fz - c * fx;
  }
}
