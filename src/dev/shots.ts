// Dev-only: /shots.html?zone=street&cam=0 renders a zone from a layout camera; /shots.html?kit=cars&page=0 renders a contact sheet
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CloudDome } from '@/shaders/clouds';
import { SUN_OFFSET, createSky, createLights, createComposer, SkyLight } from '@/core/environment';
import { ZoneManager } from '@/world/ZoneManager';
import { SkatePark } from '@/world/zones/SkatePark';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { OldAmman } from '@/world/zones/OldAmman';
import { TheWadi } from '@/world/zones/TheWadi';
import { Citadel } from '@/world/zones/Citadel';
import { library } from '@/world/assets/AssetLibrary';
import { Pedestrians } from '@/world/people/Pedestrians';
import { Collectibles } from '@/progression/Collectibles';
import { CATALOG, KITS } from '@/world/assets/catalog.gen';
import type { ShotCamera } from '@/world/zones/layouts/types';
import { buildOpenWorld } from '@/world/worldLayout';
import { CONNECTORS_LAYOUT } from '@/world/zones/layouts/connectors';
import { SkaterModel, loadOriginalSkater, type SkaterAnimState } from '@/player/SkaterModel';
import { SKINS, SkinLoader } from '@/player/skins';
import { renderPortraits } from '@/player/skinPortraits';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const daySky = (): CloudDome => { const c = new CloudDome(renderer); c.set(SUN_OFFSET, 0.5); return c; };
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
  new SkyLight(renderer, scene, createSky(scene, daySky())).refresh();
  createLights(scene);
  const zm = new ZoneManager(scene, new CANNON.World());
  for (const z of [new SkatePark(), new StreetSpot(), new OldAmman(), new TheWadi(), new Citadel()]) zm.register(z);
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

// The whole open world from the connector layout's overview cameras
async function worldShot(camIndex: number): Promise<void> {
  const W = 1600, H = 900;
  renderer.setSize(W, H);
  const scene = new THREE.Scene();
  const sky = createSky(scene, daySky());
  new SkyLight(renderer, scene, sky).refresh();
  sky.scale.setScalar(2);
  const sun = createLights(scene);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -260;
  sun.shadow.camera.right = sun.shadow.camera.top = 260;
  sun.shadow.camera.far = 800;
  sun.position.set(120, 260, 60);
  sun.shadow.camera.updateProjectionMatrix();
  const ow = buildOpenWorld(scene, new CANNON.World());
  await ow.load();
  let people = 0;
  for (const r of ow.regions) {
    if (r.zone.people) people += new Pedestrians().spawn(r.root, r.zone.people);
    if (r.zone.pickups) new Collectibles(library, new Set()).spawn(r.root, r.zone.pickups);
  }
  const shot = CONNECTORS_LAYOUT.cameras[camIndex % 4];
  const cam = new THREE.PerspectiveCamera(55, W / H, 1, 3000);
  cam.position.fromArray(shot.pos);
  cam.lookAt(new THREE.Vector3().fromArray(shot.target));
  await wait(2000);
  renderer.render(scene, cam);
  const { calls, triangles } = renderer.info.render;
  for (let i = 0; i < 3; i++) renderer.render(scene, cam);
  done({ zone: 'world', drawCalls: calls, triangles, people, regions: ow.regions.length });
}

// Sweeps the routes between areas with rays at knee and chest height and lists anything solid in the way
async function routeCheck(): Promise<void> {
  const world = new CANNON.World();
  const ow = buildOpenWorld(new THREE.Scene(), world);
  await ow.load();
  const routes: Array<[string, THREE.Vector3Tuple[]]> = [
    ['downtown south road east to the Skate Park', [[-60, 0, 28], [188, 0, 28]]],
    // Stops short of the ledge at z 10.5, which is there to be ground
    ['into the Skate Park gate', [[150, 0, 30], [150, 0, 12]]],
    ['downtown north road west into Old Amman', [[60, 0, -28], [-136, 0, -28]]],
    ['across downtown between the roads', [[-30, 0, -26], [-30, 0, 26]]],
    ['from the south road down to the Wadi', [[122, 0, 28], [122, 0, 70]]],
    // Stops at the foot of the stairs
    ['through the gate of the Wadi', [[121, 0, 70], [121, 0, 126]]],
  ];
  const blocked: string[] = [];
  const result = new CANNON.RaycastResult();
  for (const [name, pts] of routes) {
    const a = new THREE.Vector3(...pts[0]), b = new THREE.Vector3(...pts[1]);
    const dir = b.clone().sub(a).normalize();
    const len = a.distanceTo(b);
    let lastHit = -10;
    for (let t = 0; t < len; t += 0.5) {
      const p = a.clone().addScaledVector(dir, t);
      for (const h of [0.5, 1.2]) {
        result.reset();
        world.raycastClosest(new CANNON.Vec3(p.x, h, p.z), new CANNON.Vec3(p.x + dir.x * 0.6, h, p.z + dir.z * 0.6), { skipBackfaces: true }, result);
        if (result.hasHit && t - lastHit > 3) {
          lastHit = t;
          const bp = result.body!.position;
          blocked.push(`${name}: blocked at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) h${h} by body at (${bp.x.toFixed(1)}, ${bp.y.toFixed(1)}, ${bp.z.toFixed(1)})`);
        }
      }
    }
  }
  done({ zone: 'route', blocked });
}

