import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { WheelMarks } from '@/effects/WheelMarks';

const DT = 1 / 60;
const geometry = (scene: THREE.Scene) => (scene.children[0] as THREE.Mesh).geometry;

describe('WheelMarks', () => {
  const slide = (marks: WheelMarks, metres: number, pitch = 0) => {
    for (let z = 0; z <= metres; z += 0.1) marks.update(DT, { at: new THREE.Vector3(0, z * Math.sin(pitch), z * Math.cos(pitch)), yaw: 0, turned: Math.PI / 2, pitch, roll: 0, dark: 1 });
  };
  it('draws two lines, one from each pair of wheels, only while sliding', () => {
    const scene = new THREE.Scene(), marks = new WheelMarks(scene);
    marks.update(DT, null);
    expect(marks.count).toBe(0);
    slide(marks, 3);
    expect(marks.count).toBeGreaterThan(20);
    const p = geometry(scene).attributes.position, xs = Array.from({ length: marks.count * 4 }, (_, i) => p.getX(i));
    // Sideways the trucks are either side of the way it goes
    expect(Math.min(...xs)).toBeCloseTo(-0.392);
    expect(Math.max(...xs)).toBeCloseTo(0.392);
    expect(xs.every((x) => Math.abs(x) > 0.3)).toBe(true);
    const before = marks.count;
    marks.update(DT, null);
    expect(marks.count).toBe(before);
  });
  it('does not join one slide to the next', () => {
    const scene = new THREE.Scene(), marks = new WheelMarks(scene);
    slide(marks, 1);
    marks.update(DT, null);
    const had = marks.count;
    for (let z = 5; z < 6; z += 0.1) marks.update(DT, { at: new THREE.Vector3(0, 0, z), yaw: 0, turned: 1.5, pitch: 0, roll: 0, dark: 1 });
    const p = geometry(scene).attributes.position;
    for (let i = had * 4; i < marks.count * 4; i++) expect(p.getZ(i)).toBeGreaterThan(4.8);
  });
  it('lies on a slope, and reuses the oldest pieces', () => {
    const scene = new THREE.Scene(), marks = new WheelMarks(scene), pitch = 0.3;
    slide(marks, 60, pitch);
    const p = geometry(scene).attributes.position;
    expect(marks.count).toBe(420);
    for (let i = 0; i < 1680; i += 7) expect(Math.abs(p.getY(i) * Math.cos(pitch) - p.getZ(i) * Math.sin(pitch))).toBeLessThan(0.05);
  });
});
