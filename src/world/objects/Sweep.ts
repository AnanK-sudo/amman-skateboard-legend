import * as THREE from 'three';
import * as CANNON from 'cannon-es';

/** Squares of a collider before a new one starts, so the grid can tell near from far */
const CHUNK = 10;

/** Lines of points side by side, joined into a skin. It faces up when the lines run toward +X and come in the order of +Z */
export function skin(lines: THREE.Vector3[][]): THREE.BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = [], n = lines[0].length;
  let across = 0;
  lines.forEach((line, k) => {
    if (k > 0) across += line[0].distanceTo(lines[k - 1][0]);
    let along = 0;
    line.forEach((p, i) => { if (i > 0) along += p.distanceTo(line[i - 1]); at.push(p.x, p.y, p.z); uv.push(along, across); });
  });
  for (let k = 0; k + 1 < lines.length; k++) for (let i = 0; i + 1 < n; i++) {
    const a = k * n + i, b = a + 1, c = a + n, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The same skin to ride on and bump into. Pieces overlap by a square, so no ray finds the seam */
export function skinBodies(lines: THREE.Vector3[][]): CANNON.Body[] {
  const out: CANNON.Body[] = [], n = lines[0].length;
  for (let i = 0; i < n - 1; i += CHUNK) {
    const g = skin(lines.map((l) => l.slice(i, Math.min(n, i + CHUNK + 2))));
    const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    body.addShape(new CANNON.Trimesh(Array.from(g.attributes.position.array), Array.from(g.index!.array)));
    out.push(body);
  }
  return out;
}
