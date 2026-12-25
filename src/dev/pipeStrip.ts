// Dev-only: the real rider physics on a real quarter pipe, drawn side on, frame by frame.
// /pose-lab.html?s=pipe&do=air (or indy, kickflip, spin, backflip, mctwist, handplant, ride, stall:tail_stall, stall:tail_stall:air, stall:tail_stall:hop) &from=20&zoom=1
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { QuarterPipe } from '@/world/objects/QuarterPipe';
import { GrindDetector } from '@/player/GrindDetector';
import { Skater, type SkaterInput } from '@/player/Skater';
import { STALLS } from '@/player/tricks/stalls';
import type { SkaterModel, SkaterAnimState } from '@/player/SkaterModel';

const HEIGHT = 2.5;
const still: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };

export interface PipeRun { world: CANNON.World; skater: Skater; footZ: number; copingZ: number; pipe: THREE.Group }

export function pipeWorld(runUp: number): PipeRun {
  const world = new CANNON.World();
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);
  // Climbs toward -Z, the way the rider heads
  const pipe = new QuarterPipe({ position: new THREE.Vector3(0, 0, 0), width: 8, height: HEIGHT, rotation: Math.PI / 2 }, world);
  for (const b of world.bodies) b.aabbNeedsUpdate = true;
  world.step(1 / 60);
  const footZ = -pipe.footLocalX, copingZ = -pipe.topLocalX;
  const skater = new Skater(world, { x: 0.03, y: 0.9, z: footZ + runUp });
  const grinds = new GrindDetector();
  grinds.register({ grindPath: pipe.grindPath });
  skater.findCoping = (at, reach) => grinds.nearest(at, reach);
  return { world, skater, footZ, copingZ, pipe: pipe.mesh };
}

/** What the player does each frame, by name */
export function pilot(kind: string, r: PipeRun): (frame: number) => Partial<SkaterInput> {
  const s = r.skater;
  let done = false, held = 0, up = true;
  const lift = () => ({ forward: true, ollieHeld: up && !s.isAirborne && s.feet.y > 0.2 && s.feet.y < 1.9 });
  return () => {
    if (s.isAirborne && s.verticalSpeed < 0 || s.stallTrick) up = false;
    if (kind.startsWith('stall:')) {
      // F on the way up, held for a second, then let go; :air comes at it from above, :hop jumps off it
      const [, id, how] = kind.split(':');
      if (s.stallTrick) held += 1 / 60;
      if (how === 'air' && up) return lift();
      return { forward: up && s.isGrounded, stall: held < 1 ? id : null, ollieHeld: how === 'hop' && held > 0.6 && held < 0.9 };
    }
    const high = s.isAirborne && s.feet.y > 1.5;
    const once = (act: () => void) => { if (high && !done) { done = true; act(); } };
    switch (kind) {
      case 'indy': case 'melon': case 'method': case 'stalefish': case 'nosegrab': case 'tailgrab':
        once(() => s.startGrab(kind));
        if (s.grabHeld && s.verticalSpeed < -5) s.releaseGrab();
        break;
      case 'kickflip': case 'tre_flip': once(() => s.startFlip(kind)); break;
      case 'backflip': once(() => s.pressMove(false, 0)); break;
      case 'mctwist': once(() => s.pressMove(false, 1)); break;
      case 'handplant': if (!done && s.feet.y > 0.8) { done = true; s.pressMove(false, 0); } return { forward: true };
      case 'spin': if (high) return { spinLeft: s.verticalSpeed > -7 }; break;
      case 'ride': return { forward: s.feet.y < 0.05 && !s.fakie && s.speed < 8.5 };
    }
    return s.isAirborne && s.feet.y > 1.2 ? {} : lift();
  };
}

export function riderState(s: Skater, base: SkaterAnimState): SkaterAnimState {
  return {
    ...base, feet: s.drawnFeet, yaw: s.yaw, speed: s.speed, isGrounded: s.isGrounded, shock: s.shock, trick: s.trick, trickProgress: s.trickProgress,
    pushState: s.pushState, turn: s.turnInput, braking: s.braking, crouch: s.crouch, airTuck: s.airTuck, manualBalance: s.manualBalance,
    spinAngle: s.spinAngle, fakie: s.fakie, slopePitch: s.slopePitch, slopeRoll: s.slopeRoll, vertAir: s.vertAir,
    grinding: (s.stallTrick ?? s.grindType) !== null, grindType: s.stallTrick ?? s.grindType, grindBalance: s.grindBalance ?? s.stallBalance,
  };
}

