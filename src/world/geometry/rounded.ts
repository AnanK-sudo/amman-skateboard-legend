import * as THREE from 'three';

/** Faces that meet more sharply than this keep the edge between them */
const CREASE = Math.cos(THREE.MathUtils.degToRad(48));
/** Most a rounded face may stand off the flat one, in metres, and how far an edge may turn aside from its neighbours and still be drawn as one curve */
const OFF = 0.045, FOLLOWS = 0.72;

const key = (v: THREE.Vector3) => `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`;

/**
 * The same shape with n × n times the triangles, curved between its corners the way they already lean (PN triangles).
 * Corners stay where they are, and so do pictures on it. Where two faces meet in an edge the edge itself is curved, for both alike, so nothing comes apart
 */
export function rounded(source: THREE.BufferGeometry, n: number): THREE.BufferGeometry {
  const { position, uv } = source.attributes, index = source.index, faces = (index ? index.count : position.count) / 3;
  const corner = (f: number, k: number) => (index ? index.getX(f * 3 + k) : f * 3 + k);
  const P: THREE.Vector3[][] = [], K: string[][] = [], flat: THREE.Vector3[] = [], at = new Map<string, number[]>(), edges = new Map<string, number[]>();
  for (let f = 0; f < faces; f++) {
    P.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, corner(f, k))));
    K.push(P[f].map(key));
    // Longer than 1 for a bigger face, which then has more of a say in how a corner leans
    flat.push(P[f][1].clone().sub(P[f][0]).cross(P[f][2].clone().sub(P[f][0])));
    for (let k = 0; k < 3; k++) {
      at.set(K[f][k], [...(at.get(K[f][k]) ?? []), f]);
      const e = [K[f][k], K[f][(k + 1) % 3]].sort().join('|');
      edges.set(e, [...(edges.get(e) ?? []), f]);
    }
  }
  const unit = flat.map((v) => v.clone().normalize());
  const N = P.map((_, f) => K[f].map((c) => at.get(c)!.reduce((sum, g) => (unit[g].dot(unit[f]) > CREASE ? sum.add(flat[g]) : sum), new THREE.Vector3()).normalize()));

  /** A third of the way from corner k of face f towards corner j, on the curve */
  const third = (f: number, k: number, j: number): THREE.Vector3 => {
    const a = P[f][k], way = P[f][j].clone().sub(a), long = way.length(), straight = a.clone().addScaledVector(way, 1 / 3);
    if (long < 1e-5) return straight;
    const others = edges.get([K[f][k], K[f][j]].sort().join('|'))!, g = others.find((o) => o !== f);
    // Edge of a sheet, or a place where more than two meet: left straight
    if (g === undefined || others.length > 2) return straight;
    const mine = N[f][k], theirs = N[g][K[g].indexOf(K[f][k])];
    let out: THREE.Vector3;
    if (mine.dot(theirs) > 0.9995) out = straight.clone().addScaledVector(mine, -way.dot(mine) / 3);
    else {
      // Along the crease: square to both sides
      const run = mine.clone().cross(theirs);
      if (run.length() < 0.05) return straight;
      run.normalize();
      const along = way.dot(run);
      if (Math.abs(along) / long < FOLLOWS) return straight;
      out = a.clone().addScaledVector(run, along / 3);
    }
    const off = out.sub(straight), far = off.length(), most = Math.min(OFF, long * 0.12);
    return straight.addScaledVector(off, far > most ? most / far : 1);
  };

  const pos: number[] = [], nor: number[] = [], flats: number[] = [], uvs: number[] = [], order: number[] = [], p = new THREE.Vector3(), m = new THREE.Vector3();
  for (let f = 0; f < faces; f++) {
    const [a, b, c] = P[f], start = pos.length / 3;
    const ab = third(f, 0, 1), ba = third(f, 1, 0), bc = third(f, 1, 2), cb = third(f, 2, 1), ca = third(f, 2, 0), ac = third(f, 0, 2);
    const e = [ab, ba, bc, cb, ca, ac].reduce((sum, v) => sum.add(v), new THREE.Vector3()).multiplyScalar(1 / 6), v = a.clone().add(b).add(c).multiplyScalar(1 / 3);
    const middle = e.clone().multiplyScalar(1.5).addScaledVector(v, -0.5);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const w = i / n, t = j / n, s = 1 - w - t;
      p.set(0, 0, 0).addScaledVector(a, s * s * s).addScaledVector(b, t * t * t).addScaledVector(c, w * w * w)
        .addScaledVector(ab, 3 * s * s * t).addScaledVector(ba, 3 * s * t * t).addScaledVector(bc, 3 * t * t * w).addScaledVector(cb, 3 * t * w * w).addScaledVector(ca, 3 * w * w * s).addScaledVector(ac, 3 * w * s * s)
        .addScaledVector(middle, 6 * s * t * w);
      m.set(0, 0, 0).addScaledVector(N[f][0], s).addScaledVector(N[f][1], t).addScaledVector(N[f][2], w).normalize();
      pos.push(p.x, p.y, p.z);
      nor.push(m.x, m.y, m.z);
      flats.push(unit[f].x, unit[f].y, unit[f].z);
      if (uv) uvs.push(uv.getX(corner(f, 0)) * s + uv.getX(corner(f, 1)) * t + uv.getX(corner(f, 2)) * w, uv.getY(corner(f, 0)) * s + uv.getY(corner(f, 1)) * t + uv.getY(corner(f, 2)) * w);
    }
    const id = (i: number, j: number) => start + i * (n + 1) - (i * (i - 1)) / 2 + j;
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      order.push(id(i, j), id(i, j + 1), id(i + 1, j));
      if (j < n - i - 1) order.push(id(i, j + 1), id(i + 1, j + 1), id(i + 1, j));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  // Which way the face it was cut from looked
  g.setAttribute('flat', new THREE.Float32BufferAttribute(flats, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(order);
  return g;
}