const kit = q.get('kit');
if (kit) await sheet(kit, Number(q.get('page') ?? 0));
else if (q.get('zone') === 'skins') await skinsSheet(q.get('pose') ?? 'cruise');
else if (q.get('zone') === 'route') await routeCheck();
else if (q.get('zone') === 'world') await worldShot(Number(q.get('cam') ?? 0));
else await zoneShot(q.get('zone') ?? 'skate_park', Number(q.get('cam') ?? 0));

/** Every rider skin on the board in one pose, or their menu portraits */
async function skinsSheet(pose: string): Promise<void> {
  const RIDE: SkaterAnimState = {
    mode: 'riding', feet: new THREE.Vector3(), yaw: 0, speed: 5, maxSpeed: 15, isGrounded: true, shock: 0,
    trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0.6 },
    turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
    bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
    board: { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
  };
  const POSE_STATES: Record<string, Partial<SkaterAnimState>> = {
    cruise: {},
    push: { speed: 2, pushState: { phase: 'contact', phaseT: 0.5, contactTravel: 0.25, stride: 0.6 } },
    kickflip: { isGrounded: false, trick: 'kickflip', trickProgress: 0.45, crouch: 0.2 },
    walk: { mode: 'walking', walkSpeed: 1.4, stridePhase: 1 },
  };
  const cols = 7, cell = 250;
  const loader = new SkinLoader(library, loadOriginalSkater);
  const W = cols * cell, H = Math.ceil(SKINS.length / cols) * cell;
  const grid = document.getElementById('grid')!;
  grid.style.gridTemplateColumns = `repeat(${cols}, ${cell}px)`;
  grid.style.gridAutoRows = `${cell}px`;
  const label = (text: string) => {
    const div = document.createElement('div');
    div.className = 'cell';
    const lbl = document.createElement('div');
    lbl.className = 'lbl';
    lbl.textContent = text;
    div.appendChild(lbl);
    grid.appendChild(div);
    return div;
  };
  if (pose === 'portraits') {
    renderer.setSize(W, H);
    const items = await Promise.all(SKINS.map(async (s) => ({ id: s.id, root: await loader.fresh(s) })));
    const urls = renderPortraits(items);
    for (const s of SKINS) {
      const img = document.createElement('img');
      img.src = urls.get(s.id)!;
      img.style.cssText = 'width:128px;height:168px;display:block;margin:30px auto 0;background:#1a1a1a';
      label(s.name).prepend(img);
    }
    await wait(300);
    done({ pose, count: SKINS.length });
    return;
  }
  renderer.setSize(W, H);
  renderer.setScissorTest(true);
  await wait(300);
  for (const [i, s] of SKINS.entries()) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f1ea);
    createLights(scene);
    const model = new SkaterModel(scene);
    const skin = await loader.load(s);
    model.setCharacter(skin.root, skin.tintable);
    const st = { ...RIDE, ...POSE_STATES[pose] };
    for (let f = 0; f < 40; f++) model.update(1 / 60, st);
    const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
    cam.position.set(2.6, 1.5, 2.2);
    cam.lookAt(0, 0.85, 0);
    const x = (i % cols) * cell, y = H - (Math.floor(i / cols) + 1) * cell;
    renderer.setViewport(x, y, cell, cell);
    renderer.setScissor(x, y, cell, cell);
    renderer.render(scene, cam);
    label(`${s.name}  ${s.character ?? 'skater.fbx'}`);
  }
  done({ pose, count: SKINS.length });
}
