import type * as THREE from 'three';
import { patch } from './patch';

/** The breeze over town, shared by everything that moves in it: seconds gone by, and which way it blows */
export const breeze = { time: { value: 0 }, way: { x: 0.86, z: 0.5 } };

/** Leaves and blades give in the wind: gusts roll over the town, each leaf shivers by itself. by: metres a thing moves at its loosest. loose: GLSL, 0 where it is held to 1 at the tip */
export function windy<T extends THREE.Material>(mat: T, by: number, loose: string): T {
  return patch(mat, `windy-${by}-${loose}`, (shader) => {
    shader.uniforms.breeze = breeze.time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float breeze;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        #ifdef USE_INSTANCING
          vec4 stands = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #else
          vec4 stands = modelMatrix * vec4(transformed, 1.0);
        #endif
        float held = ${loose};
        float gust = 0.55 + 0.45 * sin(dot(stands.xz, vec2(0.09, 0.05)) - breeze * 1.1) + 0.3 * sin(dot(stands.xz, vec2(-0.03, 0.17)) - breeze * 0.63);
        float shiver = sin(breeze * 6.3 + stands.x * 3.1 + stands.y * 4.7) * 0.32 + sin(breeze * 9.1 + stands.z * 5.3) * 0.18;
        vec3 push = vec3(${breeze.way.x}, 0.0, ${breeze.way.z}) * (gust * 0.7 + shiver * (0.4 + gust * 0.6)) + vec3(0.0, shiver * 0.35, 0.0);
        #ifdef USE_INSTANCING
          push = push * mat3(instanceMatrix) / max(dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), 1e-4);
        #endif
        transformed += push * held * ${by.toFixed(3)};
      }`);
  });
}
