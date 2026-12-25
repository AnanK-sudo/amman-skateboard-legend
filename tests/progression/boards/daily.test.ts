import { describe, it, expect, beforeEach } from 'vitest';
import { DailyStreak, TWISTS, dailyPlan, type Twist } from '@/progression/boards/daily';
import { addDays } from '@/progression/boards/ammanDate';
import { ScoreRun } from '@/progression/ScoreRun';
import { TrickSystem } from '@/player/TrickSystem';

const noon = (day: string) => new Date(`${day}T09:00:00Z`);
const YEAR = Array.from({ length: 365 }, (_, i) => dailyPlan(noon(addDays('2026-12-25', i))));

describe('the daily run', () => {
  it('is the same all day long in Amman and new the next', () => {
    const start = dailyPlan(new Date('2026-12-24T21:00:00Z')), end = dailyPlan(new Date('2026-12-25T20:59:59Z'));
    expect({ ...end, at: 0 }).toEqual({ ...start, at: 0 });
    expect(dailyPlan(new Date('2026-12-25T21:00:00Z')).day).toBe('2026-12-26');
  });

  it('does not change under the feet of those who already played', () => {
    expect(YEAR.slice(0, 3).map((p) => [p.day, p.zone, p.time, p.twist.id])).toMatchInlineSnapshot(`
      [
        [
          "2026-12-25",
          "old_amman",
          "night",
          "one_line",
        ],
        [
          "2026-12-26",
          "street",
          "sunset",
          "rails",
        ],
        [
          "2026-12-27",
          "street",
          "sunset",
          "one_line",
        ],
      ]
    `);
  });

  it('only takes in the Wadi from 2027 on', () => {
    const first = YEAR.findIndex((p) => p.zone === 'wadi');
    expect(first).toBeGreaterThan(-1);
    expect(YEAR[first].day >= '2027-01-01').toBe(true);
  });

  it('gets to every zone, light and twist, none of them too often', () => {
    for (const of of [(p: (typeof YEAR)[number]) => p.zone, (p: (typeof YEAR)[number]) => p.time, (p: (typeof YEAR)[number]) => p.twist.id]) {
      const count = new Map<string, number>();
      for (const p of YEAR) count.set(of(p), (count.get(of(p)) ?? 0) + 1);
      const fair = 365 / count.size;
      for (const c of count.values()) { expect(c).toBeGreaterThan(fair * 0.6); expect(c).toBeLessThan(fair * 1.5); }
    }
    expect(new Set(YEAR.map((p) => p.twist.id)).size).toBe(TWISTS.length);
    // Never a third day in the same part of town
    expect(YEAR.some((p, i) => i > 1 && p.zone === YEAR[i - 1].zone && p.zone === YEAR[i - 2].zone)).toBe(false);
  });
});

describe('twists', () => {
  const twist = (id: string): Twist => TWISTS.find((t) => t.id === id)!;
  /** Lands them as one combo in a run under the twist */
  const play = (id: string, ...combos: string[][]) => {
    const run = new ScoreRun(), tricks = new TrickSystem();
    tricks.worth = (t) => run.pay(t);
    run.start(twist(id));
    for (const c of combos) {
      for (const t of c) tricks.landTrick(t, t.startsWith('gap_') ? { points: 500 } : {});
      run.onCombo(tricks.cashOut(), c.length);
    }
    return run.current.score;
  };

  it('pay what the card says', () => {
    expect(play('rails', ['fifty_fifty'])).toBe(500);
    expect(play('rails', ['manual'])).toBe(100);
    expect(play('rails', ['kickflip'])).toBe(100);
    expect(play('grabs', ['indy'])).toBe(400);
    expect(play('grabs', ['kickflip'])).toBe(200);
    expect(play('flips', ['kickflip_2'])).toBe(900);
    expect(play('flips', ['fifty_fifty'])).toBe(500);
    expect(play('gaps', ['gap_street-dock'])).toBe(1500);
    expect(play('gaps', ['ollie'])).toBe(50);
  });

  it('a held grind earns at the same rate as the grind', () => {
    const run = new ScoreRun(), tricks = new TrickSystem();
    tricks.worth = (t) => run.pay(t);
    run.start({ pay: () => 2 });
    tricks.landTrick('fifty_fifty');
    tricks.extend(30);
    expect(tricks.cashOut()).toBe(1060);
  });

  it('one line counts the best combo only', () => {
    expect(play('one_line', ['kickflip'], ['fifty_fifty'], ['ollie'])).toBe(500);
  });

  it('ninety seconds is ninety seconds, and the next plain run is whole again', () => {
    const run = new ScoreRun();
    run.start(twist('ninety'));
    expect(run.timeLeft).toBe(90);
    run.start();
    expect(run.timeLeft).toBe(120);
  });

  it('end with the run', () => {
    const run = new ScoreRun();
    run.start(twist('grabs'));
    run.cancel();
    expect(run.pay('indy')).toBe(1);
  });
});

describe('DailyStreak', () => {
  beforeEach(() => localStorage.clear());

  it('grows a day at a time, once a day, and breaks when one is missed', () => {
    const s = new DailyStreak();
    expect(s.on('2026-12-30')).toBe(0);
    for (const d of ['2026-12-30', '2026-12-31', '2026-12-31', '2027-01-01']) s.play(d);
    expect(s.on('2027-01-01')).toBe(3);
    expect(new DailyStreak().on('2027-01-02')).toBe(3);
    expect(s.on('2027-01-03')).toBe(0);
    s.play('2027-01-03');
    expect(s.on('2027-01-03')).toBe(1);
  });

  it('does not lose it to a clock set back', () => {
    const s = new DailyStreak();
    s.play('2026-12-25');
    s.play('2026-12-26');
    s.play('2026-12-20');
    expect(s.on('2026-12-26')).toBe(2);
  });

  it('starts over on rubbish', () => {
    for (const raw of ['{', 'null', '4', '{"last":"2026-99-99","days":4}', '{"last":"2026-12-25","days":"x"}']) {
      localStorage.setItem('anan_skate_daily', raw);
      expect(new DailyStreak().on('2026-12-25')).toBe(0);
    }
  });
});
