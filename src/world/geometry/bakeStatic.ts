import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Blocks this wide, so what is behind the camera or far from the sun's view is still skipped */
const BLOCK = 48;
/** Anything with a smaller radius than the first is not drawn from further away than the second: a speck, and mostly behind a house. Left in userData.far */
const SPECKS = [[1.6, 95], [4.5, 160]] as const;

/** Float copy in the target's space with only what the material uses: kits ship packed integers, which a transform would clip */
function baked(mesh: THREE.Mesh, toRoot: THREE.Matrix4, colors: boolean, walls: boolean, cars: boolean): THREE.BufferGeometry {
  const src = mesh.geometry;
  const geo = new THREE.BufferGeometry();
  const count = src.attributes.position.count;
  const copy = (name: string, size: number, fill = 0) => {
    const from = src.attributes[name];
    const out = new Float32Array(count * size).fill(fill);
    if (from) for (let i = 0; i < count; i++) for (let k = 0; k < Math.min(size, from.itemSize); k++) out[i * size + k] = from.getComponent(i, k);
    geo.setAttribute(name, new THREE.BufferAttribute(out, size));
  };
  copy('position', 3);
  copy('uv', 2);
  if (colors) copy('color', 4, 1);
  // Where the painted windows go
  if (walls) copy('wall', 4);
  // Where on a repainted car
  if (cars) { copy('car', 3); copy('lean', 3); }
  const index = new Uint32Array(src.index ? src.index.count : count);
  for (let i = 0; i < index.length; i++) index[i] = src.index ? src.index.getX(i) : i;
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  if (src.attributes.normal) copy('normal', 3);
  else geo.computeVertexNormals();

  const m = new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld);
  geo.applyMatrix4(m);
  // A mirrored placement turns its faces inside out
  if (m.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  return geo;
}

/** Scenery under root becomes one mesh per material per block. Anything that moves has to be added afterwards */
export function bakeStatic(root: THREE.Object3D): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const groups = new Map<string, THREE.Mesh[]>();
  const centre = new THREE.Vector3();
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (Array.isArray(mesh.material) || mesh.material.transparent || mesh.renderOrder !== 0) return;
    mesh.geometry.computeBoundingSphere();
    centre.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(mesh.matrixWorld);
    const radius = mesh.geometry.boundingSphere!.radius * mesh.matrixWorld.getMaxScaleOnAxis(), far = SPECKS.find(([r]) => radius < r)?.[1] ?? 0;
    const key = [far, mesh.material.uuid, mesh.castShadow, mesh.receiveShadow, Math.floor(centre.x / BLOCK), Math.floor(centre.z / BLOCK)].join('|');
    const list = groups.get(key);
    if (list) list.push(mesh);
    else groups.set(key, [mesh]);
  });

  const out: THREE.Mesh[] = [], gone = new Set<THREE.Object3D>();
  for (const [key, list] of groups) {
    const material = list[0].material as THREE.Material;
    const geo = mergeGeometries(list.map((m) => baked(m, toRoot, material.vertexColors, list.some((n) => !!n.geometry.attributes.wall), !!material.userData.car)));
    if (!geo) continue;
    const merged = new THREE.Mesh(geo, material);
    merged.castShadow = list[0].castShadow;
    merged.receiveShadow = list[0].receiveShadow;
    merged.matrixAutoUpdate = false;
    // Nobody works out its own place after this, but the root it goes under has one
    merged.matrixWorldNeedsUpdate = true;
    merged.userData.far = Number(key.split('|', 1)[0]);
    out.push(merged);
    for (const m of list) gone.add(m);
  }
  // Children that were not baked (sprites, see-through parts) stay where they are
  for (const m of gone) for (const child of [...m.children]) if (!gone.has(child)) root.attach(child);
  for (const m of gone) m.removeFromParent();
  prune(root);
  root.add(...out);
  return out;
}

/** Drops groups that were emptied, which would otherwise be walked every frame */
function prune(node: THREE.Object3D): void {
  for (const child of [...node.children]) {
    prune(child);
    if (child.children.length === 0 && child.constructor !== THREE.Mesh && (child.type === 'Group' || child.type === 'Object3D')) child.removeFromParent();
  }
}
