import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { BailBody, type BailStart } from '@/player/bail/BailBody';
import { QuarterPipe } from '@/world/objects/QuarterPipe';
import { Ramp } from '@/world/objects/Ramp';

const DT = 1 / 60;
const deg = THREE.MathUtils.degToRad;
/** Heading +X, up every slope built here */
const UP_X = Math.PI / 2;
/** Off triangle diagonals, which a ray at exactly z = 0 can slip through */
const Z = 0.03;

function ready(w: CANNON.World): CANNON.World { for (const b of w.bodies) b.aabbNeedsUpdate = true; return w; }
function flat(): CANNON.World {
  const w = new CANNON.World();
  const g = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  g.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  w.addBody(g);
  return ready(w);
}
/** Box with its faces at the given limits */
function box(w: CANNON.World, x0: number, x1: number, y1: number, z0 = -20, z1 = 20): CANNON.World {
  w.addBody(new CANNON.Body({
    type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3((x1 - x0) / 2, y1 / 2, (z1 - z0) / 2)),
    position: new CANNON.Vec3((x0 + x1) / 2, y1 / 2, (z0 + z1) / 2),
  }));
  return ready(w);
}
/** A very long slope climbing +X through the origin, with nothing at its foot */
function slope(angle: number): CANNON.World {
  const w = new CANNON.World();
  const b = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(300, 0.5, 20)) });
  b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), deg(angle));
  b.position.set(0.5 * Math.sin(deg(angle)), -0.5 * Math.cos(deg(angle)), 0);
  w.addBody(b);
  return ready(w);
}
/** Lifts a world clear of the level-ground fallback at 0 */
function raise(w: CANNON.World, y: number): CANNON.World { for (const b of w.bodies) b.position.y += y; return ready(w); }

const begin = (s: Partial<BailStart> = {}): BailBody => {
  const b = new BailBody();
  b.start({ feet: { x: 0, y: 0, z: Z }, yaw: UP_X, speed: 8, reason: 'unfinished', side: 1, pitch: 0, roll: 0, ...s });
  return b;
};
/** Runs to the end; returns seconds taken */
function run(b: BailBody, w: CANNON.World, each: (t: number) => void = () => {}, dt = DT): number {
  let t = 0;
  while (!b.done && t < 6) { b.update(dt, w); t += dt; each(t); }
  return t;
}

describe('BailBody on flat ground', () => {
  it('travels 2 to 4 m at 12 m/s and under 0.7 m at 2 m/s', () => {
    const fast = begin({ speed: 12 }), slow = begin({ speed: 2 });
    run(fast, flat()); run(slow, flat());
    expect(fast.position.x).toBeGreaterThan(2);
    expect(fast.position.x).toBeLessThan(4);
    expect(slow.position.x).toBeGreaterThan(0.02);
    expect(slow.position.x).toBeLessThan(0.7);
  });

  it.each([[2, 1.3], [12, 2.3]])('at %f m/s is done within %f s', (speed, limit) => {
    expect(run(begin({ speed }), flat())).toBeLessThan(limit);
  });

  it('starts getting up only once it has nearly stopped', () => {
    for (const speed of [2, 5, 8, 12, 15]) {
      const b = begin({ speed });
      let seen = false;
      run(b, flat(), () => {
        if (b.view.getupT === null || seen) return;
        seen = true;
        expect(Math.hypot(b.velocity.x, b.velocity.z)).toBeLessThan(0.5);
        expect(b.view.fallT).toBe(1);
      });
      expect(seen).toBe(true);
    }
  });

  it('keeps facing the way it was going', () => {
    const b = begin({ yaw: 0.7 });
    run(b, flat());
    expect(b.yaw).toBeCloseTo(0.7);
    expect(Math.atan2(b.position.x, b.position.z)).toBeCloseTo(0.7, 1);
  });

  it('a 0.1 s frame never pushes progress past 1', () => {
    const b = begin({ speed: 12 });
    run(b, flat(), () => {
      expect(b.view.fallT).toBeLessThanOrEqual(1);
      expect(b.view.getupT ?? 0).toBeLessThanOrEqual(1);
    }, 0.1);
    expect(b.done).toBe(true);
  });

  it('starts clean the second time', () => {
    const b = begin({ speed: 12 });
    run(b, flat());
    b.start({ feet: { x: 5, y: 0, z: Z }, yaw: 0, speed: 3, reason: 'manual', side: -1, pitch: 0, roll: 0 });
    expect(b.view).toEqual({ fall: 'sitBack', side: -1, fallT: 0, getupT: null });
    expect(b.done).toBe(false);
    expect(b.position.x).toBe(5);
    expect(b.velocity.x).toBeCloseTo(0);
    expect(b.velocity.z).toBeGreaterThan(1);
  });
});

