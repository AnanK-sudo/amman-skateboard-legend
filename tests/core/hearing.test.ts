import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { echoOf, panOf } from '@/core/hearing';

describe('panOf', () => {
  it('puts things in the ear on the side the camera shows them', () => {
    const cam = new THREE.PerspectiveCamera();
    for (const yaw of [0, 1, 2.5, -2]) {
      cam.rotation.y = yaw;
      cam.updateMatrixWorld();
      const look = cam.getWorldDirection(new THREE.Vector3());
      // The camera's own right, 10 m out
      const right = new THREE.Vector3(10, 0, 0).applyQuaternion(cam.quaternion);
      expect(panOf(right.x, right.z, look.x, look.z)).toBeCloseTo(0.8);
      expect(panOf(-right.x, -right.z, look.x, look.z)).toBeCloseTo(-0.8);
      expect(panOf(look.x * 10, look.z * 10, look.x, look.z)).toBeCloseTo(0);
    }
  });
  it('does not flip from ear to ear as something passes through the rider', () => {
    expect(Math.abs(panOf(0.1, 0, 0, 1))).toBeLessThan(0.05);
    expect(panOf(0, 0, 0, 1)).toBe(0);
  });
});

describe('echoOf', () => {
  it('comes back later and quieter off a wall further away', () => {
    const near = echoOf(3), far = echoOf(12);
    expect(near.seconds).toBeCloseTo(0.0175, 3);
    expect(far.seconds).toBeGreaterThan(near.seconds);
    expect(far.level).toBeLessThan(near.level);
  });
  it('is silent in the open', () => {
    expect(echoOf(null).level).toBe(0);
    expect(echoOf(40).level).toBe(0);
  });
});
