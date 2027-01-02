import type * as THREE from 'three';
import type { EffectComposer, Pass } from 'postprocessing';
import type { Quality } from './Settings';
import { mirrors } from '@/shaders/wet';
import { useScans } from '@/shaders/scans';

interface Level { name: string; maxRatio: number; shadow: number; /** Metres a surface is lifted before it is tested for shade: a texel or so. Less stripes curved ramps, more stripes the shadow of the board */ bias: number; /** What this level pays for besides: soft dark where things touch, reflections, fog that the sun shines through, lens streaks, and how much is loose in the air */ with: Extra[]; air: 0 | 1 | 2 }
export type Extra = 'contact' | 'reflections' | 'vapour' | 'lens' | 'blur' | 'penumbra' | 'finish';

const LEVELS: Level[] = [
  { name: 'high', maxRatio: 2, shadow: 4096, bias: 0.012, with: ['contact', 'reflections', 'vapour', 'lens', 'blur', 'penumbra', 'finish'], air: 2 },
  // Only auto stops here, on its way down: what is seen least and costs most goes first
  { name: 'less', maxRatio: 1.5, shadow: 4096, bias: 0.012, with: ['reflections', 'lens', 'blur', 'penumbra', 'finish'], air: 2 },
  { name: 'medium', maxRatio: 1, shadow: 2048, bias: 0.03, with: ['lens', 'blur', 'finish'], air: 1 },
  { name: 'low', maxRatio: 0.7, shadow: 0, bias: 0, with: [], air: 0 },
];

/** Auto steps down after this many slow seconds in a row, and never back up, so the picture does not flicker between two looks */
const SLOW_FRAME = 0.023;
const PATIENCE = 2.5;

/**
 * Phones start halfway, and remember how far down they had to go. Their pixels are tiny and their screens small, so each level is drawn sharper.
 * Many hold 30 frames a second to save the battery, which is not slow.
 */
const PHONE = { from: 2, sharper: 1.5, slowFrame: 0.038 };
const PHONE_KEY = 'anan_skate_phone_level';

/** Sharpness and shadows. Auto starts high and gives way only when frames run slow */
export class QualityControl {
  private level = 0;
  private auto = true;
  private slowFor = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly composer: EffectComposer, private readonly sun: THREE.DirectionalLight, private readonly passes: Partial<Record<Extra, Pass>>, private readonly phone = false) {}

  /** Where auto begins */
  private get first(): number {
    if (!this.phone) return 0;
    let kept = 0;
    try { kept = Number(localStorage.getItem(PHONE_KEY)) || 0; } catch { /* nothing kept */ }
    return Math.min(LEVELS.length - 1, Math.max(PHONE.from, kept));
  }

  get current(): string { return LEVELS[this.level].name; }

  has(extra: Extra): boolean { return LEVELS[this.level].with.includes(extra); }
  /** 0 nothing, 1 water and leaves, 2 dust in the light too */
  get air(): 0 | 1 | 2 { return LEVELS[this.level].air; }

  choose(q: Quality): void {
    if (q === 'auto' && this.auto && this.level > 0) return;
    this.auto = q === 'auto';
    this.slowFor = 0;
    this.apply(q === 'auto' ? this.first : LEVELS.findIndex((l) => l.name === q));
  }

  resize(): void { this.apply(this.level); }

  /** Real seconds since the last frame, while playing */
  frame(dt: number): void {
    if (!this.auto || this.level === LEVELS.length - 1 || dt > 0.25) return;
    // One good frame does not clear it; a good stretch does
    this.slowFor = Math.max(0, this.slowFor + (dt > (this.phone ? PHONE.slowFrame : SLOW_FRAME) ? dt : -dt * 2));
    if (this.slowFor < PATIENCE) return;
    this.slowFor = 0;
    this.apply(this.level + 1);
    if (this.phone) try { localStorage.setItem(PHONE_KEY, String(this.level)); } catch { /* found out again next time */ }
  }

  private apply(level: number): void {
    this.level = level;
    const l = LEVELS[level], sharper = this.phone && level >= PHONE.from ? PHONE.sharper : 1, ratio = window.devicePixelRatio * (l.maxRatio < 1 ? l.maxRatio : 1);
    // Auto holds dense screens to 1.5: the last bit of sharpness costs the most
    this.renderer.setPixelRatio(Math.min(ratio, sharper * (this.auto ? Math.min(1.5, l.maxRatio) : l.maxRatio)));
    this.composer.setSize(window.innerWidth, window.innerHeight);
    for (const [extra, pass] of Object.entries(this.passes)) pass.enabled = l.with.includes(extra as Extra);
    // Whatever is last of those left has to draw to the screen, or it stays black
    const on = (this.composer.passes ?? []).filter((p) => p.enabled);
    for (const p of this.composer.passes ?? []) p.renderToScreen = p === on[on.length - 1];
    useScans(l.name !== 'low');
    mirrors.value = this.has('reflections') ? 1 : 0;
    this.sun.shadow.radius = this.has('penumbra') ? 1 : 0;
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
