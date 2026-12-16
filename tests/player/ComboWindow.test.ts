import { describe, it, expect } from 'vitest';
import { ComboWindow } from '@/player/ComboWindow';

const DT = 1 / 60;

describe('ComboWindow', () => {
  it('banks once after 0.8 s of plain riding', () => {
    const w = new ComboWindow();
    let t = 0;
    while (!w.update(DT, true, false)) t += DT;
    expect(t).toBeGreaterThan(0.77);
    expect(t).toBeLessThan(0.83);
    expect(w.update(DT, true, false)).toBe(false);
  });

  it('does not run down in the air, on a rail, in a manual or on a ramp, and starts full again after', () => {
    const w = new ComboWindow();
    for (let i = 0; i < 40; i++) expect(w.update(DT, true, false)).toBe(false);
    for (let i = 0; i < 600; i++) expect(w.update(DT, true, true)).toBe(false);
    expect(w.ratio).toBe(1);
    for (let i = 0; i < 40; i++) expect(w.update(DT, true, false)).toBe(false);
  });

  it('does nothing without a combo', () => {
    const w = new ComboWindow();
    for (let i = 0; i < 600; i++) expect(w.update(DT, false, false)).toBe(false);
  });
});
