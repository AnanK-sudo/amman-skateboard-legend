import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { mergeGrindPaths } from '@/player/grindMerge';

const seg = (x0: number, z0: number, x1: number, z1: number, y = 0.8) => ({ start: new THREE.Vector3(x0, y, z0), end: new THREE.Vector3(x1, y, z1) });

describe('mergeGrindPaths', () => {
  it('joins a wall built from 2 m pieces into one line', () => {
    const pieces = [0, 1, 2, 3, 4].map((i) => seg(i * 2 + 0.05, 0, i * 2 + 1.95, 0));
    const out = mergeGrindPaths(pieces);
    expect(out).toHaveLength(1);
    const xs = [out[0].start.x, out[0].end.x].sort((a, b) => a - b);
    expect(xs[0]).toBeCloseTo(0.05);
    expect(xs[1]).toBeCloseTo(9.95);
  });

  it('joins pieces listed out of order and reversed', () => {
    const out = mergeGrindPaths([seg(4, 0, 2.1, 0), seg(0, 0, 2, 0)]);
    expect(out).toHaveLength(1);
    expect(out[0].start.distanceTo(out[0].end)).toBeCloseTo(4);
  });

  it('keeps a gap wider than 0.25 m as two lines', () => {
    expect(mergeGrindPaths([seg(0, 0, 2, 0), seg(2.4, 0, 4, 0)])).toHaveLength(2);
  });

  it('keeps perpendicular, parallel-offset and different-height pieces apart', () => {
    expect(mergeGrindPaths([seg(0, 0, 2, 0), seg(2, 0, 2, 2)])).toHaveLength(2);
    expect(mergeGrindPaths([seg(0, 0, 2, 0), seg(2, 0.5, 4, 0.5)])).toHaveLength(2);
    expect(mergeGrindPaths([seg(0, 0, 2, 0, 0.8), seg(2, 0, 4, 0, 1.2)])).toHaveLength(2);
  });

  it('does not mutate the input paths', () => {
    const a = seg(0, 0, 2, 0);
    mergeGrindPaths([a, seg(2, 0, 4, 0)]);
    expect(a.end.x).toBe(2);
  });
});
