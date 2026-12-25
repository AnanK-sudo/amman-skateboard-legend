import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { groundBelow } from '@/player/physicsRays';
import { Handrail } from '@/world/objects/Handrail';
import { Pyramid } from '@/world/objects/Pyramid';
import { Rollers } from '@/world/objects/Rollers';
import { Transition, copingLine } from '@/world/objects/Transition';

function world(): CANNON.World {
  const w = new CANNON.World();
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  ground.aabbNeedsUpdate = true;
  w.addBody(ground);
  return w;
}

describe('copingLine', () => {
  it('rounds a corner without leaving its radius', () => {
    const line = copingLine([{ x: 0, z: 0 }, { x: 10, z: 0, r: 3 }, { x: 10, z: 10 }]);
    expect(line[0]).toMatchObject({ x: 0, z: 0 });
    expect(line[line.length - 1]).toMatchObject({ x: 10, z: 10 });
    for (const p of line.slice(1, -1)) expect(Math.hypot(p.x - 7, p.z - 3)).toBeCloseTo(3);
    for (const p of line) expect(Math.hypot(p.nx, p.nz)).toBeCloseTo(1);
  });
});

describe('Transition', () => {
  it('climbs from the floor to a flat deck at its height', () => {
    const w = world();
    // Coping along +X: the deck is on its left, toward -Z, and the face falls toward +Z
    new Transition({ coping: [{ x: -5, z: 0 }, { x: 5, z: 0 }], height: 2, deck: [[5, -2], [-5, -2]] }, w);
    const at = (z: number) => groundBelow(w, 0.13, z, 6)!;
    expect(at(-0.6)).toBeCloseTo(2);
    expect(at(6)).toBeCloseTo(0);
    const face = [0.1, 0.4, 0.8, 1.2, 1.6].map(at);
    for (let i = 1; i < face.length; i++) expect(face[i]).toBeLessThan(face[i - 1]);
    expect(face[0]).toBeGreaterThan(1);
  });
});

describe('Pyramid', () => {
  it('has a flat top and falls away on all four sides', () => {
    const w = world();
    new Pyramid({ position: new THREE.Vector3(2, 0, 1), width: 8, depth: 6, height: 1, topWidth: 3, topDepth: 2 }, w);
    const at = (x: number, z: number) => groundBelow(w, 2 + x, 1 + z, 5)!;
    expect(at(0.3, 0.2)).toBeCloseTo(1);
    for (const [x, z] of [[2.75, 0.1], [-2.75, 0.1], [0.1, 2], [0.1, -2]]) expect(at(x, z)).toBeCloseTo(0.5);
    expect(at(4.5, 0.1)).toBeCloseTo(0);
  });
});

describe('Rollers', () => {
  it('goes up and down once for each roller', () => {
    const w = world();
    new Rollers({ position: new THREE.Vector3(0, 0, 0), count: 3, spacing: 4, height: 0.6, width: 4 }, w);
    const at = (x: number) => groundBelow(w, x, 0.07, 5)!;
    for (const x of [-4, 0, 4]) expect(at(x + 0.001)).toBeCloseTo(0.6, 1);
    for (const x of [-2, 2]) expect(at(x + 0.001)).toBeLessThan(0.1);
  });
});

describe('Handrail', () => {
  it('is solid along a grind line that runs from one end to the other', () => {
    const w = world(), from = new THREE.Vector3(0, 2, 0), to = new THREE.Vector3(0, 0.8, 4);
    const rail = new Handrail({ from, to, floor: () => 0 }, w).mesh.userData.grindPath as { start: THREE.Vector3; end: THREE.Vector3 };
    expect(rail.start.distanceTo(from)).toBeCloseTo(0);
    expect(rail.end.distanceTo(to)).toBeCloseTo(0);
    for (const t of [0.1, 0.5, 0.9]) {
      const p = from.clone().lerp(to, t);
      expect(groundBelow(w, p.x, p.z, 5)! - p.y).toBeCloseTo(0, 1);
    }
  });
});
