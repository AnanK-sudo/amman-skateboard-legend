import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { litMaterial, createTextured } from '@/shaders/GraffitiMaterial';

describe('litMaterial', () => {
  it('keeps map and side, and draws small pictures smoothly', () => {
    const tex = new THREE.Texture();
    tex.magFilter = THREE.NearestFilter;
    const src = new THREE.MeshPhongMaterial({ map: tex, side: THREE.DoubleSide });
    const out = litMaterial(src);
    expect(out).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(out.map).toBe(tex);
    expect(out.side).toBe(THREE.DoubleSide);
    expect(tex.magFilter).toBe(THREE.LinearFilter);
  });

  it('caches per source material', () => {
    const src = new THREE.MeshStandardMaterial({ color: 0x336699 });
    expect(litMaterial(src)).toBe(litMaterial(src));
    expect(litMaterial(src).color.getHex()).toBe(0x336699);
  });

  it('sets alphaTest for transparent maps', () => {
    const src = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), transparent: true });
    const out = litMaterial(src);
    expect(out.alphaTest).toBe(0.5);
    expect(out.transparent).toBe(false);
  });

  it('keeps an existing alphaTest', () => {
    const src = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.3 });
    expect(litMaterial(src).alphaTest).toBe(0.3);
  });
});

describe('createTextured', () => {
  it('repeats once per tile and caches by name, tile and tint', () => {
    const a = createTextured('metal', 2);
    expect(a.map?.repeat.x).toBeCloseTo(0.5);
    expect(a.map?.wrapS).toBe(THREE.RepeatWrapping);
    expect(createTextured('metal', 2)).toBe(a);
    expect(createTextured('metal', 2, 0xff0000)).not.toBe(a);
  });
});

describe('materials exported with zero opacity', () => {
  it('shows a cutout whose opacity would hide every pixel (street benches)', () => {
    const src = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.5, opacity: 0 });
    expect(litMaterial(src).opacity).toBe(1);
  });

  it('keeps the opacity of glass', () => {
    const src = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.3 });
    expect(litMaterial(src).opacity).toBe(0.3);
  });
});
