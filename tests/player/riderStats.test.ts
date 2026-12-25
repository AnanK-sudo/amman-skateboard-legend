import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { SKINS } from '@/player/skins';
import { NEUTRAL, RIDERS, STAT_KEYS, STAT_TOTAL, sheetOf, tune, tuningOf, type RiderTuning, type TraitRules } from '@/player/riderStats';
import { Skater, type SkaterInput } from '@/player/Skater';
import { ManualBalance } from '@/player/tricks/ManualBalance';
import { judgeLanding, judgeWallHit, type LandingSnapshot } from '@/player/LandingJudge';
import { ComboWindow } from '@/player/ComboWindow';
import { SpecialMeter } from '@/player/SpecialMeter';
import { QuarterPipe } from '@/world/objects/QuarterPipe';
import { TitleDemo } from '@/ui/TitleDemo';

const IDLE: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const DT = 1 / 60;
const FACTORS = [...STAT_KEYS];
const even = { speed: 5, pop: 5, spin: 5, balance: 5, flow: 5 };

function onFlat(rider: RiderTuning): Skater {
  const world = new CANNON.World();
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  world.addBody(ground);
  const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
  s.rider = rider;
  return s;
}
function topSpeed(rider: RiderTuning): number {
  const s = onFlat(rider);
  let top = 0;
  for (let i = 0; i < 900; i++) { s.update(DT, { ...IDLE, forward: true }); top = Math.max(top, s.speed); }
  return top;
}
function ollie(rider: RiderTuning): { height: number; spun: number } {
  const s = onFlat(rider);
  for (let i = 0; i < 30; i++) s.update(DT, { ...IDLE, ollieHeld: true });
  let height = 0, spun = 0;
  s.update(DT, { ...IDLE });
  while (s.isAirborne) { s.update(DT, { ...IDLE, spinLeft: true }); height = Math.max(height, s.feet.y); if (s.isAirborne) spun = s.spinAngle; }
  return { height, spun };
}

describe('rider sheets', () => {
  it('exist for every rider that can be picked, and for no one else', () => {
    expect(Object.keys(RIDERS).sort()).toEqual(SKINS.map((s) => s.id).sort());
  });

  it.each(Object.entries(RIDERS))('%s has the same total as everybody, whole stats from 1 to 10 and one trait', (_id, { stats, trait }) => {
    for (const k of STAT_KEYS) {
      expect(Number.isInteger(stats[k])).toBe(true);
      expect(stats[k]).toBeGreaterThanOrEqual(1);
      expect(stats[k]).toBeLessThanOrEqual(10);
    }
    expect(STAT_KEYS.reduce((sum, k) => sum + stats[k], 0)).toBe(STAT_TOTAL);
    const [key, ...more] = Object.keys(trait.rule) as (keyof TraitRules)[];
    expect(more).toEqual([]);
    expect(trait.rule[key]).not.toBe(NEUTRAL[key]);
    expect(trait.text.length).toBeLessThan(70);
  });

  it('gives no two riders the same trait', () => {
    expect(new Set(Object.values(RIDERS).map((r) => Object.keys(r.trait.rule)[0])).size).toBe(SKINS.length);
  });

  it('keeps Teta and Original exactly at the feel the game was tuned to', () => {
    for (const id of ['teta', 'original']) for (const k of FACTORS) expect(tuningOf(id)[k]).toBe(1);
    expect(tune(even)).toEqual(NEUTRAL);
  });

  it('stays within an eighth of that feel at the very ends', () => {
    const least = tune({ speed: 1, pop: 1, spin: 1, balance: 1, flow: 1 }), most = tune({ speed: 10, pop: 10, spin: 10, balance: 10, flow: 10 });
    for (const k of FACTORS) {
      expect(least[k]).toBeGreaterThanOrEqual(0.875);
      expect(least[k]).toBeLessThan(1);
      expect(most[k]).toBeGreaterThan(1);
      expect(most[k]).toBeLessThanOrEqual(1.125);
    }
  });

  it('falls back to Original for a rider it does not know', () => expect(sheetOf('gone')).toBe(RIDERS.original));
});

