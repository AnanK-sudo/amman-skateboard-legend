import * as THREE from 'three';

const SPARKS = 220;
/** Sparks a second off a rail at full speed, whatever the frame rate */
const RATE = 150;
/** Seconds of its own flight each one is drawn over */
const STREAK = 0.03;
const GRAVITY = 11;

/** Steel on steel: short hot streaks that cool from white to orange as they fall */
export class SparkSystem {
  private readonly at = new Float32Array(SPARKS * 3);
  private readonly going = new Float32Array(SPARKS * 3);
  private readonly left = new Float32Array(SPARKS);
  private readonly life = new Float32Array(SPARKS).fill(1);
  private next = 0;
  private due = 0;
  private live = false;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mesh: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const corner = new Float32Array(SPARKS * 8), index: number[] = [];
    for (let i = 0; i < SPARKS; i++) {
      corner.set([-1, 0, 1, 0, -1, 1, 1, 1], i * 8);
      const v = i * 4;
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 12), 3));
    this.geo.setAttribute('going', new THREE.BufferAttribute(new Float32Array(SPARKS * 12), 3));
    this.geo.setAttribute('heat', new THREE.BufferAttribute(new Float32Array(SPARKS * 4), 1));
    this.geo.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
    this.geo.setIndex(index);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec3 going; attribute vec2 corner; attribute float heat; varying float vHeat; varying vec2 vCorner;
        void main() {
          vHeat = heat; vCorner = corner;
          vec3 head = (modelViewMatrix * vec4(position, 1.0)).xyz, tail = head - (modelViewMatrix * vec4(going, 0.0)).xyz * ${STREAK};
          vec2 along = head.xy - tail.xy;
          along = length(along) > 1e-4 ? normalize(along) : vec2(0.0, 1.0);
          vec3 p = mix(tail, head, corner.y);
          // Never thinner than about a pixel, so far ones do not flicker
          p.xy += vec2(-along.y, along.x) * corner.x * max(0.011, -p.z * 0.0011);
          gl_Position = projectionMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        varying float vHeat; varying vec2 vCorner;
        void main() {
          float a = (1.0 - vCorner.x * vCorner.x) * smoothstep(0.0, 0.5, vCorner.y) * smoothstep(0.0, 0.25, vHeat);
          gl_FragColor = vec4(mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.82, 0.5), vHeat * vHeat) * (0.8 + 2.4 * vHeat), a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** A shower all at once, in every direction */
  emit(x: number, y: number, z: number, count = 8): void {
    for (let i = 0; i < count; i++) this.throw(x, y, z, 0, 0, 1);
  }

  /** Off a rail for one frame: mostly dragged along with the board, which goes at vx, vz */
  grind(dt: number, x: number, y: number, z: number, vx: number, vz: number): void {
    this.due += RATE * dt * Math.min(1, 0.3 + Math.hypot(vx, vz) / 9);
    for (; this.due >= 1; this.due--) this.throw(x, y, z, vx * 0.45, vz * 0.45, 0.62);
  }

  update(dt: number): void {
    if (!this.live) return;
    const position = this.geo.attributes.position as THREE.BufferAttribute, going = this.geo.attributes.going as THREE.BufferAttribute, heat = this.geo.attributes.heat as THREE.BufferAttribute;
    this.live = false;
    for (let i = 0; i < SPARKS; i++) {
      this.left[i] = Math.max(0, this.left[i] - dt);
      const on = this.left[i] > 0, k = i * 3;
      if (on) {
        this.live = true;
        this.going[k + 1] -= GRAVITY * dt;
        for (let a = 0; a < 3; a++) this.at[k + a] += this.going[k + a] * dt;
      }
      for (let v = i * 4; v < i * 4 + 4; v++) {
        position.setXYZ(v, this.at[k], this.at[k + 1], this.at[k + 2]);
        going.setXYZ(v, this.going[k], this.going[k + 1], this.going[k + 2]);
        heat.setX(v, this.left[i] / this.life[i]);
      }
    }
    this.mesh.visible = this.live;
    position.needsUpdate = going.needsUpdate = heat.needsUpdate = true;
  }

  private throw(x: number, y: number, z: number, vx: number, vz: number, spread: number): void {
    const i = this.next++ % SPARKS, turn = Math.random() * Math.PI * 2, out = (0.4 + Math.random() * Math.random() * 3.4) * spread;
    this.at.set([x, y + 0.02, z], i * 3);
    this.going.set([vx + Math.cos(turn) * out, (0.3 + Math.random() * 3) * spread, vz + Math.sin(turn) * out], i * 3);
    this.life[i] = this.left[i] = 0.16 + Math.random() * 0.34;
    this.live = true;
  }
}
