import * as THREE from 'three';

export const REPLAY_VIEWS = ['follow', 'tripod', 'board', 'eyes', 'free'] as const;
export type ReplayView = (typeof REPLAY_VIEWS)[number];
export const REPLAY_VIEW_NAMES: Record<ReplayView, string> = { follow: 'Follow', tripod: 'Tripod', board: 'On the board', eyes: "Rider's eyes", free: 'Free' };

/** Distance to the first thing between two points, or null */
type Sight = (from: THREE.Vector3, to: THREE.Vector3) => number | null;
/** What the camera needs to know of a moment */
export interface Shot {
  /** Middle of the body */
  middle: THREE.Vector3;
  feet: THREE.Vector3;
  /** The way the ride goes */
  yaw: number;
  /** How the board lies, its nose along +Z */
  board: THREE.Quaternion;
  /** Null without a model to look out of */
  head: { at: THREE.Vector3; way: THREE.Quaternion } | null;
}

/** sides: angles off straight behind, the first with room is used. room: metres that count as enough */
const FOLLOW = { distance: 3.9, sides: [0.75, -0.75, 1.5, -1.5, 0, 2.3, -2.3], room: 3, height: 0.35, fov: 52, rate: 4, swing: 3.5 };
const BOARD = { back: 0.95, side: 0.5, up: 0.26, look: 0.55, fov: 84 };
const EYES_FOV = 88;
const ORBIT = { near: 1.4, far: 12, low: -0.25, high: 1.35, fov: 50 };
/** Where somebody with a tripod would stand: this far off, and the lens this high over the ground the rider uses */
const TRIPOD = { ring: [4.5, 7], height: 0.7, leave: 15, hidden: 0.35, tall: 3.4, narrow: 16, wide: 58, rate: 7 };
const WAYS = 12;
/** Kept between the camera and what it would stand in, metres */
const SKIN = 0.25;
const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();

/** The five cameras of the replay. A drag takes hold of the picture from any of them */
export class ReplayCamera {
  private _view: ReplayView = 'follow';
  /** Where the camera is from the rider: heading, height as an angle, distance */
  private around = 0;
  private above = 0.2;
  private distance = 4;
  private heading: number | null = null;
  private side = FOLLOW.sides[0];
  private sideAt = FOLLOW.sides[0];
  private readonly spot = new THREE.Vector3();
  private standing = false;
  private hiddenFor = 0;
  private readonly aim = new THREE.Vector3();
  private aimed = false;

  constructor(private readonly sight: Sight) {}

  get view(): ReplayView { return this._view; }

  set view(v: ReplayView) {
    this._view = v;
    this.cut();
  }

  /** The picture jumps: nothing is carried over from before */
  cut(): void {
    this.heading = null;
    this.standing = this.aimed = false;
    this.hiddenFor = 0;
  }

  /** The free camera takes over from where the camera is now */
  takeOver(cam: THREE.PerspectiveCamera, middle: THREE.Vector3): void {
    if (this._view === 'free') return;
    _v.subVectors(cam.position, middle);
    this.distance = THREE.MathUtils.clamp(_v.length(), 2.4, ORBIT.far);
    this.around = Math.atan2(_v.x, _v.z);
    this.above = THREE.MathUtils.clamp(Math.asin(_v.y / Math.max(_v.length(), 0.01)), ORBIT.low, ORBIT.high);
    this.view = 'free';
  }

  /** Radians */
  turn(x: number, y: number): void {
    this.around += x;
    this.above = THREE.MathUtils.clamp(this.above + y, ORBIT.low, ORBIT.high);
  }

  /** Over 1 is further away */
  zoom(by: number): void { this.distance = THREE.MathUtils.clamp(this.distance * by, ORBIT.near, ORBIT.far); }

