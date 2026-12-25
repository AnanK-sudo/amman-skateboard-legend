import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Ledge } from '@/world/objects/Ledge';
import { GrindDetector } from '@/player/GrindDetector';

const linesOf = (ledge: Ledge) => {
  const out: { start: THREE.Vector3; end: THREE.Vector3 }[] = [];
  ledge.mesh.traverse((o) => { if (o.userData.grindPath) out.push(o.userData.grindPath); });
  return out;
};

describe('Ledge', () => {
  it.each([0, 0.7, Math.PI / 2])('is ground on the steel of either edge, not down the middle, turned %f', (rotation) => {
    const ledge = new Ledge({ position: new THREE.Vector3(3, 1, -2), length: 6, height: 0.4, width: 0.6, rotation }, new CANNON.World());
    ledge.mesh.updateMatrixWorld(true);
    const lines = linesOf(ledge);
    expect(lines).toHaveLength(2);
    const sides = lines.map(({ start, end }) => {
      const a = ledge.mesh.worldToLocal(start.clone()), b = ledge.mesh.worldToLocal(end.clone());
      expect(start.y).toBeCloseTo(1.4);
      expect(a.distanceTo(b)).toBeCloseTo(6);
      expect(a.z).toBeCloseTo(b.z);
      expect(Math.abs(a.z)).toBeGreaterThan(0.22);
      expect(Math.abs(a.z)).toBeLessThan(0.3);
      return Math.sign(a.z);
    });
    expect(sides.sort()).toEqual([-1, 1]);
  });

  it('gives the edge the rider came from', () => {
    const ledge = new Ledge({ position: new THREE.Vector3(), length: 6, height: 0.4, width: 0.6 }, new CANNON.World());
    for (const side of [-1, 1]) {
      const grinds = new GrindDetector();
      for (const grindPath of linesOf(ledge)) grinds.register({ grindPath });
      const at = grinds.update(new THREE.Vector3(-1, 0.6, side * 0.5), true, 1 / 60, { yaw: Math.PI / 2, speed: 5, ready: true });
      expect(Math.sign(at!.position.z)).toBe(side);
    }
  });
});
