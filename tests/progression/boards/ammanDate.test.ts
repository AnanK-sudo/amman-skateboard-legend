import { describe, it, expect } from 'vitest';
import { addDays, dayOf, stampOf, weekOf } from '@/progression/boards/ammanDate';

const at = (iso: string) => new Date(iso);

describe('dates in Amman', () => {
  it('turns the day at midnight in Amman, three hours before London does', () => {
    expect(dayOf(at('2026-12-25T20:59:59Z'))).toBe('2026-12-25');
    expect(dayOf(at('2026-12-25T21:00:00Z'))).toBe('2026-12-26');
  });

  it('is one moment for everyone, whatever zone it is written in', () => {
    expect(dayOf(at('2026-12-25T12:30:00-10:00'))).toBe(dayOf(at('2026-12-26T01:30:00+03:00')));
  });

  it('starts the week on Sunday', () => {
    // 2026-12-26 is a Saturday
    expect(weekOf(at('2026-12-26T20:59:00Z'))).toBe('2026-12-20');
    expect(weekOf(at('2026-12-26T21:00:00Z'))).toBe('2026-12-27');
  });

  it('keeps one week over the end of the year', () => {
    expect(weekOf(at('2026-12-31T12:00:00Z'))).toBe('2026-12-27');
    expect(weekOf(at('2027-01-02T12:00:00Z'))).toBe('2026-12-27');
    expect(weekOf(at('2027-01-03T12:00:00Z'))).toBe('2027-01-03');
    expect(dayOf(at('2026-12-31T21:00:00Z'))).toBe('2027-01-01');
  });

  it('counts days over months and leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('has one stamp for all time', () => {
    expect(stampOf('all', at('2020-01-01T00:00:00Z'))).toBe(stampOf('all', at('2030-01-01T00:00:00Z')));
  });
});
