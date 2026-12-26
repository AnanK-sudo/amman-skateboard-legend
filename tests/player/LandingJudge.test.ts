import { describe, it, expect } from 'vitest';
import { judgeLanding, judgeWallHit, landingQuality, type LandingSnapshot } from '@/player/LandingJudge';

const clean: LandingSnapshot = { flipProgress: null, grabHeld: false, spinResidualDeg: 0, dropHeight: 0.5, crouched: false };

describe('judgeLanding', () => {
  it('accepts a plain landing', () => expect(judgeLanding(clean)).toEqual({ clean: true }));

  it('bails on a flip landed before 85 percent', () => {
    expect(judgeLanding({ ...clean, flipProgress: 0.85 })).toEqual({ clean: true });
    expect(judgeLanding({ ...clean, flipProgress: 0.84 })).toEqual({ clean: false, reason: 'unfinished' });
  });

  it('bails when still holding a grab', () => {
    expect(judgeLanding({ ...clean, grabHeld: true })).toEqual({ clean: false, reason: 'grab' });
  });

  it('bails when more than 30 degrees off a half turn', () => {
    expect(judgeLanding({ ...clean, spinResidualDeg: 30 })).toEqual({ clean: true });
    expect(judgeLanding({ ...clean, spinResidualDeg: -31 })).toEqual({ clean: false, reason: 'crooked' });
  });

  it('bails on big drops unless crouched, and always above 8 m', () => {
    expect(judgeLanding({ ...clean, dropHeight: 4 })).toEqual({ clean: true });
    expect(judgeLanding({ ...clean, dropHeight: 4.1 })).toEqual({ clean: false, reason: 'drop' });
    expect(judgeLanding({ ...clean, dropHeight: 7.9, crouched: true })).toEqual({ clean: true });
    expect(judgeLanding({ ...clean, dropHeight: 8.1, crouched: true })).toEqual({ clean: false, reason: 'drop' });
  });
});

describe('landingQuality', () => {
  const nothing = { tricks: 0, halfTurns: 0, settled: 1 }, flip = { ...nothing, tricks: 1 };

  it('never calls a plain ollie on the flat perfect, however square', () => {
    expect(landingQuality(clean, nothing)).toBe('clean');
    expect(landingQuality({ ...clean, dropHeight: 1.45, crouched: true }, nothing)).toBe('clean');
  });

  it('is perfect for a trick caught early, a spin set down square, or a real drop soaked up', () => {
    expect(landingQuality(clean, flip)).toBe('perfect');
    expect(landingQuality(clean, { ...nothing, halfTurns: -1 })).toBe('perfect');
    expect(landingQuality({ ...clean, dropHeight: 3, crouched: true }, nothing)).toBe('perfect');
    expect(landingQuality({ ...clean, dropHeight: 3 }, flip)).toBe('clean');
  });

  it('is only clean when the trick ended just before the wheels touched, or a little crooked', () => {
    expect(landingQuality(clean, { ...flip, settled: 0.05 })).toBe('clean');
    expect(landingQuality({ ...clean, flipProgress: 0.98 }, { ...flip, settled: 0 })).toBe('clean');
    expect(landingQuality({ ...clean, spinResidualDeg: -14 }, { ...nothing, halfTurns: 2 })).toBe('clean');
  });

  it('is sketchy for whatever was nearly a bail', () => {
    for (const s of [{ flipProgress: 0.86 }, { spinResidualDeg: -27 }, { dropHeight: 3.9 }, { dropHeight: 7.8, crouched: true }]) {
      expect(judgeLanding({ ...clean, ...s }).clean).toBe(true);
      expect(landingQuality({ ...clean, ...s }, flip)).toBe('sketchy');
    }
  });
});

describe('judgeWallHit', () => {
  it('bails only on fast hits that kill most of the speed', () => {
    expect(judgeWallHit(9.5, 2)).toBe('wall');
    expect(judgeWallHit(8.9, 0)).toBeNull();
    expect(judgeWallHit(6.8, 0, undefined, true)).toBe('wall');
    expect(judgeWallHit(12, 4)).toBeNull(); // glancing: kept a third
  });
});
