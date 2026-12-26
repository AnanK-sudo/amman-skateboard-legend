import { describe, expect, it } from 'vitest';
import { isRude } from '@/progression/boards/rude';
import { cleanTag, TagMemory } from '@/progression/boards/tag';

describe('isRude', () => {
  it.each(['FUCK', 'FUCKYOU', 'SH1T', 'B1TCH99', 'KOS12', 'SHARMOTA', 'A7A', 'كس', 'كسمك', 'شرموطه', 'زب٦٩'])('stops %s', (t) => expect(isRude(t)).toBe(true));
  it.each(['ANAN', 'SARA', 'BASSAM', 'KHALDA55', 'JABAL', 'NIZAR', 'HASSAN', 'CLASSIC', 'KAREEM', 'ATA', 'عنان', 'سارة', 'كسار', 'خراب', 'عكس', 'زبيب', 'نيكول', 'شيخ', '1234', 'TITAN', 'DICKENS'])('lets %s through', (t) => expect(isRude(t)).toBe(false));
  it('gives another tag instead, and remembers that one', () => {
    localStorage.clear();
    expect(cleanTag('fuck')).toMatch(/^[A-Z]+\d\d$/);
    expect(cleanTag(null)).toMatch(/^[A-Z]+\d\d$/);
    const tag = new TagMemory().set('shit');
    expect(tag).toMatch(/^[A-Z]+\d\d$/);
    expect(new TagMemory().value).toBe(tag);
  });
});
