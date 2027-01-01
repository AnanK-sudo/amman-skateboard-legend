import type * as THREE from 'three';

type Simplifier = typeof import('three/addons/libs/meshopt_simplifier.module.js').MeshoptSimplifier;
let simplifier: Simplifier | null = null;

/** Fetches what makes models simpler. Without it everything is drawn whole, as near by */
export async function readyCoarse(): Promise<void> {
  try {
    const { MeshoptSimplifier } = await import('three/addons/libs/meshopt_simplifier.module.js');
    await MeshoptSimplifier.ready;
    if (MeshoptSimplifier.supported) simplifier = MeshoptSimplifier;
  } catch { /* not on this browser, or not reached */ }
}

/** Fewer faces than this are not worth it, and nor is keeping more than this share of them */
const FEW = 200, SHARE = 0.7;
/** Aim for this share, but move no face by more than this part of the model's size: 8 cm on a car, one dot of the screen from where it is used */
const AIM = 0.2, OFF = 0.02;

const made = new WeakMap<THREE.BufferGeometry, Uint32Array | null>();

/** The faces left of a model seen from far off, over the same corners. Null where it has to stay whole */
export function coarse(geo: THREE.BufferGeometry, material: THREE.Material): Uint32Array | null {
  // Leaves are loose cards, and any that went would leave a hole
  if (!simplifier || material.alphaTest > 0) return null;
  const known = made.get(geo);
  if (known !== undefined) return known;
  const count = geo.index?.count ?? 0, pos = geo.attributes.position;
  let out: Uint32Array | null = null;
  if (count / 3 >= FEW) {
    const at = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { at[i * 3] = pos.getX(i); at[i * 3 + 1] = pos.getY(i); at[i * 3 + 2] = pos.getZ(i); }
    const [index] = simplifier.simplify(Uint32Array.from(geo.index!.array), at, 3, Math.floor((count * AIM) / 3) * 3, OFF);
    if (index.length > 0 && index.length < count * SHARE) out = index;
  }
  made.set(geo, out);
  return out;
}
