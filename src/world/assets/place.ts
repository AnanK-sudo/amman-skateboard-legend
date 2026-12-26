import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CATALOG } from './catalog.gen';
import { kindOf } from './kinds';
import type { ZoneContext } from './ZoneContext';
import type { Collider } from './AssetLibrary';
import { parkedCar, type KitCarId } from '../objects/KitCar';

export interface Placement { id: string; x: number; z: number; y?: number; rotY?: number; scale?: number }
export interface Rect { x: number; z: number; w: number; d: number }

const Y_AXIS = new CANNON.Vec3(0, 1, 0);
const UP = new THREE.Vector3(0, 1, 0);

// Kind overrides win; otherwise the library measures the geometry at body height. Libraries without
// geometry (tests) fall back to the catalog bounds.
function bodyBox(ctx: ZoneContext, id: string): Collider | null {
  const box = kindOf(id).box;
  if (box) return { center: [0, box[1] / 2, 0], size: box };
  if (ctx.lib.colliderOf) return ctx.lib.colliderOf(id);
  const size = CATALOG[id].size;
  return { center: [0, size[1] / 2, 0], size };
}

function colliderSize(id: string): THREE.Vector3Tuple {
  const k = kindOf(id);
  return k.box ?? k.footprint ?? CATALOG[id].size;
}

export function placeAsset(ctx: ZoneContext, p: Placement): THREE.Object3D | null {
  const model = ctx.lib.instance(p.id);
  if (!model) return null;
  const inst = p.id.startsWith('cars/') ? parkedCar(model, p.id.slice(5) as KitCarId, p.x, p.z) : model;
  const kind = kindOf(p.id);
  const s = p.scale ?? 1;
  const y = p.y ?? 0;
  const rot = p.rotY ?? 0;

  const holder = new THREE.Group();
  holder.name = p.id;
  holder.add(inst);
  holder.position.set(p.x, y, p.z);
  holder.rotation.y = rot;
  holder.scale.setScalar(s);
  holder.updateMatrixWorld(true);
  ctx.add(holder);

  const col = kind.collider === 'box' ? bodyBox(ctx, p.id) : null;
  if (col) {
    const [w, h, d] = col.size;
    const off = new THREE.Vector3(...col.center).multiplyScalar(s).applyAxisAngle(UP, rot);
    const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    body.addShape(new CANNON.Box(new CANNON.Vec3((w * s) / 2, (h * s) / 2, (d * s) / 2)));
    body.position.set(p.x + off.x, y + off.y, p.z + off.z);
    body.quaternion.setFromAxisAngle(Y_AXIS, rot);
    ctx.addBody(body);
  }

  for (const [a, b] of kind.grind ?? []) {
    const marker = new THREE.Object3D();
    marker.userData.grindPath = {
      start: new THREE.Vector3(...a).applyMatrix4(holder.matrixWorld),
      end: new THREE.Vector3(...b).applyMatrix4(holder.matrixWorld),
    };
    holder.add(marker);
  }
  return holder;
}

export function placeAll(ctx: ZoneContext, list: Placement[]): number {
  return list.reduce((n, p) => n + (placeAsset(ctx, p) ? 1 : 0), 0);
}

export function footprint(p: Placement): Rect {
  const [w, , d] = colliderSize(p.id);
  const s = p.scale ?? 1;
  const c = Math.abs(Math.cos(p.rotY ?? 0));
  const sn = Math.abs(Math.sin(p.rotY ?? 0));
  return { x: p.x, z: p.z, w: (w * c + d * sn) * s, d: (w * sn + d * c) * s };
}

export function overlapsKeepClear(p: Placement, keepClear: Rect[]): boolean {
  if (kindOf(p.id).collider === 'none') return false;
  const f = footprint(p);
  return keepClear.some((r) => Math.abs(f.x - r.x) < (f.w + r.w) / 2 && Math.abs(f.z - r.z) < (f.d + r.d) / 2);
}

export function kitsFor(list: Placement[]): string[] {
  return [...new Set(list.map((p) => CATALOG[p.id]?.kit).filter((k): k is string => !!k))];
}
