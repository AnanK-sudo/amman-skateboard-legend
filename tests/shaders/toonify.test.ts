import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { toonify, RAMPS, createTexturedToon } from '@/shaders/GraffitiMaterial';

describe('toonify', () => {
  it('keeps map and side and uses the stone ramp', () => {
    const tex = new THREE.Texture();
    const src = new THREE.MeshPhongMaterial({ map: tex, side: THREE.DoubleSide });
    const out = toonify(src);
    expect(out).toBeInstanceOf(THREE.MeshToonMaterial);
    expect(out.map).toBe(tex);
    expect(out.side).toBe(THREE.DoubleSide);
    expect(out.gradientMap).toBe(RAMPS.r3);
  });

  it('caches per source material', () => {
    const src = new THREE.MeshStandardMaterial({ color: 0x336699 });
    expect(toonify(src)).toBe(toonify(src));
    expect(toonify(src).color.getHex()).toBe(0x336699);
  });

  it('sets alphaTest for transparent maps', () => {
    const src = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), transparent: true });
    const out = toonify(src);
    expect(out.alphaTest).toBe(0.5);
    expect(out.transparent).toBe(false);
  });

  it('keeps an existing alphaTest', () => {
    const src = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.3 });
    expect(toonify(src).alphaTest).toBe(0.3);
  });
});

describe('createTexturedToon', () => {
  it('repeats once per tile and caches by name, tile and tint', () => {
    const a = createTexturedToon('concrete_bare', 2);
    expect(a.map?.repeat.x).toBeCloseTo(0.5);
    expect(a.map?.wrapS).toBe(THREE.RepeatWrapping);
    expect(createTexturedToon('concrete_bare', 2)).toBe(a);
    expect(createTexturedToon('concrete_bare', 2, 0xff0000)).not.toBe(a);
  });
});

describe('materials exported with zero opacity', () => {
  it('shows a cutout whose opacity would hide every pixel (street benches)', () => {
    const src = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.5, opacity: 0 });
    expect(toonify(src).opacity).toBe(1);
  });

  it('keeps the opacity of glass', () => {
    const src = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.3 });
    expect(toonify(src).opacity).toBe(0.3);
  });
});
