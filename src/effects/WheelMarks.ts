import * as THREE from 'three';

/** Pieces of mark kept at once; the oldest go first */
const PIECES = 420;
/** Metres of street one piece covers, and half the width of a wheel's mark */
const LENGTH = 0.14, HALF = 0.032;
/** Seconds until a mark has worn off */
const LASTS = 45;
/** Metres from the middle of the board to each pair of wheels */
const TRUCK = 0.36;
/** Just clear of the paving */
const ABOVE = 0.012;

const _turn = new THREE.Quaternion();
const _e = new THREE.Euler();
const _side = new THREE.Vector3();

/** Where the board is and how it lies: heading of travel, the board turned from it, and the slope as in Skater */
export interface Skid { at: THREE.Vector3; yaw: number; turned: number; pitch: number; roll: number; /** 0 to 1, how dark */ dark: number }

/** The dark lines a powerslide leaves, one from each pair of wheels, wearing off slowly */
export class WheelMarks {
  private readonly pos = new Float32Array(PIECES * 12);
  /** When each corner was laid, and how dark */
  private readonly laid = new Float32Array(PIECES * 8);
  private readonly geo = new THREE.BufferGeometry();
  private readonly now = { value: 0 };
  private next = 0;
  private used = 0;
  private sliding = false;
  private readonly last = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly here = [new THREE.Vector3(), new THREE.Vector3()];
  /** The end of each line, so the next piece joins on with no gap */
  private readonly edge = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly joined = [false, false];

  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('laid', new THREE.BufferAttribute(this.laid, 2));
    const index: number[] = [];
    for (let i = 0; i < PIECES; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    this.geo.setIndex(index);
    this.geo.setDrawRange(0, 0);
    const mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { now: this.now },
      vertexShader: `
        uniform float now; attribute vec2 laid; varying float vDark;
        void main() {
          vDark = laid.y * (1.0 - smoothstep(${(LASTS * 0.4).toFixed(1)}, ${LASTS.toFixed(1)}, now - laid.x));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: 'varying float vDark; void main() { gl_FragColor = vec4(0.035, 0.03, 0.03, vDark * 0.55); }',
    }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  get count(): number { return this.used; }

  /** skid: null while the wheels roll */
  update(dt: number, skid: Skid | null): void {
    this.now.value += dt;
    if (!skid) { this.sliding = false; return; }
    _turn.setFromEuler(_e.set(-skid.pitch, skid.yaw, skid.roll, 'YXZ'));
    this.here.forEach((p, i) => p.set(Math.sin(skid.turned), 0, Math.cos(skid.turned)).multiplyScalar(i ? -TRUCK : TRUCK).setY(ABOVE).applyQuaternion(_turn).add(skid.at));
    if (!this.sliding || this.here[0].distanceTo(this.last[0]) > 2) {
      this.sliding = true;
      this.here.forEach((p, i) => { this.last[i].copy(p); this.joined[i] = false; });
      return;
    }
    this.here.forEach((p, i) => { if (p.distanceTo(this.last[i]) >= LENGTH) this.lay(i, p, skid.dark); });
  }

  private lay(line: number, to: THREE.Vector3, dark: number): void {
    const from = this.last[line], i = this.next;
    _side.subVectors(to, from);
    _side.set(_side.z, 0, -_side.x).normalize().multiplyScalar(HALF);
    const start = this.joined[line] ? this.edge[line] : _side;
    [[from, start, 1], [from, start, -1], [to, _side, 1], [to, _side, -1]].forEach(([p, side, way], k) => {
      const a = p as THREE.Vector3, b = side as THREE.Vector3, w = way as number;
      this.pos.set([a.x + b.x * w, a.y, a.z + b.z * w], (i * 4 + k) * 3);
      // The line fades in where the slide begins
      this.laid.set([this.now.value, k < 2 && !this.joined[line] ? 0 : dark], (i * 4 + k) * 2);
    });
    this.edge[line].copy(_side);
    this.joined[line] = true;
    from.copy(to);
    this.next = (i + 1) % PIECES;
    this.used = Math.min(PIECES, this.used + 1);
    this.geo.setDrawRange(0, this.used * 6);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.laid.needsUpdate = true;
  }
}
