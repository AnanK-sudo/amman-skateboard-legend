import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { Crowd, spread } from '@/world/people/Crowd';
import { THE_WADI_CROWD, THE_WADI_PEOPLE } from '@/world/zones/layouts/theWadi.people';
import { THE_WADI_LAYOUT } from '@/world/zones/layouts/theWadi';
import { TheWadi } from '@/world/zones/TheWadi';
import { groundHit } from '@/player/physicsRays';

const bytes = readFileSync('public/models/skater.fbx');
function person(): THREE.Object3D {
  const root = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
  root.scale.setScalar(0.01);
  return root;
}
const spots = Array.from({ length: 20 }, (_, i) => ({ x: i, y: 1, z: 0, rotY: 0 }));
const gathered = () => {
  const crowd = new Crowd({ instance: () => person(), peopleIds: () => ['people/A', 'people/B'] }), scene = new THREE.Scene();
  return { crowd, scene, came: crowd.spawn(scene, spots), meshes: scene.children as THREE.InstancedMesh[] };
};
const moods = (meshes: THREE.InstancedMesh[], of: 'getX' | 'getY') => meshes.flatMap((m) => Array.from({ length: m.count }, (_, i) => m.geometry.attributes.mood[of](i)));
const far = new THREE.Vector3(10, 1, 60), near = new THREE.Vector3(10, 1, 8);

describe('Crowd', () => {
  it('stays away without the people models', () => {
    const scene = new THREE.Scene(), crowd = new Crowd({ instance: () => null, peopleIds: () => [] });
    expect(crowd.spawn(scene, spots)).toBe(0);
    expect(crowd.react('cheer', near)).toBe(0);
    crowd.update(0.016, near);
    expect(scene.children).toHaveLength(0);
  });

  it('draws everybody in a few draws, standing as tall as a person, hands up only in the cheering pose', () => {
    const { came, meshes } = gathered(), per = new Set(meshes.map((m) => m.geometry.attributes.position.count)).size;
    expect(came).toBe(20);
    expect(meshes).toHaveLength(2 * per);
    const top = (name: string) => Math.max(...meshes.map((m) => new THREE.Box3().setFromBufferAttribute(m.geometry.attributes[name] as THREE.BufferAttribute).max.y));
    expect(top('position')).toBeGreaterThan(1.5);
    expect(top('position')).toBeLessThan(2.1);
    expect(top('cheering')).toBeGreaterThan(top('position') + 0.15);
  });

  it('cheers, winces, and calms down again; someone far off is not noticed', () => {
    const { crowd, meshes } = gathered(), run = (s: number) => { for (let t = 0; t < s; t += 1 / 60) crowd.update(1 / 60, near); };
    expect(crowd.react('cheer', far)).toBe(0);
    expect(crowd.react('cheer', near)).toBe(20);
    run(0.6);
    expect(Math.min(...moods(meshes, 'getX'))).toBeGreaterThan(0.6);
    run(7);
    expect(Math.max(...moods(meshes, 'getX'))).toBeLessThan(0.01);
    crowd.react('flinch', near);
    run(0.6);
    expect(Math.min(...moods(meshes, 'getY'))).toBeGreaterThan(0.8);
  });

  it('turns to the rider and makes room', () => {
    const { crowd, meshes } = gathered(), m = new THREE.Matrix4(), on = new THREE.Vector3(5.2, 1, 0.1);
    for (let i = 0; i < 240; i++) crowd.update(1 / 60, on);
    for (const mesh of meshes) for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const at = new THREE.Vector3().setFromMatrixPosition(m), to = new THREE.Vector3().setFromMatrixColumn(m, 2).normalize();
      expect(at.distanceTo(on)).toBeGreaterThan(0.7);
      if (at.distanceTo(on) > 2) expect(to.dot(on.clone().sub(at).setY(0).normalize())).toBeGreaterThan(0.95);
    }
  });
});

describe('The crowd at the Wadi', () => {
  it('never puts the same person twice within sight of each other', () => {
    for (const [kinds, apart] of [[14, 3.4], [8, 2.4]] as const) {
      const spots = kinds === 8 ? THE_WADI_CROWD.filter((_, i) => i % 3 !== 1) : THE_WADI_CROWD, who = spread(spots, kinds);
      spots.forEach((s, i) => spots.forEach((o, j) => { if (j > i && who[i] === who[j]) expect(Math.hypot(s.x - o.x, s.z - o.z), `${i} ${j} of ${kinds}`).toBeGreaterThan(apart); }));
      expect(new Set(who).size).toBe(kinds);
    }
  });

  it('stands on the ground, apart from each other, out of the way of riders and furniture', () => {
    const world = new CANNON.World();
    new TheWadi().load(new THREE.Scene(), world);
    for (const s of THE_WADI_CROWD) {
      expect(groundHit(world, s.x, s.z, s.y + 1.5)?.y, `${s.x}, ${s.z}`).toBeCloseTo(s.y, 1);
      const others = [...THE_WADI_CROWD.filter((o) => o !== s), ...THE_WADI_PEOPLE.idlers];
      expect(Math.min(...others.map((o) => Math.hypot(o.x - s.x, o.z - s.z))), `${s.x}, ${s.z}`).toBeGreaterThan(0.6);
      for (const k of THE_WADI_LAYOUT.keepClear!) expect(Math.abs(s.x - k.x) < k.w / 2 - 1.9 && Math.abs(s.z - k.z) < k.d / 2 - 1.9, `${s.x}, ${s.z} in ${JSON.stringify(k)}`).toBe(false);
      const furniture = THE_WADI_LAYOUT.placements.filter((p) => /Bench|Bin|pot|Table/.test(p.id));
      for (const p of furniture) expect(Math.hypot(p.x - s.x, p.z - s.z), p.id).toBeGreaterThan(0.6);
    }
  });
});
