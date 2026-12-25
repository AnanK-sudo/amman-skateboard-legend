import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Ghost } from '@/player/ghost/Ghost';
import { ORIGIN, look } from './look';

const bytes = readFileSync('public/models/skater.fbx');
const live = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
live.scale.setScalar(0.01);
const meshes = (root: THREE.Object3D) => { const out: THREE.Mesh[] = []; root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; };

const EYE = new THREE.Vector3(ORIGIN.x, 2, ORIGIN.z + 6);
const line = () => document.querySelector<HTMLElement>('.hud-ghost')!;
let scene: THREE.Scene, ghost: Ghost, on: boolean, fresh: ReturnType<typeof vi.fn<(skin: string) => Promise<THREE.Object3D>>>;
const root = () => scene.getObjectByName('ghost')!;

/** Rides for some seconds along x, `aside` metres off the line, with this many points from half way on */
async function run(length: number, points: number, aside = 0, each?: (t: number) => void): Promise<boolean> {
  ghost.start('street', ORIGIN, 'teta', 'regular', 0);
  for (let i = 1; i <= length * 60; i++) {
    const t = i / 60;
    ghost.update(1 / 60, look({ feet: new THREE.Vector3(ORIGIN.x + t * 5, 0, ORIGIN.z + aside) }), t < length / 2 ? 0 : points, EYE.clone().setX(ORIGIN.x + t * 5));
    if (i < 4) await Promise.resolve();
    each?.(t);
  }
  return ghost.finish(points);
}

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="hud"><div class="hud-top"><div class="hud-clock"></div><p></p></div></div>';
  scene = new THREE.Scene();
  on = true;
  fresh = vi.fn(async () => clone(live));
  ghost = new Ghost(scene, fresh, () => on);
});

describe('Ghost', () => {
  it('is not there on the first run, rides the second, and is gone after it', async () => {
    await run(4, 200, 0, () => expect(root().visible).toBe(false));
    let seen = 0;
    await run(4, 100, 5, () => { if (ghost.player.visible) seen++; });
    expect(seen).toBeGreaterThan(200);
    expect(root().visible).toBe(false);
  });

  it('is where the rider was at that second', async () => {
    await run(4, 200);
    await run(4, 100, 5, (t) => {
      if (t < 0.2 || t > 3.8) return;
      const at = root().children[0].position;
      expect(at.x).toBeCloseTo(ORIGIN.x + t * 5, 1);
      expect(at.z).toBeCloseTo(ORIGIN.z, 1);
    });
  });

  it('gets out of the way of the rider, and of the camera behind them', async () => {
    await run(4, 200);
    await run(4, 100, 1, (t) => { if (t > 0.5) expect(root().visible).toBe(false); });
    // The rider is 8 m further from the camera than the ghost, which is right between the two
    await run(4, 100, -8, (t) => { if (t > 0.5) expect(root().visible).toBe(false); });
  });

  it('stops where the recording ends', async () => {
    await run(2, 200);
    await run(4, 100, 5, (t) => { if (t > 2.05) expect(root().visible).toBe(false); });
  });

  it('is only replaced by a better run', async () => {
    expect(await run(2, 200)).toBe(true);
    expect(await run(2, 150)).toBe(false);
    expect(await run(2, 201)).toBe(true);
  });

  it('casts no shadow and leaves the materials it was given alone', async () => {
    const before = meshes(live).map((m) => m.material);
    await run(2, 200);
    await run(2, 100, 5);
    const parts = meshes(root());
    expect(parts.length).toBeGreaterThan(3);
    for (const m of parts) {
      expect(m.castShadow).toBe(false);
      expect(before.flat()).not.toContain(m.material);
      expect((m.material as THREE.Material).transparent).toBe(true);
    }
    expect(before.flat().every((m) => m.opacity === 1)).toBe(true);
  });

  it('builds the rider once however often the run is started again', async () => {
    await run(2, 200);
    for (let i = 0; i < 5; i++) await run(1, 100, 5);
    expect(fresh).toHaveBeenCalledTimes(1);
    expect(scene.children).toHaveLength(1);
  });

  it('says who leads, right under the clock', async () => {
    await run(4, 2000);
    const said = new Set<string>();
    await run(4, 2320, 5, () => said.add(line().textContent!));
    expect([...said]).toEqual(['Level with your best', '+320 on your best']);
    expect(document.querySelector('.hud-clock')!.nextElementSibling).toBe(line());
    expect(line().hidden).toBe(true);
  });

  it('does not call it your best when an older record beats it', async () => {
    await run(2, 200);
    ghost.start('street', ORIGIN, 'teta', 'regular', 5000);
    ghost.update(1 / 60, look(), 0, EYE);
    expect(line().textContent).toBe('Level with your ghost');
  });

  it('is still written down when it is switched off, but shows nothing', async () => {
    on = false;
    await run(2, 200);
    await run(2, 300, 0, () => { expect(root().visible).toBe(false); expect(line().hidden).toBe(true); });
    expect(fresh).not.toHaveBeenCalled();
    on = true;
    let seen = false;
    await run(2, 100, 5, () => { seen ||= ghost.player.visible; });
    expect(seen).toBe(true);
  });
});
