import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, worldVaryings } from '@/shaders/patch';

const STONE = 0xe6d8bb, GLASS = 0x5f7f9c, DARK_GLASS = 0x34465c, DOME = 0x3f86a3, SHADE = 0x6f7683;

/** Ground at a place on the hills */
type Ground = (x: number, z: number) => number;

/**
 * What tells you the hills are Amman's: the flag on its pole at Raghadan, the blue dome of the King Abdullah mosque,
 * the pair of towers at Abdali, the stepped drum of Le Royal and the twin towers of the Sixth Circle.
 * Shapes from photographs, places chosen to be seen from the zones. lit collects windows to light at night
 */
export function createLandmarks(ground: Ground, lit: THREE.Vector3[]): THREE.Group {
  const parts: THREE.BufferGeometry[] = [], tone = new THREE.Color();
  const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, turn = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, paint = new Float32Array(n * 3);
    tone.setHex(color);
    for (let i = 0; i < n; i++) tone.toArray(paint, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(paint, 3));
    g.deleteAttribute('uv');
    parts.push(g.rotateY(turn).translate(x, y, z));
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const drum = (top: number, foot: number, h: number, sides = 20) => new THREE.CylinderGeometry(top, foot, h, sides);
  /** Windows up the side that looks at the city */
  const windows = (x: number, z: number, half: number, from: number, to: number, out: number) => {
    const l = Math.hypot(x, z), nx = -x / l, nz = -z / l;
    for (let y = from, i = 0; y < to; y += 4.5, i++) for (const s of [-0.7, 0, 0.7]) if ((i * 7 + s * 10) % 3 !== 0) lit.push(new THREE.Vector3(x + nx * out - nz * half * s, y, z + nz * out + nx * half * s));
  };

  // === The flag ===
  const pole = { x: 70, z: -345 }, foot = ground(pole.x, pole.z), tall = 105;
  add(drum(0.45, 1.3, tall, 10), 0xe9ebee, pole.x, foot + tall / 2, pole.z);
  const flag = jordanFlag(36, 18);
  flag.position.set(pole.x, foot + tall - 10, pole.z);

  // === The blue mosque: an eight sided hall, its dome, and a minaret either side ===
  {
    const x = -118, z = -296, y = ground(x, z) + 6;
    add(drum(17, 21, 12, 8), STONE, x, y + 2, z);
    add(drum(15.6, 16, 5, 32), SHADE, x, y + 9.5, z);
    add(new THREE.SphereGeometry(16, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.86, 1), DOME, x, y + 12, z);
    add(new THREE.SphereGeometry(5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), DOME, x + 34, y + 5, z + 6);
    for (const s of [-1, 1]) {
      const mx = x + s * 29;
      add(drum(2.1, 2.5, 34, 8), STONE, mx, y + 13, z);
      add(drum(3.7, 2.4, 3, 8), STONE, mx, y + 31.5, z);
      add(drum(1.7, 1.9, 9, 8), STONE, mx, y + 37, z);
      add(new THREE.SphereGeometry(2, 10, 8).scale(1, 1.3, 1), STONE, mx, y + 42.5, z);
      add(drum(0.05, 0.3, 4, 6), STONE, mx, y + 46.5, z);
    }
  }

  // === Abdali: two slim towers whose tops sweep up, back to back ===
  for (const [dx, high, color] of [[0, 92, DARK_GLASS], [21, 76, 0x7a4a4a]] as const) {
    const x = -262 + dx, z = -262 - dx * 0.8, y = ground(x, z), side = new THREE.Shape();
    side.moveTo(-6.5, -6);
    side.lineTo(6.5, -6);
    side.lineTo(6.5, high * 0.8);
    side.quadraticCurveTo(5, high * 0.96, -4, high);
    side.quadraticCurveTo(-7.4, high * 0.6, -6.5, -6);
    add(new THREE.ExtrudeGeometry(side, { depth: 11, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -5.5), color, x, y, z, 0.8);
    windows(x, z, 6, y + 14, y + high * 0.8, 8);
  }

  // === Le Royal: a drum of rings on a wider foot ===
  {
    const x = 205, z = -300, y = ground(x, z);
    add(drum(19, 20, 14), STONE, x, y + 5, z);
    for (let i = 0; i < 9; i++) {
      add(drum(13 - i * 0.12, 13 - i * 0.12, 3.6), STONE, x, y + 14 + i * 5, z);
      add(drum(12.3 - i * 0.12, 12.3 - i * 0.12, 1.4), SHADE, x, y + 16.5 + i * 5, z);
    }
    add(drum(9, 9, 5), STONE, x, y + 60, z);
    windows(x, z, 10, y + 16, y + 56, 13);
  }

  // === The twin towers, off to the west and the south ===
  for (const [x, z] of [[-385, 40], [-392, 72], [-60, 300]]) {
    const y = ground(x, z), high = z === 300 ? 58 : 84;
    add(box(15, high + 8, 15), GLASS, x, y + high / 2 - 4, z, 0.3);
    add(box(9, 7, 9), SHADE, x, y + high + 3, z, 0.3);
    windows(x, z, 7, y + 12, y + high - 4, 9);
  }

  const group = new THREE.Group();
  group.name = 'landmarks';
  group.add(new THREE.Mesh(mergeGeometries(parts), withFloors(new THREE.MeshLambertMaterial({ vertexColors: true }))), flag);
  return group;
}

/** Floors and bays of glass on the dark walls of the towers, which are plain slabs without them */
function withFloors(mat: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  return patch(mat, 'floors', (shader) => {
    worldVaryings(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // Not the dome: it is far greener than it is red
      if (abs(vWorldN.y) < 0.3 && dot(vColor.rgb, vec3(0.33)) < 0.26 && vColor.g < vColor.r * 4.0) {
        vec2 at = vec2((abs(vWorldN.x) > abs(vWorldN.z) ? vWorldP.z : vWorldP.x) / 3.4, vWorldP.y / 3.8), soft = fwidth(at);
        vec2 pane = smoothstep(vec2(0.34) + soft, vec2(0.34) - soft, abs(fract(at) - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb * 1.7 + 0.06, diffuseColor.rgb * 0.55, pane.x * pane.y);
      }`);
  });
}

/** Out of the haze, or its black turns tan and its green yellow. Black, white and green, with the red triangle and its seven pointed star, flying from its left edge */
function jordanFlag(w: number, h: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const c = canvas.getContext('2d');
  if (c) {
    ['#111111', '#f4f4f0', '#1d7a43'].forEach((color, i) => { c.fillStyle = color; c.fillRect(0, (i * 256) / 3, 512, 86); });
    c.fillStyle = '#c4202f';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(256, 128); c.lineTo(0, 256); c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    for (let i = 0; i < 14; i++) { const a = (i * Math.PI) / 7 - Math.PI / 2, r = i % 2 ? 11 : 25; c.lineTo(86 + Math.cos(a) * r, 128 + Math.sin(a) * r); }
    c.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(w, h, 24, 4).translate(w / 2, 0, 0), p = geo.attributes.position;
  // Caught in a light wind: it ripples, and the free end hangs
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) / w;
    p.setZ(i, Math.sin(t * 9) * 1.7 * t);
    p.setY(i, p.getY(i) - t * t * 5);
    p.setX(i, t * w * 0.94);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, fog: false }));
}
