import { describe, it, expect } from 'vitest';
import { pipeWorld, pilot, type PipeRun } from '@/dev/pipeStrip';
import type { LandingEvent, SkaterInput } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';
import { TrickSystem } from '@/player/TrickSystem';
import { STALLS } from '@/player/tricks/stalls';
import { TRICKS, TRICK_LIST } from '@/player/tricks/catalog';

const still: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const setSpeed = (r: PipeRun, v: number) => { (r.skater as unknown as { _speed: number })._speed = v; };
const step = (r: PipeRun, input: Partial<SkaterInput> = {}) => r.skater.update(1 / 60, { ...still, ...input });

/** Straight at the pipe at a speed, until it lands from the air */
function air(input: (r: PipeRun) => Partial<SkaterInput> = () => ({}), chest: 1 | -1 = 1): { landing: LandingEvent; r: PipeRun } {
  const r = pipeWorld(3);
  r.skater.chest = chest;
  setSpeed(r, 14);
  for (let i = 0; i < 300; i++) {
    step(r, input(r));
    const landing = r.skater.consumeLanding();
    if (landing) return { landing, r };
  }
  throw new Error('never landed');
}

/** Rides up holding F until the coping is caught */
function stall(id: string, from = 12): PipeRun {
  const r = pipeWorld(from);
  for (let i = 0; i < 400; i++) {
    step(r, { forward: r.skater.isGrounded, stall: id });
    if (r.skater.stallTrick) return r;
  }
  throw new Error(`${id} was not caught`);
}

describe('Airs off a ramp', () => {
  it('turn the way that is steered at the lip, and with the back to the coping with nothing held', () => {
    expect(air(r => ({ left: r.skater.feet.y > 2 && r.skater.isGrounded })).landing.airTurn).toBe(1);
    expect(air(r => ({ right: r.skater.feet.y > 2 && r.skater.isGrounded })).landing.airTurn).toBe(-1);
    expect(air(undefined, 1).landing.airTurn).toBe(-1);
    expect(air(undefined, -1).landing.airTurn).toBe(1);
  });

  it('are clean and ridden away forward', () => {
    const { landing, r } = air();
    expect(judgeLanding(landing.snapshot).clean).toBe(true);
    r.skater.landClean(landing.halfTurns);
    expect(r.skater.fakie).toBe(false);
  });

  it('know the stance they started in, not the one the ramp turned it into', () => {
    expect(air().landing.fromFakie).toBe(false);
    expect(air(r => ({ backward: r.skater.isAirborne })).landing.fromFakie).toBe(false);
  });

  it('leave the turning to a player who spins, and count it', () => {
    const { landing } = air(r => ({ spinLeft: r.skater.isAirborne }));
    expect(landing.airTurn).toBe(0);
    expect(Math.abs(landing.halfTurns)).toBeGreaterThan(1);
  });

  it('are named by the turn, which is not scored as a spin', () => {
    const t = new TrickSystem(), base = { airTricks: [], halfTurns: -1, grabTicks: 0, ollied: true, offPipe: true };
    const [plain] = t.landAir({ ...base, airTurn: 'Backside' }, false);
    expect(plain.ids).toEqual(['vert_air']);
    expect(plain.name).toBe('Backside Air');
    const [turned] = new TrickSystem().landAir({ ...base, airTricks: ['indy'], airTurn: 'Backside' }, false);
    const [straight] = new TrickSystem().landAir({ ...base, airTricks: ['indy'], halfTurns: 0 }, false);
    expect(turned.name).toBe('Backside Indy');
    expect(turned.points).toBe(straight.points);
  });

  it('go higher when the rider pumps up the curve', () => {
    const top = (forward: boolean) => {
      const r = pipeWorld(0.2);
      setSpeed(r, 11);
      let y = 0;
      for (let i = 0; i < 200; i++) { step(r, { forward: forward && r.skater.feet.y > 0.05 && r.skater.isGrounded }); y = Math.max(y, r.skater.feet.y); }
      return y;
    };
    expect(top(true)).toBeGreaterThan(top(false) + 0.3);
  });
});

