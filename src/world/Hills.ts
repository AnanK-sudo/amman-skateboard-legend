import * as THREE from 'three';
import { createHillLights } from './Lamps';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Centre of the playable city, and how far from it the hills start */
const CENTRE = { x: -5, z: -10 };
const INNER = { x: 350, z: 250 };
const RINGS = [{ out: 1, high: 34 }, { out: 1.35, high: 62 }, { out: 1.75, high: 92 }];
const HOUSES = 2600;

/** Cream limestone and the odd painted wall */
const WALLS = [0xe9d9b8, 0xdcc8a2, 0xf0e4ca, 0xd2bb94, 0xe4cfae, 0xcfae92];

function ridge(a: number, ring: number): number {
  return 0.62 + 0.38 * Math.sin(a * 5 + ring * 1.9) * Math.sin(a * 3.1 + ring * 4.1) + 0.12 * Math.sin(a * 17 + ring);
}

/** Height of the ground at angle a, t from 0 (foot) to 1 (crest) */
const heightAt = (a: number, ring: number, t: number) => RINGS[ring].high * ridge(a, ring) * Math.sin(t * Math.PI / 2) ** 1.3;

/** The hills Amman is built on, stacked with houses, seen through the haze past the edge of town. Scenery only */
export function createHills(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'hills';
  group.position.set(CENTRE.x, 0, CENTRE.z);
  let seed = 4021;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const at = (a: number, ring: number, t: number): [number, number] => {
    const k = RINGS[ring].out + t * 0.28;
    return [Math.cos(a) * INNER.x * k, Math.sin(a) * INNER.z * k];
  };

  const slopes = RINGS.map((_, ring) => {
    const around = 160, up = 6, geo = new THREE.BufferGeometry(), pos: number[] = [], index: number[] = [];
    for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) {
      const a = i / around * Math.PI * 2, t = j / up, [x, z] = at(a, ring, t);
      pos.push(x, heightAt(a, ring, t) - 2, z);
    }
    for (let j = 0; j < up; j++) for (let i = 0; i < around; i++) {
      const p = j * (around + 1) + i, q = p + around + 1;
      index.push(p, q, p + 1, p + 1, q, q + 1);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  });
  const land = new THREE.Mesh(mergeGeometries(slopes), new THREE.MeshLambertMaterial({ color: 0xb59c74, side: THREE.DoubleSide }));
  group.add(land);

  const houses = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), HOUSES);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color();
  const lit: THREE.Vector3[] = [];
  for (let i = 0; i < HOUSES; i++) {
    const ring = i % RINGS.length, a = rnd() * Math.PI * 2, t = 0.08 + rnd() * 0.86, [x, z] = at(a, ring, t);
    const big = 1 + ring * 0.45, w = (7 + rnd() * 9) * big, h = (6 + rnd() * rnd() * 16) * big;
    q.setFromAxisAngle(up, Math.atan2(x, z) + (rnd() - 0.5) * 0.5);
    m.compose(new THREE.Vector3(x, heightAt(a, ring, t) + h / 2 - 5, z), q, new THREE.Vector3(w, h, (6 + rnd() * 6) * big));
    houses.setMatrixAt(i, m);
    // On the side that looks at the city, clear of the wall
    if (i % 2 === 0) lit.push(new THREE.Vector3(x * 0.96, heightAt(a, ring, t) + h * (0.3 + rnd() * 0.6) - 3, z * 0.96));
    houses.setColorAt(i, color.setHex(WALLS[Math.floor(rnd() * WALLS.length)]).multiplyScalar(0.85 + rnd() * 0.2));
  }
  houses.frustumCulled = false;
  group.add(houses, createHillLights(lit));
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return group;
}
