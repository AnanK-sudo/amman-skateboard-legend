import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { mergeStatic } from '@/world/geometry/mergeStatic';

function box(mat: THREE.Material, x: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  m.position.x = x;
  return m;
}

describe('mergeStatic', () => {
  it('merges meshes sharing a material into one, baked in world space', () => {
    const scene = new THREE.Scene();
    const stone = new THREE.MeshToonMaterial();
    const group = new THREE.Group();
    group.position.z = 5;
    group.add(box(stone, 0), box(stone, 3));
    scene.add(group, box(stone, -3));
    const merged = mergeStatic(scene, [group, scene.children[1]]);
    expect(merged).toHaveLength(1);
    scene.add(...merged);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    expect(meshes).toHaveLength(1);
    const bb = new THREE.Box3().setFromObject(merged[0]);
    expect(bb.min.x).toBeCloseTo(-3.5);
    expect(bb.max.x).toBeCloseTo(3.5);
  });

  it('bakes relative to an offset zone root, so re-adding the merge does not double the offset', () => {
    const world = new THREE.Scene();
    const root = new THREE.Scene();
    root.position.set(-160, 0, -26);
    world.add(root);
    const mat = new THREE.MeshToonMaterial();
    const a = box(mat, 0), b = box(mat, 4);
    root.add(a, b);
    const merged = mergeStatic(root, [a, b]);
    root.add(...merged);
    world.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(merged[0]);
    expect(bb.min.x).toBeCloseTo(-160.5);
    expect(bb.max.x).toBeCloseTo(-155.5);
    expect(bb.getCenter(new THREE.Vector3()).z).toBeCloseTo(-26);
  });

  it('keeps different materials and transparent meshes separate', () => {
    const scene = new THREE.Scene();
    const a = new THREE.MeshToonMaterial();
    const b = new THREE.MeshToonMaterial();
    const glass = new THREE.MeshStandardMaterial({ transparent: true });
    const roots = [box(a, 0), box(a, 2), box(b, 4), box(glass, 6), box(glass, 8)];
    scene.add(...roots);
    const merged = mergeStatic(scene, roots);
    expect(merged).toHaveLength(1);
    expect(scene.children.filter((c) => (c as THREE.Mesh).isMesh)).toHaveLength(3);
  });

  it('leaves grind markers in place', () => {
    const scene = new THREE.Scene();
    const mat = new THREE.MeshToonMaterial();
    const ledge = new THREE.Group();
    ledge.userData.grindPath = { start: new THREE.Vector3(), end: new THREE.Vector3(1, 0, 0) };
    ledge.add(box(mat, 0), box(mat, 1));
    scene.add(ledge);
    mergeStatic(scene, [ledge]);
    let found = 0;
    scene.traverse((o) => { if (o.userData.grindPath) found++; });
    expect(found).toBe(1);
  });
});
