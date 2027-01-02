import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Opening } from '@/ui/Opening';

const rider = new THREE.Vector3(150, 0, 0);
/** Runs it until it ends; the title's own camera stands at the same place every frame */
function film(whole: boolean) {
  const ended = vi.fn(), o = new Opening(ended), cam = new THREE.PerspectiveCamera(45, 16 / 9), home = new THREE.Vector3(153, 0.75, 3);
  const steps: number[] = [], last = new THREE.Vector3();
  o.start(whole);
  let t = 0;
  for (; o.on && t < 30; t += 1 / 60) {
    cam.position.copy(home);
    cam.lookAt(rider);
    last.copy(cam.position);
    o.update(1 / 60, cam, rider);
    steps.push(cam.position.distanceTo(home));
  }
  return { ended, t, steps, cam, home };
}

describe('Opening', () => {
  it('shows the town first to who has never been here, and lands on the title', () => {
    const { ended, t, steps, cam, home } = film(true);
    expect(ended).toHaveBeenCalledOnce();
    expect(t).toBeGreaterThan(9);
    expect(t).toBeLessThan(12);
    expect(steps[0]).toBeGreaterThan(80);
    expect(cam.position.distanceTo(home)).toBeLessThan(0.01);
  });

  it('is short for everybody else, and lands without a jump', () => {
    const { t, steps } = film(false);
    expect(t).toBeLessThan(4);
    for (let i = 1; i < steps.length; i++) expect(Math.abs(steps[i] - steps[i - 1])).toBeLessThan(0.5);
  });

  it('ends at once when asked, and only once', () => {
    const ended = vi.fn(), o = new Opening(ended);
    o.start(true);
    o.end();
    o.end();
    expect(o.on).toBe(false);
    expect(o.settled).toBe(1);
    expect(ended).toHaveBeenCalledOnce();
  });
});
