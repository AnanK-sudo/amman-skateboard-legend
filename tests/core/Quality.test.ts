import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import type { EffectComposer, Pass } from 'postprocessing';
import { QualityControl } from '@/core/Quality';

function made() {
  const renderer = { setPixelRatio: () => {}, shadowMap: { autoUpdate: true, needsUpdate: false } } as unknown as THREE.WebGLRenderer;
  const pass = () => ({ enabled: true }) as unknown as Pass;
  const passes = { contact: pass(), reflections: pass(), vapour: pass(), lens: pass() }, sun = new THREE.DirectionalLight();
  return { q: new QualityControl(renderer, { setSize: () => {} } as unknown as EffectComposer, sun, passes), passes, sun };
}

describe('QualityControl', () => {
  it('has everything on High, the cheap ones on Medium and none on Low', () => {
    const { q, passes, sun } = made();
    q.choose('high');
    expect(Object.values(passes).every((p) => p.enabled)).toBe(true);
    expect(q.air).toBe(2);
    q.choose('medium');
    expect([passes.contact, passes.reflections, passes.vapour, passes.lens].map((p) => p.enabled)).toEqual([false, false, false, true]);
    expect(sun.shadow.radius).toBe(0);
    q.choose('low');
    expect(Object.values(passes).some((p) => p.enabled)).toBe(false);
    expect(q.has('blur')).toBe(false);
    expect(q.air).toBe(0);
  });

  it('gives way after a slow stretch on auto, and not for one slow frame', () => {
    const { q } = made();
    q.choose('auto');
    q.frame(0.05);
    expect(q.current).toBe('high');
    for (let i = 0; i < 60; i++) q.frame(0.05);
    expect(q.current).toBe('less');
    expect(q.has('vapour')).toBe(false);
    for (let i = 0; i < 60; i++) q.frame(0.05);
    expect(q.current).toBe('medium');
  });
});
