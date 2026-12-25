import type * as THREE from 'three';

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** Adds to a material's shader on top of whatever was added before. Each key goes on once */
export function patch<T extends THREE.Material>(mat: T, key: string, edit: (shader: Shader) => void): T {
  const keys = (mat.userData.patches ??= []) as string[];
  if (keys.includes(key)) return mat;
  keys.push(key);
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => { before.call(mat, shader, renderer); edit(shader); };
  const name = keys.join('+');
  mat.customProgramCacheKey = () => name;
  mat.needsUpdate = true;
  return mat;
}

/** Hands the place in the world and the way a face looks to the fragment shader, as vWorldP and vWorldN */
export function worldVaryings(shader: Shader): void {
  if (shader.vertexShader.includes('varying vec3 vWorldP;')) return;
  const pars = '#include <common>\nvarying vec3 vWorldP;\nvarying vec3 vWorldN;';
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', pars)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWorldN = mat3(modelMatrix) * normal;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', pars);
}
