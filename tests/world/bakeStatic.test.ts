import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { bakeStatic } from '@/world/geometry/bakeStatic';
import { readyCoarse } from '@/world/geometry/coarse';

const box = (mat: THREE.Material, x: number, parent: THREE.Object3D) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  m.position.x = x;
  parent.add(m);
  return m;
};

describe('bakeStatic', () => {
  it('merges by material and block, in place, under a root that is itself offset', () => {
    const root = new THREE.Scene();
    root.position.set(100, 0, 0);
    const a = new THREE.MeshBasicMaterial(), b = new THREE.MeshBasicMaterial();
    const group = new THREE.Group();
    group.position.x = 2;
    root.add(group);
    box(a, 0, group); box(a, 3, group); box(b, 5, root); box(a, 200, root);
    const before = new THREE.Box3().setFromObject(root);
    const out = bakeStatic(root);
    expect(out).toHaveLength(3);
    const after = new THREE.Box3().setFromObject(root);
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-4);
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-4);
    expect(root.children).toHaveLength(3);
  });

  it('keeps packed integer kits their real size', () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
    m.scale.setScalar(12);
    const root = new THREE.Group();
    root.add(m);
    const [out] = bakeStatic(root);
    out.geometry.computeBoundingBox();
    expect(out.geometry.boundingBox!.max.x).toBeCloseTo(12, 3);
  });

  it('keeps mirrored faces facing out', () => {
    const root = new THREE.Group();
    box(new THREE.MeshBasicMaterial(), 0, root).scale.x = -1;
    const g = bakeStatic(root)[0].geometry.toNonIndexed(), p = g.attributes.position;
    const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(p, i));
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    expect(n.dot(a.clone().add(b).add(c))).toBeGreaterThan(0);
  });

  it('leaves skinned, see-through and instanced things alone, even under a baked parent', () => {
    const root = new THREE.Group(), solid = new THREE.MeshBasicMaterial();
    const parent = box(solid, 0, root);
    const glass = box(new THREE.MeshBasicMaterial({ transparent: true }), 2, parent);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(), solid, 2);
    root.add(inst);
    expect(bakeStatic(root)).toHaveLength(1);
    expect(inst.parent).toBe(root);
    expect(glass.parent).toBe(root);
    expect(glass.position.x).toBeCloseTo(2);
  });

  it('has fewer faces for far off, over the same corners, mirrored ones still facing out', async () => {
    await readyCoarse();
    const ball = new THREE.SphereGeometry(1, 40, 30), mat = new THREE.MeshBasicMaterial(), root = new THREE.Group();
    const a = new THREE.Mesh(ball, mat), b = new THREE.Mesh(ball, mat);
    a.position.x = 3; b.position.x = 6; b.scale.x = -1;
    root.add(a, b);
    const [out] = bakeStatic(root), far = out.userData.coarse as THREE.BufferGeometry, p = far.attributes.position, index = far.index!;
    expect(p).toBe(out.geometry.attributes.position);
    expect(index.count).toBeLessThan(out.geometry.index!.count * 0.5);
    let wrong = 0;
    const [u, v, w] = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < index.count; i += 3) {
      [u, v, w].forEach((c, k) => c.fromBufferAttribute(p, index.getX(i + k)));
      const middle = new THREE.Vector3(u.x < 4.5 ? 3 : 6, 0, 0), n = v.clone().sub(u).cross(w.clone().sub(u));
      if (n.dot(u.clone().sub(middle)) < 0) wrong++;
    }
    expect(wrong).toBe(0);
  });

  it('leaves the leaves whole', async () => {
    await readyCoarse();
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 30), new THREE.MeshBasicMaterial({ alphaTest: 0.5 })));
    expect(bakeStatic(root)[0].userData.coarse).toBeNull();
  });
});
