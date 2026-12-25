import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as THREE from 'three';
import { GhostRecorder } from '@/player/ghost/GhostRecorder';
import { GhostStore } from '@/player/ghost/GhostStore';
import { MAX_SAMPLES, decode, encode, fromBase64, seconds, toBase64, type Recording } from '@/player/ghost/ghostFormat';
import { C, HZ, WIDTH, fallIn, readRow } from '@/player/ghost/channels';
import { ORIGIN, busyRun, look, noise } from './look';

function ride(length: number, fps = 60, score = 1000): Recording {
  const rec = new GhostRecorder(), at = busyRun(), r = noise(3);
  rec.start(ORIGIN, 'teta', 'goofy');
  let points = 0;
  for (let t = 0; t < length;) {
    const dt = (0.8 + r() * 0.4) / fps;
    t += dt;
    if (Math.floor(t) > Math.floor(t - dt)) points += Math.round(r() * 900);
    rec.record(t, at(t, dt), points);
  }
  return rec.finish(score)!;
}
const row = (r: Recording, i: number) => r.rows.subarray(i * WIDTH, (i + 1) * WIDTH);

describe('a ghost file', () => {
  it('comes back exactly as it was written', () => {
    const run = ride(25);
    const back = decode(encode(run));
    expect(back).toEqual(run);
    expect(back!.stance).toBe('goofy');
    expect(seconds(run)).toBeGreaterThan(24.8);
  });

  it('keeps the whole pose within the rounding', () => {
    const rec = new GhostRecorder();
    rec.start(ORIGIN, 'teta', 'regular');
    const s = look({ feet: new THREE.Vector3(-201.237, 3.456, 88.1), yaw: -2.5, slopePitch: -0.4, slopeRoll: 0.3, spinAngle: 1.2, isGrounded: false, trick: 'kickflip', trickProgress: 0.62, manualBalance: -0.31, grindBalance: -1, crouch: 0.5, fakie: true });
    for (const t of [0, 0.1, 0.2]) rec.record(t, s, 40);
    const back = decode(encode(rec.finish(40)!))!;
    const out = look();
    readRow(row(back, 1), back.words, ORIGIN, out);
    expect(out.feet.distanceTo(s.feet)).toBeLessThan(0.01);
    expect(Math.cos(out.yaw - s.yaw)).toBeGreaterThan(0.9999);
    expect(out.slopePitch).toBeCloseTo(-0.4, 1);
    expect(out.slopeRoll).toBeCloseTo(0.3, 1);
    expect(out.spinAngle).toBeCloseTo(1.2, 1);
    expect(out).toMatchObject({ trick: 'kickflip', isGrounded: false, fakie: true, grindType: null, mode: 'riding' });
    expect(out.trickProgress).toBeCloseTo(0.62, 2);
    expect(out.manualBalance).toBeCloseTo(-0.31);
    expect(out.grindBalance).toBeCloseTo(-1);
  });

  it('keeps falls, with the side and the get-up', () => {
    const rec = new GhostRecorder();
    rec.start(ORIGIN, 'teta', 'regular');
    for (const t of [0, 0.1, 0.2]) rec.record(t, look({ mode: 'bailing', bail: { fall: 'backSlide', side: -1, fallT: 1, getupT: 0 } }), 0);
    const run = rec.finish(1)!;
    expect(fallIn(row(run, 1), run.words)).toEqual({ fall: 'backSlide', side: -1, fallT: 1, getupT: 0 });
  });

  it('holds a full two minutes in under 40 KB', () => {
    const text = toBase64(encode(ride(120)));
    console.info(`ghost of 120 s: ${(text.length / 1024).toFixed(1)} KB in storage`);
    expect(text.length).toBeLessThan(40 * 1024);
  });

  it('stops growing when a combo never ends, and still counts its points', () => {
    const rec = new GhostRecorder();
    rec.start(ORIGIN, 'teta', 'regular');
    for (let t = 0; t < 400; t += 0.1) rec.record(t, look(), 5);
    const run = rec.finish(9000)!;
    expect(run.samples).toBe(MAX_SAMPLES);
    expect(decode(encode(run))!.score).toBe(9000);
  });

  it('refuses damage of any kind without throwing', () => {
    const good = encode(ride(5)), r = noise(11);
    for (const cut of [0, 1, 6, 7, 8, 20, good.length - 1]) expect(decode(good.slice(0, cut))).toBeNull();
    for (let i = 0; i < 300; i++) {
      const bad = good.slice();
      bad[Math.floor(r() * bad.length)] ^= 1 + Math.floor(r() * 254);
      expect(decode(bad)).toBeNull();
    }
    for (let i = 0; i < 300; i++) expect(decode(Uint8Array.from({ length: 200 }, () => r() * 256))).toBeNull();
    const newer = good.slice();
    newer[2]++;
    expect(decode(newer)).toBeNull();
    expect(fromBase64('not base64 %%')).toBeNull();
  });

  it('writes the same run down whatever the frame rate', () => {
    const at = (fps: number) => {
      const rec = new GhostRecorder();
      rec.start(ORIGIN, 'teta', 'regular');
      for (let i = 0; i <= 2 * fps; i++) rec.record(i / fps, look({ feet: new THREE.Vector3(ORIGIN.x + (i / fps) * 9, 0, ORIGIN.z) }), 0);
      return rec.finish(1)!;
    };
    const a = at(144), b = at(24);
    expect(a.samples).toBe(b.samples);
    for (let i = 0; i < a.samples; i++) {
      expect(row(a, i)[C.x]).toBeCloseTo((i / HZ) * 900, -0.5);
      expect(Math.abs(row(a, i)[C.x] - row(b, i)[C.x])).toBeLessThanOrEqual(1);
    }
  });

  it('starts clean when the run is started again', () => {
    const rec = new GhostRecorder();
    rec.start(ORIGIN, 'teta', 'regular');
    for (let t = 0; t < 5; t += 0.05) rec.record(t, look({ trick: 'kickflip' }), 900);
    rec.cut();
    rec.start(ORIGIN, 'punk', 'regular');
    for (let t = 0; t < 1; t += 0.05) rec.record(t, look(), 0);
    const run = rec.finish(10)!;
    expect(seconds(run)).toBeLessThan(1);
    expect(run).toMatchObject({ skin: 'punk', words: ['', 'none'] });
    expect(new Set(run.rows.filter((_, i) => i % WIDTH === C.flags))).toEqual(new Set([1]));
  });
});

