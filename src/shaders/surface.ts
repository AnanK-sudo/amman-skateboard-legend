import * as THREE from 'three';
import { patch, worldVaryings } from './patch';
import { wettable } from './wet';
import { SCAN_PARS, scanUniforms, type Scan } from './scans';

/**
 * Built surfaces drawn from world position instead of texture coordinates, so nothing stretches on a ramp,
 * repeats visibly across a plaza, or shows a join where two pieces meet.
 */
export type SurfaceKind = 'concrete' | 'slab' | 'paving' | 'stone' | 'plaster' | 'asphalt';

const NOISE = 256;

/** Tileable noise, one scale per channel: fine, medium, broad, grain */
function makeNoise(): THREE.DataTexture {
  let seed = 20261217;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const layer = (cells: number) => {
    const grid = Float32Array.from({ length: cells * cells }, rnd), out = new Float32Array(NOISE * NOISE);
    for (let y = 0; y < NOISE; y++) for (let x = 0; x < NOISE; x++) {
      const fx = x / NOISE * cells, fy = y / NOISE * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const sx = (fx - x0) ** 2 * (3 - 2 * (fx - x0)), sy = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
      const g = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)];
      out[y * NOISE + x] = (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) + (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy;
    }
    return out;
  };
  const sum = (cells: number[]) => {
    const parts = cells.map(layer), out = new Float32Array(NOISE * NOISE);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < out.length; i++) {
      out[i] = parts.reduce((s, p, k) => s + p[i] / 2 ** k, 0);
      lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]);
    }
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const channels = [sum([32, 64, 128]), sum([8, 16, 32, 64]), sum([4, 8, 16]), Float32Array.from({ length: NOISE * NOISE }, rnd)];
  const data = new Uint8Array(NOISE * NOISE * 4);
  channels.forEach((c, k) => c.forEach((v, i) => { data[i * 4 + k] = v * 255; }));
  const tex = new THREE.DataTexture(data, NOISE, NOISE);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

let noise: THREE.DataTexture | null = null;
export const surfaceNoise = (): THREE.DataTexture => (noise ??= makeNoise());

const PARS = /* glsl */ `
uniform sampler2D surfNoise;
float surfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// 1 on the joint between blocks; it thins out with distance rather than shimmering
float surfJoint(vec2 cell, vec2 size, float width) {
  vec2 d = min(fract(cell), 1.0 - fract(cell)) * size;
  vec2 aa = fwidth(cell) * size;
  vec2 line = (1.0 - smoothstep(vec2(width) - aa, vec2(width) + aa, d)) * clamp(width * 2.0 / (aa + width), 0.0, 1.0);
  return max(line.x, line.y);
}
/** Leans the normal down the slope of a height in metres */
vec3 surfBump(vec3 n, vec3 p, float h) {
  vec3 px = dFdx(p), py = dFdy(p), r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
`;

const START = /* glsl */ `
vec3 sn = abs(normalize(vWorldN));
bool flatFace = sn.y > 0.35;
vec2 sp = flatFace ? vWorldP.xz : (sn.x > sn.z ? vWorldP.zy : vWorldP.xy);
vec4 n1 = texture2D(surfNoise, sp * 0.32);
vec4 n2 = texture2D(surfNoise, sp * 0.045 + 0.37);
float broad = texture2D(surfNoise, sp * 0.009).b - 0.5;
float grain = texture2D(surfNoise, sp * 2.3).a - 0.5;
float tone = 1.0 + broad * 0.45;
vec3 shade = vec3(1.0);
// Metres up from the face, and how dull it is
float relief = 0.0, dull = 0.85;
vec3 scan = vec3(1.0); vec2 lean = vec2(0.0);
`;

/** What was scanned lies over what is drawn: the grain, pits and stains that no noise has. metres: across one picture. deep: how strongly it leans */
const laid = (metres: number, deep: number): string => `
  scanAt(scanShade, scanRelief, sp / ${metres.toFixed(2)}, n2.g, scan, lean);
  lean *= ${deep.toFixed(2)};`;
/** How much of the drawn clouds and grain is left once there is a scan */
const SCANNED_END = /* glsl */ `
scan = mix(vec3(1.0), scan, scanned); lean *= scanned;
float lit = dot(scan, vec3(0.3, 0.59, 0.11));
dull += (1.0 - clamp(lit, 0.5, 1.5)) * 0.22;
`;

