import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Fit } from './fit';

/** Where a thing hangs: a joint, and the place from it in metres */
export interface Made { joint: 'head' | 'neck' | 'spine2'; thing: THREE.Object3D; at: [number, number, number] }

const PAINTED = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });

/** Like Paintwork, but round things stay round: they are seen from an arm's length */
class Sewn {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: number): void {
    const g = geo.index ? geo.toNonIndexed() : geo, [r, gr, b] = new THREE.Color(color).toArray();
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 3 }, (_, i) => [r, gr, b][i % 3]), 3));
    this.parts.push(g);
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: number): void { this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color); }

  bar(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, sides = 8): void {
    const geo = new THREE.CylinderGeometry(r, r, a.distanceTo(b), sides, 1);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    this.add(geo.translate(...a.clone().add(b).multiplyScalar(0.5).toArray()), color);
  }

  build(): THREE.Mesh { return mesh(mergeGeometries(this.parts)!, PAINTED); }
}

const GOLD = new THREE.MeshStandardMaterial({ color: 0xffc23a, metalness: 0.85, roughness: 0.28, emissive: 0x4a2c00 });
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The upper part of a ball, on the line of the brow */
const dome = (r = 1, open = Math.PI / 2) => new THREE.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, open);

function cloth(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, side: THREE.Side = THREE.DoubleSide): THREE.MeshStandardMaterial {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = canvas.getContext('2d');
  if (c) paint(c);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9, side });
}

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; };

let weave: THREE.MeshStandardMaterial | null = null;
/** Red on white: the crosses of a Jordanian shemagh, and its edge */
const shemaghCloth = () => weave ??= cloth(128, 128, (c) => {
  c.fillStyle = '#f6f1ea'; c.fillRect(0, 0, 128, 128);
  c.strokeStyle = '#c21f2b'; c.lineWidth = 5;
  for (let y = 0; y < 128; y += 16) for (let x = (y / 16) % 2 * 8; x < 136; x += 16) { c.beginPath(); c.moveTo(x - 5, y + 3); c.lineTo(x + 5, y + 13); c.moveTo(x + 5, y + 3); c.lineTo(x - 5, y + 13); c.stroke(); }
});

let banner: THREE.MeshStandardMaterial | null = null;
const flagCloth = () => banner ??= cloth(256, 512, (c) => {
  // Hung by its hoist, so the stripes run down and the red points down between them
  c.fillStyle = '#111'; c.fillRect(0, 0, 86, 512);
  c.fillStyle = '#f4f2ec'; c.fillRect(85, 0, 86, 512);
  c.fillStyle = '#0a7a3b'; c.fillRect(170, 0, 86, 512);
  c.fillStyle = '#c8102e'; c.beginPath(); c.moveTo(0, 0); c.lineTo(256, 0); c.lineTo(128, 256); c.closePath(); c.fill();
  c.fillStyle = '#fff'; c.beginPath();
  for (let i = 0; i < 14; i++) { const a = Math.PI / 2 + (i * Math.PI) / 7, r = i % 2 ? 9 : 22; c[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * r, 84 + Math.sin(a) * r); }
  c.fill();
});

function hat(fit: Fit, build: (g: THREE.Group, w: number, d: number, h: number) => void): Made {
  const g = new THREE.Group();
  build(g, fit.w + 0.008, fit.d + 0.008, Math.max(0.05, fit.top - fit.brow) + 0.012);
  return { joint: 'head', thing: g, at: [0, fit.brow, fit.z] };
}

