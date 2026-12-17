import * as THREE from 'three';

/** Shared by every material that lights up after dark: 0 by day, 1 at night */
export const nightLevel = { value: 0 };

const PARS = /* glsl */ `
uniform float nightLevel;
varying vec3 vNightP;
varying vec3 vNightN;
float nightHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
`;

/** Dark panes of a photographed facade become lit rooms, some of them; the shop fronts below glow with their own colours */
const FACADE = /* glsl */ `
if (nightLevel > 0.0 && abs(vNightN.y) < 0.5) {
  float along = abs(vNightN.x) > abs(vNightN.z) ? vNightP.z : vNightP.x;
  float dark = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  if (vNightP.y > 4.4) {
    vec2 room = floor(vec2(along / 2.4, vNightP.y / 2.9));
    float on = step(0.56, nightHash(room));
    vec3 lamp = mix(vec3(1.0, 0.62, 0.28), vec3(0.9, 0.85, 0.7), nightHash(room + 9.0));
    totalEmissiveRadiance += lamp * on * smoothstep(0.13, 0.03, dark) * 0.75 * nightLevel;
  } else {
    float open = step(0.35, nightHash(vec2(floor(along / 5.0), 2.0)));
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * (0.35 + 1.1 * open * smoothstep(0.12, 0.5, dark)) * nightLevel;
  }
}
`;

const PANE = /* glsl */ `
if (nightLevel > 0.0) {
  float along = abs(vNightN.x) > abs(vNightN.z) ? vNightP.z : vNightP.x;
  vec2 room = floor(vec2(along / 1.6, vNightP.y / 2.6));
  totalEmissiveRadiance += mix(vec3(1.0, 0.46, 0.12), vec3(1.0, 0.66, 0.3), nightHash(room + 4.0)) * step(0.45, nightHash(room)) * 0.5 * nightLevel;
}
`;

/** facade: a photographed wall, windows and all. pane: a window of its own */
export function lightAtNight<T extends THREE.MeshToonMaterial | THREE.MeshStandardMaterial>(mat: T, kind: 'facade' | 'pane'): T {
  if (mat.userData.night) return mat;
  mat.userData.night = kind;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.nightLevel = nightLevel;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNightP;\nvarying vec3 vNightN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNightP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNightN = normalize(mat3(modelMatrix) * normal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${kind === 'facade' ? FACADE : PANE}`);
  };
  mat.customProgramCacheKey = () => `night-${kind}`;
  return mat;
}
