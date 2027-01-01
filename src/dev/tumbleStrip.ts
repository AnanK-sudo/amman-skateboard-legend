// The same fall as authored (left) and meeting what is there (right): on stairs, over a bench, into a wall, on the flat.
// /pose-lab.html?s=tumble&on=stairs, or &still=1 and call window.tumbleAt(seconds) going forward to film it
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { SkaterModel, SkaterAnimState } from '@/player/SkaterModel';
import { BailBody, type BailStart } from '@/player/bail/BailBody';

type Block = { at: [number, number, number]; size: [number, number, number] };
/** Travel is +Z, and the rider goes down at the origin */
export const PLACES: Record<string, { blocks: Block[]; bail: Partial<BailStart> }> = {
  flat: { blocks: [], bail: { reason: 'crooked', speed: 6 } },
  stairs: {
    // Level at 0 up to the top step, then eight steps down
    blocks: [{ at: [0, -0.5, -4.4], size: [4, 1, 10] }, ...Array.from({ length: 8 }, (_, i): Block => ({ at: [0, -0.68 - i * 0.18, 0.8 + i * 0.4], size: [4, 1, 0.4] })), { at: [0, -2.12, 9], size: [4, 1, 10] }],
    bail: { reason: 'unfinished', speed: 7 },
  },
  bench: { blocks: [{ at: [0, -0.5, 0], size: [4, 1, 20] }, { at: [0, 0.14, 1.9], size: [1.8, 0.28, 0.5] }], bail: { reason: 'crooked', speed: 7 } },
  wall: { blocks: [{ at: [0, -0.5, 0], size: [4, 1, 20] }, { at: [0, 1, 0.85], size: [4, 2, 0.5] }], bail: { reason: 'wall', speed: 9 } },
};

export function build(blocks: Block[]): CANNON.World {
  const world = new CANNON.World();
  for (const { at, size } of blocks) {
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(size[0] / 2, size[1] / 2, size[2] / 2)), position: new CANNON.Vec3(...at) });
    world.addBody(b);
    b.updateAABB();
  }
  return world;
}

export function tumbleStrip(renderer: THREE.WebGLRenderer, riders: { scene: THREE.Scene; model: SkaterModel }[], base: SkaterAnimState, on: string, still: boolean): void {
  const { blocks, bail } = PLACES[on];
  const world = build(blocks), speed = bail.speed!;
  for (const { scene } of riders) {
    scene.children.filter((o) => o instanceof THREE.GridHelper).forEach((g) => (g.visible = blocks.length === 0));
    for (const { at, size } of blocks) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color: 0x8a8378 }));
      m.position.set(...at);
      scene.add(m);
    }
  }
  riders[1].model.solid = world;
  const body = new BailBody();
  const RUN_UP = 30;
  const ride = (i: number): SkaterAnimState => ({ ...base, speed, feet: new THREE.Vector3(0, 0, ((i - RUN_UP) / 60) * speed) });
  const cam = new THREE.PerspectiveCamera(34, innerWidth / 2 / innerHeight, 0.05, 60);
  let frame = 0;
  const reset = (): void => {
    frame = 0;
    for (let i = -60; i <= 0; i++) riders.forEach(({ model }) => model.update(1 / 60, ride(0)));
  };
  const next = (): void => {
    frame++;
    let st = ride(frame);
    if (frame === RUN_UP + 1) body.start({ feet: { x: 0, y: 0, z: 0 }, yaw: 0, speed, reason: 'crooked', side: 1, pitch: 0, roll: 0, ...bail });
    if (frame > RUN_UP) {
      if (!body.done) body.update(1 / 60, world);
      st = { ...base, feet: body.position.clone(), yaw: body.yaw, board: { ...base.board, position: new THREE.Vector3(0, 0, -40) },
        ...(body.done ? { mode: 'walking' as const } : { mode: 'bailing' as const, bail: body.view }) };
    }
    riders.forEach(({ model }) => model.update(1 / 60, st));
    cam.position.set(4.4, st.feet.y + 1.7, st.feet.z + (on === 'wall' ? -2.4 : 2.2));
    cam.lookAt(0, st.feet.y + 0.6, st.feet.z + 0.1);
  };
  const show = (seconds: number): void => {
    while (frame < Math.round(seconds * 60)) next();
    riders.forEach(({ scene }, i) => {
      renderer.setViewport((i * innerWidth) / 2, 0, innerWidth / 2, innerHeight);
      renderer.setScissor((i * innerWidth) / 2, 0, innerWidth / 2, innerHeight);
      renderer.render(scene, cam);
    });
  };
  reset();
  (window as unknown as { tumbleAt: (s: number) => void }).tumbleAt = show;
  show(1 / 60);
  if (still) return;
  const start = performance.now();
  const play = (): void => {
    const t = ((performance.now() - start) / 1000) % 3.5;
    if (t * 60 < frame - 2) reset();
    show(t);
    requestAnimationFrame(play);
  };
  play();
}
