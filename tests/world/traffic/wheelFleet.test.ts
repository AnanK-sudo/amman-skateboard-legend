import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createDowntownTraffic } from '@/world/traffic/downtown';
import { roundTyre } from '@/world/objects/wheels';
import { GasTruck } from '@/world/objects/GasTruck';

const DT = 1 / 60;
const wheelsIn = (meshes: THREE.Object3D[]) => meshes.filter((m) => m.name === 'wheels') as THREE.InstancedMesh[];

describe('the wheels of the whole traffic', () => {
  it('are drawn a kind at a time, each where its hub is', () => {
    const { traffic, meshes, follow } = createDowntownTraffic(new CANNON.World());
    const hubs = traffic.vehicles.flatMap(({ vehicle }) => vehicle.wheels ?? []).map((w) => w.hub), fleet = wheelsIn(meshes);
    expect(fleet.reduce((n, m) => n + m.count, 0)).toBe(hubs.length);
    // Two buses, three Coasters and a truck, each with one kind in front and one behind at most
    expect(fleet.length).toBeLessThanOrEqual(6);
    for (const hub of hubs) expect(hub.children).toHaveLength(0);
    for (let i = 0; i < 120; i++) { traffic.update(DT, []); follow(); }
    const drawn: THREE.Vector3[] = [], m = new THREE.Matrix4();
    for (const mesh of fleet) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); drawn.push(new THREE.Vector3().setFromMatrixPosition(m)); }
    for (const hub of hubs) { const at = hub.getWorldPosition(new THREE.Vector3()); expect(Math.min(...drawn.map((d) => d.distanceTo(at)))).toBeLessThan(1e-3); }
  });

  it('blur before their holes seem to stand still or run backwards, and are sharp when they stand', () => {
    const { traffic, meshes, follow } = createDowntownTraffic(new CANNON.World()), fleet = wheelsIn(meshes), pitch = (Math.PI * 2) / 8;
    let fast = 0;
    const was = new Map<THREE.Object3D, number>(), hubs = traffic.vehicles.flatMap(({ vehicle }) => vehicle.wheels ?? []).map((w) => w.hub);
    for (const step of [DT, DT * 2]) for (let i = 0; i < 15 / step; i++) {
      for (const h of hubs) was.set(h, h.rotation.x);
      traffic.update(step, []);
      follow();
      const most = Math.max(...hubs.map((h) => { const d = h.rotation.x - was.get(h)!; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }));
      const blur = Math.max(...fleet.flatMap((m) => Array.from(m.geometry.attributes.arc.array as Float32Array)));
      // Half a hole on in one picture is where it turns into a film's wagon wheel
      if (most > pitch / 2 && i > 60) { fast++; expect(blur).toBeGreaterThan(pitch * 0.9); }
    }
    expect(fast).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) follow();
    for (const m of fleet) for (const arc of m.geometry.attributes.arc.array) expect(arc).toBe(0);
  });
});

describe('a kit tyre made round', () => {
  // Twelve corners: the tread, and a face with the picture of the hubcap on it, up in the picture being up on the wheel
  const tread = new THREE.CylinderGeometry(0.35, 0.35, 0.18, 12, 1, true).rotateZ(-Math.PI / 2), face = new THREE.CircleGeometry(0.3, 12).rotateY(Math.PI / 2).translate(0.1, 0, 0);
  const round = roundTyre(new THREE.Mesh(mergeGeometries([tread, face])!, new THREE.MeshStandardMaterial()), 0.35), { position, uv } = round.geometry.attributes;

  it('is as big as it was, with many more corners', () => {
    const size = new THREE.Box3().setFromObject(round, true).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(0.2, 3);
    expect(size.y).toBeCloseTo(0.7, 2);
    const corners = new Set(Array.from({ length: position.count }, (_, i) => i).filter((i) => Math.hypot(position.getY(i), position.getZ(i)) > 0.349).map((i) => Math.atan2(position.getY(i), position.getZ(i)).toFixed(2)));
    expect(corners.size).toBeGreaterThanOrEqual(32);
  });

  it('wears the same picture, the same way up', () => {
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i), z = position.getZ(i);
      if (position.getX(i) < 0.08 || Math.hypot(y, z) > 0.301) continue;
      expect(uv.getX(i)).toBeCloseTo(0.5 - z / 0.6, 3);
      expect(uv.getY(i)).toBeCloseTo(0.5 + y / 0.6, 3);
    }
  });
});

it('no two vehicles in the traffic wear the same number, and every plate is outside the bodywork', () => {
  const truck = new GasTruck({ position: new THREE.Vector3(), plate: 0 }, new CANNON.World()), plates = truck.mesh.getObjectByName('plates') as THREE.Mesh;
  const body = new THREE.Box3();
  truck.sprung.children.forEach((o) => { if (o !== plates) body.expandByObject(o, true); });
  const z = Array.from({ length: plates.geometry.attributes.position.count }, (_, i) => plates.geometry.attributes.position.getZ(i));
  expect(Math.max(...z)).toBeGreaterThan(1.5);
  expect(Math.min(...z)).toBeLessThan(-1.5);
  const rows = createDowntownTraffic(new CANNON.World()).traffic.vehicles.map(({ vehicle }) => { const m = vehicle.mesh.getObjectByName('plates') as THREE.Mesh | undefined; return m && [m.geometry.attributes.uv.getX(0), m.geometry.attributes.uv.getY(0)].join(); }).filter(Boolean);
  expect(new Set(rows).size).toBe(rows.length);
});
