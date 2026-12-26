import * as THREE from 'three';
import { createHillLights } from './Lamps';
import { createLandmarks } from './Landmarks';
import { nightLevel } from '@/shaders/night';
import { patch } from '@/shaders/patch';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Centre of the playable city, and how far from it the hills start */
const CENTRE = { x: -5, z: -10 };
const INNER = { x: 350, z: 250 };
const RINGS = [{ out: 1, high: 34 }, { out: 1.35, high: 62 }, { out: 1.75, high: 92 }];
const HOUSES = 2600;
/** Every third house of the nearest ring keeps its water on the roof, and pines and cypresses fill in between */
const TANKS = 900, TREES = 700;

/** Cream limestone and the odd painted wall */
const WALLS = [0xe9d9b8, 0xdcc8a2, 0xf0e4ca, 0xd2bb94, 0xe4cfae, 0xcfae92];

function ridge(a: number, ring: number): number {
  return 0.62 + 0.38 * Math.sin(a * 5 + ring * 1.9) * Math.sin(a * 3.1 + ring * 4.1) + 0.12 * Math.sin(a * 17 + ring);
}

/** Height of the ground at angle a, t from 0 (foot) to 1 (crest) */
const heightAt = (a: number, ring: number, t: number) => RINGS[ring].high * ridge(a, ring) * Math.sin(t * Math.PI / 2) ** 1.3;

/** How much of the hills' own colour goes at night: the moon is on the town, for playing by, and not on them */
const DUSK = '0.62';
const dusky = (mat: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial => patch(mat, 'dusk', (shader) => {
  shader.uniforms.nightLevel = nightLevel;
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float nightLevel;').replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - ${DUSK} * nightLevel;`);
});

/** Rows of small dark windows on every wall, a few of them missing, gone before they are too small to draw */
function withWindows(mat: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  return patch(mat, 'hill-windows', (shader) => {
    shader.uniforms.nightLevel = nightLevel;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWall; varying vec3 vSide; varying float vHouse;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = normal; vHouse = instanceMatrix[3].x + instanceMatrix[3].z;\nvWall = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float nightLevel; varying vec3 vWall; varying vec3 vSide; varying float vHouse; float litPane = 0.0;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.6, 0.27) * litPane * nightLevel;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 1.0 - ${DUSK} * nightLevel;
      if (abs(vSide.y) < 0.5) {
        vec2 at = vec2(abs(vSide.x) > 0.5 ? vWall.z : vWall.x, vWall.y) / vec2(2.9, 3.4), cell = floor(at), in_ = abs(fract(at) - 0.5);
        float soft = max(fwidth(at.x), fwidth(at.y)), some = step(0.22, fract(sin(dot(cell, vec2(12.99, 78.23)) + floor(vHouse)) * 43758.5));
        float pane = (1.0 - smoothstep(0.2 - soft, 0.2 + soft, in_.x)) * (1.0 - smoothstep(0.23 - soft, 0.23 + soft, in_.y));
        float far = smoothstep(0.3, 0.7, soft);
        diffuseColor.rgb *= 1.0 - 0.62 * pane * some * (1.0 - far);
        float home = step(0.66, fract(sin(dot(cell, vec2(39.3, 11.1)) + floor(vHouse) * 1.7) * 24634.6));
        // Too far off to tell the windows apart, the wall takes their light between them
        litPane = mix(pane * some * home, 0.03, far) * 0.75;
      }`);
  });
}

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
  const land = new THREE.Mesh(mergeGeometries(slopes), dusky(new THREE.MeshLambertMaterial({ color: 0xb59c74, side: THREE.DoubleSide })));
  group.add(land);

  const houses = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), withWindows(new THREE.MeshLambertMaterial()), HOUSES);
  const tanks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.9, 0.9, 1.8, 8), dusky(new THREE.MeshLambertMaterial({ color: 0xf1f0ea })), TANKS);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color();
  const lit: THREE.Vector3[] = [];
  for (let i = 0; i < HOUSES; i++) {
    const ring = i % RINGS.length, a = rnd() * Math.PI * 2, t = 0.08 + rnd() * 0.86, [x, z] = at(a, ring, t);
    const big = 1 + ring * 0.45, w = (7 + rnd() * 9) * big, h = (6 + rnd() * rnd() * 16) * big;
    q.setFromAxisAngle(up, Math.atan2(x, z) + (rnd() - 0.5) * 0.5);
    m.compose(new THREE.Vector3(x, heightAt(a, ring, t) + h / 2 - 5, z), q, new THREE.Vector3(w, h, (6 + rnd() * 6) * big));
    houses.setMatrixAt(i, m);
    if (ring === 0 && i / RINGS.length < TANKS) tanks.setMatrixAt(i / RINGS.length, m.makeTranslation(x + (rnd() - 0.5) * w * 0.5, heightAt(a, ring, t) + h - 4.1, z + (rnd() - 0.5) * 3));
    // On the side that looks at the city, clear of the wall
    if (i % 2 === 0) lit.push(new THREE.Vector3(x * 0.96, heightAt(a, ring, t) + h * (0.3 + rnd() * 0.6) - 3, z * 0.96));
    houses.setColorAt(i, color.setHex(WALLS[Math.floor(rnd() * WALLS.length)]).multiplyScalar(0.85 + rnd() * 0.2));
  }
  tanks.count = Math.min(TANKS, Math.ceil(HOUSES / RINGS.length));

  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), dusky(new THREE.MeshLambertMaterial({ flatShading: true })), TREES);
  for (let i = 0; i < TREES; i++) {
    const ring = i % 2, a = rnd() * Math.PI * 2, t = 0.04 + rnd() * 0.8, [x, z] = at(a, ring, t), slim = rnd() < 0.35, r = 2.5 + rnd() * 3;
    m.compose(new THREE.Vector3(x, heightAt(a, ring, t) + r * (slim ? 1.6 : 0.6), z), q.identity(), slim ? new THREE.Vector3(r * 0.45, r * 2.2, r * 0.45) : new THREE.Vector3(r * 1.3, r, r * 1.3));
    trees.setMatrixAt(i, m);
    trees.setColorAt(i, color.setHex(0x4c5a34).multiplyScalar(0.7 + rnd() * 0.5));
  }

  // The hill under a landmark: whichever ring reaches that far, at that angle
  const ground = (x: number, z: number) => {
    const a = Math.atan2(z / INNER.z, x / INNER.x), k = Math.hypot(x / INNER.x, z / INNER.z);
    return Math.max(0, ...RINGS.map(({ out }, ring) => (k >= out && k <= out + 0.28 ? heightAt(a, ring, (k - out) / 0.28) : 0))) - 2;
  };
  group.add(createLandmarks(ground, lit));

  for (const many of [houses, tanks, trees]) many.frustumCulled = false;
  group.add(houses, tanks, trees, createHillLights(lit));
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return group;
}