describe('GhostStore', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('keeps the better run of each zone', () => {
    const store = new GhostStore();
    expect(store.load('street')).toBeNull();
    expect(store.offer('street', ride(3, 60, 500))).toBe(true);
    expect(store.offer('street', ride(3, 60, 500))).toBe(false);
    expect(store.offer('street', ride(3, 60, 400))).toBe(false);
    expect(store.offer('old_amman', ride(3, 60, 100))).toBe(true);
    expect(new GhostStore().load('street')!.score).toBe(500);
    expect(new GhostStore().load('old_amman')!.score).toBe(100);
  });

  it('does not keep a run without a point', () => {
    expect(new GhostStore().offer('street', ride(3, 60, 0))).toBe(false);
  });

  it('starts over from rubbish', () => {
    const key = () => Object.keys(localStorage)[0];
    new GhostStore().offer('street', ride(3, 60, 500));
    for (const junk of ['', 'null', '{"a":1}', 'x'.repeat(500_000), localStorage.getItem(key())!.slice(0, -40)]) {
      localStorage.setItem(key(), junk);
      expect(new GhostStore().load('street')).toBeNull();
    }
    expect(new GhostStore().offer('street', ride(3, 60, 1))).toBe(true);
    expect(new GhostStore().load('street')!.score).toBe(1);
  });

  it('rides on until the page closes when nothing can be saved', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('refused'); });
    const store = new GhostStore();
    expect(store.load('street')).toBeNull();
    expect(store.offer('street', ride(3, 60, 500))).toBe(true);
    expect(store.load('street')!.score).toBe(500);
  });
});