describe('Lip tricks', () => {
  it('have a place for the board and a row in the catalog each', () => {
    const inCatalog = TRICK_LIST.filter(t => t.family === 'stall').map(t => t.id).sort();
    expect(Object.keys(STALLS).sort()).toEqual(inCatalog);
    expect(new Set(inCatalog.map(id => TRICKS[id].dir)).size).toBe(inCatalog.length);
  });

  for (const id of Object.keys(STALLS)) {
    it(`${id}: stops on the coping, holds, and drops back in`, () => {
      const r = stall(id), s = r.skater;
      expect(s.consumeStarted()).toEqual([id]);
      for (let i = 0; i < 30; i++) step(r, { stall: id });
      expect(s.stallTrick).toBe(id);
      expect(s.feet.y).toBeCloseTo(2.5, 0);
      expect(Math.abs(s.feet.z - r.copingZ)).toBeLessThan(0.15);
      let i = 0;
      for (; i < 180 && s.feet.y > 0.02; i++) { step(r); expect(s.isAirborne).toBe(false); }
      expect(s.feet.y).toBeLessThan(0.02);
      expect(s.feet.z).toBeGreaterThan(r.footZ - 0.5);
      expect(s.fakie).toBe(!!STALLS[id].fakie);
      expect(s.speed).toBeGreaterThan(5);
      expect(s.consumeLanding()).toBeNull();
    });
  }

  it('are caught out of the air on the way down too', () => {
    const r = pipeWorld(20), play = pilot('stall:disaster:air', r);
    let flew = false, caught = false;
    for (let i = 0; i < 600 && !caught; i++) { step(r, play(i)); flew ||= r.skater.isAirborne; caught = r.skater.stallTrick === 'disaster'; }
    expect(flew && caught).toBe(true);
  });

  it('can be jumped out of into another clean air', () => {
    const r = stall('axle_stall');
    for (let i = 0; i < 20; i++) step(r, { stall: 'axle_stall' });
    for (let i = 0; i < 12; i++) step(r, { stall: 'axle_stall', ollieHeld: true });
    let landing: LandingEvent | null = null;
    // F is still down: the coping is not caught again until it is let go
    for (let i = 0; i < 200 && !landing; i++) { step(r, { stall: 'axle_stall' }); expect(r.skater.stallTrick).toBeNull(); landing = r.skater.consumeLanding(); }
    expect(landing).not.toBeNull();
    expect(judgeLanding(landing!.snapshot).clean).toBe(true);
  });

  it('are lost when the needle goes over', () => {
    const r = stall('axle_stall');
    let failed = false;
    // A key held from before the stall does not count: up first
    step(r, { stall: 'axle_stall' });
    for (let i = 0; i < 300 && !failed; i++) { step(r, { stall: 'axle_stall', right: true }); failed = r.skater.consumeManualFail(); }
    expect(failed).toBe(true);
  });

  it('leave the coping to grinds when the ramp is carved along', () => {
    const r = pipeWorld(3);
    setSpeed(r, 9);
    for (let i = 0; i < 200 && r.skater.feet.y < 1.6; i++) step(r);
    expect(r.skater.lipBound).toBe(true);
    (r.skater as unknown as { _yaw: number })._yaw += 1.2;
    expect(r.skater.lipBound).toBe(false);
  });
});

describe('Dropping in', () => {
  const fromDeck = (speed: number) => {
    const r = pipeWorld(12), s = r.skater;
    s.body.position.set(0, 2.5 + 0.9, r.copingZ - 0.7);
    (s as unknown as { _yaw: number })._yaw = 0;
    step(r);
    s.consumeLanding(); s.consumeStarted();
    setSpeed(r, speed);
    let flew = false;
    for (let i = 0; i < 90; i++) { step(r); flew ||= s.isAirborne; }
    return { s, flew };
  };
  it('goes down the face from a slow roll off the deck', () => {
    const { s, flew } = fromDeck(2.5);
    expect(s.consumeStarted()).toEqual(['drop_in']);
    expect(flew).toBe(false);
    expect(s.feet.y).toBeLessThan(0.05);
  });
  it('flies out over the ramp at speed', () => {
    expect(fromDeck(11).flew).toBe(true);
  });
});
