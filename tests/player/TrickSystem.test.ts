import { describe, it, expect, beforeEach } from 'vitest';
import { TrickSystem } from '@/player/TrickSystem';

const air = (over: Partial<{ airTricks: string[]; halfTurns: number; grabTicks: number; ollied: boolean }> = {}) =>
  ({ airTricks: [], halfTurns: 0, grabTicks: 0, ollied: false, ...over });

describe('TrickSystem', () => {
  let tricks: TrickSystem;
  beforeEach(() => { tricks = new TrickSystem(); });

  it('starts with no active combo', () => {
    expect(tricks.comboActive).toBe(false);
    expect(tricks.comboScore).toBe(0);
    expect(tricks.comboMultiplier).toBe(0);
  });

  it('chains tricks with a growing multiplier', () => {
    tricks.landTrick('kickflip');
    tricks.landTrick('fifty_fifty');
    expect(tricks.comboMultiplier).toBe(2);
    expect(tricks.comboScore).toBe((200 + 500) * 2);
    expect(tricks.comboChain).toEqual(['Kickflip', '50-50']);
  });

  it('scores a repeated trick at half each time instead of rejecting it', () => {
    tricks.landTrick('kickflip');
    expect(tricks.landTrick('kickflip').points).toBe(100);
    expect(tricks.landTrick('kickflip').points).toBe(50);
    expect(tricks.comboMultiplier).toBe(1);
    expect(tricks.comboScore).toBe(350);
  });

  it('multiplies by the number of different tricks', () => {
    for (const id of ['kickflip', 'fifty_fifty', 'manual', 'tre_flip']) tricks.landTrick(id);
    expect(tricks.comboScore).toBe(5000);
    expect(tricks.manualsInCombo).toBe(1);
  });

  it('bail and cash out reset the combo', () => {
    tricks.landTrick('kickflip');
    expect(tricks.bail()).toBe(0);
    expect(tricks.comboActive).toBe(false);
    tricks.landTrick('kickflip');
    tricks.landTrick('nosegrind');
    expect(tricks.cashOut()).toBe((200 + 600) * 2);
    expect(tricks.comboScore).toBe(0);
  });

  it('a grind that goes on keeps earning, multiplied, in whole points', () => {
    tricks.extend(50);
    expect(tricks.comboScore).toBe(0);
    tricks.landTrick('kickflip');
    tricks.landTrick('nosegrind');
    for (let i = 0; i < 10; i++) tricks.extend(3.33);
    expect(tricks.comboScore).toBe((200 + 633) * 2);
  });

  it('every catalog trick has a base score', () => {
    for (const id of ['ollie', 'kickflip', 'impossible', 'hardflip', 'tre_flip', 'indy', 'stalefish', 'smith', 'nose_manual', 'spin_540']) {
      expect(tricks.getBaseScore(id)).toBeGreaterThan(0);
    }
  });
});

