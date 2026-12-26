import type * as THREE from 'three';
import { patch, worldVaryings } from './patch';

/** Leaves to the metre: the picture on the pack's hedges is too small to show any */
const LEAVES = 34;

/** Clipped box seen up close: small leaves over the blur, each its own shade, dark between them and dusty on top */
export function leafy<T extends THREE.MeshStandardMaterial>(mat: T): T {
  return patch(mat, 'leafy', (shader) => {
    worldVaryings(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
      vec2 leafHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 an = abs(normalize(vWorldN));
        vec2 lp = (an.y > 0.6 ? vWorldP.xz : an.x > an.z ? vWorldP.zy : vWorldP.xy) * ${LEAVES}.0;
        vec2 cell = floor(lp), rest = fract(lp), who = vec2(0.0);
        float best = 9.0, next = 9.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 o = vec2(float(i), float(j)), h = leafHash(cell + o), d = o + h - rest;
          // Longer than they are wide, each lying its own way
          float a = h.x * 6.28; d = vec2(cos(a) * d.x + sin(a) * d.y, (cos(a) * d.y - sin(a) * d.x) * 1.8);
          float l = dot(d, d);
          if (l < best) { next = best; best = l; who = h; } else next = min(next, l);
        }
        float near = 1.0 - smoothstep(0.35, 1.1, max(fwidth(lp.x), fwidth(lp.y)));
        float leaf = mix(0.72, 1.0, smoothstep(0.0, 0.3, sqrt(next) - sqrt(best))) * (0.45 + who.y * 1.0) * (1.1 - 0.45 * sqrt(best));
        float luma = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        // Greyer and a little yellower than the picture, and evened out: the leaves carry the light and dark
        vec3 green = mix(diffuseColor.rgb, vec3(0.95, 1.0, 0.62) * (luma * 0.7 + 0.03), 0.62);
        green = mix(green, green * mix(vec3(1.12, 1.05, 0.8), vec3(0.85, 1.0, 0.95), who.x), near);
        diffuseColor.rgb = green * mix(1.0, leaf * 1.35, near) * (1.0 + 0.35 * smoothstep(0.5, 0.95, vWorldN.y));
      }`);
  });
}
