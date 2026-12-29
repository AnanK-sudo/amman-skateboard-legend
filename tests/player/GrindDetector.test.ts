import { describe, it, expect, beforeEach } from 'vitest';
import { GrindDetector, type GrindRider } from '@/player/GrindDetector';
import * as THREE from 'three';

const DT = 1 / 60;
const EAST = Math.PI / 2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const rider = (over: Partial<GrindRider> = {}): GrindRider => ({ yaw: EAST, speed: 8, ready: true, ...over });

function makeRail(sx: number, sz: number, ex: number, ez: number, y = 0.5) {
  return { grindPath: { start: v(sx, y, sz), end: v(ex, y, ez) } };
}

describe('GrindDetector', () => {
  let detector: GrindDetector;
  beforeEach(() => { detector = new GrindDetector(); });

  it('needs F, and to be close enough', () => {
    detector.register(makeRail(-3, 0, 3, 0));
    expect(detector.isGrinding).toBe(false);
    expect(detector.update(v(0, 0.5, 0), false, DT, rider())).toBeNull();
    expect(detector.update(v(0, 0.5, 2), true, DT, rider())).toBeNull();
    expect(detector.isGrinding).toBe(false);
    expect(detector.update(v(0, 0.5, 0.8), true, DT, rider())).not.toBeNull();
    expect(detector.isGrinding).toBe(true);
  });

  it.each([[EAST, 1], [-EAST, -1], [EAST + 1.2, 1], [-EAST - 1.2, -1]])('goes the way the rider was heading (%f)', (yaw, way) => {
    detector.register(makeRail(-3, 0, 3, 0));
    const first = detector.update(v(0, 0.5, 0), true, DT, rider({ yaw }))!;
    const next = detector.update(v(0, 0.5, 0), true, 0.25, rider({ yaw: first.yaw, speed: 6 }))!;
    expect(next.position.x).toBeCloseTo(way * 1.5);
    expect(Math.sin(next.yaw)).toBeCloseTo(way);
  });

  it('sees the line a rider is making for, and to which side it is', () => {
    detector.register(makeRail(5, 0, 11, 0));
    expect(detector.ahead(v(0, 0, 1), EAST)).toMatchObject({ yaw: EAST, aside: 1 });
    expect(detector.ahead(v(0, 0, -1), EAST + 0.2)!.aside).toBeCloseTo(-1);
    expect(detector.ahead(v(14, 0, 0), -EAST)!.yaw).toBeCloseTo(-EAST);
    for (const [at, yaw] of [[v(0, 0, 3), EAST], [v(-6, 0, 0), EAST], [v(12, 0, 0), EAST], [v(0, 0, 0), EAST + 0.6], [v(0, 3, 0), EAST]] as const) expect(detector.ahead(at, yaw)).toBeNull();
  });

  it('goes the longer way when met square on', () => {
    detector.register(makeRail(-3, 0, 3, 0));
    expect(Math.sin(detector.update(v(1, 0.5, 0.3), true, DT, rider({ yaw: 0 }))!.yaw)).toBeCloseTo(-1);
    detector.clear();
    detector.register(makeRail(-3, 0, 3, 0));
    expect(Math.sin(detector.update(v(-1, 0.5, 0.3), true, DT, rider({ yaw: 0 }))!.yaw)).toBeCloseTo(1);
  });

  it('does not jump back to the tip of a rail already passed', () => {
    detector.register(makeRail(-3, 0, 3, 0));
    expect(detector.update(v(3.5, 0.5, 0), true, DT, rider())).toBeNull();
    expect(detector.update(v(3.5, 0.5, 0), true, DT, rider({ yaw: -EAST }))).not.toBeNull();
  });

  it('waits until the rider is ready to land', () => {
    detector.register(makeRail(-3, 0, 3, 0));
    expect(detector.update(v(0, 0.5, 0), true, DT, rider({ ready: false }))).toBeNull();
    expect(detector.update(v(0, 0.5, 0), true, DT, rider())).not.toBeNull();
  });

  it('ends when F is let go, and at either end of the line', () => {
    for (const yaw of [EAST, -EAST]) {
      detector.clear();
      detector.register(makeRail(-3, 0, 3, 0));
      detector.update(v(0, 0.5, 0), true, DT, rider({ yaw }));
      expect(detector.update(v(0, 0.5, 0), true, 0.5, rider({ yaw }))).toBeNull();
      expect(detector.isGrinding).toBe(false);
    }
    detector.clear();
    detector.register(makeRail(-3, 0, 3, 0));
    detector.update(v(0, 0.5, 0), true, DT, rider());
    detector.update(v(0, 0.5, 0), false, DT, rider());
    expect(detector.isGrinding).toBe(false);
  });

  it.each(['ridden to its end', 'popped off'])('does not catch a rail again until F is let go, once %s', (how) => {
    detector.register(makeRail(0, 0, 4, 0));
    detector.update(v(2, 0.5, 0), true, DT, rider());
    if (how === 'popped off') detector.release();
    else detector.update(v(2, 0.5, 0), true, 1, rider());
    for (let i = 0; i < 120; i++) expect(detector.update(v(2, 0.8, 0), true, DT, rider())).toBeNull();
    detector.update(v(2, 0.8, 0), false, DT, rider());
    expect(detector.update(v(2, 0.8, 0), true, DT, rider())).not.toBeNull();
  });

  it('runs from one rail onto the next with F held', () => {
    detector.register(makeRail(0, 0, 1, 0));
    detector.register(makeRail(4, 0, 6, 0));
    detector.update(v(0.5, 0.5, 0), true, DT, rider());
    for (let i = 0; i < 30; i++) detector.update(v(1.2, 0, 0), true, DT, rider());
    expect(detector.update(v(3.5, 0, 0), true, DT, rider())?.position.x).toBeCloseTo(4);
  });

  it('clear() stops grinding and removes all rails', () => {
    detector.register(makeRail(-3, 0, 3, 0));
    detector.update(v(0, 0.5, 0), true, DT, rider());
    detector.clear();
    expect(detector.isGrinding).toBe(false);
    expect(detector.update(v(0, 0.5, 0), true, DT, rider())).toBeNull();
  });

  it('is not pulled across the map by a line with no length, nor by the lines after it', () => {
    detector.register(makeRail(500, 500, 500, 500));
    detector.register(makeRail(200, 200, 206, 200));
    expect(detector.update(v(0, 0, 0), true, DT, rider())).toBeNull();
    expect(detector.isGrinding).toBe(false);
    expect(detector.nearest(v(0, 0, 0), 5)).toBeNull();
  });

  it('catches a round coping, made of pieces too short to be worth it alone, and goes on round it', () => {
    const at = (i: number) => v(1.5 * Math.cos(i * Math.PI / 24), 1, 1.5 * Math.sin(i * Math.PI / 24));
    for (let i = 0; i < 48; i++) detector.register({ grindPath: { start: at(i), end: at(i + 1) } });
    let p = detector.update(v(1.6, 1, 0), true, DT, rider({ yaw: 0 }));
    expect(p).not.toBeNull();
    for (let i = 0; i < 30; i++) p = detector.update(v(0, 0, 0), true, DT, rider({ yaw: p!.yaw, speed: 6 }));
    expect(p).not.toBeNull();
    expect(Math.hypot(p!.position.x, p!.position.z)).toBeCloseTo(1.5, 1);
  });
});
