import { describe, it, expect } from 'vitest';
import { BrushPast } from '@/player/city/BrushPast';

const DT = 1 / 60;
function pass(b: BrushPast, side: number, speed = 8, people = [{ x: 0, y: 0, z: 0 }]): number {
  let points = 0;
  for (let z = -5; z < 5; z += speed * DT) points += b.update(DT, { x: side, y: 0, z, speed }, people);
  return points;
}

describe('brushing past people', () => {
  it('pays for close and fast, not for wide, slow or straight through', () => {
    expect(pass(new BrushPast(), 0.7)).toBeGreaterThan(0);
    expect(pass(new BrushPast(), 2)).toBe(0);
    expect(pass(new BrushPast(), 0.7, 3)).toBe(0);
    expect(pass(new BrushPast(), 0.1)).toBe(0);
  });

  it('pays less every time and then nothing for the same person, until they have had some peace', () => {
    const b = new BrushPast(), got = Array.from({ length: 12 }, () => pass(b, 0.7));
    expect(got[1]).toBeLessThan(got[0]);
    expect(got.slice(5).every((p) => p === 0)).toBe(true);
    for (let t = 0; t < 70; t += 0.1) b.update(0.1, null, [{ x: 0, y: 0, z: 0 }]);
    expect(pass(b, 0.7)).toBe(got[0]);
  });

  it('works where there is nobody', () => expect(pass(new BrushPast(), 0.7, 8, [])).toBe(0));
});
