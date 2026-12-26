import * as THREE from 'three';
import { createTextured } from '@/shaders/GraffitiMaterial';
import { lightAtNight } from '@/shaders/night';
import { boxWithWorldUVs } from '@/world/geometry/worldUV';

/** Metres: half the glass, the straight part of a window, the point of its arch, the stone round it */
const HALF = 0.44, STRAIGHT = 1.1, POINT = 0.42, SURROUND = 0.13;
/** A door onto a balcony is a window down to the floor */
const DOOR = 1.75;
const SILL = 0.85;
/** The three arches over a balcony, side by side */
const ARCADE = [-1.06, 0, 1.06];
const PARAPET = 0.5;
const RAILING = 0.85;
/** Clear of a shop front this far to each side of its middle */
const SHOP_HALF = 2.7;

const SHUTTERS = [0x5a4026, 0x46614f, 0x3f5a6e, 0x6e4a2a];

function arch(half: number, straight: number, point: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-half, 0);
  s.lineTo(-half, straight);
  s.quadraticCurveTo(-half, straight + point * 0.7, 0, straight + point);
  s.quadraticCurveTo(half, straight + point * 0.7, half, straight);
  s.lineTo(half, 0);
  s.closePath();
  return s;
}

/** The glass and the stone round it, standing on the wall and facing +Z */
function opening(straight: number): { glass: THREE.BufferGeometry; stone: THREE.BufferGeometry } {
  const ring = arch(HALF + SURROUND, straight, POINT + SURROUND * 1.3);
  ring.holes.push(arch(HALF, straight, POINT));
  return {
    glass: new THREE.ShapeGeometry(arch(HALF, straight, POINT), 5),
    stone: new THREE.ExtrudeGeometry(ring, { depth: 0.1, bevelEnabled: false, curveSegments: 5 }),
  };
}

export interface HouseSize { w: number; h: number; d: number; color: number }
export interface HouseOpening { x: number; y: number; door: boolean }

/** Where the windows of a front go: none behind a shop, and three arches in a row over the balcony of a wide house */
export function frontOpenings({ w, h }: Pick<HouseSize, 'w' | 'h'>, shops: number[] = []): HouseOpening[] {
  const floors = Math.max(1, Math.floor(h / 2.8)), storey = h / floors, cols = Math.max(1, Math.floor(w / 2.6));
  const out: HouseOpening[] = [];
  for (let f = 0; f < floors; f++) {
    const balcony = f % 2 === 1, arcade = balcony && w >= 9;
    if (arcade) for (const x of ARCADE) out.push({ x, y: f * storey + 0.2, door: true });
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + (c + 0.5) * (w / cols);
      if (f === 0 && shops.some((s) => Math.abs(s - x) < SHOP_HALF)) continue;
      if (arcade && Math.abs(x) < 2.6) continue;
      const door = balcony && Math.abs(x) < w * 0.25 - 0.3;
      out.push({ x, y: f * storey + (door ? 0.2 : SILL), door });
    }
  }
  return out;
}

