import { describe, it, expect } from 'vitest';
import { NearMiss, type Pass } from '@/player/city/NearMiss';
import type { VehicleState } from '@/world/traffic/Traffic';

const DT = 1 / 60;
/** A bus heading for +Z */
const bus = (over: Partial<VehicleState> = {}): VehicleState => ({ vehicle: null as never, s: 0, speed: 6, x: 0, z: 0, yaw: 0, half: 1.25, back: -6, front: 6, top: 3, ...over });

interface Ride { from: [number, number]; yaw: number; speed: number; seconds?: number; feetY?: number; each?: (m: NearMiss, n: number) => void }
function ride(vehicles: VehicleState[], { from: [x, z], yaw, speed, seconds = 5, feetY = 0, each }: Ride, m = new NearMiss()): Pass[] {
  const got: Pass[] = [];
  for (let n = 0; n < seconds / DT; n++) {
    for (const v of vehicles) { v.x += Math.sin(v.yaw) * v.speed * DT; v.z += Math.cos(v.yaw) * v.speed * DT; }
    x += Math.sin(yaw) * speed * DT;
    z += Math.cos(yaw) * speed * DT;
    each?.(m, n);
    got.push(...m.update(DT, { x, z, feetY, yaw, speed }, vehicles));
  }
  return got;
}
const HALF = 1.25 + 0.32;
const oncoming = (room: number, speed = 10): Ride => ({ from: [HALF + room, 40], yaw: Math.PI, speed });

describe('near misses', () => {
  it('pay once for going past a moving vehicle, more when closer and when faster', () => {
    const [wide] = ride([bus()], oncoming(1)), close = ride([bus()], oncoming(0.2)), [fast] = ride([bus()], oncoming(0.2, 14));
    expect(close).toHaveLength(1);
    expect(close[0].kind).toBe('side');
    expect(close[0].points).toBeGreaterThan(wide.points);
    expect(fast.points).toBeGreaterThan(close[0].points);
  });

  it('do not pay for a wide berth, a parked bus, a slow rider, or rolling along beside one', () => {
    expect(ride([bus()], oncoming(2))).toEqual([]);
    expect(ride([bus({ speed: 0 })], oncoming(0.3))).toEqual([]);
    expect(ride([bus()], oncoming(0.3, 2))).toEqual([]);
    expect(ride([bus()], { from: [HALF + 0.3, 0], yaw: 0, speed: 7, seconds: 20 })).toEqual([]);
  });

  it('do not pay when the vehicle was touched, or the rider falls within a moment', () => {
    expect(ride([bus()], oncoming(-0.1))).toEqual([]);
    let left = -1;
    const fallsAfter = (delay: number) => {
      left = -1;
      const b = bus();
      return ride([b], { ...oncoming(0.3), each: (m, n) => {
        // The rider has just come out behind it
        if (left < 0 && 40 - n * DT * 10 < b.z - 7.8) left = delay;
        if (left >= 0 && left-- === 0) m.forget();
      } });
    };
    expect(fallsAfter(3)).toEqual([]);
    expect(fallsAfter(60)).toHaveLength(1);
  });

  it('pay again for the same vehicle only after going well away', () => {
    const b = bus({ speed: 3 }), m = new NearMiss();
    expect(ride([b], { from: [HALF + 0.3, b.z + 20], yaw: Math.PI, speed: 10, seconds: 3 }, m)).toHaveLength(1);
    // Weaving in and out alongside is one pass
    let x = 0, n = 0;
    const weave: Pass[] = [];
    m.forget();
    for (let z = b.z - 8; z < b.z + 9; z += 12 * DT) {
      b.z += b.speed * DT;
      x = HALF + 0.2 + 2.2 * Math.abs(Math.sin(n++ * 0.05));
      weave.push(...m.update(DT, { x, z, feetY: 0, yaw: 0, speed: 12 }, [b]));
    }
    for (let i = 0; i < 60; i++) weave.push(...m.update(DT, { x: 30, z: 0, feetY: 0, yaw: 0, speed: 12 }, [b]));
    expect(weave).toHaveLength(1);
  });

  it('name crossing the nose, and pay more for it', () => {
    const [side] = ride([bus()], oncoming(0.3));
    const front = ride([bus()], { from: [-10, 16], yaw: Math.PI / 2, speed: 10 });
    expect(front).toHaveLength(1);
    expect(front[0].kind).toBe('front');
    expect(front[0].points).toBeGreaterThan(side.points);
    // Behind it is nothing
    expect(ride([bus()], { from: [-10, -5], yaw: Math.PI / 2, speed: 10 })).toEqual([]);
  });

  it('name going between two, once for both, and pay the most', () => {
    const queue = () => [bus({ z: 9 }), bus({ z: -9 })];
    const across = ride(queue(), { from: [-10, 6], yaw: Math.PI / 2, speed: 10 });
    expect(across.map((p) => p.kind)).toEqual(['thread']);
    const lanes = ride([bus({ x: -2.4 }), bus({ x: 2.4 })], { from: [0, 40], yaw: Math.PI, speed: 10 });
    expect(lanes.map((p) => p.kind)).toEqual(['thread']);
    const [front] = ride([bus()], { from: [-10, 16], yaw: Math.PI / 2, speed: 10 });
    expect(across[0].points).toBeGreaterThan(front.points);
  });

  it('are nothing on the roof, and nothing for the bumper just let go of', () => {
    expect(ride([bus()], { ...oncoming(-1), feetY: 3 })).toEqual([]);
    const b = bus(), m = new NearMiss();
    m.spend(b);
    expect(ride([b], { from: [HALF + 0.3, -7], yaw: 0, speed: 14, seconds: 2 }, m)).toEqual([]);
  });
});
