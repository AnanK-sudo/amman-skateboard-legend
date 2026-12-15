import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { slopeAccel, takeoffVelocity, equivalentDrop, SLOPE_GRAVITY, VERT_PITCH, PUSH_MAX_PITCH, LAUNCH_BEND } from '@/player/slope';

const deg = THREE.MathUtils.degToRad;

describe('slope maths', () => {
  it('uses the game gravity and the spec thresholds', () => {
    expect(SLOPE_GRAVITY).toBeCloseTo(9.82 * 2);
    expect(PUSH_MAX_PITCH).toBeCloseTo(deg(15));
    expect(VERT_PITCH).toBeCloseTo(deg(80));
    expect(LAUNCH_BEND).toBeCloseTo(deg(45));
  });

  it('slows a climb and speeds a descent by g sin(pitch)', () => {
    expect(slopeAccel(0)).toBeCloseTo(0);
    expect(slopeAccel(Math.PI / 6)).toBeCloseTo(-9.82);
    expect(slopeAccel(-Math.PI / 6)).toBeCloseTo(9.82);
  });

  it('carries surface speed into the air along the slope', () => {
    const v = takeoffVelocity(12, Math.PI / 6);
    expect(v.horizontal).toBeCloseTo(12 * Math.cos(Math.PI / 6));
    expect(v.vertical).toBeCloseTo(6);
  });

  it('sends vert air straight up', () => {
    const v = takeoffVelocity(8, deg(85));
    expect(v.horizontal).toBe(0);
    expect(v.vertical).toBeCloseTo(8 * Math.sin(deg(85)));
  });

  it('makes a flat landing from 2.5 m and a transition landing feel different', () => {
    const vy = -Math.sqrt(2 * SLOPE_GRAVITY * 2.5);
    expect(equivalentDrop(0, vy, 0, 0, 1, 0)).toBeCloseTo(2.5);
    // The same fall onto a 70 degree face: most of the speed runs along the surface
    expect(equivalentDrop(0, vy, 0, Math.sin(deg(70)), Math.cos(deg(70)), 0)).toBeLessThan(0.4);
  });

  it('ignores motion away from the surface', () => {
    expect(equivalentDrop(0, 3, 0, 0, 1, 0)).toBe(0);
  });
});