/** An old stone house of the hills: arched windows, shutters, a balcony, a low parapet. Foot at the origin, front toward +Z */
export function stoneHouse(size: HouseSize, shops: number[] = []): THREE.Group {
  const { w, h, d, color } = size;
  const group = new THREE.Group();
  const stone = lightAtNight(createTextured('stonewall', 3, color), 'wall');
  const pale = createTextured('stonewall', 3, new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35).getHex());
  const band = createTextured('stonewall', 3, 0xe8dcc0);
  const wood = new THREE.MeshStandardMaterial({ color: SHUTTERS[Math.round(w * 7 + h * 3 + d) % SHUTTERS.length], roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2f2a26, roughness: 0.55, metalness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2e3a, roughness: 0.12, metalness: 0.5 });
  const lamps = lightAtNight(new THREE.MeshStandardMaterial({ color: 0x1a2e3a, roughness: 0.12, metalness: 0.5 }), 'lamp');

  const put = (to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = false): void => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    to.add(m);
  };
  const box = (bw: number, bh: number, bd: number) => boxWithWorldUVs(bw, bh, bd);

  put(group, box(w, h, d), stone, 0, h / 2, 0, true);
  const floors = Math.max(1, Math.floor(h / 2.8)), storey = h / floors;
  for (let f = 1; f < floors; f++) put(group, box(w + 0.1, 0.12, d + 0.1), band, 0, f * storey, 0);

  const window_ = opening(STRAIGHT), door = opening(DOOR);
  const shutter = box(0.42, STRAIGHT, 0.05), sill = box(HALF * 2 + 0.42, 0.1, 0.24);
  const post = box(0.05, STRAIGHT + POINT * 0.9, 0.05), doorPost = box(0.05, DOOR + POINT * 0.9, 0.05), cross = box(HALF * 2, 0.05, 0.05);
  const face = (to: THREE.Object3D, o: HouseOpening, seed: number, shutters: boolean): void => {
    const g = o.door ? door : window_, top = o.door ? DOOR : STRAIGHT;
    put(to, g.glass, Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1 < 0.55 ? lamps : glass, o.x, o.y, 0.02);
    put(to, g.stone, pale, o.x, o.y, 0);
    put(to, o.door ? doorPost : post, wood, o.x, o.y + (top + POINT * 0.9) / 2, 0.04);
    put(to, cross, wood, o.x, o.y + top, 0.04);
    if (o.door) return;
    put(to, cross, wood, o.x, o.y + top / 2, 0.04);
    put(to, sill, pale, o.x, o.y - 0.05, 0.1);
    if (shutters) for (const s of [-1, 1]) put(to, shutter, wood, o.x + s * (HALF + SURROUND + 0.23), o.y + STRAIGHT / 2, 0.05);
  };

  const front = new THREE.Group();
  front.position.z = d / 2;
  group.add(front);
  frontOpenings(size, shops).forEach((o, i) => face(front, o, w * 3 + h + i, !o.door));
  for (const s of [-1, 1]) {
    const side = new THREE.Group();
    side.position.x = (s * w) / 2;
    side.rotation.y = (s * Math.PI) / 2;
    group.add(side);
    // No balcony there: every opening is a window
    frontOpenings({ w: d, h }).filter((o) => !o.door).forEach((o, i) => face(side, o, w * 5 + h + s * 40 + i, false));
  }

  for (let f = 1; f < floors; f += 2) {
    const bw = Math.max(w * 0.5, w >= 9 ? 4 : 0), y = f * storey + 0.12, out = 0.95;
    put(front, box(bw, 0.16, out), pale, 0, y, out / 2, true);
    for (const x of [-bw / 2 + 0.3, bw / 2 - 0.3]) put(front, box(0.18, 0.3, 0.6), pale, x, y - 0.22, 0.3);
    const posts = Math.floor(bw / 0.2), rail = y + 0.08;
    for (let p = 0; p <= posts; p++) put(front, box(0.03, RAILING, 0.03), iron, -bw / 2 + 0.03 + (p * (bw - 0.06)) / posts, rail + RAILING / 2, out - 0.05);
    put(front, box(bw, 0.05, 0.06), iron, 0, rail + RAILING, out - 0.05);
    for (const x of [-bw / 2 + 0.03, bw / 2 - 0.03]) {
      for (const up of [0.12, RAILING]) put(front, box(0.04, 0.05, out), iron, x, rail + up, out / 2);
    }
  }

  put(group, box(w + 0.5, 0.15, d + 0.5), band, 0, h - 0.3, 0, true);
  put(group, box(w + 0.7, 0.22, d + 0.7), pale, 0, h, 0, true);
  for (const s of [-1, 1]) {
    put(group, box(w, PARAPET, 0.22), stone, 0, h + 0.11 + PARAPET / 2, s * (d / 2 - 0.11), true);
    put(group, box(0.22, PARAPET, d - 0.44), stone, s * (w / 2 - 0.11), h + 0.11 + PARAPET / 2, 0, true);
    put(group, box(w + 0.12, 0.08, 0.34), pale, 0, h + 0.15 + PARAPET, s * (d / 2 - 0.11));
    put(group, box(0.34, 0.08, d - 0.56), pale, s * (w / 2 - 0.11), h + 0.15 + PARAPET, 0);
  }
  return group;
}
