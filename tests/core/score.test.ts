import { describe, it, expect } from 'vitest';
import { bar, inHijaz, STEPS } from '@/core/score';

const song = Array.from({ length: 64 }, (_, n) => bar(n));

describe('the tune', () => {
  it('stays in the scale and inside the bar', () => {
    for (const n of song.flat()) {
      expect(n.step).toBeGreaterThanOrEqual(0);
      expect(n.step).toBeLessThan(STEPS);
      expect(n.level).toBeGreaterThan(0);
      if (n.pitch !== undefined) expect(inHijaz(n.pitch), `pitch ${n.pitch}`).toBe(true);
    }
  });

  it('keeps every voice in its own range', () => {
    const range = (v: string) => { const p = song.flat().filter((n) => n.voice === v).map((n) => n.pitch!); return [Math.min(...p), Math.max(...p)]; };
    expect(range('bass')[0]).toBeGreaterThanOrEqual(36);
    expect(range('bass')[1]).toBeLessThanOrEqual(62);
    expect(range('oud')[0]).toBeGreaterThanOrEqual(50);
    expect(range('oud')[1]).toBeLessThanOrEqual(88);
  });

  it('opens without the oud, then brings it in, and is the same every time', () => {
    expect(song.slice(0, 8).flat().some((n) => n.voice === 'oud')).toBe(false);
    expect(song.slice(8, 16).every((b) => b.some((n) => n.voice === 'oud'))).toBe(true);
    expect(bar(13)).toEqual(bar(13));
    expect(bar(13)).not.toEqual(bar(45));
  });
});
