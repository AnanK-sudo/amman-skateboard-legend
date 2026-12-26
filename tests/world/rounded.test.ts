import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { rounded } from '@/world/geometry/rounded';

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };

describe('rounded', () => {
  it('has n times n the triangles and no broken numbers', () => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 8), r = rounded(g, 3);
    // Two triangles of no size at each cap at most, so never more than nine for one
    expect(tris(r)).toBeGreaterThan(tris(g) * 8);
    expect(tris(r)).toBeLessThanOrEqual(tris(g) * 9);
    for (const v of r.attributes.position.array) expect(Number.isFinite(v)).toBe(true);
  });

  it('rounds a tube but leaves a box a box', () => {
    const flat = rounded(new THREE.BoxGeometry(2, 1, 1), 3), p = flat.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const on = [Math.abs(Math.abs(p.getX(i)) - 1), Math.abs(Math.abs(p.getY(i)) - 0.5), Math.abs(Math.abs(p.getZ(i)) - 0.5)];
      expect(Math.min(...on)).toBeLessThan(1e-4);
    }
    const tube = rounded(new THREE.CylinderGeometry(0.3, 0.3, 1, 8, 1, true), 3).attributes.position;
    let least = 1;
    // Its open ends are the edge of a sheet, and stay straight
    for (let i = 0; i < tube.count; i++) if (Math.abs(tube.getY(i)) < 0.4) least = Math.min(least, Math.hypot(tube.getX(i), tube.getZ(i)));
    // A third of the way along a flat side of eight is this far out
    const side = 0.3 * Math.sin(Math.PI / 8), flatAt = Math.hypot(0.3 * Math.cos(Math.PI / 8), side / 3);
    expect(least).toBeGreaterThan(flatAt + 0.005);
  });

  it('keeps the size of the shape to within a few centimetres', () => {
    const g = new THREE.SphereGeometry(1, 10, 8), a = box(g), b = box(rounded(g, 3));
    expect(b.distanceTo(a)).toBeLessThan(0.15);
  });
});
