import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { GrindDetector } from '@/player/GrindDetector';
import { copingLine } from '@/world/objects/Transition';
import { ZONE_BUILDERS, builtZone } from './rideZone';

describe('grind lines', () => {
  it.each(Object.keys(ZONE_BUILDERS))('%s: every line goes somewhere', (id) => {
    for (const { start, end } of builtZone(id).lines) {
      expect([...start.toArray(), ...end.toArray()].every(Number.isFinite)).toBe(true);
      expect(start.distanceTo(end), `at ${start.toArray()}`).toBeGreaterThan(0.05);
    }
  });

  it.each(Object.keys(ZONE_BUILDERS))('%s: F never moves the rider further than the board can reach', (id) => {
    const lines = builtZone(id).lines, feet = new THREE.Vector3();
    for (let x = -45; x <= 45; x += 3) for (let z = -45; z <= 45; z += 3) for (const yaw of [0, 2]) {
      const grinds = new GrindDetector();
      for (const grindPath of lines) grinds.register({ grindPath });
      const p = grinds.update(feet.set(x, 0, z), true, 1 / 60, { yaw, speed: 8, ready: true });
      if (p) expect(p.position.distanceTo(feet), `from ${x}, ${z}`).toBeLessThan(1.5);
    }
  });

  it('a coping that is a full circle has no empty piece where its corners meet', () => {
    const line = copingLine([{ x: -1.5, z: -1.5, r: 1.5 }, { x: -1.5, z: 1.5, r: 1.5 }, { x: 1.5, z: 1.5, r: 1.5 }, { x: 1.5, z: -1.5, r: 1.5 }], true);
    for (let i = 1; i < line.length; i++) expect(Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z)).toBeGreaterThan(0.05);
    expect(line[line.length - 1].x).toBeCloseTo(line[0].x);
    expect(line[line.length - 1].z).toBeCloseTo(line[0].z);
  });
});