/** Every lip trick half a second in: from the side along the coping, and from the ramp. /pose-lab.html?s=stalls */
export function stallSheet(scene: THREE.Scene, renderer: THREE.WebGLRenderer, model: SkaterModel, base: SkaterAnimState): void {
  const ids = Object.keys(STALLS), w = innerWidth / ids.length, h = innerHeight / 3;
  const label = document.getElementById('label') as HTMLElement;
  label.textContent = '';
  ids.forEach((id, col) => {
    const r = pipeWorld(12), play = pilot(`stall:${id}`, r);
    scene.add(r.pipe);
    let held = 0;
    for (let i = 0; i < 600 && held < 0.7; i++) {
      r.skater.update(1 / 60, { ...still, ...play(i) });
      model.update(1 / 60, riderState(r.skater, base));
      if (r.skater.stallTrick) held += 1 / 60;
    }
    const f = r.skater.feet;
    [[-6, 0.5, 0], [-3.4, 1.4, 4.6], [-0.4, 1.2, 6]].forEach(([x, y, z], row) => {
      const cam = new THREE.PerspectiveCamera(row === 0 ? 17 : 19, w / h, 0.05, 40);
      cam.position.set(f.x + x, f.y + y, f.z + z);
      cam.lookAt(f.x, f.y + 0.6, f.z);
      renderer.setViewport(col * w, (2 - row) * h, w, h);
      renderer.setScissor(col * w, (2 - row) * h, w, h);
      renderer.render(scene, cam);
    });
    const tag = document.createElement('div');
    tag.textContent = `${id} ${held > 0 ? '' : 'NOT CAUGHT'}`;
    tag.style.cssText = `position:absolute;left:${col * w + 4}px;top:0`;
    label.appendChild(tag);
    scene.remove(r.pipe);
  });
}

export function pipeStrip(scene: THREE.Scene, renderer: THREE.WebGLRenderer, model: SkaterModel, base: SkaterAnimState, q: URLSearchParams): void {
  const kind = q.get('do') ?? 'air', r = pipeWorld(Number(q.get('from') ?? 20)), play = pilot(kind, r);
  scene.add(r.pipe);
  const COLS = 7, ROWS = 3, w = innerWidth / COLS, h = innerHeight / ROWS;
  const cam = new THREE.PerspectiveCamera(30 / Number(q.get('zoom') ?? 1), w / h, 0.05, 80);
  const label = document.getElementById('label') as HTMLElement;
  label.textContent = '';
  // First pass: when does it start and end
  const dry = pipeWorld(Number(q.get('from') ?? 20)), dryPlay = pilot(kind, dry);
  let start = -1, end = -1;
  for (let i = 0; i < 1500 && end < 0; i++) {
    dry.skater.update(1 / 60, { ...still, ...dryPlay(i) });
    const l = dry.skater.consumeLanding();
    if (l) dry.skater.landClean(l.halfTurns + l.moveTurns);
    if (start < 0 && dry.skater.feet.y > 0.1) start = i - 6;
    if (start > 0 && i > start + 30 && dry.skater.isGrounded && !dry.skater.stallTrick && dry.skater.feet.y < 0.02) end = i + 8;
  }
  const pick = new Set(Array.from({ length: COLS * ROWS }, (_, i) => Math.round(start + (i / (COLS * ROWS - 1)) * (end - start))));
  let n = 0;
  for (let i = 0; i <= end; i++) {
    r.skater.update(1 / 60, { ...still, ...play(i) });
    const l = r.skater.consumeLanding();
    if (l) r.skater.landClean(l.halfTurns + l.moveTurns);
    model.update(1 / 60, riderState(r.skater, base));
    if (!pick.has(i)) continue;
    const col = n % COLS, row = Math.floor(n / COLS), f = r.skater.feet, side = q.get('side') === '-1' ? -1 : 1;
    const y = Math.max(1.3, f.y + 0.3);
    if (q.get('view') === 'front') cam.position.set(1.5, y + 0.6, f.z + 7.5);
    else cam.position.set(side * 8, y + 0.4, f.z + 1.6);
    cam.lookAt(0, y, f.z);
    renderer.setViewport(col * w, (ROWS - 1 - row) * h, w, h);
    renderer.setScissor(col * w, (ROWS - 1 - row) * h, w, h);
    renderer.render(scene, cam);
    const tag = document.createElement('div');
    tag.textContent = `${((i - start) / 60).toFixed(2)} s ${s2(r.skater)}`;
    tag.style.cssText = `position:absolute;white-space:nowrap;left:${col * w + 4}px;top:${row * h}px`;
    label.appendChild(tag);
    n++;
  }
}

const s2 = (s: Skater): string => `${s.speed.toFixed(1)} m/s${s.isAirborne ? ' air' : ''}${s.fakie ? ' fakie' : ''} ${s.stallTrick ?? (s.trick !== 'none' ? s.trick : '')}`;
