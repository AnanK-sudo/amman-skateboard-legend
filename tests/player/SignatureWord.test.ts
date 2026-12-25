import { describe, it, expect } from 'vitest';
import { SignatureWord, WORD, FREE_TIME } from '@/player/SignatureWord';

const spell = (w: SignatureWord, inRun: boolean) => { for (let i = 0; i < WORD.length; i++) w.land(i % 2 ? 'amman_900' : 'seven_hills', inRun); };

describe('SignatureWord', () => {
  it('lights a letter for each signature, but not for the same one twice running', () => {
    const w = new SignatureWord();
    expect(w.land('seven_hills', false)).toBe(true);
    expect(w.land('seven_hills', false)).toBe(false);
    expect(w.land('amman_900', false)).toBe(true);
    expect(w.land('seven_hills', false)).toBe(true);
    expect(w.lit).toBe(3);
    expect(w.held).toBe(false);
  });

  it('holds for a while in free skating, then can be spelled again', () => {
    const w = new SignatureWord();
    spell(w, false);
    expect(w.held).toBe(true);
    expect(w.land('darkslide', false)).toBe(false);
    w.update(FREE_TIME - 1);
    expect(w.held).toBe(true);
    w.update(1.1);
    expect([w.held, w.lit]).toEqual([false, 0]);
    expect(w.land('amman_900', false)).toBe(true);
  });

  it('holds to the end of a run', () => {
    const w = new SignatureWord();
    spell(w, true);
    w.update(1000);
    expect(w.held).toBe(true);
    w.reset();
    expect([w.held, w.lit]).toEqual([false, 0]);
  });
});