describe('stats on the board', () => {
  it('speed sets the top speed', () => {
    expect(topSpeed(NEUTRAL)).toBeCloseTo(15, 1);
    expect(topSpeed(tuningOf('bigfoot'))).toBeCloseTo(16.5, 1);
    expect(topSpeed(tuningOf('killer'))).toBeCloseTo(13.875, 1);
  });

  it('pop sets how high an ollie goes, in proportion', () => {
    const base = ollie(NEUTRAL).height;
    expect(ollie(tuningOf('alien')).height / base).toBeCloseTo(1.1, 1);
    expect(ollie(tuningOf('bear')).height / base).toBeCloseTo(0.925, 1);
    expect(ollie(tuningOf('alien')).height).toBeGreaterThan(ollie(tuningOf('bear')).height + 0.15);
  });

  it('spin sets the turn rate, and everybody still gets a 360 out of a flat ollie', () => {
    expect(ollie(tuningOf('clown')).spun).toBeGreaterThan(ollie(tuningOf('bigfoot')).spun);
    for (const id of Object.keys(RIDERS)) expect(ollie(tuningOf(id)).spun, id).toBeGreaterThan(Math.PI * 2 * 11 / 12);
  });

  it('balance slows the needle, and the shakiest rider can still hold it with human reactions', () => {
    const lasts = (rider: RiderTuning) => {
      const b = new ManualBalance(() => 0.9);
      b.start();
      let t = 0;
      while (!b.update(DT, 0, rider)) t += DT;
      return t;
    };
    expect(lasts(tuningOf('bear'))).toBeGreaterThan(lasts(NEUTRAL));
    expect(lasts(tuningOf('clown'))).toBeLessThan(lasts(NEUTRAL));
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 50; run++) {
      const b = new ManualBalance(random), seen: number[] = [];
      b.start();
      for (let i = 0; i < 300; i++) {
        seen.push(b.value);
        const v = seen[Math.max(0, seen.length - 22)];
        expect(b.update(DT, v > 0.2 ? -1 : v < -0.2 ? 1 : 0, tuningOf('clown'))).toBe(false);
      }
    }
  });

  it('flow holds a combo open longer and fills the special meter faster, but never in one combo', () => {
    const open = (flow: number) => { const w = new ComboWindow(); w.update(DT, true, true, flow); let t = 0; while (!w.update(0.005, true, false, flow)) t += 0.005; return t; };
    expect(open(tuningOf('doctor').flow)).toBeGreaterThan(open(1));
    expect(open(tuningOf('alien').flow)).toBeLessThan(open(1));
    const fill = (flow: number, ids: string[]) => { const m = new SpecialMeter(); m.bank(ids, flow); return m.value; };
    expect(fill(tuningOf('doctor').flow, ['kickflip'])).toBeGreaterThan(fill(1, ['kickflip']));
    expect(fill(1.125, ['mctwist', 'darkslide', 'spin_900'])).toBe(0.5);
  });

  it('a combo bar never reads over full when the rider changes while it runs', () => {
    const w = new ComboWindow();
    w.update(DT, true, true, 1.1);
    w.update(DT, true, false, 0.9);
    expect(w.ratio).toBeLessThanOrEqual(1);
  });
});

describe('traits', () => {
  const at: LandingSnapshot = { flipProgress: null, grabHeld: false, spinResidualDeg: 0, dropHeight: 0.5, crouched: false };
  const clean = (s: Partial<LandingSnapshot>, id: string) => judgeLanding({ ...at, ...s }, tuningOf(id)).clean;

  it('Punk lands further off, Firefighter from higher, Sheriff earlier', () => {
    expect([clean({ spinResidualDeg: 38 }, 'punk'), clean({ spinResidualDeg: 38 }, 'teta'), clean({ spinResidualDeg: 45 }, 'punk')]).toEqual([true, false, false]);
    expect([clean({ dropHeight: 5.5 }, 'firefighter'), clean({ dropHeight: 5.5 }, 'teta'), clean({ dropHeight: 7 }, 'firefighter')]).toEqual([true, false, false]);
    expect([clean({ flipProgress: 0.78 }, 'sheriff'), clean({ flipProgress: 0.78 }, 'teta'), clean({ flipProgress: 0.6 }, 'sheriff')]).toEqual([true, false, false]);
  });

  it('Bigfoot takes a faster hit from a wall, but not any hit', () => {
    expect(judgeWallHit(12, 0, tuningOf('bigfoot'))).toBeNull();
    expect(judgeWallHit(12, 0, tuningOf('teta'))).toBe('wall');
    expect(judgeWallHit(15, 0, tuningOf('bigfoot'))).toBe('wall');
  });

  it('Teta keeps half the meter in a fall, but still has to fill it again', () => {
    const m = new SpecialMeter();
    for (let i = 0; i < 4; i++) m.bank(['mctwist', 'darkslide']);
    m.bail(tuningOf('teta').meterKept);
    expect(m.value).toBe(0.5);
    expect(m.ready).toBe(false);
    m.bail(tuningOf('jiddo').meterKept);
    expect(m.value).toBe(0);
  });

  it('Jiddo starts a manual with a needle that stays put, and then it tips', () => {
    const b = new ManualBalance(() => 0.9);
    b.start(0, tuningOf('jiddo').manualCalm);
    const from = b.value;
    for (let i = 0; i < 55; i++) b.update(DT, 0);
    expect(b.value).toBe(from);
    let fell = false;
    for (let i = 0; i < 600 && !fell; i++) fell = b.update(DT, 0);
    expect(fell).toBe(true);
  });

  it('Doctor tires slower on a long hold', () => {
    const lasts = (tiring: number) => { const b = new ManualBalance(() => 0.7); b.start(2); let t = 0; while (!b.update(DT, 0, { balance: 1, tiring })) t += DT; return t; };
    expect(lasts(tuningOf('doctor').tiring)).toBeGreaterThan(lasts(1));
  });

  it('Killer rolls about twice as far', () => {
    const rolls = (rule: Partial<TraitRules>) => {
      const s = onFlat(tune(even, rule));
      for (let i = 0; i < 90; i++) s.update(DT, { ...IDLE, forward: true });
      const from = s.feet.z, v = s.speed;
      for (let i = 0; i < 60 * 90 && s.speed > v / 2; i++) s.update(DT, IDLE);
      return Math.abs(s.feet.z - from);
    };
    expect(rolls(RIDERS.killer.trait.rule) / rolls({})).toBeCloseTo(2, 0);
  });
});