/** Trowelled, with soft clouds and the odd darker stain */
const CONCRETE = /* glsl */ `
    float drawn = mix(1.0, 0.4, scanned);
    tone += ((n2.g - 0.5) * 0.4 + (n1.g - 0.5) * 0.26 + (n1.r - 0.5) * 0.16 + grain * 0.12) * drawn;
    tone -= smoothstep(0.58, 0.85, n2.r) * 0.18 * drawn;
    ${laid(2.6, 0.9)}
    shade = mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.03), n2.b);
    relief = n1.r * 0.004 + n2.r * 0.02;
    // Polished where wheels go most
    dull = mix(0.6, 0.88, smoothstep(0.3, 0.7, n2.g)) + (n1.r - 0.5) * 0.2;
    // Dirt gathers where a ramp or a wall comes out of the ground: that line is what a skater steers by
    if (sn.y < 0.992) tone *= mix(0.66, 1.0, smoothstep(0.0, 0.34, vWorldP.y + (n1.g - 0.5) * 0.16));
  `;

const BODY: Record<SurfaceKind, string> = {
  concrete: CONCRETE,
  // A floor of it, poured in bays and sawn between them
  slab: `${CONCRETE}
    vec2 bay = sp / vec2(3.2);
    float pour = surfHash(floor(bay)), saw = surfJoint(bay, vec2(3.2), 0.009);
    tone = 1.0 + (tone - 1.0) * 0.7 + (pour - 0.5) * 0.16 - saw * 0.4 + (texture2D(surfNoise, sp * 0.55).a - 0.5) * 0.14;
    relief -= saw * 0.006;
    dull += (pour - 0.5) * 0.12;
  `,
  // Square slabs, each its own shade
  paving: /* glsl */ `
    vec2 size = vec2(0.9);
    vec2 cell = sp / size;
    float id = surfHash(floor(cell));
    float drawn = mix(1.0, 0.35, scanned);
    tone += (id - 0.5) * 0.24 + ((n1.g - 0.5) * 0.3 + (n2.g - 0.5) * 0.2 + grain * 0.14) * drawn;
    // Each slab was cut from another part of the quarry
    ${laid(1.9, 0.8)}
    float joint = surfJoint(cell, size, 0.012);
    tone -= joint * 0.34;
    relief = n1.r * 0.006 - joint * 0.006 + id * 0.002;
    dull = 0.6 + id * 0.18 + (n1.g - 0.5) * 0.3 + joint * 0.2;
    shade = mix(vec3(1.04, 0.99, 0.93), vec3(0.98, 1.0, 1.02), surfHash(floor(cell) + 7.0));
  `,
  // Cut limestone: courses on walls, broad flags on the ground
  stone: /* glsl */ `
    if (scanned < 0.5) {}
    else if (flatFace) { lean = texture2D(scanRelief, sp / 2.7).rg * 2.0 - 1.0; scan = scanColour(texture2D(scanShade, sp / 2.7).rgb); }
    else { lean = (texture2D(wallRelief, sp / 2.1).rg * 2.0 - 1.0) * 1.1; scan = scanColour(texture2D(wallShade, sp / 2.1).rgb); }
    // Far off, the same wall over and over would show: it evens out
    scan = mix(scan, vec3(1.0), smoothstep(35.0, 130.0, vViewPosition.z) * 0.75 + 0.15);
    // The scan has joints of its own
    float drawn = 1.0 - scanned;
    vec2 size = flatFace ? vec2(1.1, 0.8) : vec2(0.78, 0.36);
    vec2 cell = sp / size;
    cell.x += floor(cell.y) * 0.5 + surfHash(vec2(floor(cell.y), 3.0)) * 0.2;
    float id = surfHash(floor(cell));
    tone += ((id - 0.5) * 0.3 + (n1.r - 0.5) * 0.3 + grain * 0.12) * drawn + (n2.g - 0.5) * 0.2;
    float joint = surfJoint(cell, size, 0.011) * drawn;
    tone -= joint * 0.36;
    relief = (n1.r * 0.014 + grain * 0.002) * drawn - joint * 0.012;
    dull = 0.78 + (id - 0.5) * 0.2 * drawn;
    shade = mix(vec3(1.07, 1.0, 0.95), mix(vec3(1.06, 0.98, 0.9), vec3(0.98, 1.0, 1.0), surfHash(floor(cell) + 5.0)), drawn);
  `,
  plaster: /* glsl */ `
    tone += (n2.g - 0.5) * 0.17 + (n1.r - 0.5) * 0.1 * (1.0 - scanned) + grain * 0.05;
    ${laid(2.4, 0.9)}
    shade = mix(vec3(1.03, 1.0, 0.95), vec3(1.0), n2.b);
    relief = n1.r * 0.006;
    dull = 0.9;
  `,
  asphalt: /* glsl */ `
    tone += (n2.g - 0.5) * 0.2 + (n1.r - 0.5) * 0.1 + (grain * 0.2 + (texture2D(surfNoise, sp * 0.55).a - 0.5) * 0.34) * mix(1.0, 0.2, scanned);
    ${laid(1.6, 0.9)}
    tone -= smoothstep(0.7, 0.95, n2.r) * 0.12;
    relief = grain * 0.004 + n1.r * 0.006;
    dull = 0.88 - smoothstep(0.7, 0.95, n2.r) * 0.25;
  `,
};

