// Dev-only pose viewer (not in the production build): /pose-lab.html?s=kickflip&t=0.5&stance=goofy&skin=teta
// Fall strips, side view, ten frames a row: /pose-lab.html?s=fall&fall=all (or one fall: &fall=hipSlide&v=10&side=-1&view=front)
// K move strips, as they fly off a pipe: /pose-lab.html?s=moves
// A quarter pipe ridden for real, frame by frame: /pose-lab.html?s=pipe&do=air (see pipeStrip.ts)
// Without and with springs in the body, side by side: /pose-lab.html?s=weight
// Falls as authored and with the real surroundings, side by side: /pose-lab.html?s=tumble&on=stairs (see tumbleStrip.ts)
// Flip strips, side view, one row a flip: /pose-lab.html?s=flips&board=0&tuck=1
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { SkaterModel, loadOriginalSkater, type SkaterAnimState } from '@/player/SkaterModel';
import type { PushPhase } from '@/player/anim/PushCycle';
import type { Stance } from '@/player/anim/mirror';
import type { BailReason } from '@/player/LandingJudge';
import { BailBody } from '@/player/bail/BailBody';
import { FALLS, type FallId } from '@/player/bail/falls';
import { SKINS, SkinLoader, skinById } from '@/player/skins';
import { library } from '@/world/assets/AssetLibrary';
import { TRICKS } from '@/player/tricks/catalog';
import { MOVES, moveTurned } from '@/player/tricks/moves';
import { weightStrip } from './weightStrip';
import { tumbleStrip } from './tumbleStrip';
import { pipeStrip, stallSheet } from './pipeStrip';

const q = new URLSearchParams(location.search);
const s = q.get('s') ?? 'idle';
const t = Number(q.get('t') ?? 0.5);
const stance = (q.get('stance') ?? 'regular') as Stance;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2a2a);
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(3, 6, 4);
scene.add(sun);
scene.add(new THREE.GridHelper(s === 'fall' ? 24 : 6, s === 'fall' ? 48 : 24, 0x666666, 0x3a3a3a));
scene.add(new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.01, 0.6), 0.6, 0x44ff88));

const model = new SkaterModel(scene);
model.setStance(stance);
model.setDeck(q.get('deck') ?? 'default');
const skins = new SkinLoader(library, loadOriginalSkater);
const skin = await skins.load(skinById(q.get('skin') ?? 'teta', SKINS));
// &size=0.8 shows how a pose fits a shorter rider
skin.root.scale.multiplyScalar(Number(q.get('size') ?? 1));
skin.root.updateMatrixWorld(true);
model.setCharacter(skin.root, skin.tintable);

const pushPhases: Record<string, PushPhase> = { reach: 'reach', push: 'contact', return: 'return' };

function stateFor(): SkaterAnimState {
  const st: SkaterAnimState = {
    mode: 'riding', feet: new THREE.Vector3(0, 0, 0), yaw: 0, speed: 0, maxSpeed: 15, isGrounded: true, shock: 0,
    trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0.7 },
    turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
    bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
    board: { position: new THREE.Vector3(0.6, 0, 0.4), yaw: 0.5, pitch: 0, roll: 0, wheelsUp: q.get('up') === '1', speed: 0 },
  };
  if (s in pushPhases) Object.assign(st, { speed: 4, pushState: { phase: pushPhases[s], phaseT: t, contactTravel: t * 0.7, stride: 0.7 } });
  if (s === 'ride') st.speed = 10;
  if (s === 'fast') st.speed = 22;
  if (s === 'charge') Object.assign(st, { crouch: 1 });
  if (s === 'carve') Object.assign(st, { speed: 10, turn: Number(q.get('turn') ?? 1) });
  if (s === 'brake') Object.assign(st, { speed: 10, braking: true });
  if (s === 'air') Object.assign(st, { speed: 8, isGrounded: false });
  if (s === 'spin') Object.assign(st, { speed: 8, isGrounded: false, spinAngle: t * Math.PI * 2 });
  if (s === 'walk') Object.assign(st, { mode: 'walking', walkSpeed: 1.6, stridePhase: t * Math.PI * 2 });
  if (s === 'mount') Object.assign(st, { mode: 'mounting', mountProgress: t, board: { ...st.board, position: new THREE.Vector3(0, 0, 0), yaw: 0 } });
  const def = TRICKS[s];
  if (def?.family === 'grind') Object.assign(st, { speed: 8, grinding: true, grindType: s });
  else if (s === 'powerslide') Object.assign(st, { speed: 7, powerslide: q.get('back') ? -1 : 1, spinAngle: q.get('back') ? -1.4 : 1.4, braking: true });
  else if (def?.family === 'manual') Object.assign(st, { speed: 8, trick: s, trickProgress: 0.5, manualBalance: Number(q.get('bal') ?? 0) });
  else if (def) Object.assign(st, { speed: 8, isGrounded: false, trick: s, trickProgress: t });
  return st;
}

