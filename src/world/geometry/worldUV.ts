import * as THREE from 'three';

// BoxGeometry face order is +X, -X, +Y, -Y, +Z, -Z, four vertices each
const FACE_DIMS = (w: number, h: number, d: number): Array<[number, number]> => [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];

export function boxWithWorldUVs(w: number, h: number, d: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  FACE_DIMS(w, h, d).forEach(([su, sv], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  });
  uv.needsUpdate = true;
  return geo;
}

export function planeWithWorldUVs(w: number, d: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, d);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  uv.needsUpdate = true;
  return geo;
}
