import { describe, expect, it } from 'vitest';
import { COFFEE_STOPS } from '@/world/coffeeStops';
import { ahead, route } from '@/world/streets';
import { CoffeeShift, CUPS, LAST_CUP, tipFor } from '@/progression/coffee/CoffeeShift';

const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const start = { x: 41, z: 14 };

describe('the way through town', () => {
  it('goes by the streets, and every stop can be reached from every other', () => {
    for (const a of COFFEE_STOPS) for (const b of COFFEE_STOPS) {
      const { points, length } = route(a, b), straight = Math.hypot(a.x - b.x, a.z - b.z);
      expect(points[0]).toBe(a);
      expect(points[points.length - 1]).toBe(b);
      expect(length).toBeGreaterThanOrEqual(straight - 1e-6);
      expect(length).toBeLessThan(straight * 2.6 + 40);
    }
  });

  it('looks past the corner that is already reached', () => {
    expect(ahead([{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 40 }])).toEqual({ x: 3, z: 40 });
    expect(ahead([{ x: 0, z: 0 }, { x: 2, z: 0 }])).toEqual({ x: 2, z: 0 });
  });
});

describe('a coffee shift', () => {
  const shift = () => { const s = new CoffeeShift(COFFEE_STOPS, seeded(7)); s.start(start); return s; };

  it('hands over a tray, pays, and sends the rider on with more time', () => {
    const s = shift(), first = s.order!.to;
    s.tick(5);
    expect(s.reach(start)).toBeNull();
    const d = s.reach(first)!;
    expect(d).toMatchObject({ cups: CUPS, hot: true });
    expect(d.fare).toBeGreaterThan(1);
    expect(d.time).toBeGreaterThan(8);
    expect(s.order!.to).not.toBe(first);
    expect(s.current).toMatchObject({ deliveries: 1, hot: 1, full: 1, earned: d.fare });
  });

  it('pays less for spilled and cold coffee', () => {
    const full = shift(), spilled = shift(), cold = shift(), to = full.order!.to;
    spilled.combo(4000);
    expect(spilled.order!.tips).toBeGreaterThan(0);
    expect(spilled.spill()).toEqual({ cups: CUPS - 1, tips: 2, late: 0 });
    expect(spilled.order!.tips).toBe(0);
    cold.tick(300);
    expect(cold.heat).toBe(0);
    const best = full.reach(to)!.fare;
    expect(spilled.reach(to)!.fare).toBeLessThan(best);
    expect(cold.reach(to)!).toMatchObject({ hot: false });
  });

  it('never loses the last cup, but a fall with it costs time', () => {
    const s = shift();
    for (let i = 1; i < CUPS; i++) s.spill();
    const { timeLeft } = s;
    expect(s.spill()).toMatchObject({ cups: 1, late: LAST_CUP });
    expect(s.timeLeft).toBeCloseTo(timeLeft - LAST_CUP);
    expect(s.order!.cups).toBe(1);
    expect(s.current.spilled).toBe(CUPS - 1);
  });

  it('tips nothing for bare jumps, and never less for one long line than for its pieces', () => {
    expect(tipFor(100)).toBe(0);
    expect(tipFor(1000)).toBeGreaterThan(0);
    expect(tipFor(5000)).toBeGreaterThanOrEqual(5 * tipFor(1000));
    expect(tipFor(1e9)).toBe(8);
  });

  it('puts time on the clock for a good combo, and holds no more than a minute', () => {
    const s = shift(), { timeLeft } = s;
    expect(s.combo(400).time).toBe(0);
    expect(s.combo(6000).time).toBe(3);
    expect(s.timeLeft).toBeCloseTo(timeLeft + 3);
    for (let i = 0; i < 12; i++) s.reach(s.order!.to);
    expect(s.timeLeft).toBeLessThanOrEqual(60);
  });

  it('keeps the coffee hot while a car does the work', () => {
    const s = shift();
    s.tick(200, true);
    expect(s.heat).toBe(1);
  });

  it('can be kept going at first and not for ever: a steady rider at 7.5 m/s gets a handful in', () => {
    for (let seed = 1; seed < 9; seed++) {
      const s = new CoffeeShift(COFFEE_STOPS, seeded(seed));
      let at = s.start(start).to;
      for (let i = 0; i < 200 && !s.over; i++) {
        s.tick(s.order!.length / 7.5);
        if (s.over) break;
        at = s.order!.to;
        s.reach(at);
      }
      const n = s.finish().deliveries;
      expect(n).toBeGreaterThan(5);
      expect(n).toBeLessThan(20);
      expect(s.active).toBe(false);
    }
  });

  it('does not send anybody back to where they just were', () => {
    const s = shift();
    let was = '';
    for (let i = 0; i < 60; i++) {
      const { to } = s.order!;
      expect(to.id).not.toBe(was);
      was = to.id;
      s.reach(to);
    }
  });
});
