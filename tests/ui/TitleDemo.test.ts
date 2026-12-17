import { describe, it, expect } from 'vitest';
import * as CANNON from 'cannon-es';
import { TitleDemo } from '@/ui/TitleDemo';
import { Skater } from '@/player/Skater';
import { TRICKS } from '@/player/tricks/catalog';

describe('TitleDemo', () => {
  it('flips on the spot, over and over, with different tricks', () => {
    const world = new CANNON.World();
    world.addBody(new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(20, 0.5, 20)), position: new CANNON.Vec3(0, -0.5, 0) }));
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 }), demo = new TitleDemo(skater), seen: string[] = [];
    let last = 'none';
    for (let i = 0; i < 60 * 40; i++) {
      demo.update(1 / 60);
      if (skater.trick !== last && TRICKS[skater.trick]?.family === 'flip') seen.push(skater.trick);
      last = skater.trick;
    }
    expect(seen.length).toBeGreaterThanOrEqual(7);
    expect(new Set(seen).size).toBe(7);
    expect(Math.hypot(skater.feet.x, skater.feet.z)).toBeLessThan(0.1);
  });
});