  /** dt: real seconds, 0 after a jump. `ahead`: the middle of the rider over the next seconds, for finding a place to stand */
  update(dt: number, cam: THREE.PerspectiveCamera, shot: Shot, ahead: () => THREE.Vector3[]): void {
    if (this._view === 'follow') this.follow(dt, cam, shot);
    else if (this._view === 'tripod') this.tripod(dt, cam, shot, ahead);
    else if (this._view === 'board') this.low(cam, shot);
    else if (this._view === 'eyes' && shot.head) {
      cam.position.copy(shot.head.at).add(_v.set(0, 0.05, 0.12).applyQuaternion(shot.head.way));
      cam.quaternion.copy(shot.head.way).multiply(HALF_TURN).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -0.25));
      cam.fov = EYES_FOV;
    } else {
      const flat = Math.cos(this.above) * this.distance;
      cam.position.set(Math.sin(this.around) * flat, Math.sin(this.above) * this.distance, Math.cos(this.around) * flat).add(shot.middle);
      this.clear(cam, shot.middle);
      cam.fov = ORBIT.fov;
      cam.lookAt(shot.middle);
    }
    cam.updateProjectionMatrix();
  }

  private follow(dt: number, cam: THREE.PerspectiveCamera, { middle, yaw }: Shot): void {
    const fresh = this.heading === null;
    this.heading ??= yaw;
    const off = yaw - this.heading;
    this.heading += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-FOLLOW.rate * dt));
    const behind = this.heading + Math.PI, room = (side: number) => {
      const a = behind - side;
      return this.sight(middle, _w.set(Math.sin(a) * FOLLOW.distance, FOLLOW.height, Math.cos(a) * FOLLOW.distance).add(middle)) ?? Infinity;
    };
    if (fresh) this.side = FOLLOW.sides[0];
    // Stays on its side for as long as it can: a picture that changes sides too often is hard to follow
    if (room(this.side) < FOLLOW.room) this.side = FOLLOW.sides.find((s) => room(s) >= FOLLOW.room) ?? FOLLOW.sides.reduce((a, b) => (room(b) > room(a) ? b : a));
    this.sideAt += (this.side - this.sideAt) * (fresh ? 1 : 1 - Math.exp(-FOLLOW.swing * dt));
    const a = behind - this.sideAt;
    cam.position.set(Math.sin(a) * FOLLOW.distance, FOLLOW.height, Math.cos(a) * FOLLOW.distance).add(middle);
    this.clear(cam, middle);
    cam.fov = FOLLOW.fov;
    cam.lookAt(middle);
  }

  private low(cam: THREE.PerspectiveCamera, { feet, yaw, middle, board }: Shot): void {
    // Carried along beside the tail. It stays level while the board turns over, or the picture would spin
    _w.set(0, 0, 1).applyQuaternion(board);
    const climb = Math.max(-0.7, Math.min(0.7, _w.y));
    cam.position.set(-BOARD.side, BOARD.up - climb * BOARD.back, -BOARD.back).applyAxisAngle(_v.set(0, 1, 0), yaw).add(feet);
    _v.copy(feet).lerp(middle, BOARD.look);
    this.clear(cam, _v, 0.12);
    cam.fov = BOARD.fov;
    cam.lookAt(_v);
  }

  private tripod(dt: number, cam: THREE.PerspectiveCamera, { middle }: Shot, ahead: () => THREE.Vector3[]): void {
    if (this.standing) {
      this.hiddenFor = this.sight(middle, this.spot) === null ? 0 : this.hiddenFor + dt;
      if (this.hiddenFor > TRIPOD.hidden || this.spot.distanceTo(middle) > TRIPOD.leave) this.standing = this.aimed = false;
    }
    if (!this.standing) {
      this.stand([middle.clone(), ...ahead()]);
      this.standing = true;
      this.hiddenFor = 0;
    }
    if (!this.aimed) this.aim.copy(middle);
    else this.aim.lerp(middle, 1 - Math.exp(-TRIPOD.rate * dt));
    this.aimed = true;
    cam.position.copy(this.spot);
    cam.fov = THREE.MathUtils.clamp(2 * THREE.MathUtils.radToDeg(Math.atan(TRIPOD.tall / 2 / Math.max(0.5, this.spot.distanceTo(this.aim)))), TRIPOD.narrow, TRIPOD.wide);
    cam.lookAt(this.aim);
  }

  /** The place with the best view of the way ahead */
  private stand(path: THREE.Vector3[]): void {
    const mid = path[Math.floor(path.length / 2)], floor = Math.min(...path.map((p) => p.y)) - 0.9;
    let best = -Infinity;
    for (const ring of TRIPOD.ring) for (let i = 0; i < WAYS; i++) {
      const a = (i / WAYS) * Math.PI * 2;
      _w.set(mid.x + Math.sin(a) * ring, floor + TRIPOD.height, mid.z + Math.cos(a) * ring);
      let score = 0;
      path.forEach((p, n) => {
        const d = p.distanceTo(_w);
        if (this.sight(p, _w) !== null) score -= n === 0 ? 50 : 3;
        // A ledge that hides the board hides the trick
        if (this.sight(_v.copy(p).setY(p.y - 0.65), _w) !== null) score -= 2;
        // In the way, or too small to see
        score -= d < 2 ? 4 : Math.max(0, d - 7) * 0.25;
      });
      if (score > best) { best = score; this.spot.copy(_w); }
    }
    // Hemmed in on every side: as far out as there is room
    const hit = this.sight(path[0], this.spot);
    if (hit !== null) this.spot.sub(path[0]).setLength(Math.max(1, hit - SKIN)).add(path[0]);
  }

  /** Nearer, when something stands between */
  private clear(cam: THREE.PerspectiveCamera, from: THREE.Vector3, least = 0.5): void {
    const hit = this.sight(from, cam.position);
    if (hit !== null) cam.position.sub(from).setLength(Math.max(least, hit - SKIN)).add(from);
  }
}
