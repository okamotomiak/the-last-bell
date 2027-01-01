// three's types leave this one of its own modules out.
declare module 'three/addons/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    supported: boolean; ready: Promise<void>; getScale(positions: Float32Array, stride: number): number;
    simplifyWithAttributes(index: Uint32Array, positions: Float32Array, stride: number, attributes: Float32Array, attributesStride: number, weights: number[], lock: Uint8Array | null, count: number, error: number, flags?: ('LockBorder' | 'Sparse' | 'ErrorAbsolute' | 'Prune' | 'Regularize' | 'Permissive')[]): [Uint32Array, number];
  };
}
