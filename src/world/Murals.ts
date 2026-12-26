import * as THREE from 'three';
import { lightAtNight } from '@/shaders/night';
import { ART_WALL, ART_WALLS } from './artWalls';
import { PITCH } from './zones/layouts/connectors';

type Ink = CanvasRenderingContext2D;
interface Mural { x: number; z: number; w: number; d: number; /** Above the ground it lies on */ y?: number; rot?: number; /** Up on the two long faces of an art wall, d being its height */ wall?: boolean; paint: (c: Ink, w: number, d: number) => void }

const CREAM = '#f3e6c8', RED = '#b8432f', GREEN = '#2f6b4f', GOLD = '#e0a83a', BLUE = '#2d5d84', DARK = '#2a2622';

function text(c: Ink, s: string, x: number, y: number, size: number, color: string, rim?: string): void {
  c.font = `${size}px Lalezar, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  if (rim) { c.strokeStyle = rim; c.lineWidth = size * 0.16; c.strokeText(s, x, y); }
  c.fillStyle = color;
  c.fillText(s, x, y);
}

/** Eight-pointed star, the figure Arab tiling is built from */
function star(c: Ink, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color;
  for (const turn of [0, Math.PI / 4]) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.fillRect(-r * 0.71, -r * 0.71, r * 1.42, r * 1.42);
    c.restore();
  }
}

/** A band of the red and white weave of a shemagh */
function weave(c: Ink, x: number, y: number, w: number, h: number, cell: number): void {
  c.fillStyle = CREAM;
  c.fillRect(x, y, w, h);
  c.fillStyle = RED;
  for (let i = 0; i * cell < w; i++) for (let j = 0; j * cell < h; j++) {
    if ((i + j) % 2) continue;
    c.beginPath();
    c.moveTo(x + i * cell, y + (j + 0.5) * cell);
    c.lineTo(x + (i + 0.5) * cell, y + j * cell);
    c.lineTo(x + (i + 1) * cell, y + (j + 0.5) * cell);
    c.lineTo(x + (i + 0.5) * cell, y + (j + 1) * cell);
    c.fill();
  }
}

/** The hills of Amman: houses stacked on houses, under a low sun */
function hillside(sky: string, sun: string, houses: string[], word: string, ink: string, rim: string) {
  return (c: Ink, w: number, d: number): void => {
    c.fillStyle = sky;
    c.fillRect(0, 0, w, d);
    c.fillStyle = sun;
    c.beginPath();
    c.arc(w * 0.5, d * 0.5, d * 0.46, 0, Math.PI * 2);
    c.fill();
    let seed = 41;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let row = 0; row < 4; row++) {
      for (let x = -0.3; x < w; ) {
        const bw = 0.55 + rnd() * 0.6;
        // Two hills with the valley between them
        const hill = 0.5 + 0.5 * Math.cos((x / w) * Math.PI * 2);
        const top = d * (0.94 - 0.62 * hill) + row * 0.5 + rnd() * 0.3;
        c.fillStyle = houses[Math.floor(rnd() * houses.length)];
        c.fillRect(x, top, bw + 0.02, d - top);
        c.fillStyle = DARK;
        for (let wy = top + 0.14; wy < top + 0.5; wy += 0.26) for (let wx = x + 0.1; wx < x + bw - 0.12; wx += 0.24) c.fillRect(wx, wy, 0.09, 0.13);
        x += bw;
      }
    }
    text(c, word, w / 2, d * 0.56, 2.1, ink, rim);
  };
}

const onWall = (at: { x: number; z: number }) => ({ ...at, w: ART_WALL.width, d: ART_WALL.height, wall: true });

/** In metres; every zone's own coordinates */
export const MURALS: Record<string, Mural[]> = {
  connectors: [
    {
      // The neighbourhood's pitch, green paint on the tarmac
      x: PITCH.x, z: PITCH.z, w: PITCH.w, d: PITCH.d,
      paint: (c, w, d) => {
        c.fillStyle = '#4a7a55';
        c.fillRect(0, 0, w, d);
        c.fillStyle = '#548762';
        for (let i = 0; i < 7; i += 2) c.fillRect((i * w) / 7, 0, w / 7, d);
        c.strokeStyle = CREAM;
        c.lineWidth = 0.13;
        c.strokeRect(0.4, 0.4, w - 0.8, d - 0.8);
        c.beginPath();
        c.moveTo(w / 2, 0.4);
        c.lineTo(w / 2, d - 0.4);
        c.stroke();
        for (const [x, y, r, from, to] of [[w / 2, d / 2, 2.6, 0, 7], [0.4, d / 2, 4.6, -Math.PI / 2, Math.PI / 2], [w - 0.4, d / 2, 4.6, Math.PI / 2, Math.PI * 1.5]]) { c.beginPath(); c.arc(x, y, r, from, to); c.stroke(); }
        text(c, 'فريق الحارة', w / 2, d * 0.84, 1.9, CREAM);
      },
    },
    { x: 230, z: -6, w: 9, d: 3, paint: (c, w, d) => text(c, 'موقف مجاني', w / 2, d / 2, 2.2, CREAM) },
  ],
  street: [
    { ...onWall(ART_WALLS.street), paint: hillside('#e58a4e', '#f6cf6a', [CREAM, '#d9b98a', RED, '#c98f5c'], 'وسط البلد', CREAM, RED) },
    {
      x: 0, z: 11.5, w: 13.4, d: 5.4,
      paint: (c, w, d) => {
        weave(c, 0, 0, w, d, 0.36);
        c.fillStyle = DARK;
        c.fillRect(0, 0.72, w, d - 1.44);
        text(c, 'عمّان', w / 2, d / 2 + 0.1, 4.4, GOLD, RED);
        for (const x of [1.7, w - 1.7]) { star(c, x, d / 2, 1.2, GREEN); star(c, x, d / 2, 0.66, CREAM); }
      },
    },
    {
      x: 25, z: 8, w: 10.6, d: 10.6,
      paint: (c, w) => {
        const m = w / 2;
        for (const [r, color] of [[5.2, BLUE], [4.5, CREAM], [4.1, RED], [3.1, GOLD], [2.1, DARK]] as const) { c.fillStyle = color; c.beginPath(); c.arc(m, m, r, 0, Math.PI * 2); c.fill(); }
        star(c, m, m, 1.5, CREAM);
      },
    },
  ],
  skate_park: [
    { ...onWall(ART_WALLS.skate_park), paint: hillside('#1f3f5c', GOLD, [BLUE, '#4f86a8', GREEN, CREAM], 'اركب الحيط', GOLD, DARK) },
    {
      x: -18.4, z: 0, w: 8, d: 8,
      paint: (c, w) => {
        const m = w / 2;
        for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? GOLD : RED; c.beginPath(); c.moveTo(m, m); c.arc(m, m, 4, i * Math.PI / 8, (i + 1) * Math.PI / 8); c.fill(); }
        c.fillStyle = DARK; c.beginPath(); c.arc(m, m, 1.7, 0, Math.PI * 2); c.fill();
        star(c, m, m, 1.25, CREAM);
      },
    },
    {
      x: 1.5, z: 11.4, w: 11, d: 3.6,
      paint: (c, w, d) => {
        c.fillStyle = GREEN; c.fillRect(0, 0, w, d);
        c.strokeStyle = CREAM; c.lineWidth = 0.12; c.strokeRect(0.25, 0.25, w - 0.5, d - 0.5);
        text(c, 'تزلّج', w / 2, d / 2 + 0.1, 2.9, CREAM, DARK);
      },
    },
  ],
  old_amman: [
    {
      x: -13, z: 0, w: 12.4, d: 12.4,
      paint: (c, w) => {
        const m = w / 2;
        c.fillStyle = GREEN; c.beginPath(); c.arc(m, m, 6.1, 0, Math.PI * 2); c.fill();
        c.fillStyle = CREAM; c.beginPath(); c.arc(m, m, 5.7, 0, Math.PI * 2); c.fill();
        for (let i = 0; i < 8; i++) star(c, m + Math.cos(i * Math.PI / 4) * 4.2, m + Math.sin(i * Math.PI / 4) * 4.2, 0.95, i % 2 ? RED : BLUE);
        star(c, m, m, 2.7, RED); star(c, m, m, 2.1, GOLD); star(c, m, m, 1.2, DARK);
      },
    },
  ],
  wadi: [
    { ...onWall(ART_WALLS.wadi), paint: hillside('#c9603f', '#f3c65f', [CREAM, '#e3c293', '#8f4a35', '#d59a63'], 'سبع جبال', CREAM, DARK) },
    {
      // Round the foot of the volcano: water in the bottom of the valley
      x: 25, z: -11, w: 13, d: 13,
      paint: (c, w) => {
        const m = w / 2;
        for (const [r, color] of [[6.4, BLUE], [5.8, CREAM], [5.5, BLUE], [4.7, CREAM], [4.4, GOLD]] as const) { c.fillStyle = color; c.beginPath(); c.arc(m, m, r, 0, Math.PI * 2); c.fill(); }
        for (let i = 0; i < 12; i++) star(c, m + Math.cos(i * Math.PI / 6) * 5.15, m + Math.sin(i * Math.PI / 6) * 5.15, 0.3, CREAM);
        for (let i = 0; i < 8; i++) star(c, m + Math.cos(i * Math.PI / 4) * 3.6, m + Math.sin(i * Math.PI / 4) * 3.6, 0.62, i % 2 ? RED : GREEN);
      },
    },
    {
      x: -0.6, z: 5.6, w: 8.4, d: 4,
      paint: (c, w, d) => {
        weave(c, 0, 0, w, d, 0.32);
        c.fillStyle = DARK;
        c.fillRect(0, 0.64, w, d - 1.28);
        text(c, 'الوادي', w / 2, d / 2 + 0.1, 3, GOLD, RED);
      },
    },
  ],
};

const PIXELS = 72;

/** Painted on the paving and worn by wheels. The letters need their font, so wait for it first */
export async function createMurals(zone: string): Promise<THREE.Group> {
  const group = new THREE.Group();
  group.name = 'murals';
  // The Arabic letters sit in their own font file, fetched only when asked for
  await document.fonts?.load('40px Lalezar', 'عمّان تزلّج وسط البلد اركب الحيط الوادي سبع جبال فريق الحارة موقف مجاني').catch(() => undefined);
  for (const m of MURALS[zone] ?? []) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(m.w * PIXELS);
    canvas.height = Math.round(m.d * PIXELS);
    const c = canvas.getContext('2d');
    if (!c) continue;
    c.scale(PIXELS, PIXELS);
    m.paint(c, m.w, m.d);
    wear(c, m.w, m.d);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const material = lightAtNight(new THREE.MeshStandardMaterial({ map, color: 0x9a938a, roughness: 0.62, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'paint');
    const geometry = new THREE.PlaneGeometry(m.w, m.d);
    if (!m.wall) geometry.rotateX(-Math.PI / 2);
    for (const face of m.wall ? [1, -1] : [0]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(m.x, (m.wall ? m.d / 2 : 0.02) + (m.y ?? 0), m.z + face * (ART_WALL.depth / 2 + 0.01));
      mesh.rotation.y = (m.rot ?? 0) + (face < 0 ? Math.PI : 0);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}

/** Chips and scuffs, the same every time */
function wear(c: Ink, w: number, d: number): void {
  let seed = 77;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0, n = w * d * 14; i < n; i++) {
    c.globalAlpha = 0.25 + rnd() * 0.6;
    c.beginPath();
    c.ellipse(rnd() * w, rnd() * d, 0.01 + rnd() * rnd() * 0.09, 0.01 + rnd() * 0.025, rnd() * 3, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 0.14;
  c.fillRect(0, 0, w, d);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
}
