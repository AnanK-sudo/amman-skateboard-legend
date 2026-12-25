import * as THREE from 'three';
import { patch } from './patch';

/** The sky behind a rider, catching their edges. TimeOfDay sets it */
export const rimColor = { value: new THREE.Color(0x9cc4ea) };
export const rimLevel = { value: 0.4 };

/** A thin light edge, so a rider stands out from the street in shade and at night */
export function rimLit<T extends THREE.Material>(mat: T): T {
  return patch(mat, 'rim', (shader) => {
    shader.uniforms.rimColor = rimColor;
    shader.uniforms.rimLevel = rimLevel;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform float rimLevel;')
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.5);
        outgoingLight += rimColor * rim * rimLevel * (0.3 + diffuseColor.rgb);
        #include <opaque_fragment>`);
  });
}