describe('TrickSystem, trick after trick', () => {
  let tricks: TrickSystem;
  beforeEach(() => { tricks = new TrickSystem(); });
  const bank = (...ids: string[]) => { for (const id of ids) tricks.landTrick(id); return tricks.cashOut(); };

  it('pays less for the same trick in the next combo, and says so when it is a lot less', () => {
    const first = tricks.landTrick('kickflip');
    tricks.cashOut();
    const second = tricks.landTrick('kickflip');
    tricks.cashOut();
    const third = tricks.landTrick('kickflip');
    expect([first.stale, second.stale, third.stale]).toEqual([false, false, true]);
    expect(second.points).toBeLessThan(first.points);
    expect(third.points).toBeLessThan(second.points);
  });

  it('wears a trick once a combo, on top of nothing but the half for repeats inside it', () => {
    tricks.landTrick('kickflip');
    expect(tricks.landTrick('kickflip').points).toBe(100);
    tricks.cashOut();
    expect(tricks.landTrick('kickflip').points).toBe(160);
  });

  it('never wears manuals and reverts, and never calls them stale', () => {
    for (let i = 0; i < 5; i++) bank('manual', 'revert');
    tricks.landTrick('manual');
    const again = tricks.landTrick('manual');
    expect(tricks.comboScore).toBe(150);
    expect(again.stale).toBe(false);
    expect(tricks.landTrick('revert').points).toBe(100);
  });

  it('does not wear the tricks of a bailed combo', () => {
    for (let i = 0; i < 4; i++) { tricks.landTrick('kickflip'); tricks.bail(); }
    expect(tricks.landTrick('kickflip').points).toBe(200);
  });

  it('is fresh again at the start of a run', () => {
    for (let i = 0; i < 4; i++) bank('kickflip');
    tricks.landTrick('heelflip');
    tricks.startOver();
    expect(tricks.comboActive).toBe(false);
    expect(tricks.landTrick('kickflip').points).toBe(200);
  });

  it('banks the rank bonus on the whole combo, in whole points', () => {
    tricks.landTrick('kickflip');
    tricks.landTrick('pop_shove_it');
    expect(tricks.cashOut(1.05)).toBe(735);
  });

  it('keeps a 20,000 point combo in reach of a varied line at the lowest rank, even the third time', () => {
    const line = ['tre_flip', 'smith', 'manual', 'hardflip', 'crooked', 'revert', 'melon', 'impossible', 'nosegrind'];
    for (let i = 0; i < 3; i++) expect(bank(...line)).toBeGreaterThan(20000);
  });
});

describe('TrickSystem air landings', () => {
  let tricks: TrickSystem;
  beforeEach(() => { tricks = new TrickSystem(); });

  it('names and multiplies a flip combined with a spin', () => {
    const [t] = tricks.landAir(air({ airTricks: ['varial_flip'], halfTurns: 2 }), false);
    expect(t.name).toBe('360 Varial Flip');
    expect(t.points).toBe(300 * 2);
    expect(t.ids).toEqual(['varial_flip', 'spin_360']);
  });

  it('prefixes fakie', () => {
    const [t] = tricks.landAir(air({ airTricks: ['melon'], halfTurns: -1 }), true);
    expect(t.name).toBe('Fakie 180 Melon');
  });

  it('weighs the whole air by how it was landed, and by riding in fakie', () => {
    const points = (over: Parameters<typeof air>[0], fakie: boolean, quality?: 'perfect' | 'clean' | 'sketchy') =>
      new TrickSystem().landAir(air(over), fakie, quality).map((t) => t.points);
    expect(points({ airTricks: ['kickflip', 'indy'] }, false, 'perfect')).toEqual([250, 250]);
    expect(points({ airTricks: ['kickflip'] }, false, 'sketchy')).toEqual([140]);
    expect(points({ halfTurns: 2 }, false, 'perfect')).toEqual([500]);
    expect(points({ airTricks: ['kickflip'] }, true)).toEqual([240]);
    expect(points({ halfTurns: 1 }, true)).toEqual([300]);
    expect(points({ ollied: true }, true)).toEqual([60]);
  });

  it('adds held grab ticks to the grab', () => {
    const [t] = tricks.landAir(air({ airTricks: ['indy'], grabTicks: 6 }), false);
    expect(t.points).toBe(200 + 6 * 50);
  });

  it('scores a spin on its own when nothing else was thrown', () => {
    const [t] = tricks.landAir(air({ halfTurns: 3, ollied: true }), false);
    expect(t.ids).toEqual(['spin_540']);
    expect(t.points).toBe(600);
  });

  it('scores a plain ollie only when nothing else happened', () => {
    expect(tricks.landAir(air({ ollied: true }), false).map(t => t.ids[0])).toEqual(['ollie']);
    expect(tricks.landAir(air(), false)).toEqual([]);
  });

  it('hands landed tricks to challenges once', () => {
    tricks.landAir(air({ airTricks: ['kickflip'], halfTurns: 2 }), false);
    expect(tricks.consumeLanded().flatMap(t => t.ids)).toEqual(['kickflip', 'spin_360']);
    expect(tricks.consumeLanded()).toEqual([]);
  });
});
