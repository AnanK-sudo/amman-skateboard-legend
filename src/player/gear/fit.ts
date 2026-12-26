import * as THREE from 'three';

/** Size of a part of the body in metres, measured from its joint and upright, as the rider stands at rest */
export interface Fit { /** Half its width and depth */ w: number; d: number; /** Middle of it from front to back */ z: number; top: number; bottom: number; /** The front of the face, and the line of the eyes and of a hat */ front: number; eyes: number; brow: number }

const AVERAGE: Fit = { w: 0.085, d: 0.105, z: 0.02, top: 0.2, bottom: -0.02, front: 0.115, eyes: 0.085, brow: 0.125 };
const _v = new THREE.Vector3();

/** Points of the model that move with this bone more than with any other, from the shape it was bound in: how it is posed now does not matter */
function points(root: THREE.Object3D, bone: THREE.Object3D, rest: THREE.Quaternion, size: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const own = new Set(mesh.skeleton.bones.flatMap((b, i) => (b === bone || (b.parent === bone && !/Neck|Spine/.test(b.name)) ? [i] : [])));
    const at = mesh.skeleton.bones.indexOf(bone as THREE.Bone);
    if (at < 0) return;
    const to = mesh.skeleton.boneInverses[at].clone().multiply(mesh.bindMatrix), { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      let weight = 0;
      for (let k = 0; k < 4; k++) if (own.has(skinIndex.getComponent(i, k))) weight += skinWeight.getComponent(i, k);
      if (weight > 0.5) out.push(_v.fromBufferAttribute(position, i).applyMatrix4(to).multiplyScalar(size).applyQuaternion(rest).clone());
    }
  });
  return out;
}

/** size: metres to one unit of the bone. Falls back to an average head */
export function fitOf(root: THREE.Object3D, bone: THREE.Object3D, rest: THREE.Quaternion, size: number): Fit {
  const all = points(root, bone, rest, size);
  if (all.length < 12) return AVERAGE;
  const box = new THREE.Box3().setFromPoints(all), tall = box.max.y - box.min.y;
  // The nose is what sticks out most in the middle of the face, below any brim
  const face = all.filter((p) => Math.abs(p.x) < 0.03 && p.y > box.min.y + tall * 0.12 && p.y < box.min.y + tall * 0.55);
  const nose = face.reduce((a, b) => (b.z > a.z ? b : a), face[0] ?? new THREE.Vector3(0, box.min.y + tall * 0.35, box.max.z));
  const eyes = nose.y + 0.036, brow = eyes + 0.045;
  // As wide as it is round the forehead, where a hat sits and above the ears
  const band = all.filter((p) => p.y > brow - 0.004), round = new THREE.Box3().setFromPoints(band.length > 5 ? band : all);
  const w = (round.max.x - round.min.x) / 2, d = (round.max.z - round.min.z) / 2, z = (round.max.z + round.min.z) / 2, h = Math.max(0.05, box.max.y - brow);
  // A hat is half an egg, so hair that is square at the corners needs a bigger one. Ears that stand up do not count
  const hair = band.map((p) => Math.hypot(p.x / w, (p.z - z) / d, Math.max(0, p.y - brow) / h)).sort((p, q) => p - q);
  const grow = THREE.MathUtils.clamp(hair[Math.floor(hair.length * 0.98)] ?? 1, 1, 1.16);
  return {
    w: w * grow, d: d * grow, z, top: brow + h * grow, bottom: box.min.y,
    front: Math.max(...all.filter((p) => Math.abs(p.y - eyes) < 0.02 && Math.abs(p.x) < 0.045).map((p) => p.z), nose.z - 0.035), eyes, brow,
  };
}
