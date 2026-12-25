import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import type { SkaterAnimState } from '@/player/SkaterModel';
import { C, FLAG, WIDTH, between, readRow, writeRow } from '@/player/ghost/channels';
import { ORIGIN, look } from './look';

const deg = THREE.MathUtils.degToRad;
const at = (x: number, y = 0, z = 0) => new THREE.Vector3(ORIGIN.x + x, y, ORIGIN.z + z);

/** Two samples and the way from one to the other */
function pair(a: Partial<SkaterAnimState>, b: Partial<SkaterAnimState>, cut = false) {
  const words = [''];
  const word = (t: string) => (words.includes(t) ? words.indexOf(t) : words.push(t) - 1);
  const ra = new Float64Array(WIDTH), rb = new Float64Array(WIDTH), out = new Float64Array(WIDTH);
  writeRow(ra, look(a), 100, ORIGIN, word);
  writeRow(rb, look(b), 300, ORIGIN, word);
  if (cut) rb[C.flags] |= FLAG.cut;
  return (f: number) => {
    between(ra, rb, f, out);
    const s = look();
    readRow(out, words, ORIGIN, s);
    return s;
  };
}

describe('between two samples of a ghost', () => {
  it('moves in a straight line', () => {
    const s = pair({ feet: at(0), speed: 4 }, { feet: at(1, 0.5), speed: 6 })(0.25);
    expect(s.feet.x).toBeCloseTo(ORIGIN.x + 0.25);
    expect(s.feet.y).toBeCloseTo(0.125);
    expect(s.speed).toBeCloseTo(4.5);
  });

  it('turns the short way round, over the seam too', () => {
    const facing = (from: number, to: number) => { const y = pair({ yaw: from }, { yaw: to })(0.5).yaw; return new THREE.Vector2(Math.sin(y), Math.cos(y)); };
    expect(facing(deg(170), deg(-170)).y).toBeCloseTo(-1);
    expect(facing(deg(-10), deg(10)).y).toBeCloseTo(1);
    expect(facing(deg(350), deg(370)).y).toBeCloseTo(1);
    // Turned on past a full circle between the frames is no reason to unwind
    expect(facing(deg(5), deg(5 + 720)).y).toBeCloseTo(Math.cos(deg(5)));
  });

  it('runs a trick forward, but never blends one trick into the next', () => {
    expect(pair({ trick: 'kickflip', trickProgress: 0.2 }, { trick: 'kickflip', trickProgress: 0.4 })(0.5).trickProgress).toBeCloseTo(0.3);
    expect(pair({ trick: 'kickflip', trickProgress: 0.9 }, { trick: 'heelflip', trickProgress: 0.1 })(0.5)).toMatchObject({ trick: 'kickflip', trickProgress: 0.9 });
    // The same trick a second time
    expect(pair({ trick: 'kickflip', trickProgress: 0.9 }, { trick: 'kickflip', trickProgress: 0.1 })(0.5).trickProgress).toBeCloseTo(0.9);
  });

  it('waits at the old place for a teleport or a retry, then is there', () => {
    const far = pair({ feet: at(0), yaw: 1 }, { feet: at(40), yaw: 2 });
    expect(far(0.99).feet.x).toBeCloseTo(ORIGIN.x);
    expect(far(0.99).yaw).toBeCloseTo(1, 2);
    const close = pair({ feet: at(0) }, { feet: at(1.5) });
    expect(close(0.5).feet.x).toBeCloseTo(ORIGIN.x + 0.75);
    const retry = pair({ feet: at(0) }, { feet: at(1.5) }, true);
    expect(retry(0.99).feet.x).toBeCloseTo(ORIGIN.x);
  });

  it('does not unwind the spin of a half turn when the landing swaps the stance', () => {
    const land = pair({ isGrounded: false, spinAngle: deg(175), feet: at(0, 0.2) }, { fakie: true, spinAngle: 0, feet: at(0.5) });
    expect(land(0.9).spinAngle).toBeCloseTo(deg(175), 1);
    expect(land(0.9).fakie).toBe(false);
  });

  it('has no needle halfway between one and none', () => {
    expect(pair({ manualBalance: null }, { manualBalance: 0.8 })(0.5).manualBalance).toBeNull();
    expect(pair({ manualBalance: -0.2 }, { manualBalance: 0.2 })(0.5).manualBalance).toBeCloseTo(0);
  });

  it('does not drag the loose board from nowhere when the rider falls', () => {
    const board = { position: at(4), yaw: 1, pitch: 0, roll: 0, wheelsUp: false, speed: 1 };
    const s = pair({ feet: at(4) }, { feet: at(4.2), mode: 'bailing', bail: { fall: 'stumble', side: 1, fallT: 0.1, getupT: null }, board })(0.5);
    expect(s.mode).toBe('riding');
  });
});