describe('BailBody and walls', () => {
  it.each([9.5, 15])('bounces 0.5 to 1.5 m back off a wall at %f m/s', (speed) => {
    const b = begin({ speed, reason: 'wall' });
    run(b, box(flat(), 0.3, 1.3, 3));
    expect(b.view.fall).toBe('wallBounce');
    expect(-b.position.x).toBeGreaterThan(0.5);
    expect(-b.position.x).toBeLessThan(1.5);
  });

  it.each([[2, DT], [8, DT], [15, DT], [15, 0.1]])('never carries the centre through a wall at %f m/s, %f s frames', (speed, dt) => {
    const b = begin({ speed });
    run(b, box(flat(), 2, 2.3, 3), () => expect(b.position.x).toBeLessThan(2), dt);
    expect(b.done).toBe(true);
  });

  it('stops in a corner without jittering, and gets up on time', () => {
    const w = box(box(flat(), 1, 2, 3), -20, 20, 3, 1, 2);
    const b = begin({ speed: 12, yaw: Math.PI / 4 });
    const path: THREE.Vector3[] = [];
    const total = run(b, w, () => path.push(b.position.clone()));
    expect(total).toBeLessThan(2.3);
    expect(b.position.x).toBeLessThan(1);
    expect(b.position.z).toBeLessThan(1);
    // It only ever goes on into the corner: any step back out is jitter
    for (let i = 1; i < path.length; i++) {
      expect(path[i].x).toBeGreaterThan(path[i - 1].x - 0.001);
      expect(path[i].z).toBeGreaterThan(path[i - 1].z - 0.001);
    }
  });

  it('started touching a wall, slides along it and gets up', () => {
    const b = begin({ speed: 8, yaw: deg(10) });
    run(b, box(flat(), 0.3, 1.3, 3), () => expect(b.position.x).toBeLessThan(0.3));
    expect(b.position.z).toBeGreaterThan(0.5);
    expect(b.done).toBe(true);
  });
});

describe('BailBody off the ground', () => {
  it('falls off a ledge instead of snapping, and gets up only after landing', () => {
    const b = begin({ speed: 12, feet: { x: -0.5, y: 1, z: Z } });
    let last = 1, sawAir = false;
    run(b, box(flat(), -10, 0, 1), () => {
      expect(last - b.position.y).toBeLessThan(0.2);
      if (b.position.y > 0.05 && b.position.y < 0.95) sawAir = true;
      if (b.position.x > 0 && b.position.y > 0.05) expect(b.view.getupT).toBeNull();
      last = b.position.y;
    });
    expect(sawAir).toBe(true);
    expect(b.position.y).toBeCloseTo(0);
  });

  it('does not get up before touchdown when it starts in the air', () => {
    const b = begin({ speed: 2, feet: { x: 0, y: 8, z: Z } });
    run(b, flat(), () => { if (b.position.y > 0.05) expect(b.view.getupT).toBeNull(); });
    expect(b.position.y).toBeCloseTo(0);
    expect(b.done).toBe(true);
  });
});

