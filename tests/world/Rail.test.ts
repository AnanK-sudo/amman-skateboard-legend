import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Rail } from '@/world/objects/Rail';
import { groundBelow } from '@/player/physicsRays';
import { Skater, type SkaterInput } from '@/player/Skater';
import { Walker } from '@/player/Walker';
import { Board } from '@/player/board/Board';

const ride: SkaterInput = { forward: true, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
/** Every rail height the zones use, measured from what the rail stands on */
const HEIGHTS = [0.35, 0.45, 0.5, 0.55, 0.6, 0.7, 0.8, 1.1];

function world(): CANNON.World {
  const w = new CANNON.World();
  const g = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  g.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  w.addBody(g);
  return w;
}

describe('Rail', () => {
  it('stands on its position, with the top of the pipe on the grind line', () => {
    const rail = new Rail({ position: new THREE.Vector3(3, 1.5, -2), length: 6, height: 0.6 }, world());
    rail.mesh.updateMatrixWorld(true);
    const pipe = new THREE.Box3().setFromObject(rail.mesh.children[0], true);
    const [, ...parts] = rail.mesh.children.map((p) => new THREE.Box3().setFromObject(p));
    // Each post is followed by the foot it is bolted down with
    const posts = parts.filter((_, i) => i % 2 === 0), feet = parts.filter((_, i) => i % 2 === 1);
    expect(rail.grindPath.start.y).toBeCloseTo(2.1);
    expect(pipe.max.y).toBeCloseTo(2.1);
    expect(posts).toHaveLength(2);
    expect(feet).toHaveLength(2);
    for (const f of feet) {
      expect(f.min.y).toBeCloseTo(1.5);
      expect(f.max.y).toBeLessThan(1.52);
    }
    for (const p of posts) {
      expect(p.min.y).toBeCloseTo(1.5);
      expect(p.max.y).toBeGreaterThan(pipe.min.y);
      expect(p.max.y).toBeLessThanOrEqual(2.1);
    }
  });

  it.each([0, 0.35, Math.PI / 2])('is solid along its grind line, turned %f', (rotation) => {
    const w = world();
    const { start, end } = new Rail({ position: new THREE.Vector3(3, 0.2, -2), length: 6, height: 0.6, rotation }, w).grindPath;
    w.step(1 / 60);
    for (const t of [0.05, 0.3, 0.71, 0.95]) {
      const p = start.clone().lerp(end, t);
      expect(groundBelow(w, p.x, p.z, 5)).toBeCloseTo(0.8);
    }
  });

  it.each(HEIGHTS)('stops a rider who rolls into it without grinding, %f m tall', (height) => {
    for (let i = 0; i < 8; i++) {
      const w = world();
      new Rail({ position: new THREE.Vector3(0, 0, 0), length: 8, height }, w);
      w.step(1 / 60);
      // Heading -Z from a spread of distances, so no frame happens to line up with the pipe
      const skater = new Skater(w, { x: 0.03, y: 0.9, z: 5 + i * 0.03 });
      (skater as unknown as { _speed: number })._speed = 12;
      let hit = false;
      for (let f = 0; f < 60; f++) { skater.update(1 / 60, ride); hit ||= skater.consumeWallHit() !== null; }
      expect(hit).toBe(true);
      expect(skater.position.z).toBeGreaterThan(0.2);
      expect(skater.position.y - 0.9).toBeCloseTo(0);
    }
  });

  it.each(HEIGHTS)('stops a walker, %f m tall', (height) => {
    const w = world();
    new Rail({ position: new THREE.Vector3(0, 0, 0), length: 8, height }, w);
    w.step(1 / 60);
    const walker = new Walker();
    walker.place(new THREE.Vector3(0.03, 0, 1.5), Math.PI);
    for (let f = 0; f < 120; f++) walker.update(1 / 60, { forward: true, back: false, left: false, right: false, jog: true }, 0, w);
    expect(walker.position.z).toBeGreaterThan(0.15);
    expect(walker.position.y).toBeCloseTo(0);
  });

  it.each(HEIGHTS)('lets a loose board roll under, %f m tall', (height) => {
    const w = world();
    new Rail({ position: new THREE.Vector3(0, 0, 0), length: 8, height }, w);
    w.step(1 / 60);
    const board = new Board();
    board.launch(new THREE.Vector3(0.03, 0, 1.5), new THREE.Vector3(0, 0, -6), Math.PI, 0, false);
    for (let f = 0; f < 60; f++) { board.update(1 / 60, w); expect(board.position.y).toBeLessThan(0.05); }
    expect(board.position.z).toBeLessThan(-1);
  });
});
