import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AudioManager } from '@/core/AudioManager';

/** Every sound source that was started, with when it starts and ends, and whether it reaches the speakers */
interface Started { from: number; to: number; heard: () => boolean }
let started: Started[];
let contexts: number;

const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });

class FakeNode {
  outs: FakeNode[] = [];
  gain = param(); frequency = param(); Q = param(); detune = param(); playbackRate = param();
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
  createOscillator() { return new FakeNode(); }
  createBiquadFilter() { return new FakeNode(); }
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
    a.setMuted(true);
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
