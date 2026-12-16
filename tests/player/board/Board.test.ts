import { describe, it, expect } from 'vitest';
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { Board } from '@/player/board/Board';
import { QuarterPipe } from '@/world/objects/QuarterPipe';
import { Ramp } from '@/world/objects/Ramp';

function world(): CANNON.World {
  const w = new CANNON.World();
  const g = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  g.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  w.addBody(g);
  return w;
}
function wall(w: CANNON.World, z: number): void {
  w.addBody(new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(5, 1, 0.5)), position: new CANNON.Vec3(0, 1, z) }));
}
function run(b: Board, w: CANNON.World, seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / 60) { w.step(1 / 60); b.update(1 / 60, w); }
}

describe('Board (free)', () => {
  it('slides off along the launch velocity and settles', () => {
    const w = world();
    const b = new Board();
    b.launch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 6), 0, 0, false);
    run(b, w, 1);
    expect(b.position.z).toBeGreaterThan(2);
    run(b, w, 20);
    expect(b.settled).toBe(true);
    expect(b.position.y).toBeCloseTo(0, 3);
  });

  it('rolls further wheels-down than upside down', () => {
    const distance = (wheelsUp: boolean) => {
      const w = world();
      const b = new Board();
      b.launch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 6), 0, 0, wheelsUp);
      run(b, w, 20);
      return b.position.z;
    };
    expect(distance(false)).toBeGreaterThan(distance(true) * 2);
  });

  it('bounces off a wall instead of passing through it', () => {
    const w = world();
    wall(w, 3);
    const b = new Board();
    b.launch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 10), 0, 0, false);
    let maxZ = 0;
    for (let t = 0; t < 4; t += 1 / 60) { w.step(1 / 60); b.update(1 / 60, w); maxZ = Math.max(maxZ, b.position.z); }
    expect(maxZ).toBeLessThan(2.6);
    expect(b.position.z).toBeLessThan(2.5);
  });

  it('falls with gravity when launched into the air and lands', () => {
    const w = world();
    const b = new Board();
    b.launch(new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 2, 2), 0, 4, true);
    run(b, w, 0.3);
    expect(b.position.y).toBeGreaterThan(0.5);
    run(b, w, 3);
    expect(b.position.y).toBeCloseTo(0, 3);
  });

  it('reports falling out of the world', () => {
    const b = new Board();
    b.launch(new THREE.Vector3(0, -11, 0), new THREE.Vector3(0, -5, 0), 0, 0, false);
    run(b, new CANNON.World(), 0.1);
    expect(b.lost).toBe(true);
  });
});

const deg = THREE.MathUtils.degToRad;
/** Heading +X, up the slopes below */
const UP_X = Math.PI / 2;
/** Off triangle diagonals, which a ray at exactly z = 0 can slip through */
const Z = 0.03;
/** Ground plus a wedge climbing +X from x = -len / 2 to len / 2 */
function wedge(angle: number, len: number): CANNON.World {
  const w = world();
  new Ramp({ position: new THREE.Vector3(0, 0, 0), width: 4, height: len * Math.tan(deg(angle)), depth: len, rotation: 0 }, w);
  for (const b of w.bodies) b.aabbNeedsUpdate = true;
  return w;
}
function drop(w: CANNON.World, x: number, y: number, wheelsUp = false, yaw = UP_X): Board {
  const b = new Board();
  b.launch(new THREE.Vector3(x, y, Z), new THREE.Vector3(), yaw, 0, wheelsUp);
  return b;
}

describe('Board on slopes', () => {
  it('lies along the face', () => {
    const w = wedge(30, 4);
    const b = drop(w, 0.5, 2.5 * Math.tan(deg(30)));
    run(b, w, 0.3);
    expect(Math.abs(b.pitch - deg(30))).toBeLessThan(deg(3));
    expect(Math.abs(b.roll)).toBeLessThan(deg(1));
    const across = drop(w, 0.5, 2.5 * Math.tan(deg(30)), false, 0);
    run(across, w, 0.3);
    expect(Math.abs(Math.abs(across.roll) - deg(30))).toBeLessThan(deg(3));
  });

  it.each([[false, UP_X], [true, UP_X], [false, 0.3]])('rolls off a 20 degree slope and settles on the flat, wheelsUp %s yaw %f', (wheelsUp, yaw) => {
    const w = wedge(20, 4);
    const b = drop(w, 0.5, 2.5 * Math.tan(deg(20)), wheelsUp, yaw);
    run(b, w, 25);
    expect(b.settled).toBe(true);
    expect(b.position.y).toBeCloseTo(0, 2);
    expect(Math.abs(b.pitch) + Math.abs(b.roll)).toBeLessThan(0.01);
  });

  it('stays on the surface while rolling down rather than hopping', () => {
    const w = wedge(30, 6);
    const b = drop(w, 2, 5 * Math.tan(deg(30)));
    let air = 0;
    for (let t = 0; t < 0.6; t += 1 / 60) { b.update(1 / 60, w); if (!b.grounded) air++; }
    expect(b.position.x).toBeLessThan(0.7);
    expect(air).toBe(0);
  });

  it('settles on an 8 degree slope and stays there', () => {
    const w = wedge(8, 12);
    const b = drop(w, 0, 6 * Math.tan(deg(8)));
    run(b, w, 1);
    expect(b.settled).toBe(true);
    const at = b.position.clone();
    run(b, w, 5);
    expect(b.position.distanceTo(at)).toBeLessThan(0.01);
    expect(b.pitch).toBeGreaterThan(deg(6));
  });

  it('left halfway up a quarter pipe, ends up off the face', () => {
    const w = world();
    const qp = new QuarterPipe({ position: new THREE.Vector3(0, 0, 0), width: 6, height: 2.5 }, w);
    for (const b of w.bodies) b.aabbNeedsUpdate = true;
    const b = drop(w, (qp.footLocalX + qp.topLocalX) / 2 + 0.3, 1);
    run(b, w, 10);
    expect(b.position.y).toBeLessThan(0.05);
    expect(b.position.x).toBeLessThan(qp.footLocalX + 0.1);
    run(b, w, 15);
    expect(b.settled).toBe(true);
  });

  it('settles when a wall holds it on a slope', () => {
    const w = wedge(20, 6);
    w.addBody(new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(0.25, 2, 3)), position: new CANNON.Vec3(-1, 2, 0) }));
    for (const x of w.bodies) x.aabbNeedsUpdate = true;
    const b = drop(w, 1, 4 * Math.tan(deg(20)));
    run(b, w, 8);
    expect(b.settled).toBe(true);
    expect(b.position.x).toBeGreaterThan(-0.75);
  });

  it('placed on a slope lies along it', () => {
    const b = new Board();
    b.placeAt(new THREE.Vector3(0.5, 4.5 * Math.tan(deg(8)), Z), UP_X, wedge(8, 8));
    expect(Math.abs(b.pitch - deg(8))).toBeLessThan(deg(1));
    b.placeAt(new THREE.Vector3(), 0);
    expect(b.pitch).toBe(0);
  });
});
