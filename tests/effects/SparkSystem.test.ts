import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { SparkSystem } from '@/effects/SparkSystem';

const alight = (scene: THREE.Scene) => {
  const heat = (scene.children[0] as THREE.Mesh).geometry.attributes.heat;
  let n = 0;
  for (let i = 0; i < heat.count; i += 4) if (heat.getX(i) > 0) n++;
  return n;
};

describe('SparkSystem', () => {
  it('throws as many sparks off a rail at 30 frames a second as at 240', () => {
    const at = (fps: number) => {
      const scene = new THREE.Scene(), sparks = new SparkSystem(scene);
      let sum = 0;
      for (let i = 0; i < fps * 2; i++) { sparks.grind(1 / fps, 0, 1, 0, 8, 0); sparks.update(1 / fps); if (i >= fps) sum += alight(scene); }
      return sum / fps;
    };
    const slow = at(30), fast = at(240);
    expect(slow).toBeGreaterThan(20);
    expect(Math.abs(slow - fast) / fast).toBeLessThan(0.2);
  });

  it('burns out and is not drawn any more', () => {
    const scene = new THREE.Scene(), sparks = new SparkSystem(scene);
    sparks.emit(0, 1, 0, 70);
    sparks.update(1 / 60);
    expect(alight(scene)).toBeGreaterThan(60);
    for (let i = 0; i < 60; i++) sparks.update(1 / 60);
    expect(alight(scene)).toBe(0);
    expect(scene.children[0].visible).toBe(false);
  });
});
