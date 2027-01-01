import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AudioManager } from '@/core/AudioManager';

/** Every sound source that was started, with when it starts and ends, and whether it reaches the speakers */
interface Started { from: number; to: number; heard: () => boolean }
let started: Started[];
let contexts: number;

const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });

class FakeNode {
  outs: FakeNode[] = [];
  gain = param(); frequency = param(); Q = param(); detune = param(); playbackRate = param(); delayTime = param(); pan = param(); curve: Float32Array | null = null;
  type = ''; loop = false; buffer: { duration: number } | null = null;
  private mine: Started | null = null;
  constructor(readonly speakers = false) {}
  connect(to: FakeNode): FakeNode { this.outs.push(to); return to; }
  disconnect(): void { this.outs = []; }
  reaches(): boolean { return this.speakers || this.outs.some((o) => o.reaches()); }
  start(at = 0): void {
    this.mine = { from: at, to: this.buffer && !this.loop ? at + this.buffer.duration : Infinity, heard: () => this.reaches() };
    started.push(this.mine);
  }
  stop(at = 0): void { if (this.mine) this.mine.to = Math.min(this.mine.to, at); }
}

class FakeContext {
  currentTime = 0; sampleRate = 48000; state = 'running';
  destination = new FakeNode(true);
  constructor() { contexts++; }
  resume(): void {}
  createGain() { return new FakeNode(); }
  createWaveShaper() { return new FakeNode(); }
  createOscillator() { return new FakeNode(); }
  createBiquadFilter() { return new FakeNode(); }
  createDelay() { return new FakeNode(); }
  createStereoPanner() { return new FakeNode(); }
  createBufferSource() { return new FakeNode(); }
  createBuffer(_channels: number, length: number, rate: number) {
    if (!Number.isInteger(length)) throw new Error(`buffer length ${length} is not a whole number`);
    const data = new Float32Array(length);
    return { duration: length / rate, getChannelData: () => data };
  }
}

beforeEach(() => { started = []; contexts = 0; vi.stubGlobal('AudioContext', FakeContext); });
afterEach(() => { vi.unstubAllGlobals(); });

const lasts = () => Math.max(...started.map((s) => s.to));

describe('AudioManager trick and crowd sounds', () => {
  const cases: [string, (a: AudioManager) => void, number, number][] = [
    ['playCatch', (a) => a.playCatch(), 0.03, 0.12],
    ['playCheer', (a) => a.playCheer(1), 1.2, 2],
    ['playOlliePop', (a) => a.playOlliePop(), 0.05, 0.2],
    ['playFlipSwoosh', (a) => a.playFlipSwoosh(), 0.2, 0.5],
    ['playLand', (a) => a.playLand(1.3), 0.15, 0.5],
    ['playBail', (a) => a.playBail(), 0.3, 0.7],
    ['playPush', (a) => a.playPush(), 0.1, 0.3],
    ['playMenu', (a) => a.playMenu(true), 0.03, 0.2],
    ['playGap', (a) => a.playGap(), 0.3, 0.8],
    ['playLandingQuality, perfect', (a) => a.playLandingQuality(true), 0.2, 0.5],
    ['playLandingQuality, sketchy', (a) => a.playLandingQuality(false), 0.1, 0.3],
    ['playScoreDing', (a) => a.playScoreDing(), 0.2, 0.6],
    ['playGrindLoop, stopped', (a) => a.playGrindLoop()?.stop(), 0.1, 0.3],
    ['playRollLoop, stopped', (a) => a.playRollLoop()?.stop(), 0.05, 0.3],
    ['playGasp', (a) => a.playGasp(), 0.3, 0.7],
  ];

  it.each(cases)('%s is heard and ends on its own in time', (_name, play, min, max) => {
    play(new AudioManager());
    expect(started.length).toBeGreaterThan(0);
    expect(started.every((s) => s.heard())).toBe(true);
    expect(lasts()).toBeGreaterThanOrEqual(min);
    expect(lasts()).toBeLessThanOrEqual(max);
  });

  it.each(cases)('%s makes nothing at all when muted', (_name, play) => {
    const a = new AudioManager();
    a.setVolume(0);
    play(a);
    expect(started).toEqual([]);
    expect(contexts).toBe(0);
  });

  it('a bigger cheer has more voices', () => {
    const voices = (size: number) => { started = []; new AudioManager().playCheer(size); return started.length; };
    expect(voices(1)).toBeGreaterThan(voices(0));
    expect(voices(0)).toBeGreaterThan(0);
    expect(voices(5)).toBe(voices(1));
  });
});

describe('the gas truck tune', () => {
  /** Runs it for that many seconds with the rider that far away */
  const listen = (seconds: number, distance: number) => {
    started = [];
    let now = 0;
    vi.stubGlobal('AudioContext', class extends FakeContext { constructor() { super(); Object.defineProperty(this, 'currentTime', { get: () => now }); } });
    const truck = new AudioManager().playGasTruck()!;
    for (; now < seconds; now += 1 / 60) truck.update(distance);
    return started.length;
  };

  it('plays its phrase near the truck, rests, then starts again', () => {
    const phrase = listen(9, 5);
    expect(phrase).toBeGreaterThan(25);
    expect(started.every((s) => s.heard() && s.to < Infinity)).toBe(true);
    expect(listen(16, 5)).toBe(phrase);
    expect(listen(27, 5)).toBe(phrase * 2);
  });

  it('is silent from across town', () => {
    expect(listen(20, 80)).toBe(0);
  });

  it('makes nothing at all when muted', () => {
    const a = new AudioManager();
    a.setVolume(0);
    expect(a.playGasTruck()).toBeNull();
    expect(contexts).toBe(0);
  });
});

describe('playEngine', () => {
  /** Every node made, so the pitch and the loudness can be read back */
  const engine = (pitch = 1) => {
    const made: FakeNode[] = [];
    const keep = (n: FakeNode) => { made.push(n); return n; };
    vi.stubGlobal('AudioContext', class extends FakeContext {
      override createOscillator() { return keep(new FakeNode()); }
      override createGain() { return keep(new FakeNode()); }
    });
    const sound = new AudioManager().playEngine(pitch)!;
    // The master volume comes first, then the strokes and the engine's own loudness
    const [, strokes, gain] = made;
    const settle = (distance: number, speed: number) => { for (let i = 0; i < 120; i++) sound.update(distance, speed, 1 / 60); return { pitch: strokes.frequency.value, level: gain.gain.value }; };
    return { sound, settle };
  };

  it('fades with distance and is gone across the plaza', () => {
    const { settle } = engine();
    expect(settle(2, 5).level).toBeGreaterThan(settle(12, 5).level * 2);
    expect(settle(60, 5).level).toBe(0);
  });

  it('revs up through a gear and drops back when it changes up', () => {
    const { settle } = engine(), at = (speed: number) => settle(2, speed).pitch;
    expect(at(2.3)).toBeGreaterThan(at(0) * 1.5);
    expect(at(2.5)).toBeLessThan(at(2.3));
    expect(at(4.5)).toBeGreaterThan(at(2.5));
  });

  it('is deeper in a bus than in a pickup', () => {
    expect(engine(0.7).settle(2, 0).pitch).toBeLessThan(engine(1).settle(2, 0).pitch);
  });

  it('is heard, and every part of it ends when stopped', () => {
    engine().sound.stop();
    expect(started).toHaveLength(2);
    expect(started.every((s) => s.heard() && s.to < 0.5)).toBe(true);
  });

  it('makes no sound while muted', () => {
    const a = new AudioManager();
    a.setVolume(0);
    expect(a.playEngine()).toBeNull();
  });
});
