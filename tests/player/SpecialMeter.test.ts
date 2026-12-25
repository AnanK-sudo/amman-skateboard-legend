import { describe, it, expect } from 'vitest';
import { SpecialMeter } from '@/player/SpecialMeter';

const GOOD = ['kickflip', 'fifty_fifty', 'manual', 'tre_flip'];

describe('SpecialMeter', () => {
  it('fills in about three good combos, never in one', () => {
    const m = new SpecialMeter();
    m.bank(GOOD);
    expect(m.ready).toBe(false);
    m.bank(GOOD);
    expect(m.ready).toBe(false);
    m.bank(GOOD);
    expect(m.ready).toBe(true);
    const greedy = new SpecialMeter();
    greedy.bank([...GOOD, 'mctwist', 'darkslide', 'spin_900']);
    expect(greedy.value).toBe(0.5);
  });

  it('counts a repeated trick once', () => {
    const a = new SpecialMeter(), b = new SpecialMeter();
    a.bank(['kickflip']);
    b.bank(['kickflip', 'kickflip', 'kickflip']);
    expect(b.value).toBe(a.value);
  });

  it('costs half, and has to be full again for the next one', () => {
    const m = new SpecialMeter();
    for (let i = 0; i < 4; i++) m.bank(GOOD);
    m.spend();
    expect(m.value).toBe(0.5);
    expect(m.ready).toBe(false);
    m.bank(['kickflip']);
    expect(m.ready).toBe(false);
  });

  it('takes a little from a perfect landing, and can be topped off by one', () => {
    const m = new SpecialMeter();
    m.perfect();
    expect(m.value).toBeGreaterThan(0);
    expect(m.value).toBeLessThan(0.1);
    for (let i = 0; i < 30; i++) m.perfect();
    expect(m.ready).toBe(true);
  });

  it('is ready and free while the word holds it, bail or not, then is what it was', () => {
    const m = new SpecialMeter();
    m.bank(['kickflip']);
    const was = m.value;
    m.held = true;
    expect([m.value, m.ready]).toEqual([1, true]);
    m.spend();
    expect(m.ready).toBe(true);
    m.held = false;
    expect([m.value, m.ready]).toEqual([was, false]);
    m.held = true;
    m.bail();
    expect(m.ready).toBe(true);
  });

  it('is lost in a bail, and drains only while no combo is open', () => {
    const m = new SpecialMeter();
    for (let i = 0; i < 4; i++) m.bank(GOOD);
    m.update(20, true);
    expect(m.value).toBe(1);
    m.update(20, false);
    expect(m.ready).toBe(true);
    m.update(40, false);
    expect(m.ready).toBe(false);
    m.bail();
    expect(m.value).toBe(0);
  });
});