/** How each fall happens in the game */
const CAUSES: Record<FallId, [BailReason, number]> = {
  stumble: ['unfinished', 3], shoulderRoll: ['unfinished', 10], hipDrop: ['crooked', 3], hipSlide: ['crooked', 10],
  sitBack: ['manual', 3], backSlide: ['manual', 10], crumple: ['drop', 3], crumpleRoll: ['drop', 10], wallBounce: ['wall', 11],
};

/** Plays each fall with the real body on flat ground and draws it from the side, one row a fall */
function fallStrips(ids: FallId[]): void {
  const COLS = 10, w = innerWidth / COLS, h = innerHeight / ids.length;
  const label = document.getElementById('label') as HTMLElement;
  label.textContent = '';
  const cam = new THREE.PerspectiveCamera(26, w / h, 0.05, 60);
  const flat = new CANNON.World();
  ids.forEach((id, row) => {
    const [reason, usual] = CAUSES[id];
    const body = new BailBody(), side = q.get('side') === '-1' ? -1 : 1, speed = Number(q.get('v') ?? usual);
    const base = stateFor();
    for (let i = 0; i < 60; i++) model.update(1 / 60, { ...base, speed });
    body.start({ feet: { x: 0, y: 0, z: 0 }, yaw: 0, speed, reason, side, pitch: 0, roll: 0 });
    const frames: [number, SkaterAnimState][] = [[0, { ...base, speed }]];
    for (let at = 1 / 60; !body.done; at += 1 / 60) {
      body.update(1 / 60, flat);
      frames.push([at, { ...base, mode: 'bailing', feet: body.position.clone(), yaw: body.yaw, bail: body.view, board: { ...base.board, position: new THREE.Vector3(0, 0, -40) } }]);
    }
    frames.push([frames.length / 60, { ...frames[frames.length - 1][1], mode: 'walking', bail: null }]);
    const pick = new Set(Array.from({ length: COLS }, (_, i) => Math.round((i / (COLS - 1)) * (frames.length - 1))));
    let col = 0;
    frames.forEach(([at, st], i) => {
      model.update(1 / 60, st);
      if (!pick.has(i)) return;
      const f = st.feet;
      // Travel runs left to right
      if (q.get('view') === 'front') cam.position.set(f.x, 1.1, f.z + 5);
      else cam.position.set(f.x - 5, 1.1, f.z);
      cam.lookAt(f.x, 0.75, f.z);
      renderer.setViewport(col * w, (ids.length - 1 - row) * h, w, h);
      renderer.setScissor(col * w, (ids.length - 1 - row) * h, w, h);
      renderer.render(scene, cam);
      const tag = document.createElement('div');
      tag.textContent = `${col ? '' : `${id} ${speed} m/s `}${at.toFixed(2)} s`;
      tag.style.cssText = `position:absolute;white-space:nowrap;left:${col * w}px;top:${row * h - 2}px`;
      label.appendChild(tag);
      col++;
    });
  });
}

/** Every flip from its chest side, one row each, pop to landing. &board=0 hides the board, &tuck=1 is a big air */
function flipStrips(ids: string[]): void {
  const COLS = 9, w = innerWidth / COLS, h = innerHeight / ids.length;
  const label = document.getElementById('label') as HTMLElement;
  label.textContent = '';
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.05, 60);
  const side = stance === 'goofy' ? 1 : -1;
  cam.position.set(side * 3.4, 1.15, q.get('view') === 'square' ? 0 : 1.4);
  cam.lookAt(0, 0.85, 0);
  if (q.get('board') === '0') scene.getObjectByName('boardRoot')!.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.visible = false; });
  ids.forEach((id, row) => {
    const st = { ...stateFor(), speed: 6, airTuck: Number(q.get('tuck') ?? 0.5) };
    for (let i = 0; i < 60; i++) model.update(1 / 60, st);
    const FRAMES = 40;
    const pick = new Set(Array.from({ length: COLS }, (_, i) => Math.round((i / (COLS - 1)) * FRAMES)));
    let col = 0;
    for (let i = 0; i <= FRAMES; i++) {
      model.update(1 / 60, { ...st, isGrounded: false, trick: id, trickProgress: i / FRAMES });
      if (!pick.has(i)) continue;
      renderer.setViewport(col * w, (ids.length - 1 - row) * h, w, h);
      renderer.setScissor(col * w, (ids.length - 1 - row) * h, w, h);
      renderer.render(scene, cam);
      if (col === 0) {
        const tag = document.createElement('div');
        tag.textContent = id;
        tag.style.cssText = `position:absolute;left:4px;top:${row * h}px`;
        label.appendChild(tag);
      }
      col++;
    }
  });
}

