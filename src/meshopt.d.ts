// three ships this without types
declare module 'three/addons/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    supported: boolean;
    ready: Promise<void>;
    /** The faces left, and how far off they are as a part of the model's size */
    simplify(indices: Uint32Array, positions: Float32Array, stride: number, targetCount: number, targetError: number): [Uint32Array, number];
  };
}
