import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';
import { GOLD } from './LandingMarks';

/** Metres across at full strength */
const SIZE = 1.7;
/** How quickly it comes up and dies away, per second */
const UP = 14, DOWN = 5;

/** Light around the board through a big move: faint for most, full gold for a special */
export class TrickGlow {
  private level = 0;
  private readonly strength = { value: 0 };
  private readonly time = { value: 0 };
  private readonly mesh: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      // Part paint, part light, as the trail is: it shows on pale stone by day
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { color: { value: GOLD }, strength: this.strength, time: this.time, nightLevel },
      vertexShader: `
        uniform float strength; varying vec2 vAt;
        void main() {
          vAt = position.xy / ${(SIZE / 2).toFixed(3)};
          vec4 middle = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          gl_Position = projectionMatrix * (middle + vec4(position.xy * (0.6 + 0.4 * strength), 0.0, 0.0));
        }`,
      fragmentShader: `
        uniform vec3 color; uniform float strength, time, nightLevel; varying vec2 vAt;
        void main() {
          float far = length(vAt), turn = atan(vAt.y, vAt.x);
          float rays = pow(0.5 + 0.5 * sin(turn * 7.0 + time * 3.0) * sin(turn * 4.0 - time * 2.0), 3.0);
          float a = strength * pow(max(0.0, 1.0 - far), 2.0) * (0.45 + 0.55 * rays);
          gl_FragColor = vec4(color * a * mix(1.3, 0.7, nightLevel), a * 0.5);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  get lit(): number { return this.level; }

  /** want: 0 to 1. Real seconds, or a freeze on landing would hold it */
  update(dt: number, board: THREE.Vector3, want: number): void {
    this.level += (want - this.level) * (1 - Math.exp(-(want > this.level ? UP : DOWN) * dt));
    if (want === 0 && this.level < 0.01) this.level = 0;
    this.mesh.visible = this.level > 0;
    if (!this.mesh.visible) return;
    this.time.value += dt;
    this.strength.value = this.level;
    this.mesh.position.copy(board);
  }
}
