import * as THREE from 'three';
import { RAMPS } from '@/shaders/GraffitiMaterial';
import { addOutline } from '@/shaders/OutlineShader';
import { lettering, paintedPanel } from '@/world/objects/PaintedSign';

const INK = 0x17130f, ORANGE = '#ff6b35', PAPER = '#f7eedc', GOLD = '#ffc83d';
/** The block a letter is painted on, metres */
const TILE = { w: 1, h: 1.14, d: 0.24, round: 0.13 };
const RIM = 0.05;
const CASE = { w: 1, h: 0.64, d: 0.16, round: 0.05 };

function rounded(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y);
  return s.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
}

function slab(w: number, h: number, d: number, r: number, material: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.ExtrudeGeometry(rounded(w, h, r), { depth: d, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -d / 2), material);
}

function rimmed(mesh: THREE.Mesh, rim: number): THREE.Mesh {
  addOutline(mesh, INK, rim);
  return mesh;
}

/** The same picture on the front and on the back, so nothing reads mirrored from behind */
function bothSides(make: () => THREE.Mesh, z: number): THREE.Object3D[] {
  const front = make(), back = make();
  front.position.z = z;
  back.position.z = -z;
  back.rotation.y = Math.PI;
  return [front, back];
}

/** A chunky block with one letter painted on both faces, in the face of the score. Unlit, so it is as bright at night */
export function letterModel(letter: string): THREE.Group {
  const g = new THREE.Group(), { w, h, d, round } = TILE;
  g.add(rimmed(slab(w, h, d, round, new THREE.MeshBasicMaterial({ color: ORANGE })), RIM));
  g.add(...bothSides(() => paintedPanel(w, h, letter, (c) => {
    // Lalezar sits low in its line, and its shadow falls straight down as on the HUD
    lettering(c, letter, w / 2, h * 0.63, 1.2, '#17130f', w * 0.92);
    lettering(c, letter, w / 2, h * 0.57, 1.2, PAPER, w * 0.92);
  }, true), d / 2 + 0.004));
  return g;
}

/** A cassette with a handwritten label, half the size of a letter's block */
export function tapeModel(label: string): THREE.Group {
  const g = new THREE.Group(), { w, h, d, round } = CASE;
  const toon = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap: RAMPS.r3, emissive: color, emissiveIntensity: 0.35 });
  g.add(rimmed(slab(w, h, d, round, toon(0x3a3330)), 0.03));
  // The thick part along the bottom, where the tape runs past the heads
  const lip = slab(0.62, 0.15, d + 0.07, 0.03, toon(0x4b4340));
  lip.position.y = -h / 2 + 0.085;
  g.add(lip);
  g.add(...bothSides(() => paintedPanel(w, h, label, (c) => {
    c.fillStyle = GOLD;
    c.fillRect(0.07, 0.06, 0.86, 0.4);
    c.fillStyle = PAPER;
    c.fillRect(0.11, 0.09, 0.78, 0.14);
    lettering(c, label, w / 2, 0.17, 0.15, '#17130f', 0.74);
    c.fillStyle = '#17130f';
    c.fillRect(0.24, 0.265, 0.52, 0.16);
    c.fillStyle = PAPER;
    for (const x of [0.33, 0.67]) {
      c.beginPath();
      c.arc(x, 0.345, 0.062, 0, Math.PI * 2);
      c.fill();
    }
    // The hub teeth, and the brown tape wound more on one side
    c.fillStyle = '#17130f';
    for (const x of [0.33, 0.67]) {
      c.beginPath();
      c.arc(x, 0.345, 0.03, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#7a4a2c';
    c.fillRect(0.43, 0.3, 0.09, 0.09);
  }, true), d / 2 + 0.004));
  g.scale.setScalar(0.62);
  return g;
}