describe('BailBody on slopes', () => {
  it('lies along the face', () => {
    const w = raise(slope(30), 100);
    const b = begin({ speed: 2, feet: { x: 0, y: 100, z: Z } });
    for (let t = 0; t < 0.3; t += DT) b.update(DT, w);
    expect(Math.abs(THREE.MathUtils.radToDeg(b.pitch) - 30)).toBeLessThan(3);
  });

  it('halfway up a quarter pipe slides down and is up at the bottom within 4 s', () => {
    const w = flat();
    const qp = new QuarterPipe({ position: new THREE.Vector3(0, 0, 0), width: 6, height: 2.5 }, w);
    ready(w);
    const x = (qp.footLocalX + qp.topLocalX) / 2 + 0.3;
    const b = begin({ speed: 3, feet: { x, y: 0.9, z: Z }, pitch: deg(45) });
    const t = run(b, w);
    expect(t).toBeLessThanOrEqual(4.02);
    expect(b.position.x).toBeLessThan(qp.footLocalX + 0.3);
    expect(b.position.y).toBeLessThan(0.05);
    expect(Math.abs(b.pitch)).toBeLessThan(deg(2));
  });

  it('slides off a wedge and is level again when it stands', () => {
    const w = flat();
    new Ramp({ position: new THREE.Vector3(0, 0, 0), width: 4, height: 2 * Math.tan(deg(20)), depth: 2, rotation: 0 }, w);
    ready(w);
    const b = begin({ speed: 1, feet: { x: 0.2, y: 0.45, z: Z }, pitch: deg(20) });
    run(b, w);
    expect(b.position.x).toBeLessThan(-0.9);
    expect(Math.abs(b.pitch)).toBeLessThan(deg(1));
  });

  it('settles on an 8 degree slope but slides down a 15 degree one', () => {
    const on = (angle: number) => {
      const b = begin({ speed: 2, feet: { x: 0, y: 100, z: Z }, pitch: deg(angle) });
      run(b, raise(slope(angle), 100));
      return b.position.x;
    };
    expect(on(8)).toBeGreaterThan(-0.05);
    expect(on(15)).toBeLessThan(-1);
  });

  it('is done by 4 s on an endless 30 degree slope', () => {
    const b = begin({ speed: 8, feet: { x: 0, y: 100, z: Z } });
    const t = run(b, raise(slope(30), 100));
    expect(b.done).toBe(true);
    expect(t).toBeLessThanOrEqual(4.02);
  });
});

describe('BailBody and rails', () => {
  /** A bar across +X at x = 1, its top at the given height, with air under it */
  const rail = (top: number): CANNON.World => {
    const w = flat();
    w.addBody(new CANNON.Body({
      type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(0.04, 0.04, 4)), position: new CANNON.Vec3(1, top - 0.04, 0),
    }));
    return ready(w);
  };

  it.each([0.45, 0.6, 0.72])('slides under a rail %f m up instead of jumping onto it', (top) => {
    for (let x = 0; x < 0.12; x += 0.02) {
      const b = begin({ speed: 12, feet: { x, y: 0, z: Z } });
      run(b, rail(top), () => expect(b.position.y).toBeLessThan(0.05));
      expect(b.position.x).toBeGreaterThan(1.2);
    }
  });

  it('still climbs out when it starts inside something solid', () => {
    const b = begin({ speed: 1, feet: { x: 0, y: -0.5, z: Z } });
    run(b, box(flat(), -3, 3, 0.4));
    expect(b.position.y).toBeCloseTo(0.4);
  });

  it.each([1, -1] as const)('thrown off a rail it ends on the ground, on its side %i', (side) => {
    const w = flat();
    w.addBody(new CANNON.Body({
      type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(4, 0.04, 0.04)), position: new CANNON.Vec3(0, 0.56, 0),
    }));
    const b = begin({ speed: 8, feet: { x: 0, y: 0.6, z: 0 }, side, offRail: true });
    run(b, ready(w));
    expect(b.position.y).toBeCloseTo(0);
    // Heading +X, the left side is -Z
    expect(b.position.z * side).toBeLessThan(-0.2);
  });
});

describe('BailBody off a wall in the air', () => {
  it.each([10, 12, 15])('lands 0.5 to 1.5 m back at %f m/s, 1.1 m up and still rising', (speed) => {
    const b = begin({ speed, reason: 'wall', feet: { x: 0, y: 1.1, z: Z }, air: { rise: 2.4 } });
    let top = 0;
    run(b, box(flat(), 0.3, 1.3, 5), () => { top = Math.max(top, b.position.y); });
    expect(top).toBeGreaterThan(1.2);
    expect(-b.position.x).toBeGreaterThan(0.5);
    expect(-b.position.x).toBeLessThan(1.5);
    expect(b.position.y).toBeCloseTo(0);
  });
});
