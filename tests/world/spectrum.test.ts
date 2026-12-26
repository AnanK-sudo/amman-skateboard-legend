import { describe, it, expect } from 'vitest';
import { jonswap, sea, turnOf } from '@/world/water/spectrum';

const G = 9.81;

describe('jonswap', () => {
  it('peaks where the wind and the open water say, and dies away on both sides', () => {
    const wind = 6, fetch = 800, peak = 22 * (G * G / (wind * fetch)) ** (1 / 3), top = jonswap(peak, wind, fetch);
    expect(jonswap(peak * 0.7, wind, fetch)).toBeLessThan(top / 10);
    expect(jonswap(peak * 1.5, wind, fetch)).toBeLessThan(top / 2);
  });

  it('has more in it when the wind is stronger', () => {
    const total = (wind: number) => Array.from({ length: 400 }, (_, i) => jonswap(0.2 + i * 0.05, wind, 800)).reduce((a, b) => a + b);
    expect(total(9)).toBeGreaterThan(total(5));
  });
});

describe('sea', () => {
  const waves = sea({ count: 56, tile: 9, wind: 3, fetch: 40, deep: 0.3, heading: 0.6 });

  it('only has waves that fit the tile a whole number of times, so it repeats without a seam', () => {
    for (const w of waves) {
      expect(Number.isInteger(w.kx) && Number.isInteger(w.kz)).toBe(true);
      expect(w.kx || w.kz).toBeTruthy();
      expect(Number.isFinite(w.height) && w.height >= 0).toBe(true);
    }
  });

  it('is the same sea every time', () => expect(sea({ count: 56, tile: 9, wind: 3, fetch: 40, deep: 0.3, heading: 0.6 })).toEqual(waves));

  it('slows waves down in shallow water', () => expect(turnOf(1, 0.1)).toBeLessThan(turnOf(1, 50) / 2));
});
