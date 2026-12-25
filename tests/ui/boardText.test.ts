import { describe, it, expect } from 'vitest';
import { beatText, ordinal, placeText, recordText } from '@/ui/boardText';

describe('board texts', () => {
  it('counts places', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th']);
  });

  it('says who is next, or nobody', () => {
    const before = { run: 0, combo: 0 }, made = { period: 'week' as const, rank: 2 };
    expect(placeText({ made: { period: 'day', rank: 1 }, ahead: null, before })).toBe('1st today.');
    expect(placeText({ made, ahead: { name: 'ANAN', mine: true, points: 50 }, before })).toBe('2nd this week. 50 behind your own.');
    expect(placeText({ made, ahead: { name: 'Bear', mine: false, points: 0 }, before })).toBe('2nd this week. Level with Bear.');
  });

  it('says what was beaten', () => {
    expect(beatText(100, 90, { run: 0, combo: 0 }, false)).toBe('Your first score here.');
    expect(beatText(100, 90, { run: 80, combo: 70 }, false)).toBe('New best here, up from 80. Best combo too, up from 70.');
    expect(beatText(100, 90, { run: 100, combo: 0 }, true)).toBe('Your best today is 100.');
    expect(beatText(0, 0, { run: 0, combo: 0 }, false)).toBe('Nothing banked.');
  });

  it('sums up a part of town in a line', () => {
    expect(recordText('Skate Park', { run: 0, combo: 0, medal: null, next: { medal: 'bronze', points: 3000 } })).toBe('No scores in Skate Park yet. 3,000 to bronze.');
    expect(recordText('Skate Park', { run: 12300, combo: 4000, medal: 'silver', next: { medal: 'gold', points: 22700 } })).toBe('Run 12,300, silver. 22,700 to gold. Combo 4,000.');
    expect(recordText('Skate Park', { run: 0, combo: 400, medal: null, next: { medal: 'bronze', points: 3000 } })).toBe('No run yet. 3,000 to bronze. Combo 400.');
  });
});
