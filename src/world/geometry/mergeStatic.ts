import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function signature(mesh: THREE.Mesh): string | null {
  const mat = mesh.material;
  if (Array.isArray(mat) || mat.transparent) return null;
  const geo = mesh.geometry;
  if (Object.keys(geo.morphAttributes).length) return null;
  const attrs = Object.keys(geo.attributes).sort().join(',');
  return `${mat.uuid}|${mesh.castShadow}|${mesh.receiveShadow}|${geo.index ? 'i' : 'n'}|${attrs}`;
}

/**
 * Bakes static meshes under roots that share material, shadow flags and attribute layout into one mesh each.
 * Originals are detached from their parents; callers add the returned meshes to the scene and own them.
 */
export function mergeStatic(scene: THREE.Scene, roots: THREE.Object3D[]): THREE.Mesh[] {
  scene.updateMatrixWorld(true);
  // Bake relative to the root the merged meshes are added back to; a zone root may itself be offset in the world
  const toRoot = scene.matrixWorld.clone().invert();
  const groups = new Map<string, THREE.Mesh[]>();
  for (const root of roots) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
      const key = signature(mesh);
      if (!key) return;
      const list = groups.get(key) ?? [];
      list.push(mesh);
      groups.set(key, list);
    });
  }
  const out: THREE.Mesh[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geo = mergeGeometries(list.map((m) => m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld))));
    if (!geo) continue;
    const merged = new THREE.Mesh(geo, list[0].material);
    merged.castShadow = list[0].castShadow;
    merged.receiveShadow = list[0].receiveShadow;
    for (const m of list) m.removeFromParent();
    out.push(merged);
  }
  return out;
}
