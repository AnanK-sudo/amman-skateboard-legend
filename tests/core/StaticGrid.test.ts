import { describe, it, expect } from 'vitest';
import * as CANNON from 'cannon-es';
import { PhysicsWorld } from '@/core/PhysicsWorld';

function rnd(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

describe('StaticGrid', () => {
  it('finds exactly what the stock broadphase finds', () => {
    const r = rnd(7), fast = new PhysicsWorld().world, stock = new CANNON.World();
    for (const w of [fast, stock]) w.addBody(new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(300, 0.5, 300)), position: new CANNON.Vec3(0, -0.5, 0) }));
    for (let i = 0; i < 300; i++) {
      const size = [r() * 6 + 0.1, r() * 3 + 0.1, r() * 6 + 0.1], at = [r() * 300 - 150, r() * 3, r() * 300 - 150], turn = r() * 6;
      for (const w of [fast, stock]) {
        const b = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(...(size as [number, number, number]))), position: new CANNON.Vec3(...(at as [number, number, number])) });
        b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), turn);
        b.aabbNeedsUpdate = true; // the constructor already measured it, unturned
        w.addBody(b);
      }
    }
    for (let i = 0; i < 400; i++) {
      const from = new CANNON.Vec3(r() * 300 - 150, r() * 5, r() * 300 - 150);
      const to = i % 2 ? new CANNON.Vec3(from.x, -10, from.z) : new CANNON.Vec3(from.x + r() * 20 - 10, from.y, from.z + r() * 20 - 10);
      const [a, b] = [fast, stock].map((w) => { const res = new CANNON.RaycastResult(); w.raycastClosest(from, to, {}, res); return res; });
      expect(a.hasHit).toBe(b.hasHit);
      if (a.hasHit) expect(a.distance).toBeCloseTo(b.distance, 6);
    }
  });

  it('finds bodies added later, and moved ones after a refresh', () => {
    const p = new PhysicsWorld(), down = () => { const res = new CANNON.RaycastResult(); p.world.raycastClosest(new CANNON.Vec3(50, 9, 0), new CANNON.Vec3(50, -9, 0), {}, res); return res.hasHit; };
    expect(down()).toBe(false);
    const b = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(1, 1, 1)) });
    p.world.addBody(b);
    expect(down()).toBe(false);
    b.position.x = 50;
    b.aabbNeedsUpdate = true;
    p.refresh();
    expect(down()).toBe(true);
  });
});
