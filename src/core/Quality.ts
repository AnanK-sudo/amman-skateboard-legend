import type * as THREE from 'three';
import type { EffectComposer, Pass } from 'postprocessing';
import type { Quality } from './Settings';

interface Level { name: string; maxRatio: number; shadow: number; /** Metres a surface is lifted before it is tested for shade: a texel or so. Less stripes curved ramps, more stripes the shadow of the board */ bias: number; /** Soft dark where things touch */ contact: boolean }

const LEVELS: Level[] = [
  { name: 'high', maxRatio: 2, shadow: 4096, bias: 0.012, contact: true },
  { name: 'medium', maxRatio: 1, shadow: 2048, bias: 0.03, contact: false },
  { name: 'low', maxRatio: 0.7, shadow: 0, bias: 0, contact: false },
];

/** Auto steps down after this many slow seconds in a row, and never back up, so the picture does not flicker between two looks */
const SLOW_FRAME = 0.023;
const PATIENCE = 2.5;

/** Sharpness and shadows. Auto starts high and gives way only when frames run slow */
export class QualityControl {
  private level = 0;
  private auto = true;
  private slowFor = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly composer: EffectComposer, private readonly sun: THREE.DirectionalLight, private readonly contact: Pass) {}

  get current(): string { return LEVELS[this.level].name; }

  choose(q: Quality): void {
    if (q === 'auto' && this.auto && this.level > 0) return;
    this.auto = q === 'auto';
    this.slowFor = 0;
    this.apply(q === 'auto' ? 0 : LEVELS.findIndex((l) => l.name === q));
  }

  resize(): void { this.apply(this.level); }

  /** Real seconds since the last frame, while playing */
  frame(dt: number): void {
    if (!this.auto || this.level === LEVELS.length - 1 || dt > 0.25) return;
    // One good frame does not clear it; a good stretch does
    this.slowFor = Math.max(0, this.slowFor + (dt > SLOW_FRAME ? dt : -dt * 2));
    if (this.slowFor < PATIENCE) return;
    this.slowFor = 0;
    this.apply(this.level + 1);
  }

  private apply(level: number): void {
    this.level = level;
    const l = LEVELS[level];
    // Auto holds dense screens to 1.5: the last bit of sharpness costs the most
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio * (l.maxRatio < 1 ? l.maxRatio : 1), this.auto ? Math.min(1.5, l.maxRatio) : l.maxRatio));
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.contact.enabled = l.contact;
    // The sun goes on casting, or every material in town would be compiled again, seconds of it on a slow computer. Its shadow is only no longer drawn
    this.sun.shadow.intensity = l.shadow > 0 ? 1 : 0;
    this.renderer.shadowMap.autoUpdate = l.shadow > 0;
    this.sun.shadow.normalBias = l.bias;
    const size = l.shadow || 256;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.renderer.shadowMap.needsUpdate = true;
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }
}