const cap = (fit: Fit) => hat(fit, (g, w, d, h) => {
  const p = new Sewn();
  p.add(dome().scale(w, h, d), 0x1f2a44);
  p.add(new THREE.CylinderGeometry(1, 1, 0.02, 22, 1, true).scale(w * 1.01, 1, d * 1.01), 0x141c30);
  // The peak: half a disc, curved down at its sides
  const peak = new THREE.CylinderGeometry(1, 1, 0.008, 18, 1, false, -Math.PI / 2, Math.PI).scale(w * 0.86, 1, 0.085), at = peak.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) - (at.getX(i) / w) ** 2 * 0.022 - at.getZ(i) * 0.18);
  peak.computeVertexNormals();
  p.add(peak.translate(0, 0.002, d * 0.86), 0xe2571f);
  p.add(new THREE.SphereGeometry(0.009, 8, 6).translate(0, h, 0), 0xe2571f);
  g.add(p.build());
});

const beanie = (fit: Fit) => hat(fit, (g, w, d, h) => {
  const p = new Sewn();
  p.add(dome().scale(w * 1.03, h * 1.12, d * 1.03), 0x9c2f3a);
  p.add(new THREE.TorusGeometry(1, 0.13, 8, 24).rotateX(Math.PI / 2).scale(w * 1.02, 0.16, d * 1.02).translate(0, 0.008, 0), 0x7d2430);
  p.add(new THREE.IcosahedronGeometry(0.03, 1).translate(0, h * 1.12 + 0.02, 0), 0xf3e6c8);
  g.add(p.build());
});

const tarboosh = (fit: Fit) => hat(fit, (g, w, d, h) => {
  const p = new Sewn(), top = Math.max(0.12, h + 0.035);
  p.add(new THREE.CylinderGeometry(0.76, 1, top, 24).scale(w * 0.99, 1, d * 0.99).translate(0, top / 2 + 0.004, 0), 0x9e1420);
  p.bar(v(0, top + 0.004, 0), v(w * 0.7, top + 0.002, -d * 0.35), 0.004, 0x15110f);
  p.bar(v(w * 0.7, top + 0.002, -d * 0.35), v(w * 0.92, top - 0.075, -d * 0.45), 0.007, 0x15110f);
  g.add(p.build());
});

const headphones = (fit: Fit) => {
  const g = new THREE.Group(), p = new Sewn(), up = fit.top - fit.eyes + 0.014, w = fit.w + 0.012;
  p.add(new THREE.TorusGeometry(1, 0.1, 8, 24, Math.PI).scale(w, up, 0.12), 0x202225);
  for (const s of [-1, 1]) {
    p.add(new THREE.CylinderGeometry(0.036, 0.036, 0.026, 18).rotateZ(Math.PI / 2).translate(s * (w + 0.004), -0.008, 0), 0x202225);
    p.add(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 18).rotateZ(Math.PI / 2).translate(s * (w + 0.02), -0.008, 0), 0x2fffb0);
  }
  g.add(p.build());
  return { joint: 'head', thing: g, at: [0, fit.eyes, fit.z] } satisfies Made;
};

const crown = (fit: Fit) => hat(fit, (g, w, d, h) => {
  const ring = new THREE.CylinderGeometry(1.05, 1, 1, 30, 1, true), at = ring.attributes.position, tall = Math.max(0.075, h * 0.8);
  for (let i = 0; i < at.count; i++) {
    const up = at.getY(i) > 0, point = Math.abs((((i % 31) / 30) * 5) % 1 - 0.5) * 2;
    at.setXYZ(i, at.getX(i) * w, up ? tall * (0.55 + 0.45 * point) : 0, at.getZ(i) * d);
  }
  ring.computeVertexNormals();
  const gold = GOLD.clone();
  gold.side = THREE.DoubleSide;
  g.add(mesh(ring, gold));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, gem = mesh(new THREE.OctahedronGeometry(0.011), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x1fae6b : 0xd3202f, roughness: 0.15, emissive: i % 2 ? 0x04301b : 0x3a0408 }));
    gem.position.set(Math.sin(a) * w * 1.03, tall * 0.28, Math.cos(a) * d * 1.03);
    g.add(gem);
  }
});