/** The K moves, one row each, start to end. The grid is the height of the lip */
function moveStrips(): void {
  const ids = [...Object.keys(MOVES), 'bluntslide', 'darkslide'];
  const COLS = 10, w = innerWidth / COLS, h = innerHeight / ids.length;
  const label = document.getElementById('label') as HTMLElement;
  label.textContent = '';
  const cam = new THREE.PerspectiveCamera(34, w / h, 0.05, 60);
  ids.forEach((id, row) => {
    const st = stateFor(), m = MOVES[id], grind = !m;
    for (let i = 0; i < 60; i++) model.update(1 / 60, { ...st, speed: 6, isGrounded: grind, grinding: grind, grindType: grind ? 'fifty_fifty' : null });
    const FRAMES = 60;
    const pick = new Set(Array.from({ length: COLS }, (_, i) => Math.round((i / (COLS - 1)) * FRAMES)));
    let col = 0;
    for (let i = 0; i <= FRAMES; i++) {
      const p = i / FRAMES, high = m && !m.plant && !m.bodyTurns ? 1.2 * Math.sin(Math.PI * p) : 0;
      st.feet.set(0, high, 0);
      model.update(1 / 60, grind ? { ...st, speed: 6, grinding: true, grindType: id } : { ...st, isGrounded: false, trick: id, trickProgress: p, airTuck: 1, spinAngle: Math.PI * (m.halfTurns ?? 0) * moveTurned(p) });
      if (!pick.has(i)) continue;
      cam.position.set(-4.6, high + 1.5, 1.6);
      cam.lookAt(0, high + 0.95, 0);
      renderer.setViewport(col * w, (ids.length - 1 - row) * h, w, h);
      renderer.setScissor(col * w, (ids.length - 1 - row) * h, w, h);
      renderer.render(scene, cam);
      if (col === 0) {
        const tag = document.createElement('div');
        tag.textContent = id;
        tag.style.cssText = `position:absolute;left:4px;top:${row * h}px`;
        label.appendChild(tag);
      }
      col++;
    }
  });
}

const views: [string, THREE.Vector3][] = [
  ['behind', new THREE.Vector3(0, 1.3, -3.2)],
  ['chest side (right of travel)', new THREE.Vector3(-3.2, 1.2, 0)],
  ['back side', new THREE.Vector3(3.2, 1.2, 0)],
  ['front', new THREE.Vector3(0, 1.3, 3.2)],
];
const close = q.get('close') === '1';
const cams = views.map(([, p]) => {
  const c = new THREE.PerspectiveCamera(close ? 22 : 40, (innerWidth / 2) / (innerHeight / 2), 0.02, 50);
  c.position.copy(close ? p.clone().multiplyScalar(0.45).setY(0.35) : p);
  c.lookAt(0, close ? 0.08 : 0.8, 0);
  return c;
});
if (!['fall', 'flips', 'steps', 'moves', 'pipe', 'stalls', 'weight', 'tumble'].includes(s)) (document.getElementById('label') as HTMLElement).textContent = `${s} t=${t} ${stance} | ${views.map(v => v[0]).join(' / ')}`;

if (s === 'fall') {
  const id = q.get('fall') ?? 'all';
  fallStrips(id === 'all' ? (Object.keys(FALLS) as FallId[]) : [id as FallId]);
} else if (s === 'stalls') {
  stallSheet(scene, renderer, model, stateFor());
} else if (s === 'weight' || s === 'tumble') {
  const other = new THREE.Scene(), twin = new SkaterModel(other);
  other.background = scene.background;
  for (const o of scene.children) if ((o as THREE.Light).isLight || o instanceof THREE.GridHelper) other.add(o.clone());
  twin.setStance(stance);
  twin.setCharacter(await skins.fresh(skinById(q.get('skin') ?? 'teta', SKINS)), skin.tintable);
  (document.getElementById('label') as HTMLElement).innerHTML = '<span style="font-size:22px">Before</span><span style="position:fixed;left:50%;margin-left:8px;font-size:22px">After</span>';
  const pair = [{ scene, model }, { scene: other, model: twin }], still = q.get('still') === '1';
  if (s === 'tumble') tumbleStrip(renderer, pair, stateFor(), q.get('on') ?? 'stairs', still);
  else weightStrip(renderer, pair, stateFor(), still);
} else if (s === 'pipe') {
  pipeStrip(scene, renderer, model, stateFor(), q);
} else if (s === 'moves') {
  moveStrips();
} else if (s === 'flips' || s === 'steps') {
  flipStrips(Object.values(TRICKS).filter((d) => d.family === (s === 'steps' ? 'step' : 'flip')).map((d) => d.id));
} else {
  for (let i = 0; i < 90; i++) model.update(1 / 60, stateFor());
  frame();
}

function frame() {
  model.update(1 / 60, stateFor());
  const w = innerWidth / 2, h = innerHeight / 2;
  cams.forEach((c, i) => {
    const x = (i % 2) * w, y = (1 - Math.floor(i / 2)) * h;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(scene, c);
  });
  requestAnimationFrame(frame);
}
(window as unknown as { labReady: boolean }).labReady = true;
