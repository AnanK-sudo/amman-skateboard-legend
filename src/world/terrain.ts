/** Centre of the playable city, and how far from it the hills start */
export const CENTRE = { x: -5, z: -10 };
export const INNER = { x: 350, z: 250 };
/** The hills end this many times as far out as they start */
export const OUTER = 2.45;

const hash = (x: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Slopes at the corners of a grid, blended between them: -1 to 1, 0 on the corners */
export function gradientNoise(x: number, z: number): number {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
  const at = (i: number, j: number) => { const a = hash(x0 + i, z0 + j) * Math.PI * 2; return Math.cos(a) * (fx - i) + Math.sin(a) * (fz - j); };
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  return ((at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v) * 1.5;
}

/** Ridged fractal: sharp crests where the noise crosses zero, and detail only on what is high already, so valleys stay smooth. 0 to 1 */
export function ridged(x: number, z: number, octaves = 5): number {
  let sum = 0, size = 0.5, scale = 1, weight = 1;
  for (let i = 0; i < octaves; i++) {
    const n = (1 - Math.abs(gradientNoise(x * scale + i * 17.3, z * scale - i * 9.1))) ** 2 * weight;
    weight = Math.min(1, Math.max(0, n * 1.8));
    sum += n * size;
    size *= 0.5;
    scale *= 2.07;
  }
  return Math.min(1, sum * 1.1);
}

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How far out a place is: 1 at the foot of the hills */
export const outAt = (x: number, z: number): number => Math.hypot(x / INNER.x, z / INNER.z);

/** Ground at a place on the hills, from CENTRE. Town is flat; past it the land climbs in jebels, with wadis between them */
export function groundAt(x: number, z: number): number {
  const k = outAt(x, z);
  if (k < 1) return -2;
  const crest = ridged(x / 330 + 4.2, z / 330 - 1.7);
  const rise = 19 * smooth(1, 1.25, k) + 24 * smooth(1.2, 1.7, k) + 92 * smooth(1.65, 2.35, k);
  return rise * (0.3 + 1.05 * crest) - 2;
}
