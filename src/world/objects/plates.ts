import * as THREE from 'three';
import { lettering, paintedPanel } from './PaintedSign';

const WIDE = 0.46, HIGH = 0.12, ROWS = 32, COLUMNS = 2, COUNT = ROWS * COLUMNS;
/** The sheet is painted this much bigger than life, so the digits stay sharp from a bumper away */
const SCALE = 4;
/** Off the bodywork */
const PROUD = 0.012;

let sheet: THREE.Material | null = null;

/** Black on white, a two-digit code and five digits that look like nobody chose them */
function number(n: number): string { return `${10 + ((n * 7 + 12) % 31)}-${10000 + (((n + 40) * 27644437) % 89989)}`; }

function paint(): THREE.Material {
  if (sheet) return sheet;
  const w = WIDE * SCALE, h = HIGH * SCALE;
  const mat = paintedPanel(w * COLUMNS, h * ROWS, 'الأردن', (c) => {
    for (let i = 0; i < COUNT; i++) {
      const x = Math.floor(i / ROWS) * w, y = (i % ROWS) * h;
      c.fillStyle = '#1b1c1e';
      c.fillRect(x, y, w, h);
      c.fillStyle = '#f0efe9';
      c.fillRect(x + 0.02, y + 0.02, w - 0.04, h - 0.04);
      lettering(c, 'الأردن', x + 0.26, y + h * 0.36, h * 0.38, '#1b1c1e');
      c.direction = 'ltr';
      c.font = `bold ${h * 0.24}px Arial, sans-serif`;
      c.fillText('JORDAN', x + 0.26, y + h * 0.74, 0.4);
      c.font = `bold ${h * 0.72}px Arial, sans-serif`;
      c.fillText(number(i), x + w * 0.63, y + h * 0.54, w * 0.68);
    }
  }).material as THREE.Material;
  mat.transparent = false;
  mat.depthWrite = true;
  return (sheet = mat);
}

/** Number plates laid on the bodywork at these heights, both in one mesh. on: standing at the origin, facing +Z */
export function hangPlates(on: THREE.Object3D, front: number, back: number, n: number): void {
  on.updateMatrixWorld(true);
  const inverse = on.matrixWorld.clone().invert(), ray = new THREE.Raycaster(), pos: number[] = [], uv: number[] = [], normal: number[] = [];
  const row = (n % COUNT) % ROWS, column = Math.floor((n % COUNT) / ROWS), low = 1 - (row + 1) / ROWS, high = 1 - row / ROWS;
  for (const [y, side] of [[front, 1], [back, -1]]) {
    // Whatever stands out furthest behind it, high and low, so that no corner sinks into a bumper
    const reach = (dy: number) => Math.max(...[-0.2, 0, 0.2].map((x) => {
      ray.set(new THREE.Vector3(x, y + dy, side * 9).applyMatrix4(on.matrixWorld), new THREE.Vector3(0, 0, -side).transformDirection(on.matrixWorld));
      const hit = ray.intersectObject(on, true)[0];
      return hit ? Math.abs(hit.point.applyMatrix4(inverse).z) : 0;
    }));
    const top = reach(HIGH * 0.4), bottom = reach(-HIGH * 0.4), step = Math.abs(bottom - top) > 0.06;
    if (!top || !bottom) continue;
    // Over a step in the bodywork, such as the edge of a bumper, it hangs straight down from what stands out
    const lean = step ? 0 : Math.atan2(bottom - top, HIGH * 0.8), out = step ? Math.max(top, bottom) : (top + bottom) / 2;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-lean, side > 0 ? 0 : Math.PI, 0, 'YXZ')).setPosition(0, y, side * (out + PROUD));
    const face = new THREE.PlaneGeometry(WIDE, HIGH).toNonIndexed().applyMatrix4(m), at = face.attributes;
    pos.push(...at.position.array);
    normal.push(...at.normal.array);
    for (let i = 0; i < at.uv.count; i++) uv.push((column + at.uv.getX(i)) / COLUMNS, low + at.uv.getY(i) * (high - low));
  }
  if (!pos.length) return;
  const geo = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', normal, 3], ['uv', uv, 2]] as const) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  const mesh = new THREE.Mesh(geo, paint());
  mesh.name = 'plates';
  mesh.receiveShadow = true;
  on.add(mesh);
}
