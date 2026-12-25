import { describe, it, expect, beforeEach } from 'vitest';
import { normaliseTag, randomTag, TagMemory } from '@/progression/boards/tag';

describe('tags', () => {
  it('keeps letters and digits, Latin or Arabic, up to eight', () => {
    expect(normaliseTag('anan k!')).toBe('ANANK');
    expect(normaliseTag('abdoun circle')).toBe('ABDOUNCI');
    expect(normaliseTag('عنان ٧')).toBe('عنان٧');
    expect(normaliseTag('émile')).toBe('ÉMILE');
  });

  it('drops tashkeel, tatweel and direction controls', () => {
    expect(normaliseTag('عَمَّـــان')).toBe('عمان');
    expect(normaliseTag('\u202eabc\u2066\u200f\u061cd\u200d')).toBe('ABCD');
  });

  it('reads one letter written two ways as the same', () => {
    expect(normaliseTag('\ufefb')).toBe('لا');
    expect(normaliseTag('ＡＢＣ１')).toBe('ABC1');
    expect(normaliseTag('\u0627\u0654')).toBe('\u0623');
  });

  it('leaves nothing of other signs', () => {
    expect(normaliseTag(' <b>؟،- 🛹 Ж 漢')).toBe('B');
    expect(normaliseTag('🛹')).toBe('');
  });

  it('comes to the same when done twice', () => {
    for (const t of ['ßßßßßß', 'عَنان', 'ﬁre', 'İstanbul']) expect(normaliseTag(normaliseTag(t))).toBe(normaliseTag(t));
  });

  it('makes up tags that are tags', () => {
    for (let i = 0; i < 50; i++) { const t = randomTag(); expect(normaliseTag(t)).toBe(t); }
  });
});

describe('TagMemory', () => {
  beforeEach(() => localStorage.clear());

  it('always has one, and the same one next time', () => {
    const made = new TagMemory().value;
    expect(made).not.toBe('');
    expect(new TagMemory().value).toBe(made);
  });

  it('keeps the old one when nothing usable was typed', () => {
    const t = new TagMemory();
    expect(t.set('jabal')).toBe('JABAL');
    expect(t.set('  !')).toBe('JABAL');
    expect(new TagMemory().value).toBe('JABAL');
  });

  it('cleans what it reads', () => {
    localStorage.setItem('anan_skate_tag', '<img src=x>');
    expect(new TagMemory().value).toBe('IMGSRCX');
  });
});