/** Where a drawn surface settles how rough it is; what is painted on top of it goes in after this */
export const DULL = 'float roughnessFactor = clamp(dull, 0.2, 1.0);';

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** Ground that puddles after dark, and how much of a mirror it is where it is dry: feet and wheels polish stone */
const GLOSS: Partial<Record<SurfaceKind, number>> = { asphalt: 0, slab: 0.1, paving: 0.1, stone: 0.12, concrete: 0.06 };

/** Metres at which the relief starts to fade and is gone, before it can shimmer */
const RELIEF = [16, 34];

/** What lies on the ground, and what stands up where that is another thing */
const SCAN: Record<SurfaceKind, [Scan, Scan?]> = { concrete: ['concrete'], slab: ['concrete'], paving: ['concrete'], stone: ['flags', 'blocks'], plaster: ['plaster'], asphalt: ['asphalt'] };

export function createSurface(kind: SurfaceKind, color: number, light = 1): THREE.MeshStandardMaterial {
  const key = `${kind}|${color}|${light}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const mat = new THREE.MeshStandardMaterial({ color, metalness: 0 });
  mat.color.multiplyScalar(light);
  patch(mat, `surface-${kind}`, (shader) => {
    const [ground, wall] = SCAN[kind];
    Object.assign(shader.uniforms, { surfNoise: { value: surfaceNoise() } }, scanUniforms(ground, wall));
    worldVaryings(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}${SCAN_PARS}${wall ? 'uniform sampler2D wallShade, wallRelief;' : ''}`)
      .replace('#include <map_fragment>', `${START}${BODY[kind]}${SCANNED_END}\ndiffuseColor.rgb *= tone * shade * scan;`)
      .replace('#include <roughnessmap_fragment>', DULL)
      .replace('#include <normal_fragment_maps>', `normal = surfBump(normal, -vViewPosition, relief * (1.0 - smoothstep(${RELIEF[0]}.0, ${RELIEF[1]}.0, vViewPosition.z)));\nnormal = scanLean(normal, normalize(vWorldN), lean, flatFace);`);
  });
  const gloss = GLOSS[kind];
  if (gloss !== undefined) wettable(mat, gloss);
  cache.set(key, mat);
  return mat;
}

/** Stones in the tar, and the darker lines tyres leave, over a road picture too small to show them */
export function gritty<T extends THREE.MeshStandardMaterial>(mat: T): T {
  return patch(mat, 'gritty', (shader) => {
    Object.assign(shader.uniforms, { surfNoise: { value: surfaceNoise() } }, scanUniforms('asphalt'));
    worldVaryings(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nuniform sampler2D surfNoise;${SCAN_PARS}vec2 tarLean = vec2(0.0);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vWorldN.y > 0.7) normal = scanLean(normal, normalize(vWorldN), tarLean, true);')
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 sp = vWorldP.xz;
        float stones = (texture2D(surfNoise, sp * 0.55).a - 0.5) * 0.5 + (texture2D(surfNoise, sp * 2.3).a - 0.5) * 0.3;
        float wear = (texture2D(surfNoise, sp * 0.045).g - 0.5) * 0.35 + (texture2D(surfNoise, sp * 0.32).r - 0.5) * 0.2;
        vec3 tar; scanAt(scanShade, scanRelief, sp / 1.6, texture2D(surfNoise, sp * 0.045 + 0.37).g, tar, tarLean);
        tarLean *= 0.8 * scanned;
        diffuseColor.rgb *= (1.0 + stones * mix(1.0, 0.25, scanned) + wear) * mix(vec3(1.0), tar, scanned);
      }`);
  });
}