function shades(fit: Fit): Made {
  const g = new THREE.Group(), p = new Sewn(), w = fit.w, arm = fit.front - fit.z;
  for (const s of [-1, 1]) {
    p.add(new THREE.CylinderGeometry(0.032, 0.03, 0.007, 22).rotateX(Math.PI / 2).scale(1, 0.8, 1).translate(s * 0.035, -0.003, 0), 0x0c0d10);
    p.bar(v(s * 0.056, 0.008, 0), v(s * (w + 0.003), 0.008, -0.022), 0.0035, 0x0c0d10);
    p.bar(v(s * (w + 0.003), 0.008, -0.022), v(s * (w + 0.002), 0.004, -arm), 0.0035, 0x0c0d10);
  }
  p.bar(v(-0.009, 0.009, 0.001), v(0.009, 0.009, 0.001), 0.0035, 0xc79a3f);
  g.add(p.build());
  return { joint: 'head', thing: g, at: [0, fit.eyes, fit.front - 0.009] };
}

function shemagh(neck: Fit): Made {
  const g = new THREE.Group(), w = Math.max(0.075, neck.w) + 0.022, d = Math.max(0.075, neck.d) + 0.026;
  const roll = (r: number, y: number, tilt: number) => {
    const t = new THREE.TorusGeometry(1, 0.3, 10, 28), at = t.attributes.position;
    // Folds, so it does not look like a tyre
    for (let i = 0; i < at.count; i++) { const a = Math.atan2(at.getY(i), at.getX(i)), f = 1 + 0.05 * Math.sin(a * 7 + y * 90); at.setXYZ(i, at.getX(i) * f, at.getY(i) * f, at.getZ(i) * (1 + 0.2 * Math.sin(a * 5))); }
    t.rotateX(Math.PI / 2).scale(w * r, 0.095, d * r).rotateX(tilt).translate(0, y, 0).computeVertexNormals();
    const uv = t.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 1.5);
    g.add(mesh(t, cloths));
  };
  const cloths = shemaghCloth();
  cloths.map!.wrapS = cloths.map!.wrapT = THREE.RepeatWrapping;
  roll(1, 0.012, 0.12);
  roll(1.16, -0.022, 0.2);
  // The corner that hangs on the chest
  const corner = new THREE.BufferGeometry();
  corner.setAttribute('position', new THREE.Float32BufferAttribute([-0.115, 0, 0, 0.115, 0, 0, 0, -0.03, 0.03, 0, -0.17, 0.028], 3));
  corner.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 2, 1, 1, 0.8, 1, 0], 2));
  corner.setIndex([0, 3, 2, 2, 3, 1, 0, 2, 1]);
  corner.computeVertexNormals();
  const front = mesh(corner, cloths);
  front.position.set(0, -0.03, d * 1.12);
  g.add(front);
  return { joint: 'neck', thing: g, at: [0, 0.01, neck.z] };
}

function chain(neck: Fit): Made {
  const g = new THREE.Group(), w = Math.max(0.075, neck.w) + 0.03, d = Math.max(0.075, neck.d) + 0.03;
  const line = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, f = Math.max(0, Math.cos(a)); return v(Math.sin(a) * w, 0.03 - f * f * 0.13, Math.cos(a) * d + f * f * 0.055); }), true);
  for (let i = 0; i < 44; i++) {
    const link = mesh(new THREE.TorusGeometry(0.0085, 0.0032, 5, 9), GOLD), at = line.getPointAt(i / 44);
    link.position.copy(at);
    link.lookAt(at.clone().add(line.getTangentAt(i / 44)));
    link.rotateY(Math.PI / 2).rotateX(i % 2 ? Math.PI / 2 : 0);
    g.add(link);
  }
  const plate = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 20).rotateX(Math.PI / 2), GOLD);
  plate.position.copy(line.getPointAt(0)).add(v(0, -0.03, 0.004));
  g.add(plate);
  return { joint: 'neck', thing: g, at: [0, 0, neck.z] };
}

