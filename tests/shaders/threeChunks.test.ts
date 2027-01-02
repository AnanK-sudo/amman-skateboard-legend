import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { shadeTheTown, softenShadows } from '@/shaders/softShadow';

const ours = import.meta.glob(['/src/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe("our edits of three's shaders still find their lines", () => {
  it('softens the shadows', () => {
    softenShadows();
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain('float tall =');
  });

  it('takes far shadows from the map of the whole town', () => {
    shadeTheTown();
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain('float townShadow()');
    expect(THREE.ShaderChunk.lights_fragment_begin).toContain('receiveShadow ? townShadow() : 1.0');
  });

  it('keeps walls beside a lamp from burning out', async () => {
    await import('@/world/Lamps');
    expect(THREE.ShaderChunk.lights_pars_begin).toContain('pow( max( lightDistance, 3.4 ), decayExponent )');
  });

  it('hooks on to parts that the standard material has', () => {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, parts = new Set<string>();
    for (const code of Object.values(ours)) for (const [, part] of code.matchAll(/replace\(\s*'(#include <\w+>)'/g)) parts.add(part);
    expect(parts.size).toBeGreaterThan(5);
    for (const part of parts) expect(vertexShader + fragmentShader, part).toContain(part);
  });
});
