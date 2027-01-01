import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { keepPictureSound } from '@/shaders/soundPicture';

describe('keepPictureSound', () => {
  it("finds its places in three's shaders, which an update of three may move", () => {
    const before = { ...THREE.ShaderChunk };
    keepPictureSound();
    // No corner is normalized without a look at its length first
    expect(THREE.ShaderChunk.normal_vertex).not.toBe(before.normal_vertex);
    expect(THREE.ShaderChunk.normal_vertex).not.toContain('vNormal = normalize( transformedNormal );');
    expect(THREE.ShaderChunk.opaque_fragment.startsWith(before.opaque_fragment)).toBe(true);
    expect(THREE.ShaderChunk.opaque_fragment).toContain('floatBitsToUint( gl_FragColor )');
    for (const lib of ['standard', 'basic', 'lambert', 'physical', 'points', 'sprite'] as const) expect(THREE.ShaderLib[lib].fragmentShader, lib).toContain('#include <opaque_fragment>');
  });
});
