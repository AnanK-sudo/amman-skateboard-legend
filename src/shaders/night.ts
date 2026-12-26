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

/** By day those panes show the sky they face, not the paper they were photographed with */
const GLASS = (from: number) => /* glsl */ `
float paleGlass = 0.0;
if (abs(vWorldN.y) < 0.5 && vWorldP.y > ${from.toFixed(1)}) {
  float dark = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  paleGlass = ${BLINDS};
  float up = fract(vWorldP.y / 2.9), across = fract((abs(vWorldN.x) > abs(vWorldN.z) ? vWorldP.z : vWorldP.x) / 2.4);
  vec3 sky = mix(vec3(0.05, 0.07, 0.085), vec3(0.2, 0.26, 0.31), smoothstep(0.1, 0.9, up * 0.7 + across * 0.45));
  diffuseColor.rgb = mix(diffuseColor.rgb, sky, paleGlass * 0.85 * (1.0 - nightLevel));
  roughnessFactor = mix(roughnessFactor, 0.22, paleGlass);
}
`;

/** paintWindows adds to this, to keep it off the walls it paints itself */
export const PHOTOGRAPHED = 'if (nightLevel > 0.0 && abs(vWorldN.y) < 0.5) {';

/** Dark panes of a photographed facade become lit rooms, some of them; the shop fronts below glow with their own colours */
const facade = (from: number, blinds: boolean) => /* glsl */ `
${PHOTOGRAPHED}
  float along = abs(vWorldN.x) > abs(vWorldN.z) ? vWorldP.z : vWorldP.x;
  float dark = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  if (vWorldP.y > ${from.toFixed(1)}) {
    vec2 room = floor(vec2(along / 2.4, vWorldP.y / 2.9));
    float on = step(0.42, nightHash(room));
    vec3 lamp = mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.68, 0.34), nightHash(room + 9.0));
    float pane = on * nightLevel * max(smoothstep(0.13, 0.03, dark), ${blinds ? 'paleGlass' : '0.0'});
    // The lamp is what shows, not the moon on the glass
    diffuseColor.rgb *= 1.0 - 0.8 * pane;
    totalEmissiveRadiance += lamp * pane * 0.6;
  } else {
    float open = step(0.35, nightHash(vec2(floor(along / 5.0), 2.0)));
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * (0.35 + 1.1 * open * smoothstep(0.12, 0.5, dark)) * nightLevel;
  }
}
`;

/** A house front at night: warm from the street at its foot, and dark further up, where the lamps do not reach */
const WALL = /* glsl */ `
if (abs(vWorldN.y) < 0.5 && nightLevel > 0.0) {
  diffuseColor.rgb *= mix(1.0, 0.36, nightLevel * smoothstep(2.0, 12.0, vWorldP.y));
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.6, 0.3) * 0.3 * nightLevel * exp(-max(vWorldP.y - 1.5, 0.0) * 0.24);
}
`;

/** Paint under the park's floodlights keeps its colours */
const PAINT = 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.9, 0.74) * 0.34 * nightLevel;';

/** A pane that is always lit. Its warmth goes by the metre it is in, too little a difference to see a seam */
const LAMP = /* glsl */ `
if (nightLevel > 0.0) totalEmissiveRadiance += mix(vec3(1.0, 0.5, 0.16), vec3(1.0, 0.6, 0.25), nightHash(floor(vWorldP.yy / 2.8))) * 0.5 * nightLevel;
`;

/** facade: a photographed wall, windows and all, with shops up to `from`. lamp: a window of its own, lit. wall: a front whose windows are seen to elsewhere. paint: a mural. blinds: its pale panes light up too */
export function lightAtNight<T extends THREE.MeshStandardMaterial>(mat: T, kind: 'facade' | 'lamp' | 'wall' | 'paint', from = 0, blinds = false): T {
  return patch(mat, `night-${kind}-${from}-${blinds}`, (shader) => {
    shader.uniforms.nightLevel = nightLevel;
    worldVaryings(shader);
    if (kind === 'facade' && blinds) shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${GLASS(from)}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${kind === 'facade' ? WALL + facade(from, blinds) : { lamp: LAMP, wall: WALL, paint: PAINT }[kind]}`);
  });
}
