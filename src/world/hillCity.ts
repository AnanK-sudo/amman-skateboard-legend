import { INNER, OUTER, gradientNoise, groundAt } from './terrain';

export interface Lot { x: number; z: number; /** Foot of the house */ y: number; turn: number; w: number; h: number; d: number; tint: number; /** Which part of the city it is in */ kind: 'old' | 'flats' | 'towers' }
export interface Tree { x: number; z: number; y: number; r: number; slim: boolean }

/** Kept free round the landmarks: x, z, radius */
const CLEAR = [[70, -345, 14], [-118, -296, 46], [-104, -262, 34], [-252, -270, 34], [205, -300, 28], [180, -266, 20], [-385, 40, 16], [-392, 72, 16], [-60, 300, 16]];

/**
 * A city laid out by rule on the hills: streets run along the slope, one above the other, lots line them,
 * stairs cut through every few houses, and what is built depends on the district. Small old houses pack the lower slopes,
 * blocks of flats stand above, a few districts have towers, and what is too steep or left over is trees
 */
export function layOutCity(rnd: () => number): { lots: Lot[]; trees: Tree[] } {
  const lots: Lot[] = [], trees: Tree[] = [];
  for (let out = 1.03; out < OUTER - 0.36;) {
    const far = out - 1, big = 1 + far * 1.15;
    let a = rnd() * 0.05, row = 0;
    const end = Math.PI * 2 + a, untilStairs = () => 5 + Math.floor(rnd() * 6);
    let left = untilStairs();
    while (a < end) {
      // Streets waver with the slope
      const k = out + gradientNoise(Math.cos(a) * 3 + 8, Math.sin(a) * 3) * 0.035, x = Math.cos(a) * INNER.x * k, z = Math.sin(a) * INNER.z * k;
      const reach = Math.hypot(Math.sin(a) * INNER.x * k, Math.cos(a) * INNER.z * k);
      const district = gradientNoise(x / 150 + 31, z / 150 + 7), built = gradientNoise(x / 95 - 12, z / 95 + 40);
      const kind: Lot['kind'] = district > 0.5 && far > 0.45 ? 'towers' : district > -0.12 + far * -0.25 ? 'flats' : 'old';
      const w = (kind === 'old' ? 6 + rnd() * 4 : kind === 'flats' ? 11 + rnd() * 7 : 10 + rnd() * 4) * big;
      a += (w + (kind === 'old' ? 0.6 : 2 + rnd() * 3) * big) / reach;
      if (--left <= 0) { a += (5 * big) / reach; left = untilStairs(); row++; continue; }
      const y = groundAt(x, z), steep = Math.abs(groundAt(x * 1.02, z * 1.02) - y) / (Math.hypot(x, z) * 0.02);
      if (CLEAR.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + w / 2)) continue;
      if (built < -0.34 || steep > 1.15 || rnd() < 0.05) {
        const r = (1.5 + rnd() * 1.6) * (1 + far * 0.8);
        trees.push({ x, z, y, r, slim: rnd() < 0.4 });
        if (built < -0.34) trees.push({ x: x * (1.01 + rnd() * 0.02), z: z * (1.01 + rnd() * 0.02), y: groundAt(x * 1.02, z * 1.02), r: r * (0.7 + rnd() * 0.5), slim: rnd() < 0.25 });
        continue;
      }
      const floors = kind === 'old' ? 1 + Math.floor(rnd() * 2.6) : kind === 'flats' ? 3 + Math.floor(rnd() * 2.7) : 7 + Math.floor(rnd() * rnd() * 11);
      // Facing down the slope, over the roofs of the street below
      const turn = Math.atan2(x / INNER.x ** 2, z / INNER.z ** 2) + (kind === 'old' ? (rnd() - 0.5) * 0.35 : (rnd() - 0.5) * 0.08);
      lots.push({ x, z, y, turn, w, h: floors * 3.4 * (1 + far * 0.35), d: (kind === 'old' ? 6 + rnd() * 3 : 9 + rnd() * 4) * big, tint: rnd(), kind });
    }
    out += 0.031 * big + (row % 3 === 0 ? 0.006 : 0);
  }
  return { lots, trees };
}

