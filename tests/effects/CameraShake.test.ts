import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { CameraShake } from '@/effects/CameraShake';

/** How far a shake of this strength turns the view, frame by frame, over half a second */
function turns(strength: number, dt = 1 / 60): number[] {
  const shake = new CameraShake(), out: number[] = [];
  shake.trigger(0.4);
  for (let t = 0; t < 0.5; t += dt) {
    const cam = new THREE.PerspectiveCamera();
    shake.apply(dt, cam, strength);
    out.push(cam.quaternion.angleTo(new THREE.Quaternion()));
  }
  return out;
}

describe('CameraShake', () => {
  it('tips the view a little, and settles', () => {
    const t = turns(1);
    expect(Math.max(...t)).toBeGreaterThan(0.003);
    expect(Math.max(...t)).toBeLessThan(0.05);
    expect(t[t.length - 1]).toBeLessThan(0.003);
  });

  it('leaves the camera alone at no strength', () => {
    expect(Math.max(...turns(0))).toBe(0);
  });

  it('moves along a smooth line: small steps at a high frame rate', () => {
    const t = turns(1, 1 / 240);
    for (let i = 1; i < t.length; i++) expect(Math.abs(t[i] - t[i - 1])).toBeLessThan(0.012);
  });
});
