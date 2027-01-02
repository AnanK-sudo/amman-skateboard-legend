import * as THREE from 'three';
import { assetUrl } from '@/core/assetUrl';

/** Photo scans of real ground and walls (Poly Haven, CC0), made by tools/assets/scans.ts: how each spot differs in colour from what is round it, and which way it leans */
export type Scan = 'concrete' | 'blocks' | 'flags' | 'plaster' | 'asphalt';
const SCANS: Scan[] = ['concrete', 'blocks', 'flags', 'plaster', 'asphalt'];

const picture = (): THREE.Texture => {
  const t = new THREE.Texture();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
const pictures = Object.fromEntries(SCANS.map((s) => [s, { shade: picture(), relief: picture() }])) as Record<Scan, { shade: THREE.Texture; relief: THREE.Texture }>;
/** 0 until they are all there, and for good if they cannot be had: then the drawn surfaces do by themselves */
const scanned = { value: 0 };
let there = false, wanted = true;
/** The slowest devices do without */
export function useScans(on: boolean): void { wanted = on; scanned.value = there && on ? 1 : 0; }

/** A quarter of the memory, for phones, whose pixels are too small to tell */
function half(pic: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = pic.width / 2;
  c.height = pic.height / 2;
  c.getContext('2d')!.drawImage(pic, 0, 0, c.width, c.height);
  return c;
}

/** Never fails: the town can be skated without them */
export async function loadScans(small = false): Promise<void> {
  const loader = new THREE.ImageLoader();
  const get = async (t: THREE.Texture, file: string) => {
    const pic = await loader.loadAsync(assetUrl(`assets/scans/${file}.webp`));
    t.image = small ? half(pic) : pic;
    t.anisotropy = small ? 4 : 8;
    t.needsUpdate = true;
  };
  try {
    await Promise.all(SCANS.flatMap((s) => [get(pictures[s].shade, s), get(pictures[s].relief, `${s}-relief`)]));
    there = true;
    useScans(wanted);
  } catch (e) { console.warn('[scans] the ground stays plain', e); }
}

/** wall: a second one, for what stands up */
export function scanUniforms(ground: Scan, wall: Scan = ground): Record<string, THREE.IUniform> {
  return {
    scanned, scanShade: { value: pictures[ground].shade }, scanRelief: { value: pictures[ground].relief },
    ...(wall === ground ? {} : { wallShade: { value: pictures[wall].shade }, wallRelief: { value: pictures[wall].relief } }),
  };
}

export const SCAN_PARS = /* glsl */ `
uniform sampler2D scanShade, scanRelief; uniform float scanned;
// The picture holds a root, so that dark spots keep their steps
vec3 scanColour(vec3 v) { return v * v * 4.0; }
/** The same picture twice, the second turned and larger, in patches: nowhere does it visibly repeat. Turns the lean back as well */
void scanAt(sampler2D shadeMap, sampler2D reliefMap, vec2 p, float pick, out vec3 colour, out vec2 lean) {
  colour = vec3(1.0); lean = vec2(0.0);
  if (scanned < 0.5) return;
  const mat2 turned = mat2(0.7986, 0.6018, -0.6018, 0.7986);
  float k = smoothstep(0.43, 0.57, pick);
  vec2 q = turned * p * 0.73 + 0.37;
  vec2 px = dFdx(p), py = dFdy(p), qx = dFdx(q), qy = dFdy(q);
  colour = vec3(0.0); lean = vec2(0.0);
  // Most places show only one of the two
  if (k < 1.0) { colour += scanColour(textureGrad(shadeMap, p, px, py).rgb) * (1.0 - k); lean += (textureGrad(reliefMap, p, px, py).rg * 2.0 - 1.0) * (1.0 - k); }
  if (k > 0.0) { colour += scanColour(textureGrad(shadeMap, q, qx, qy).rgb) * k; lean += ((textureGrad(reliefMap, q, qx, qy).rg * 2.0 - 1.0) * turned) * k; }
}
/** Leans a normal by a scan that is laid on along the axes of the world. up: a floor, not a wall */
vec3 scanLean(vec3 n, vec3 worldN, vec2 lean, bool up) {
  vec3 w = up ? vec3(lean.x, 0.0, lean.y) : abs(worldN.x) > abs(worldN.z) ? vec3(0.0, lean.y, lean.x) : vec3(lean, 0.0);
  w -= worldN * dot(w, worldN);
  return normalize(n + (viewMatrix * vec4(w, 0.0)).xyz * (gl_FrontFacing ? 1.0 : -1.0));
}
`;
