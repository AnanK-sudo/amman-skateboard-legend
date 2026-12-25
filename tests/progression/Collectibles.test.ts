import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Collectibles, displayName, type PickupSpot } from '@/progression/Collectibles';

const lib = {
  instance: () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.1)));
    return g;
  },
};

const spots: PickupSpot[] = [
  { key: 'park-01', id: 'pickups/CoffeeCup', x: 0, y: 0.5, z: 0 },
  { key: 'park-02', id: 'pickups/Pizza', x: 10, y: 0.5, z: 0 },
];

describe('Collectibles', () => {
  it('picks up within 1.2 m and not at 1.3 m', () => {
    const c = new Collectibles(lib, new Set());
    c.spawn(new THREE.Scene(), spots);
    expect(c.update(0.016, new THREE.Vector3(1.3, 0.5, 0))).toBeNull();
    expect(c.update(0.016, new THREE.Vector3(1.1, 0.5, 0))).toBe('park-01');
    expect(c.update(0.016, new THREE.Vector3(1.1, 0.5, 0))).toBeNull();
  });

  it('does not respawn collected spots and counts per zone', () => {
    const scene = new THREE.Scene();
    const c = new Collectibles(lib, new Set(['park-02']));
    c.spawn(scene, spots);
    expect(scene.children).toHaveLength(1);
    expect(c.counts()).toEqual({ found: 1, total: 2 });
    c.update(0.016, new THREE.Vector3(0, 0.5, 0));
    expect(c.counts()).toEqual({ found: 2, total: 2 });
  });

  it('scales what it shows to pickup size, or leaves it as built', () => {
    const scaleWith = (size?: number | null) => {
      const scene = new THREE.Scene();
      new Collectibles(lib, new Set(), size).spawn(scene, spots.slice(0, 1));
      return scene.children[0].children[0].scale.x;
    };
    expect(scaleWith()).toBeCloseTo(1.5);
    expect(scaleWith(null)).toBe(1);
  });

  it('clear removes pickups from the scene', () => {
    const scene = new THREE.Scene();
    const c = new Collectibles(lib, new Set());
    c.spawn(scene, spots);
    c.clear();
    expect(scene.children).toHaveLength(0);
    expect(c.counts()).toEqual({ found: 0, total: 0 });
  });

  it('turns ids into readable names', () => {
    expect(displayName('pickups/CoffeeCup')).toBe('Coffee Cup');
    expect(displayName('pickups/VR_Goggles')).toBe('VR Goggles');
    expect(displayName('pickups/IceCream')).toBe('Ice Cream');
  });
});
