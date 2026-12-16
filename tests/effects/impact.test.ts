import { describe, it, expect } from 'vitest';
import { TimeWarp } from '@/effects/TimeWarp';
import { landingLevel } from '@/effects/Impact';

const DT = 1 / 60;
const run = (w: TimeWarp, seconds: number) => { for (let t = 0; t < seconds - 1e-6; t += DT) w.update(DT); };

describe('TimeWarp', () => {
  it('runs at full speed until asked', () => {
    const w = new TimeWarp();
    run(w, 1);
    expect(w.timeScale).toBe(1);
  });

  it('freezes for 50 ms, without stopping time completely', () => {
    const w = new TimeWarp();
    w.freeze();
    expect(w.timeScale).toBeGreaterThan(0);
    expect(w.timeScale).toBeLessThan(0.05);
    w.update(0.06);
    expect(w.timeScale).toBe(1);
  });

  it('runs at half speed for 0.4 s and eases out', () => {
    const w = new TimeWarp();
    expect(w.slow()).toBe(true);
    expect(w.timeScale).toBe(0.5);
    run(w, 0.35);
    expect(w.timeScale).toBe(0.5);
    run(w, 0.12);
    expect(w.timeScale).toBeGreaterThan(0.5);
    run(w, 0.2);
    expect(w.timeScale).toBe(1);
  });

  it('slows at most once every 6 s', () => {
    const w = new TimeWarp();
    w.slow();
    run(w, 5);
    expect(w.slow()).toBe(false);
    expect(w.timeScale).toBe(1);
    run(w, 1.1);
    expect(w.slow()).toBe(true);
  });

  it('goes straight back to full speed on a bail', () => {
    const w = new TimeWarp();
    w.slow();
    w.freeze();
    w.cancel();
    expect(w.timeScale).toBe(1);
  });
});

describe('landingLevel', () => {
  const l = (airTricks: string[], halfTurns = 0, offPipe = false) => ({ airTricks, halfTurns, offPipe });

  it('keeps ollies, empty airs and single flips small', () => {
    expect(landingLevel(l([]), 9)).toBe('small');
    expect(landingLevel(l(['kickflip']), 1)).toBe('small');
    expect(landingLevel(l(['kickflip'], 2), 3)).toBe('small');
    expect(landingLevel(l([], 2, true), 1)).toBe('small');
  });

  it('makes a pipe grab, and any trick in a combo of 4, medium', () => {
    expect(landingLevel(l(['indy'], 0, true), 1)).toBe('medium');
    expect(landingLevel(l(['indy']), 1)).toBe('small');
    expect(landingLevel(l(['kickflip']), 4)).toBe('medium');
  });

  it('makes doubles and a body varial medium', () => {
    expect(landingLevel(l(['kickflip_2']), 1)).toBe('medium');
    expect(landingLevel(l(['body_varial']), 1)).toBe('medium');
  });

  it('makes a K move, or a 540 with a trick off a pipe, big', () => {
    expect(landingLevel(l(['backflip'], 0, true), 1)).toBe('big');
    expect(landingLevel(l(['qahwa_flip']), 1)).toBe('big');
    expect(landingLevel(l(['indy'], -3, true), 1)).toBe('big');
    expect(landingLevel(l(['indy'], 2, true), 1)).toBe('medium');
  });
});
