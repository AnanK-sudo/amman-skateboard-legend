import { describe, it, expect } from 'vitest';
import { bar, inHijaz, STEPS } from '@/core/score';

const song = Array.from({ length: 64 }, (_, n) => bar(n));

const LEVELS = [0, 0.2, 0.4, 0.6, 0.8, 1];
const at = (level: number) => Array.from({ length: 32 }, (_, n) => bar(n, level));
const count = (bars: ReturnType<typeof at>, voice?: string) => bars.flat().filter((n) => !voice || n.voice === voice).length;

describe('the tune building with the skating', () => {
  it('starts with drums and bass, then the oud, then more of it, then busier drums', () => {
    expect(count(at(0), 'oud')).toBe(0);
    expect(count(at(0), 'bass')).toBeGreaterThan(0);
    expect(count(at(0), 'kick')).toBeGreaterThan(0);
    expect(count(at(0.2), 'oud')).toBeGreaterThan(0);
    expect(count(at(0.4), 'oud')).toBeGreaterThan(count(at(0.2), 'oud'));
    expect(count(at(0.4), 'hat')).toBe(count(at(0), 'hat'));
    expect(count(at(0.6), 'hat')).toBeGreaterThan(count(at(0.4), 'hat'));
    expect(count(at(0.6), 'ka')).toBeGreaterThan(count(at(0.4), 'ka'));
    const height = (level: number) => at(level).flat().filter((n) => n.voice === 'oud').reduce((sum, n) => sum + n.pitch!, 0) / count(at(level), 'oud');
    expect(height(0.8)).toBeGreaterThan(height(0.6) + 1);
  });

  it('is one song: bass and chords do not change with the level', () => {
    const under = (level: number) => at(level).flat().filter((n) => n.voice === 'bass' || n.voice === 'pad');
    for (const level of LEVELS) expect(under(level)).toEqual(under(0));
  });

  it('keeps to the scale, the bar and the reach of an oud at every level', () => {
    for (const n of LEVELS.flatMap((l) => at(l)).flat()) {
      expect(n.step).toBeGreaterThanOrEqual(0);
      expect(n.step).toBeLessThan(STEPS);
      if (n.pitch !== undefined) expect(inHijaz(n.pitch)).toBe(true);
      if (n.voice === 'oud') { expect(n.pitch).toBeGreaterThanOrEqual(50); expect(n.pitch).toBeLessThanOrEqual(88); }
    }
  });
});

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