function backpack(): Made {
  const p = new Sewn(), g = new THREE.Group();
  p.add(new RoundedBoxGeometry(0.28, 0.39, 0.13, 4, 0.045).translate(0, 0, -0.03), 0x2c5a4a);
  p.add(new RoundedBoxGeometry(0.21, 0.17, 0.05, 3, 0.02).translate(0, -0.09, -0.105), 0x234a3d);
  p.box(0.21, 0.012, 0.01, 0, -0.012, -0.122, 0xd9b24a);
  g.add(p.build());
  return { joint: 'spine2', thing: g, at: [0, 0.0, -0.17] };
}

function flag(): Made {
  const sheet = new THREE.PlaneGeometry(0.52, 0.86, 14, 16), at = sheet.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), down = 0.43 - at.getY(i), narrow = 0.66 + 0.34 * Math.min(1, down / 0.4);
    // Round the shoulders, then out behind in folds
    at.setXYZ(i, x * narrow, -down, 0.05 * Math.cos(x * 5) - 0.05 - down * 0.24 + Math.sin(x * 26) * 0.018 * Math.min(1, down * 2.4));
  }
  sheet.rotateY(Math.PI).computeVertexNormals();
  // Turned round, so what was in front is behind
  for (let i = 0; i < at.count; i++) at.setZ(i, -at.getZ(i));
  sheet.computeVertexNormals();
  const g = new THREE.Group();
  g.add(mesh(sheet, flagCloth()));
  return { joint: 'spine2', thing: g, at: [0, 0.175, -0.12] };
}

function oud(): Made {
  const p = new Sewn(), g = new THREE.Group(), body = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), at = body.attributes.position;
  // Half a pear: round below, drawn in to the neck above
  for (let i = 0; i < at.count; i++) { const y = at.getZ(i); at.setXYZ(i, at.getX(i) * 0.165 * (1 - 0.42 * Math.max(0, y)), y * 0.225, -at.getY(i) * 0.115); }
  body.computeVertexNormals();
  p.add(body, 0x6e3b1e);
  const face = new THREE.CircleGeometry(1, 26), f = face.attributes.position;
  for (let i = 0; i < f.count; i++) { const y = f.getY(i); f.setXYZ(i, f.getX(i) * 0.163 * (1 - 0.42 * Math.max(0, y)), y * 0.223, 0.003); }
  face.computeVertexNormals();
  p.add(face, 0xd9a860);
  p.add(new THREE.CircleGeometry(0.045, 18).translate(0, 0.02, 0.006), 0x2a1711);
  p.box(0.1, 0.012, 0.012, 0, -0.12, 0.008, 0x2a1711);
  p.box(0.042, 0.27, 0.026, 0, 0.33, -0.008, 0x3a2012);
  p.bar(v(0, 0.455, -0.008), v(0, 0.5, -0.12), 0.017, 0x3a2012, 5);
  for (const x of [-0.012, -0.004, 0.004, 0.012]) p.bar(v(x, -0.12, 0.016), v(x, 0.455, 0.008), 0.0011, 0xf3e6c8, 3);
  const inner = p.build();
  // Strings to the back of the rider, neck over the shoulder
  inner.rotation.z = -0.55;
  g.add(inner);
  return { joint: 'spine2', thing: g, at: [0.02, -0.02, -0.15] };
}

const MAKE: Record<string, (head: Fit, neck: Fit) => Made> = {
  cap, beanie, tarboosh, headphones, crown, shades, shemagh: (_, n) => shemagh(n), chain: (_, n) => chain(n), backpack, flag, oud,
};

/** A thing from the shop, cut to this rider. Null for what is not worn, such as a trail */
export const makeGear = (id: string, head: Fit, neck: Fit): Made | null => MAKE[id]?.(head, neck) ?? null;
