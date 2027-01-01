import { describe, it, expect } from 'vitest';
import { spring } from '@/player/anim/springs';
import { AnimStateMachine, type AnimInput } from '@/player/anim/AnimStateMachine';

const base: AnimInput = {
  mode: 'riding', speed: 8, maxSpeed: 15, grounded: true, pushPhase: 'none', turn: 0, braking: false,
  grinding: false, grindType: null, bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
  trick: 'none', trickProgress: 0, shock: 0, crouch: 0, manualBalance: null, stance: 'regular',
};
const last = <T,>(of: T[], back = 1): T => of[of.length - back];
const run = (m: AnimStateMachine, n: number, input: Partial<AnimInput> = {}) => Array.from({ length: n }, () => m.update(1 / 60, { ...base, ...input }));

describe('spring', () => {
  const after = (fps: number, loose: number): number => {
    let x = 0, v = 0;
    for (let i = 0; i < fps / 5; i++) [x, v] = spring(x, v, 1, 10, loose, 1 / fps);
    return x;
  };
  it.each([0.45, 0.75, 1])('moves alike at 30 and 120 frames a second, looseness %f', (loose) => {
    expect(after(30, loose)).toBeCloseTo(after(120, loose), 9);
  });

  it('swings past when loose and never when firm', () => {
    const most = (loose: number): number => { let x = 0, v = 0, m = 0; for (let i = 0; i < 120; i++) { [x, v] = spring(x, v, 1, 10, loose, 1 / 60); m = Math.max(m, x); } return m; };
    expect(most(0.5)).toBeGreaterThan(1.1);
    expect(most(0.5)).toBeLessThan(1.25);
    expect(most(1)).toBeLessThanOrEqual(1);
  });

  it('stays put over a stall in the game', () => {
    const [x, v] = spring(50, 400, 1, 10, 0.5, 2);
    expect(x).toBeCloseTo(1, 1);
    expect(Math.abs(v)).toBeLessThan(1);
  });
});

describe('A body with weight', () => {
  const settled = (stiff = false): AnimStateMachine => { const m = new AnimStateMachine(); m.stiff = stiff; run(m, 120, { grounded: false }); return m; };
  const shocks = (m: AnimStateMachine) => Array.from({ length: 30 }, (_, i) => m.update(1 / 60, { ...base, shock: Math.max(0, 0.8 - i / 15) }));

  it('drops the arms on a hard landing, both of them, further than gliding to the pose did', () => {
    const loose = shocks(settled()), stiff = shocks(settled(true));
    const low = (f: typeof loose) => Math.min(...f.map((p) => p.joints.frontArm![2]));
    expect(low(loose)).toBeLessThan(low(stiff) - 4);
    expect(Math.max(...loose.map((p) => p.joints.backArm![2]))).toBeGreaterThan(Math.max(...stiff.map((p) => p.joints.backArm![2])) + 4);
  });

  it('leaves the arms behind when a spin starts, and the other way in the other stance', () => {
    const arm = (stance: 'regular' | 'goofy', turning: number): number => {
      const m = new AnimStateMachine();
      const before = last(run(m, 120, { stance })).joints.frontArm![1];
      return last(run(m, 8, { stance, turning })).joints.frontArm![1] - before;
    };
    expect(arm('regular', 9)).toBeLessThan(-4);
    expect(arm('goofy', 9)).toBeCloseTo(arm('regular', 9), 0);
  });

  it('comes to rest', () => {
    const m = settled();
    shocks(m);
    const f = run(m, 240, { speed: 15 });
    const [a, b] = [last(f), last(f, 2)];
    for (const j of Object.keys(a.joints) as (keyof typeof a.joints)[]) a.joints[j]!.forEach((v, i) => expect(Math.abs(v - b.joints[j]![i])).toBeLessThan(0.05));
  });
});
