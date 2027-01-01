import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ReplayTape } from '@/player/replay/ReplayTape';
import type { SkaterAnimState } from '@/player/SkaterModel';

const DT = 1 / 60;
let look: SkaterAnimState, tape: ReplayTape, car: { position: { x: number; z: number }; rotation: { y: number } };
beforeEach(() => {
  tape = new ReplayTape();
  car = { position: { x: 0, z: 0 }, rotation: { y: 3 } };
  look = {
    mode: 'riding', feet: new THREE.Vector3(), yaw: 0, speed: 5, maxSpeed: 15, isGrounded: true, shock: 0, trick: 'none', trickProgress: 0,
    pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0 }, turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null,
    spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0, bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
    board: { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
  };
});
/** Rolls along z at 5 m/s */
function ride(seconds: number, plain = true, combo = false, dt = DT): void {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    look.feet.z += 5 * dt;
    car.position.x -= 2 * dt;
    tape.record(dt, look, [car], plain, combo);
  }
}

describe('ReplayTape', () => {
  it('has nothing to show at first, then the end of the ride', () => {
    expect(tape.take()).toBeNull();
    ride(12);
    const t = tape.take()!;
    expect(t.kind).toBe('ride');
    expect(t.to - t.from).toBeCloseTo(8, 1);
  });

  it('finds a banked combo from before its take-off, and lets go of one written over', () => {
    ride(5);
    ride(0.7, false);
    ride(2, true, true);
    tape.ended('combo', 2, 900);
    ride(6);
    const t = tape.take()!;
    expect(t).toMatchObject({ kind: 'combo', links: 2, score: 900 });
    expect(t.from).toBeCloseTo(3.8, 1);
    expect(t.to).toBeCloseTo(9.1, 1);
    ride(40);
    expect(tape.take()!.kind).toBe('ride');
  });

  it('shows a combo still under way', () => {
    ride(5);
    ride(0.7, false);
    ride(1, true, true);
    const t = tape.take()!;
    expect(t.kind).toBe('combo');
    expect(t.from).toBeCloseTo(3.8, 1);
  });

  it('reads back where the rider and the cars were, at any frame rate', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 12]) {
      tape = new ReplayTape();
      look.feet.z = car.position.x = 0;
      ride(6, true, false, dt);
      const out = structuredClone({ ...look, feet: null, board: null }) as unknown as SkaterAnimState;
      out.feet = new THREE.Vector3();
      out.board = { ...look.board, position: new THREE.Vector3() };
      tape.read(4.02, out);
      expect(Math.abs(out.feet.z - 5 * 4.02)).toBeLessThan(5 * dt + 0.1);
      const was = { position: { x: 0, z: 0 }, rotation: { y: 0 } };
      tape.readCars(4.02, [was]);
      expect(Math.abs(was.position.x + 2 * 4.02)).toBeLessThan(2 * dt + 0.1);
      expect(was.rotation.y).toBe(3);
    }
  });

  it('keeps to one side of a jump across town', () => {
    ride(5);
    ride(0.7, false);
    tape.ended('fall');
    look.mode = 'bailing';
    look.bail = { fall: 'stumble', side: 1, fallT: 0.1, getupT: null };
    ride(0.6, false);
    expect(tape.fallStart(tape.now)).toBeCloseTo(5.7, 1);
    look.mode = 'riding';
    look.bail = null;
    look.feet.x += 200;
    tape.cut();
    ride(3);
    const t = tape.take()!;
    expect(t.kind).toBe('fall');
    expect(t.to).toBeCloseTo(6.3, 1);
    expect(tape.fallStart(2)).toBeNull();
  });
});
