import { describe, expect, it } from 'vitest';
import * as CANNON from 'cannon-es';
import { Skater, type SkaterInput } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';
import { LaunchRamp } from '@/world/objects/LaunchRamp';
import * as THREE from 'three';

const IDLE: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const DT = 1 / 60;

/** Flip held for so long, let go, and Flip again so many seconds later. Plays on for a moment, as the second may come after the landing */
function twice(held: number, gap: number, second: string, aimed: boolean, ramp = false): { tricks: string[]; fell: boolean; inAir: boolean } {
  const world = new CANNON.World(), ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  world.addBody(ground);
  if (ramp) new LaunchRamp({ position: new THREE.Vector3(), width: 4, height: 1.2, rotation: Math.PI / 2 }, world);
  const s = new Skater(world, { x: 0, y: 0.9, z: 0 }), hold = Math.max(1, Math.round(held / DT));
  s.reset({ x: 0, y: 0, z: ramp ? 4.5 : 0 }, ramp ? Math.PI : 0, 9);
  const tricks: string[] = [];
  let at = -1, inAir = false, pressed = false, started = false, frames = 0;
  if (!ramp) s.update(DT, IDLE);
  for (let i = 0; i < 260; i++) {
    if (!ramp && i > 2) started = true;
    if (!started && s.slopePitch > 0.15 && s.feet.y > 0.5) started = true;
    const down = started && frames++ < hold;
    s.update(DT, { ...IDLE, flipHeld: down ? 'kickflip' : null });
    if (at < 0 && started && !down) at = i;
    if (!pressed && at >= 0 && i - at >= Math.round(gap / DT)) { pressed = true; inAir = s.isAirborne; if (inAir) s.pressFlip(second, aimed); }
    const l = s.consumeLanding();
    if (!l) continue;
    tricks.push(...l.airTricks);
    if (!judgeLanding(l.snapshot).clean) return { tricks, fell: true, inAir };
    s.landClean(l.halfTurns);
  }
  return { tricks, fell: false, inAir };
}

const HELD = [0.02, 0.1, 0.2, 0.3], GAPS = Array.from({ length: 20 }, (_, i) => 0.06 + i * 0.03);

describe('Flip pressed twice, as a player does', () => {
  for (const ramp of [false, true]) {
    it(`never falls for when it was pressed, ${ramp ? 'off a ramp' : 'on the flat'}`, () => {
      const falls: string[] = [];
      for (const held of HELD) for (const gap of GAPS) for (const [id, aimed] of [['kickflip', false], ['heelflip', true]] as const) if (twice(held, gap, id, aimed, ramp).fell) falls.push(`${id} ${held} ${gap.toFixed(2)}`);
      expect(falls).toEqual([]);
    });

    it(`always gives the second flip, in this jump or the next, ${ramp ? 'off a ramp' : 'on the flat'}`, () => {
      const lost: string[] = [];
      for (const held of HELD) for (const gap of GAPS) { const r = twice(held, gap, 'heelflip', true, ramp); if (r.inAir && !r.tricks.includes('heelflip')) lost.push(`${held} ${gap.toFixed(2)}`); }
      expect(lost).toEqual([]);
    });
  }

  it('lands a flip, or two, thrown anywhere before a ramp, on it or off it, and never ignores the second', () => {
    const falls: string[] = [], lost: string[] = [];
    for (const speed of [6, 8]) for (const hold of [4, 12]) for (let from = 5; from > -1.4; from -= 0.3) for (const [second, aimed] of [[null, false], ['kickflip', false], ['heelflip', true]] as const) {
      const world = new CANNON.World(), ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
      ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
      world.addBody(ground);
      new LaunchRamp({ position: new THREE.Vector3(), width: 4, height: 1.25, rotation: Math.PI / 2 }, world);
      const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
      s.reset({ x: 0, y: 0, z: from + (hold + 3) * speed * DT }, Math.PI, speed);
      const tricks: string[] = [];
      let asked = false;
      for (let i = 0; i < 160; i++) {
        s.update(DT, { ...IDLE, flipHeld: i > 2 && i < 3 + hold ? 'kickflip' : null });
        if (second && i === hold + 11 && s.isAirborne) { asked = true; s.pressFlip(second, aimed); }
        const l = s.consumeLanding();
        if (!l) continue;
        if (!judgeLanding(l.snapshot).clean) { falls.push(`${speed} ${hold} ${from.toFixed(1)} ${second}`); asked = false; break; }
        tricks.push(...l.airTricks);
        s.landClean(l.halfTurns);
      }
      if (asked && tricks.length < 2 && !tricks.includes('kickflip_2')) lost.push(`${speed} ${hold} ${from.toFixed(1)} ${second}`);
    }
    expect(falls).toEqual([]);
    expect(lost).toEqual([]);
  });
});
