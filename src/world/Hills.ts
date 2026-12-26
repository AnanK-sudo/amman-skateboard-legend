import * as THREE from 'three';
import { createHillLights } from './Lamps';
import { createLandmarks } from './Landmarks';
import { nightLevel } from '@/shaders/night';
import { patch } from '@/shaders/patch';
import { layOutCity, type Lot, type Tree } from './hillCity';
import { plantTrees, type Plant } from './foliage/plants';
import { CENTRE, INNER, OUTER, gradientNoise, groundAt, outAt, ridged } from './terrain';

/** Cream limestone and the odd painted wall */
const WALLS = [0xe9d9b8, 0xdcc8a2, 0xf0e4ca, 0xd2bb94, 0xe4cfae, 0xcfae92];

/** Dry earth, olive scrub and bare limestone on the crests */
const EARTH = 0xb59c74, SCRUB = 0x8a8a5a, ROCK = 0xcdbb98;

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
      .replace('#include <common>', '#include <common>\nvarying vec3 vWall; varying vec3 vSide; varying vec2 vHouse;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = normal; vHouse = vec2(instanceMatrix[3].x + instanceMatrix[3].z, length(instanceMatrix[1].xyz) * 0.5);\nvWall = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float nightLevel; varying vec3 vWall; varying vec3 vSide; varying vec2 vHouse; float litPane = 0.0;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.6, 0.27) * litPane * nightLevel;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 1.0 - ${DUSK} * nightLevel;
      if (abs(vSide.y) < 0.5) {
        // Each house has windows of its own size. Floors are counted down from the roof
        float who = floor(vHouse.x), under = vHouse.y - vWall.y; vec4 own = fract(sin(who * vec4(1.0, 2.3, 3.7, 5.1)) * 43758.5);
        vec2 at = vec2(abs(vSide.x) > 0.5 ? vWall.z : vWall.x, -under) / vec2(mix(2.5, 3.7, own.x), 3.4), cell = floor(at), mid = fract(at) - 0.5, in_ = abs(mid);
        vec2 size = vec2(mix(0.15, 0.27, own.y), mix(0.19, 0.27, own.z));
        float soft = max(fwidth(at.x), fwidth(at.y)), dice = fract(sin(dot(cell, vec2(12.99, 78.23)) + who) * 43758.5), some = step(0.2, dice);
        #define BOX(w, h) (1.0 - smoothstep((w) - soft, (w) + soft, in_.x)) * (1.0 - smoothstep((h) - soft, (h) + soft, in_.y))
        float pane = BOX(size.x, size.y), frame = BOX(size.x + 0.035, size.y + 0.035) - pane, far = smoothstep(0.3, 0.7, soft), near = 1.0 - smoothstep(0.08, 0.3, soft);
        // Shutters let down part of the way, and a column of balconies on some
        float shut = pane * step(size.y - 2.0 * size.y * fract(dice * 7.3) * step(0.45, dice), mid.y);
        float porch = step(0.4, own.w) * step(abs(cell.x - floor((own.x - 0.5) * 3.0)), 0.5) * step(3.4, under) * step(in_.x, 0.46);
        float rail = porch * smoothstep(-0.13 + soft, -0.13 - soft, mid.y) * smoothstep(-0.45 - soft, -0.45 + soft, mid.y), slab = porch * step(mid.y, -0.45);
        vec3 wall = diffuseColor.rgb * (1.0 + near * (0.07 * frame + 0.12 * smoothstep(0.0, 0.1, 0.55 - under) - 0.3 * smoothstep(0.16, 0.0, abs(under - 0.68))));
        // Rain runs down from the roof and dust sits at the foot
        wall *= 1.0 - near * 0.1 * smoothstep(3.0, 0.6, under) * step(0.5, fract(at.x * 1.7 + own.y * 5.0));
        vec3 glass = mix(diffuseColor.rgb * 0.34, vec3(0.13, 0.17, 0.2), 0.45 * near);
        diffuseColor.rgb = mix(wall, mix(glass, wall * 0.82, shut * near), pane * some * (1.0 - far));
        diffuseColor.rgb = mix(diffuseColor.rgb, wall * 0.62, rail * near * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, wall * 1.1, slab * near);
        pane *= 1.0 - shut * near;
        float home = step(0.66, fract(sin(dot(cell, vec2(39.3, 11.1)) + who * 1.7) * 24634.6));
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

  // === The land: finer near the town, where it is seen ===
  const around = 300, up = 54, pos: number[] = [], paint: number[] = [], index: number[] = [], tone = new THREE.Color(), other = new THREE.Color();
  for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) {
    const a = (i / around) * Math.PI * 2, k = 1 + (OUTER - 1) * (j / up) ** 1.25, x = Math.cos(a) * INNER.x * k, z = Math.sin(a) * INNER.z * k, y = groundAt(x, z);
    pos.push(x, j === 0 ? -1.6 : y, z);
    const green = THREE.MathUtils.clamp(0.4 - gradientNoise(x / 95 - 12, z / 95 + 40) * 1.4, 0, 1), bare = ridged(x / 330 + 4.2, z / 330 - 1.7);
    tone.setHex(EARTH).lerp(other.setHex(SCRUB), green * 0.7).lerp(other.setHex(ROCK), THREE.MathUtils.smoothstep(bare, 0.62, 0.9) * 0.8).multiplyScalar(0.9 + 0.2 * gradientNoise(x / 17, z / 17));
    paint.push(tone.r, tone.g, tone.b);
  }
  for (let j = 0; j < up; j++) for (let i = 0; i < around; i++) {
    const p = j * (around + 1) + i, q = p + around + 1;
    index.push(p, q, p + 1, p + 1, q, q + 1);
  }
  // Level ground from the foot of the hills in under the edge of town
  const inside = pos.length / 3;
  for (let i = 0; i <= around; i++) { const a = (i / around) * Math.PI * 2; pos.push(Math.cos(a) * INNER.x * 0.68, -1.2, Math.sin(a) * INNER.z * 0.68); tone.setHex(EARTH).multiplyScalar(0.95); paint.push(tone.r, tone.g, tone.b); }
  for (let i = 0; i < around; i++) index.push(inside + i, i, inside + i + 1, inside + i + 1, i, i + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  group.add(new THREE.Mesh(geo, dusky(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))));

  // === The city on it ===
  const { lots, trees: all } = layOutCity(rnd);
  // In the first rows, where they are seen for what they are, they are the same trees as in the garden
  const close = (t: Tree) => outAt(t.x, t.z) < 1.1, spots = all.filter((t) => !close(t));
  const grown = plantTrees(all.filter(close).map((t): Plant => ({ kind: t.slim ? 'cypress' : 'olive', x: t.x, y: t.y - 0.2, z: t.z, size: t.r / (t.slim ? 1.9 : 1.7) })));
  grown.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  group.add(grown);
  const box = new THREE.BoxGeometry(1, 1, 1), walls = withWindows(new THREE.MeshLambertMaterial());
  // A top floor set back from the street on some, with the roof of the house as its terrace
  const topped = lots.filter((l) => l.kind !== 'old' && l.tint > 0.45), tanked = lots.filter((l) => outAt(l.x, l.z) < 1.35 && l.tint < 0.8);
  const houses = new THREE.InstancedMesh(box, walls, lots.length), tops = new THREE.InstancedMesh(box, walls, topped.length);
  const tanks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.9, 0.9, 1.8, 8), dusky(new THREE.MeshLambertMaterial({ color: 0xf1f0ea })), tanked.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), upward = new THREE.Vector3(0, 1, 0), color = new THREE.Color(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const lit: THREE.Vector3[] = [];
  const wall = (l: Lot) => color.setHex(WALLS[Math.floor(l.tint * 997) % WALLS.length]).multiplyScalar(0.85 + ((l.tint * 53) % 1) * 0.2);
  /** Metres a house goes into the slope, so it never hangs over it */
  const DUG = 7;
  lots.forEach((l, i) => {
    houses.setMatrixAt(i, m.compose(at.set(l.x, l.y + (l.h - DUG) / 2, l.z), q.setFromAxisAngle(upward, l.turn), size.set(l.w, l.h + DUG, l.d)));
    houses.setColorAt(i, wall(l));
    // On the side that looks at the city, clear of the wall
    if (i % 3 === 0) { const l2 = Math.hypot(l.x, l.z), o = l.d / 2 + 1.5; lit.push(new THREE.Vector3(l.x - (l.x / l2) * o, l.y + l.h * (0.2 + rnd() * 0.7), l.z - (l.z / l2) * o)); }
  });
  topped.forEach((l, i) => {
    const h = 3.6 * (l.kind === 'towers' ? 2 : 1), back = l.d * 0.14, s = Math.sin(l.turn), c = Math.cos(l.turn);
    tops.setMatrixAt(i, m.compose(at.set(l.x + s * back, l.y + l.h + h / 2, l.z + c * back), q.setFromAxisAngle(upward, l.turn), size.set(l.w * 0.68, h, l.d * 0.62)));
    tops.setColorAt(i, wall(l));
  });
  tanked.forEach((l, i) => tanks.setMatrixAt(i, m.makeTranslation(l.x + Math.cos(l.turn) * l.w * 0.38, l.y + l.h + 0.9, l.z - Math.sin(l.turn) * l.w * 0.38)));

  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), dusky(new THREE.MeshLambertMaterial({ flatShading: true })), spots.length);
  spots.forEach(({ x, z, y, r, slim }, i) => {
    trees.setMatrixAt(i, m.compose(at.set(x, y + r * (slim ? 1.6 : 0.6), z), q.identity(), slim ? size.set(r * 0.45, r * 2.2, r * 0.45) : size.set(r * 1.3, r, r * 1.3)));
    trees.setColorAt(i, color.setHex(0x4c5a34).multiplyScalar(0.7 + rnd() * 0.5));
  });

  group.add(createLandmarks(groundAt, lit));

  for (const many of [houses, tops, tanks, trees]) many.frustumCulled = false;
  group.add(houses, tops, tanks, trees, createHillLights(lit));
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return group;
}
