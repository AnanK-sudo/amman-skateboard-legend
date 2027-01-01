import * as THREE from 'three';

/** One stand of plants that is drawn simpler from further away */
export interface FarView { look(eye: THREE.Vector3, near: number): void }

const views: FarView[] = [];
/** What is planted later is looked at too, without waiting for a step */
const join = (v: FarView): void => { views.push(v); _eye.x = Infinity; };
const _eye = new THREE.Vector3(Infinity, 0, 0), _at = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color();
/** Metres the eye moves before it is worth looking again */
const STEP = 2;

/** Picks how finely every plant in town is drawn. near: how much of the usual distance each level is kept for */
export function lookAtPlants(eye: THREE.Vector3, near = 1): void {
  if (_eye.distanceToSquared(eye) < STEP * STEP) return;
  _eye.copy(eye);
  for (const v of views) v.look(eye, near);
}

/** Plants that each go by their own distance: one mesh a level, and every plant is in one of them. until: metres each level but the last is drawn to */
export class Stand implements FarView {
  private readonly levels: THREE.InstancedMesh[];
  private readonly spots: THREE.Vector3[];
  private readonly level: Int8Array;

  constructor(group: THREE.Object3D, shapes: THREE.BufferGeometry[], material: THREE.Material, private readonly matrices: THREE.Matrix4[], private readonly colors: THREE.Color[], private readonly until: number[]) {
    this.spots = matrices.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
    this.level = new Int8Array(matrices.length).fill(-1);
    // Round all of them at every level, so that the sphere holds whichever are in it
    const ball = new THREE.InstancedMesh(shapes[0], material, matrices.length);
    matrices.forEach((m, i) => ball.setMatrixAt(i, m));
    ball.computeBoundingSphere();
    this.levels = shapes.map((shape) => {
      const mesh = new THREE.InstancedMesh(shape, material, matrices.length);
      mesh.setColorAt(0, _c);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.boundingSphere = ball.boundingSphere!.clone();
      mesh.count = 0;
      mesh.visible = false;
      group.add(mesh);
      return mesh;
    });
    ball.dispose();
    this.sort(() => 0);
    join(this);
  }

  look(eye: THREE.Vector3, near: number): void {
    const world = this.levels[0].matrixWorld;
    this.sort((i) => {
      const d = _at.copy(this.spots[i]).applyMatrix4(world).distanceTo(eye) / near, l = this.until.findIndex((u) => d < u);
      return l < 0 ? this.until.length : l;
    });
  }

  private sort(levelOf: (i: number) => number): void {
    let moved = false;
    for (let i = 0; i < this.level.length; i++) { const l = levelOf(i); if (l !== this.level[i]) { this.level[i] = l; moved = true; } }
    if (!moved) return;
    for (const mesh of this.levels) mesh.count = 0;
    for (let i = 0; i < this.level.length; i++) {
      const mesh = this.levels[this.level[i]];
      mesh.setMatrixAt(mesh.count, this.matrices[i]);
      mesh.setColorAt(mesh.count++, this.colors[i]);
    }
    for (const mesh of this.levels) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
  }
}

/** A square of lawn, all of it at one level. share: how many of its tufts are left at each level; they stand in no order, so it thins evenly */
export class Patch implements FarView {
  private readonly all: number;

  constructor(private readonly mesh: THREE.InstancedMesh, private readonly shapes: THREE.BufferGeometry[], private readonly until: number[], private readonly share: number[]) {
    this.all = mesh.count;
    join(this);
  }

  look(eye: THREE.Vector3, near: number): void {
    const { center, radius } = this.mesh.boundingSphere!;
    const d = (_at.copy(center).applyMatrix4(this.mesh.matrixWorld).distanceTo(eye) - radius) / near, i = this.until.findIndex((u) => d < u), l = i < 0 ? this.until.length : i;
    this.mesh.geometry = this.shapes[l];
    this.mesh.count = Math.ceil(this.all * this.share[l]);
  }
}

/** For one matrix out of place, turn and size */
export const placed = (at: THREE.Vector3, turn: THREE.Quaternion, size: THREE.Vector3): THREE.Matrix4 => _m.clone().compose(at, turn, size);
