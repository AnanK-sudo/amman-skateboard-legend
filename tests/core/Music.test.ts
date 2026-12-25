import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Music } from '@/core/Music';

let gains: { gain: { value: number } }[];
const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
class FakeContext {
  currentTime = 0; sampleRate = 100; destination = {}; state = 'suspended';
  resume(): void {}
  suspend(): void {}
  createGain() { const g = { gain: param(), connect: vi.fn() }; gains.push(g); return g; }
  createBiquadFilter() { return { type: '', frequency: param(), Q: param(), connect: vi.fn() }; }
  createDynamicsCompressor() { return { threshold: param(), ratio: param(), connect: vi.fn() }; }
  createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
}

beforeEach(() => { gains = []; vi.useFakeTimers(); vi.stubGlobal('AudioContext', FakeContext); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Music making room', () => {
  const playing = () => { const m = new Music(); m.setVolume(0.5); m.unlock(); return m; };
  const loud = () => gains[0].gain.value;

  it('drops to a murmur beside another tune and comes back after it', () => {
    const m = playing(), full = loud();
    expect(full).toBeGreaterThan(0);
    m.setAside(1);
    expect(loud()).toBeGreaterThan(0);
    expect(loud()).toBeLessThan(full * 0.2);
    m.setAside(0);
    expect(loud()).toBeCloseTo(full);
  });

  it('stays low when the volume is changed meanwhile, and silent when it is off', () => {
    const m = playing(), full = loud();
    m.setAside(1);
    m.setVolume(1);
    expect(loud()).toBeLessThan(full);
    m.setVolume(0);
    expect(loud()).toBe(0);
  });
});
