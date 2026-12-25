import { CHANNELS, HZ, WIDTH, shortWay, wrap } from './channels';

/** Longest run kept, seconds: two minutes, and a minute of one last combo */
export const MAX_SECONDS = 180;
export const MAX_SAMPLES = MAX_SECONDS * HZ + 1;

/** One run, sampled HZ times a second */
export interface Recording {
  score: number;
  /** Who rode it, and which foot in front */
  skin: string;
  stance: string;
  /** Tricks, grinds and falls by number. Names and not a fixed list, so new tricks never change what an old file means */
  words: string[];
  samples: number;
  /** WIDTH numbers a sample */
  rows: Int32Array;
}

const MAGIC = [0x41, 0x47];
const VERSION = 1;
const HEAD = 7;
const MAX_WORDS = 400;
const MAX_WORD = 48;

export const seconds = (r: Recording): number => (r.samples - 1) / HZ;

/** Whole numbers of any size, small ones in one byte */
class Writer {
  readonly bytes: number[] = [];
  uint(v: number): void {
    let n = v >>> 0;
    while (n > 127) { this.bytes.push((n & 127) | 128); n >>>= 7; }
    this.bytes.push(n);
  }
  int(v: number): void { this.uint((v << 1) ^ (v >> 31)); }
  text(s: string): void {
    const b = new TextEncoder().encode(s);
    this.uint(b.length);
    for (const x of b) this.bytes.push(x);
  }
}

class Reader {
  constructor(private readonly b: Uint8Array, private at: number) {}
  get left(): number { return this.b.length - this.at; }
  byte(): number {
    if (this.at >= this.b.length) throw new Error('ghost file is cut short');
    return this.b[this.at++];
  }
  uint(max = 0xffffffff): number {
    let n = 0;
    for (let shift = 0; shift < 35; shift += 7) {
      const x = this.byte();
      n += (x & 127) * 2 ** shift;
      if (x < 128) { if (n > max) break; return n; }
    }
    throw new Error('ghost file has a number out of range');
  }
  int(): number { const n = this.uint(); return (n >>> 1) ^ -(n & 1); }
  text(): string {
    const b = new Uint8Array(this.uint(MAX_WORD * 4));
    for (let i = 0; i < b.length; i++) b[i] = this.byte();
    return new TextDecoder().decode(b);
  }
}

/** FNV-1a: one flipped bit and the file is refused */
function checksum(b: ArrayLike<number>, from: number): number {
  let h = 0x811c9dc5;
  for (let i = from; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
  return h >>> 0;
}

/** What a number is expected to be from the two samples before it: a rider mostly keeps moving the way they were */
function expected(rows: Int32Array, i: number, c: number): number {
  if (i === 0) return 0;
  const last = rows[(i - 1) * WIDTH + c];
  return CHANNELS[c].kind === 'place' && i > 1 ? 2 * last - rows[(i - 2) * WIDTH + c] : last;
}

/** Each sample is a mask of the numbers that were not as expected, 7 to a byte, then by how much */
export function encode(r: Recording): Uint8Array {
  const w = new Writer();
  w.uint(HZ);
  w.uint(WIDTH);
  w.uint(r.samples);
  w.uint(r.score);
  w.text(r.skin);
  w.text(r.stance);
  w.uint(r.words.length);
  for (const t of r.words) w.text(t);
  const off = new Int32Array(WIDTH);
  const groups = Math.ceil(WIDTH / 7);
  for (let i = 0; i < r.samples; i++) {
    let last = 0;
    for (let c = 0; c < WIDTH; c++) {
      const d = r.rows[i * WIDTH + c] - expected(r.rows, i, c);
      off[c] = CHANNELS[c].kind === 'angle' ? shortWay(d) : d;
      if (off[c]) last = Math.floor(c / 7);
    }
    for (let g = 0; g <= last && g < groups; g++) {
      let mask = g < last ? 128 : 0;
      for (let k = 0; k < 7 && g * 7 + k < WIDTH; k++) if (off[g * 7 + k]) mask |= 1 << k;
      w.bytes.push(mask);
    }
    for (let c = 0; c < WIDTH; c++) if (off[c]) w.int(off[c]);
  }
  const sum = checksum(w.bytes, 0);
  return Uint8Array.from([...MAGIC, VERSION, sum & 255, (sum >>> 8) & 255, (sum >>> 16) & 255, sum >>> 24, ...w.bytes]);
}

/** Null for anything that is not a whole, undamaged recording this version can play */
export function decode(b: Uint8Array): Recording | null {
  if (b.length <= HEAD || b[0] !== MAGIC[0] || b[1] !== MAGIC[1] || b[2] !== VERSION) return null;
  if (checksum(b, HEAD) !== ((b[3] | (b[4] << 8) | (b[5] << 16) | (b[6] << 24)) >>> 0)) return null;
  try {
    const r = new Reader(b, HEAD);
    if (r.uint() !== HZ) return null;
    const width = r.uint(WIDTH), samples = r.uint(MAX_SAMPLES), score = r.uint();
    const skin = r.text(), stance = r.text();
    const words = Array.from({ length: r.uint(MAX_WORDS) }, () => r.text());
    if (samples < 2 || width < 1) return null;
    const rows = new Int32Array(samples * WIDTH);
    const groups = Math.ceil(width / 7), masks = new Uint8Array(groups);
    for (let i = 0; i < samples; i++) {
      masks.fill(0);
      for (let g = 0, more = true; more; g++) {
        if (g >= groups) return null;
        const m = r.byte();
        masks[g] = m & 127;
        more = m > 127;
      }
      for (let c = 0; c < width; c++) {
        const v = expected(rows, i, c) + (masks[Math.floor(c / 7)] & (1 << (c % 7)) ? r.int() : 0);
        rows[i * WIDTH + c] = CHANNELS[c].kind === 'angle' ? wrap(v) : v;
      }
    }
    return r.left === 0 ? { score, skin, stance, words, samples, rows } : null;
  } catch { return null; }
}

export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096));
  return btoa(s);
}

export function fromBase64(s: string): Uint8Array | null {
  try { return Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0)); } catch { return null; }
}
