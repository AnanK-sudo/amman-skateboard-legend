import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { REPLAY_VIEWS, ReplayCamera, type Shot } from '@/player/replay/ReplayCamera';

const shotAt = (x: number, z: number): Shot => ({
  middle: new THREE.Vector3(x, 0.9, z), feet: new THREE.Vector3(x, 0, z), yaw: 0, board: new THREE.Quaternion(),
  head: { at: new THREE.Vector3(x, 1.6, z), way: new THREE.Quaternion() },
});
const cam = () => new THREE.PerspectiveCamera(60, 2);
/** Where a point lands in the picture, -1 to 1 */
function seen(c: THREE.PerspectiveCamera, p: THREE.Vector3): THREE.Vector3 { c.updateMatrixWorld(true); return p.clone().project(c); }

describe('ReplayCamera', () => {
  it('has the rider in the picture from every camera but their own eyes, which look ahead', () => {
    for (const view of REPLAY_VIEWS) {
      const r = new ReplayCamera(() => null), c = cam();
      r.view = view;
      for (let i = 0; i < 60; i++) r.update(1 / 60, c, shotAt(0, i / 10), () => [new THREE.Vector3(0, 0.9, 10)]);
      if (view === 'eyes') { expect(c.getWorldDirection(new THREE.Vector3()).z).toBeGreaterThan(0.9); continue; }
      const p = seen(c, new THREE.Vector3(0, 0.9, 5.9));
      expect(Math.max(Math.abs(p.x), Math.abs(p.y)), view).toBeLessThan(0.7);
      expect(p.z).toBeLessThan(1);
    }
  });

  it('stands still on the tripod, and moves on once the rider is far away', () => {
    const r = new ReplayCamera(() => null), c = cam();
    r.view = 'tripod';
    r.update(0, c, shotAt(0, 0), () => []);
    const stood = c.position.clone();
    r.update(1 / 60, c, shotAt(0, 3), () => []);
    expect(c.position.distanceTo(stood)).toBe(0);
    r.update(1 / 60, c, shotAt(0, 40), () => []);
    expect(c.position.distanceTo(stood)).toBeGreaterThan(20);
  });

  it('puts the tripod where nothing is in the way', () => {
    // A wall along x = 1
    const r = new ReplayCamera((a, b) => ((a.x - 1) * (b.x - 1) < 0 ? 1 : null)), c = cam();
    r.view = 'tripod';
    r.update(0, c, shotAt(0, 0), () => [new THREE.Vector3(0, 0.9, 4)]);
    expect(c.position.x).toBeLessThan(1);
  });

  it('gives the picture to the hand without a jump', () => {
    const r = new ReplayCamera(() => null), c = cam(), s = shotAt(0, 0);
    r.update(0, c, s, () => []);
    const at = c.position.clone();
    r.takeOver(c, s.middle);
    r.update(0, c, s, () => []);
    expect(r.view).toBe('free');
    expect(c.position.distanceTo(at)).toBeLessThan(0.01);
    r.zoom(100);
    r.turn(0, 9);
    r.update(0, c, s, () => []);
    expect(c.position.distanceTo(s.middle)).toBeCloseTo(12);
  });
});
