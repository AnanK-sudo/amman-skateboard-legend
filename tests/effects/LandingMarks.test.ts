import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LandingMarks } from '@/effects/LandingMarks';
import { TrickGlow } from '@/effects/TrickGlow';

const flat = { at: new THREE.Vector3(0, 0, 0), yaw: 0, pitch: 0, roll: 0 };
const mesh = (scene: THREE.Scene) => scene.children[0] as THREE.Mesh;
/** The corners laid since the start that have ground under them */
const laid = (scene: THREE.Scene) => {
  const { position, mark, paint } = mesh(scene).geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => ({ x: position.getX(i), y: position.getY(i), z: position.getZ(i), on: paint.getW(i) === 1, own: mark.getW(i) })).filter((c) => c.own !== -999);
};

describe('LandingMarks', () => {
  it('draws nothing until a landing, and the ring is soon over while paint stays', () => {
    const scene = new THREE.Scene(), marks = new LandingMarks(scene, () => ({ y: 0 }));
    marks.update(0.1);
    expect(mesh(scene).visible).toBe(false);
    marks.burst(flat, 'big', true);
    marks.paint(flat);
    marks.update(0.1);
    expect(marks.count).toBe(2);
    marks.update(1);
    expect(marks.count).toBe(1);
    marks.update(90);
    expect(marks.count).toBe(0);
    expect(mesh(scene).visible).toBe(false);
  });
  it('follows the curve of a ramp', () => {
    const curve = (z: number) => z * z * 0.25;
    const scene = new THREE.Scene(), marks = new LandingMarks(scene, (_x, z) => ({ y: curve(z) }));
    marks.paint(flat);
    for (const c of laid(scene)) expect(c.y - curve(c.z)).toBeCloseTo(0.014);
  });
  it('stops at an edge instead of hanging over it', () => {
    const scene = new THREE.Scene(), marks = new LandingMarks(scene, (x) => (x > 0.5 ? null : { y: x < -0.5 ? -2 : 0 }));
    marks.paint(flat);
    const corners = laid(scene);
    expect(corners.some((c) => c.on)).toBe(true);
    for (const c of corners) expect(c.on).toBe(Math.abs(c.x) <= 0.5);
  });
  it('keeps the newest marks only', () => {
    const scene = new THREE.Scene(), marks = new LandingMarks(scene, () => ({ y: 0 }));
    for (let i = 0; i < 30; i++) { marks.paint(flat); marks.burst(flat, 'medium', false); }
    expect(marks.count).toBe(13);
  });
});

describe('TrickGlow', () => {
  it('comes up for a special and goes out again', () => {
    const scene = new THREE.Scene(), glow = new TrickGlow(scene), at = new THREE.Vector3(1, 2, 3);
    glow.update(0.016, at, 0);
    expect(mesh(scene).visible).toBe(false);
    for (let i = 0; i < 30; i++) glow.update(0.016, at, 1);
    expect(glow.lit).toBeGreaterThan(0.95);
    expect(mesh(scene).position.y).toBe(2);
    for (let i = 0; i < 90; i++) glow.update(0.016, at, 0);
    expect(mesh(scene).visible).toBe(false);
  });
});
