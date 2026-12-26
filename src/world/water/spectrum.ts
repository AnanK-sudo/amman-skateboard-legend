/** One wave of the sea: how many times it fits in the tile along x and z, how high it is, and how fast it turns */
export interface Wave { kx: number; kz: number; height: number; turn: number; phase: number }

const G = 9.81;

/** Energy at a frequency in a sea still being raised by the wind: JONSWAP, from the wind's speed and the open water it has blown over */
export function jonswap(w: number, wind: number, fetch: number): number {
  const peak = 22 * (G * G / (wind * fetch)) ** (1 / 3), alpha = 0.076 * (wind * wind / (fetch * G)) ** 0.22;
  const s = w <= peak ? 0.07 : 0.09, r = Math.exp(-((w - peak) ** 2) / (2 * s * s * peak * peak));
  return (alpha * G * G / w ** 5) * Math.exp(-1.25 * (peak / w) ** 4) * 3.3 ** r;
}

/** How fast a wave this long turns in water this deep */
export const turnOf = (k: number, deep: number): number => Math.sqrt(G * k * Math.tanh(k * deep));

/**
 * A handful of waves that stand for that sea: each takes an equal slice of the frequencies, spread to either side of the wind,
 * and is nudged until it fits a whole number of times in the tile, so the tile repeats without a seam
 */
export function sea({ count, tile, wind, fetch, deep, heading, seed = 7 }: { count: number; tile: number; wind: number; fetch: number; deep: number; heading: number; seed?: number }): Wave[] {
  let s = seed;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const base = (Math.PI * 2) / tile, low = Math.sqrt(G * base), high = Math.sqrt(G * base * 34), step = (high / low) ** (1 / count);
  return Array.from({ length: count }, (_, i) => {
    const w0 = low * step ** i, w1 = w0 * step, w = w0 + (w1 - w0) * rnd(), k = (w * w) / G;
    // Long waves run with the wind; short ones every which way
    const wide = 0.7 + 1.5 * (i / count), off = (rnd() + rnd() - 1) * wide * 1.6, a = heading + off;
    let kx = Math.round((Math.cos(a) * k) / base), kz = Math.round((Math.sin(a) * k) / base);
    if (!kx && !kz) kx = 1;
    const real = Math.hypot(kx, kz) * base;
    return { kx, kz, height: Math.sqrt(2 * jonswap(w, wind, fetch) * (w1 - w0)), turn: turnOf(real, deep), phase: rnd() * Math.PI * 2 };
  });
}
