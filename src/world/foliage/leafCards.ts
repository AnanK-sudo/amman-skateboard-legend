import * as THREE from 'three';

const SIZE = 256;

/** One leaf or needle on the card: where it starts, which way it points, how long and how wide */
interface Blade { x: number; y: number; angle: number; long: number; wide: number; tone: number }

/** Draws leaves into a picture by hand, pixel by pixel. Colour is kept behind the edges too, or the smaller versions of it turn dark */
function draw(blades: Blade[], stalk: number): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4), depth = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) data.set([150, 150, 150, 0], i * 4);
  const put = (i: number, tone: number, a: number) => { if (a * 255 > data[i * 4 + 3] || a > 0.6) { const v = Math.min(255, tone * 255); data.set([v, v, v, Math.max(data[i * 4 + 3], a * 255)], i * 4); } };
  if (stalk) for (let y = 0; y < SIZE * 0.92; y++) for (let x = -3; x <= 3; x++) put(y * SIZE + SIZE / 2 + x, 0.45, Math.abs(x) <= stalk * (1 - y / SIZE) ? 1 : 0);
  for (const b of blades) {
    const c = Math.cos(b.angle), s = Math.sin(b.angle), R = Math.ceil(b.long * SIZE) + 2, x0 = b.x * SIZE, y0 = b.y * SIZE;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = Math.round(x0 + dx), y = Math.round(y0 + dy);
      if (x < 1 || y < 1 || x >= SIZE - 1 || y >= SIZE - 1) continue;
      const u = (dx * c + dy * s) / (b.long * SIZE), v = (-dx * s + dy * c) / (b.wide * SIZE);
      if (u < 0 || u > 1) continue;
      const half = Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.06)) ** 0.8, a = THREE.MathUtils.clamp((half - Math.abs(v)) * b.wide * SIZE + 0.5, 0, 1);
      if (a <= 0) continue;
      // A rib down the middle, one half in its own shade
      put(y * SIZE + x, b.tone * (v > 0 ? 1.08 : 0.92) * (Math.abs(v) < 0.09 ? 1.16 : 1), a);
      depth[y * SIZE + x] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const random = (seed: number) => { let s = seed; return () => ((s = (s * 48271) % 2147483647) / 2147483647); };

/** A sprig: leaves either side of a stalk and some across it */
export function sprig(count: number, long: number, wide: number, seed = 5): THREE.DataTexture {
  const rnd = random(seed);
  return draw(Array.from({ length: count }, (_, i) => {
    const t = i / count, side = i % 2 ? 1 : -1;
    return { x: 0.5 + (rnd() - 0.5) * 0.34 * (1 - t * 0.4), y: 0.06 + t * 0.74, angle: Math.PI / 2 - side * (0.35 + rnd() * 1.05), long: long * (0.7 + rnd() * 0.5), wide: wide * (0.8 + rnd() * 0.4), tone: 0.5 + rnd() * 0.42 };
  }), 2);
}

/** Half of a palm frond: the rib is the left edge, the long leaflets run out and up from it */
export function frondHalf(): THREE.DataTexture {
  const rnd = random(11);
  return draw(Array.from({ length: 46 }, (_, i) => { const t = i / 46; return { x: 0.01, y: 0.05 + t * 0.86, angle: 0.5 + t * 0.5, long: (0.95 * Math.sin(Math.PI * (0.18 + t * 0.78)) ** 0.6) / 1.1, wide: 0.011, tone: 0.55 + rnd() * 0.4 }; }), 0);
}

/** Bark: long cracks for wood, rings for a palm */
export function bark(rings: boolean): THREE.DataTexture {
  const n = 128, data = new Uint8Array(n * n * 4), rnd = random(rings ? 3 : 9), row = Array.from({ length: n }, rnd);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const wave = Math.sin((x / n) * Math.PI * 2 * 3 + Math.sin((y / n) * Math.PI * 4) * 1.6) * 0.5 + Math.sin((x / n) * Math.PI * 2 * 9 + Math.sin((y / n) * Math.PI * 6) * 2.2) * 0.5;
    // Where each frond broke off: a collar round the trunk, a little askew and chipped, never two alike
    const high = (y / n) * 7 + Math.sin((x / n) * Math.PI * 2) * 0.16 + Math.sin((x / n) * Math.PI * 6 + Math.floor((y / n) * 7) * 2.4) * 0.09 + row[(x >> 3) % n] * 0.12, ring = Math.min(1, ((high % 1) + 1) % 1 * 5);
    const v = 255 * (rings ? 0.62 + 0.26 * ring + 0.06 * wave : 0.62 + 0.3 * wave) * (0.85 + 0.15 * row[(x * 7 + y * 13) % n]);
    data.set([v, v, v, 255], (y * n + x) * 4);
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
