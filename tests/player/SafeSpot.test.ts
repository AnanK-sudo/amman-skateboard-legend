import { expect, it } from 'vitest';
import { SafeSpot } from '@/player/SafeSpot';

it('goes back about two seconds, at the speed the rider got up to', () => {
  const s = new SafeSpot({ x: 0, y: 0, z: 0, yaw: 0 });
  expect(s.spot.speed).toBeUndefined();
  for (let i = 0; i < 8; i++) s.update(0.5, { isGrounded: true, onRamp: false, grindType: null, slopePitch: 0, feet: { x: 0, y: 0, z: i * 3 }, yaw: 0, speed: i } as never);
  expect(s.spot).toMatchObject({ z: 9, speed: 7 });
});