describe('changing rider while riding', () => {
  it('never breaks the ride, whenever it happens', () => {
    const ids = Object.keys(RIDERS), s = onFlat(NEUTRAL);
    let i = 0;
    for (let f = 0; f < 1800; f++) {
      if (f % 7 === 0) s.rider = tuningOf(ids[i++ % ids.length]);
      s.update(DT, { ...IDLE, forward: true, ollieHeld: f % 60 > 30, spinLeft: f % 60 < 20 });
      s.consumeLanding() && s.landClean(0);
      expect(Number.isFinite(s.speed + s.feet.y + s.feet.z)).toBe(true);
      expect(s.speed).toBeLessThan(16.6);
      expect(s.feet.y).toBeGreaterThan(-0.05);
    }
  });

  it('leaves the title demo landing its flips, whoever stands there', () => {
    for (const id of Object.keys(RIDERS)) {
      const s = onFlat(tuningOf(id)), demo = new TitleDemo(s);
      for (let f = 0; f < 60 * 30; f++) {
        const landing = s as unknown as { pendingLanding: { snapshot: LandingSnapshot } | null };
        demo.update(DT);
        if (landing.pendingLanding) expect(judgeLanding(landing.pendingLanding.snapshot, s.rider).clean).toBe(true);
      }
      expect(s.isGrounded || s.feet.y > 0).toBe(true);
    }
  });
});

describe('traits off the flat', () => {
  function world(add: (w: CANNON.World) => void): CANNON.World {
    const w = new CANNON.World();
    const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
    ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    w.addBody(ground);
    add(w);
    for (const b of w.bodies) b.aabbNeedsUpdate = true;
    return w;
  }

  it('Alien stays longer above a quarter pipe', () => {
    const air = (rule: Partial<TraitRules>) => {
      const w = world((w) => { new QuarterPipe({ position: new THREE.Vector3(0, 0, -8), width: 6, height: 2.5, rotation: Math.PI / 2 }, w); });
      const s = new Skater(w, { x: 0.03, y: 0.9, z: 14 });
      s.rider = tune(even, rule);
      let t = 0;
      for (let i = 0; i < 900; i++) {
        s.update(DT, { ...IDLE, forward: true });
        if (s.isAirborne) t += DT;
        if (t > 0 && s.isGrounded) return t;
      }
      return 0;
    };
    expect(air(RIDERS.alien.trait.rule)).toBeGreaterThan(air({}) * 1.05);
  });

  it('Bear holds on to a wall longer', () => {
    const ridden = (rule: Partial<TraitRules>) => {
      const w = world((w) => {
        const wall = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(0.5, 4, 60)) });
        wall.position.set(-0.5, 4, 0);
        w.addBody(wall);
      });
      const s = new Skater(w, { x: 0.7, y: 0.9, z: -40 });
      s.reset({ x: 0.7, y: 0, z: -40 }, 0);
      s.rider = tune(even, rule);
      for (let i = 0; i < 90; i++) s.update(DT, { ...IDLE, forward: true });
      for (let i = 0; i < 30; i++) s.update(DT, { ...IDLE, ollieHeld: true });
      let riding = 0;
      do { s.update(DT, { ...IDLE, wallHeld: true }); if (s.wallRiding) riding++; } while (s.isAirborne);
      return riding;
    };
    expect(ridden({})).toBeGreaterThan(20);
    expect(ridden(RIDERS.bear.trait.rule)).toBeGreaterThan(ridden({}) * 1.1);
  });

  it('Street keeps more speed on a grind, and Original can revert later', () => {
    const grind = (rule: Partial<TraitRules>) => {
      const s = onFlat(tune(even, rule));
      for (let i = 0; i < 120; i++) s.update(DT, { ...IDLE, forward: true });
      s.startGrind('fifty_fifty', { position: s.feet, yaw: s.yaw });
      for (let i = 0; i < 60; i++) s.update(DT, IDLE);
      return s.speed;
    };
    expect(grind(RIDERS.street.trait.rule)).toBeGreaterThan(grind({}));
    expect(tuningOf('original').revertLate).toBeGreaterThan(1);
  });
});
