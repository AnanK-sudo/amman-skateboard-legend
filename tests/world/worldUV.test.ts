import { describe, it, expect } from 'vitest';
import { boxWithWorldUVs, planeWithWorldUVs } from '@/world/geometry/worldUV';

function faceUVMax(geo: ReturnType<typeof boxWithWorldUVs>, face: number): [number, number] {
  const uv = geo.attributes.uv;
  let u = 0, v = 0;
  for (let i = face * 4; i < face * 4 + 4; i++) { u = Math.max(u, uv.getX(i)); v = Math.max(v, uv.getY(i)); }
  return [u, v];
}

describe('boxWithWorldUVs', () => {
  it('scales each face to its size in meters', () => {
    const geo = boxWithWorldUVs(4, 2, 1);
    // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
    expect(faceUVMax(geo, 4)).toEqual([4, 2]);
    expect(faceUVMax(geo, 0)).toEqual([1, 2]);
    expect(faceUVMax(geo, 2)).toEqual([4, 1]);
  });
});

describe('planeWithWorldUVs', () => {
  it('scales to width and depth', () => {
    const geo = planeWithWorldUVs(10, 6);
    let u = 0, v = 0;
    for (let i = 0; i < geo.attributes.uv.count; i++) { u = Math.max(u, geo.attributes.uv.getX(i)); v = Math.max(v, geo.attributes.uv.getY(i)); }
    expect([u, v]).toEqual([10, 6]);
  });
});
