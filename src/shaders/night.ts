import type * as THREE from 'three';
import { patch, worldVaryings } from './patch';

/** Shared by every material that lights up after dark: 0 by day, 1 at night */
export const nightLevel = { value: 0 };

const PARS = /* glsl */ `
uniform float nightLevel;
float nightHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
`;

/** A pale pane with hardly any colour: a blind, or the sky in the glass. Stone and plaster are warmer than that */
const BLINDS = 'smoothstep(0.2, 0.3, dark) * smoothstep(0.17, 0.08, (max(diffuseColor.r, diffuseColor.b) - min(diffuseColor.r, diffuseColor.b)) / dark)';

/** Dark panes of a photographed facade become lit rooms, some of them; the shop fronts below glow with their own colours */
const facade = (from: number, blinds: boolean) => /* glsl */ `
if (nightLevel > 0.0 && abs(vWorldN.y) < 0.5) {
  float along = abs(vWorldN.x) > abs(vWorldN.z) ? vWorldP.z : vWorldP.x;
  float dark = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  if (vWorldP.y > ${from.toFixed(1)}) {
    vec2 room = floor(vec2(along / 2.4, vWorldP.y / 2.9));
    float on = step(0.56, nightHash(room));
    vec3 lamp = mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.68, 0.34), nightHash(room + 9.0));
    float pane = on * nightLevel * max(smoothstep(0.13, 0.03, dark), ${blinds ? BLINDS : '0.0'});
    // The lamp is what shows, not the moon on the glass
    diffuseColor.rgb *= 1.0 - 0.8 * pane;
    totalEmissiveRadiance += lamp * pane * 0.6;
  } else {
    float open = step(0.35, nightHash(vec2(floor(along / 5.0), 2.0)));
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * (0.35 + 1.1 * open * smoothstep(0.12, 0.5, dark)) * nightLevel;
  }
}
`;

const PANE = /* glsl */ `
if (nightLevel > 0.0) {
  float along = abs(vWorldN.x) > abs(vWorldN.z) ? vWorldP.z : vWorldP.x;
  vec2 room = floor(vec2(along / 1.6, vWorldP.y / 2.6));
  totalEmissiveRadiance += mix(vec3(1.0, 0.46, 0.12), vec3(1.0, 0.66, 0.3), nightHash(room + 4.0)) * step(0.45, nightHash(room)) * 0.5 * nightLevel;
}
`;

/** facade: a photographed wall, windows and all, with shops up to `from`. pane: a window of its own. blinds: its pale panes light up too */
export function lightAtNight<T extends THREE.MeshStandardMaterial>(mat: T, kind: 'facade' | 'pane', from = 0, blinds = false): T {
  return patch(mat, `night-${kind}-${from}-${blinds}`, (shader) => {
    shader.uniforms.nightLevel = nightLevel;
    worldVaryings(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${kind === 'facade' ? facade(from, blinds) : PANE}`);
  });
}
