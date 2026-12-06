// Dev-only: /shots.html?zone=street&cam=0 renders a zone from a layout camera; /shots.html?kit=cars&page=0 renders a contact sheet
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createSky, createLights, createComposer } from '@/core/environment';
import { ZoneManager } from '@/world/ZoneManager';
import { SkatePark } from '@/world/zones/SkatePark';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { OldAmman } from '@/world/zones/OldAmman';
import { library } from '@/world/assets/AssetLibrary';
import { Pedestrians } from '@/world/people/Pedestrians';
import { Collectibles } from '@/progression/Collectibles';
import { CATALOG, KITS } from '@/world/assets/catalog.gen';
import type { ShotCamera } from '@/world/zones/layouts/types';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const done = (stats: object) => Object.assign(window, { __stats: stats, __ready: true });

function defaultCameras(spawn: THREE.Vector3): ShotCamera[] {
  const s = spawn.toArray();
  return [
    { pos: [s[0], 2.2, s[2] + 6], target: [s[0], 1.2, s[2] - 14] },
    { pos: [s[0], 2.2, s[2] - 18], target: [s[0], 1.2, s[2] + 4] },
    { pos: [s[0] + 26, 18, s[2] + 26], target: [s[0], 0, s[2] - 4] },
    { pos: [s[0] - 22, 4, s[2]], target: [s[0] + 10, 1, s[2]] },
  ];
}

async function zoneShot(zoneId: string, camIndex: number): Promise<void> {
  const W = 1600, H = 900;
  renderer.setSize(W, H);
  const scene = new THREE.Scene();
  createSky(scene);
  createLights(scene);
  const zm = new ZoneManager(scene, new CANNON.World());
  for (const z of [new SkatePark(), new StreetSpot(), new OldAmman()]) zm.register(z);
  await zm.switchTo(zoneId);
  const zone = zm.getZone(zoneId)!;
  const far = new THREE.Vector3(1e4, 0, 1e4);
  const peds = new Pedestrians();
  const people = zone.people ? peds.spawn(scene, zone.people) : 0;
  peds.update(0.4, far);
  const pickups = new Collectibles(library, new Set());
  if (zone.pickups) pickups.spawn(scene, zone.pickups);
  pickups.update(0.1, far);
  const cams = zone.layout?.cameras ?? defaultCameras(zone.config.spawnPoint);
  const shot = cams[camIndex % cams.length];
  const cam = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
  cam.position.fromArray(shot.pos);
  const target = new THREE.Vector3().fromArray(shot.target);
  cam.lookAt(target);
  await wait(1500);
  renderer.render(scene, cam);
  const { calls, triangles } = renderer.info.render;
  const { composer } = createComposer(renderer, scene, cam, target);
  for (let i = 0; i < 4; i++) composer.render(1 / 60);
  let placed = 0;
  scene.traverse((o) => { if (o.name.includes('/') && o.parent === scene) placed++; });
  done({ zone: zoneId, drawCalls: calls, triangles, placed, people, pickups: pickups.counts().total, kitsBytes: zone.kits.reduce((s, k) => s + (KITS[k]?.bytes ?? 0), 0) });
}

async function sheet(kit: string, page: number): Promise<void> {
  const ids = Object.values(CATALOG).filter((e) => (kit === 'people' ? e.kit.startsWith('people/') : e.kit === kit)).map((e) => e.id);
  const kits = [...new Set(ids.map((id) => CATALOG[id].kit))];
  await library.preload(kits);
  const cols = 8, rows = 5, cell = 220, per = cols * rows;
  const items = ids.slice(page * per, page * per + per);
  const W = cols * cell, H = Math.max(1, Math.ceil(items.length / cols)) * cell;
  renderer.setSize(W, H);
  renderer.setScissorTest(true);
  const grid = document.getElementById('grid')!;
  grid.style.gridTemplateColumns = `repeat(${cols}, ${cell}px)`;
  grid.style.gridAutoRows = `${cell}px`;
  await wait(300);
  items.forEach((id, i) => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f1ea);
    createLights(scene);
    const obj = library.instance(id);
    if (obj) {
      scene.add(obj);
      obj.updateMatrixWorld(true);
      obj.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.update(); });
    }
    const box = new THREE.Box3().setFromObject(scene.children[scene.children.length - 1]);
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
    const cam = new THREE.PerspectiveCamera(35, 1, r / 100, r * 20);
    cam.position.copy(c).add(new THREE.Vector3(0.9, 0.5, 1.3).normalize().multiplyScalar(r / Math.sin(THREE.MathUtils.degToRad(17.5)) * 1.05));
    cam.lookAt(c);
    const x = (i % cols) * cell, y = H - (Math.floor(i / cols) + 1) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
    const div = document.createElement('div');
    div.className = 'cell';
    const lbl = document.createElement('div');
    lbl.className = 'lbl';
    lbl.textContent = id;
    const sz = document.createElement('span');
    sz.textContent = `${CATALOG[id].size.join(' x ')} m  ${CATALOG[id].tris} tris`;
    lbl.appendChild(sz);
    div.appendChild(lbl);
    grid.appendChild(div);
  });
  done({ kit, page, pages: Math.ceil(ids.length / per), count: items.length });
}

const kit = q.get('kit');
if (kit) await sheet(kit, Number(q.get('page') ?? 0));
else await zoneShot(q.get('zone') ?? 'skate_park', Number(q.get('cam') ?? 0));
