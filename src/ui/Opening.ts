import * as THREE from 'three';

interface Shot { /** Seconds */ length: number; fov: number; from: THREE.Vector3Tuple; to: THREE.Vector3Tuple; lookFrom: THREE.Vector3Tuple; lookTo: THREE.Vector3Tuple }

/** Over the water tanks towards the Citadel and the flag, then along the shops of downtown */
const SHOTS: Shot[] = [
  { length: 4.2, fov: 48, from: [6, 15.4, 62], to: [-3, 21, 36], lookFrom: [2, 15, -40], lookTo: [14, 20, -70] },
  { length: 3, fov: 55, from: [-44, 4.3, -21.5], to: [-20, 3.9, -21.5], lookFrom: [60, 8, -30], lookTo: [60, 6.5, -27] },
];
/** The last one comes down to the rider: seconds, and how far off it starts */
const LANDING = 3.4, HIGH = 15, BACK = 11;

const _home = new THREE.Vector3(), _away = new THREE.Vector3(), _there = new THREE.Quaternion();
const still = (k: number) => 1 - (1 - k) ** 4;

/** The first thing anybody sees: the town from above, and down to the rider at the title. Any key or touch ends it */
export class Opening {
  /** What is looked at, to keep the sharp shadows there */
  readonly look = new THREE.Vector3();
  private shot = -1;
  private time = 0;

  constructor(private readonly onEnd: () => void) {}

  get on(): boolean { return this.shot >= 0; }
  /** 0 while the town has the picture to itself, 1 once the rider stands beside the menu */
  get settled(): number { return !this.on ? 1 : this.shot < SHOTS.length ? 0 : still(Math.min(1, this.time / LANDING)); }

  /** whole: all of it, for who has never been here. Otherwise only the last shot */
  start(whole: boolean): void {
    this.shot = whole ? 0 : SHOTS.length;
    this.time = 0;
  }

  end(): void {
    if (!this.on) return;
    this.shot = -1;
    this.onEnd();
  }

  /** After the title's own camera has been set, which is where the last shot lands */
  update(dt: number, cam: THREE.PerspectiveCamera, rider: THREE.Vector3): void {
    if (!this.on) return;
    this.time += dt;
    const shot = SHOTS[this.shot] as Shot | undefined;
    if (shot && this.time >= shot.length) { this.shot++; this.time = 0; this.update(0, cam, rider); return; }
    if (shot) {
      const k = this.time / shot.length;
      cam.clearViewOffset();
      cam.fov = shot.fov;
      cam.position.fromArray(shot.from).lerp(_away.fromArray(shot.to), k);
      this.look.fromArray(shot.lookFrom).lerp(_away.fromArray(shot.lookTo), k);
      cam.lookAt(this.look);
      cam.updateProjectionMatrix();
      // The shadows are wanted in front of the lens, not at what it points to
      this.look.lerp(cam.position, 0.75);
      return;
    }
    const left = 1 - this.settled;
    _home.copy(cam.position);
    _there.copy(cam.quaternion);
    _away.subVectors(cam.position, rider).setY(0).normalize();
    cam.position.addScaledVector(_away, BACK * left);
    cam.position.y += HIGH * left;
    cam.lookAt(this.look.copy(rider).setY(rider.y + 1));
    cam.quaternion.slerp(_there, this.settled ** 3);
    if (this.time >= LANDING) { cam.position.copy(_home); cam.quaternion.copy(_there); this.end(); }
  }
}
