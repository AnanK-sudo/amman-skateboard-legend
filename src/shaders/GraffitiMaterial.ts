import { assetUrl } from '@/core/assetUrl';
import * as THREE from 'three';
import { TILING } from '@/world/assets/catalog.gen';
import { patch } from './patch';
import { wettable } from './wet';
import { createSurface, gritty, type SurfaceKind } from './surface';

const cache = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();

interface MaterialLike extends THREE.Material {
  map?: THREE.Texture | null;
  color?: THREE.Color;
}

/** How a kit's models take the light */
export interface Finish {
  roughness?: number;
  /** Depth read from the picture itself: mortar and window frames sink in. 0 for none */
  relief?: number;
}

/** Small pictures drawn smoothly near and far. Half the packs ask for hard pixels, which looks broken next to the others */
function smooth(map: THREE.Texture): void {
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  if (map.image) map.needsUpdate = true;
}

/** A model's own material, in the one kind the whole game is lit with */
export function litMaterial(src: THREE.Material, { roughness = 0.88, relief = 0 }: Finish = {}): THREE.MeshStandardMaterial {
  const hit = cache.get(src);
  if (hit) return hit;
  const m = src as MaterialLike;
  const cutout = src.transparent && !!m.map;
  const alphaTest = src.alphaTest || (cutout ? 0.5 : 0);
  if (m.map) smooth(m.map);
  const out = new THREE.MeshStandardMaterial({
    name: src.name,
    color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
    map: m.map ?? null,
    bumpMap: relief > 0 ? m.map ?? null : null,
    bumpScale: relief,
    roughness,
    metalness: 0,
    alphaTest,
    transparent: src.transparent && !cutout,
    // Some kits export cutouts with opacity 0, which hides every pixel but still casts a shadow
    opacity: src.opacity < alphaTest ? 1 : src.opacity,
    side: src.side,
    vertexColors: src.vertexColors,
  });
  // How rough each spot is, read from the picture: dark glass and wet-looking paint shine, pale stone and plaster do not
  if (m.map && !out.transparent) patch(out, 'rough-by-picture', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifdef USE_MAP\nroughnessFactor *= mix(0.52, 1.1, smoothstep(0.01, 0.38, dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11))));\n#endif');
  });
  cache.set(src, out);
  return out;
}

const tilingCache = new Map<string, THREE.MeshStandardMaterial>();
const texLoader = new THREE.TextureLoader();

/** Textures too small to cover a plaza or a ramp; these are drawn in the shader instead. light: how much of the tint comes back */
const DRAWN: Partial<Record<keyof typeof TILING, { kind: SurfaceKind; light: number }>> = {
  concrete_bare: { kind: 'concrete', light: 0.44 }, sidewalk: { kind: 'paving', light: 0.36 }, stonewall: { kind: 'stone', light: 0.5 },
  stucco: { kind: 'plaster', light: 0.56 }, asphalt: { kind: 'asphalt', light: 0.2 },
};

// Expects geometry from worldUV.ts, whose UVs are in meters
export function createTextured(name: keyof typeof TILING, tileMeters: number, tint = 0xffffff): THREE.MeshStandardMaterial {
  const drawn = DRAWN[name];
  if (drawn) return createSurface(drawn.kind, tint, drawn.light);
  const key = `${name}|${tileMeters}|${tint}`;
  const hit = tilingCache.get(key);
  if (hit) return hit;
  const map = texLoader.load(assetUrl(TILING[name]));
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(1 / tileMeters, 1 / tileMeters);
  map.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ color: tint, map, bumpMap: map, bumpScale: 1, roughness: name === 'metal' ? 0.5 : 0.85, metalness: 0 });
  if (name === 'road2') wettable(gritty(mat));
  tilingCache.set(key, mat);
  return mat;
}

/** The road pictures are paler than the tarmac downtown */
export const ROAD_TINT = 0xa39f9a;
/** Concrete that is there to be skated: plain grey, so it stands out from the warm paving without looking blue */
export const RIDDEN = 0xc1beb7;

export function createConcreteMaterial(baseColor: number): THREE.MeshStandardMaterial {
  return createSurface('concrete', baseColor, 0.72);
}

/** Pipe and angle iron that boards have ground bare: galvanised, and bright where it is worn */
export const STEEL = new THREE.MeshStandardMaterial({ color: 0xb9bdc0, metalness: 0.9, roughness: 0.32 });
/** Posts and feet, never touched by a board */
export const STEEL_DULL = new THREE.MeshStandardMaterial({ color: 0x6d7073, metalness: 0.6, roughness: 0.6 });
