import { describe, expect, it } from 'vitest';
import * as CANNON from 'cannon-es';
import { Skater, type SkaterInput } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';
import { BOOK, TrickBook } from '@/progression/TrickBook';
import { ROW_NAMES, trickOfRow } from '@/ui/TrickList';

const IDLE: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const DT = 1 / 60;

function rolling(): Skater {
  const world = new CANNON.World(), ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  world.addBody(ground);
  const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
  s.reset({ x: 0, y: 0, z: 0 }, 0, 8);
  return s;
}
/** A full ollie, with something pressed at some frames of the air */
function jump(at: Record<number, (s: Skater) => void>) {
  const s = rolling();
  for (let i = 0; i < 30; i++) s.update(DT, { ...IDLE, ollieHeld: true });
  for (let i = 0; i < 120; i++) {
    s.update(DT, IDLE);
    at[i]?.(s);
    const l = s.consumeLanding();
    if (l) return { tricks: l.airTricks, clean: judgeLanding(l.snapshot).clean };
  }
  throw new Error('never landed');
}

describe('several tricks in one jump', () => {
  it('throws a second, different flip off one ollie and lands both', () => {
    expect(jump({ 1: (s) => s.pressFlip('kickflip', false), 8: (s) => s.pressFlip('heelflip', true) })).toEqual({ tricks: ['kickflip', 'heelflip'], clean: true });
  });
  it('goes from a flip into a tapped grab', () => {
    expect(jump({ 1: (s) => s.pressFlip('kickflip', false), 8: (s) => { s.pressGrab('indy'); s.releaseGrab(); } })).toEqual({ tricks: ['kickflip', 'indy'], clean: true });
  });
  it('goes from a grab into a flip, letting go by itself', () => {
    expect(jump({ 1: (s) => s.pressGrab('indy'), 12: (s) => s.pressFlip('kickflip', false) })).toEqual({ tricks: ['indy', 'kickflip'], clean: true });
  });
  it('refuses a second one without the air for it, and still lands the first', () => {
    expect(jump({ 1: (s) => s.pressFlip('kickflip', false), 26: (s) => s.pressFlip('heelflip', true) })).toEqual({ tricks: ['kickflip'], clean: true });
  });
  it('never costs the landing, whenever it is asked for', () => {
    for (let f = 2; f < 44; f++) expect(jump({ 1: (s) => s.pressFlip('kickflip', false), [f]: (s) => s.pressFlip('tre_flip', true) }).clean, String(f)).toBe(true);
  });
});

describe('changing tricks without leaving the ground', () => {
  it('pivots from one manual into the other, riding fakie, and turns round on the flat', () => {
    const s = rolling();
    s.pressShift('manual');
    expect(s.pivot()).toBe(true);
    expect([s.manualTrick, s.fakie, s.consumeStarted()]).toEqual(['nose_manual', true, ['manual', 'pivot']]);
    const r = rolling();
    r.pressShift('revert');
    r.pressShift('revert');
    expect([r.fakie, r.consumeStarted()]).toEqual([true, ['revert']]);
  });
  it('swaps one grind for another, and the next by itself', () => {
    const s = rolling();
    s.startGrind('fifty_fifty', { position: { x: 0, y: 0, z: 0 }, yaw: 0 });
    expect(s.swapGrind('smith')).toBe(true);
    expect(s.swapGrind(null)).toBe(false);
    for (let i = 0; i < 20; i++) s.update(DT, IDLE);
    expect(s.swapGrind(null)).toBe(true);
    expect(s.grindType).not.toBe('smith');
  });
});

describe('the trick book', () => {
  it('has a row in the list for every trick in it', () => {
    const rows = new Set(ROW_NAMES.map(trickOfRow));
    expect(BOOK.filter((t) => !rows.has(t.id)).map((t) => t.name)).toEqual([]);
  });
  it('counts a trick once and always has another to try', () => {
    const kept: string[] = [], book = new TrickBook(kept);
    expect([book.add('kickflip'), book.add('kickflip'), book.add('gap_x')]).toEqual([true, false, false]);
    expect(kept).toEqual(['kickflip']);
    expect(book.next()).not.toBeNull();
    for (const t of BOOK) book.add(t.id);
    expect(book.next()).toBeNull();
  });
});
