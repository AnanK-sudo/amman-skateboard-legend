// Dev-only: how well a player can see the board and both feet right now. Used by tools/shots/tricks.ts
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

interface Part { /** Pixels with nothing in the way */ all: number; /** Pixels really in the picture */ seen: number }
export interface Sight {
  board: Part & { /** Longest side on screen */ long: number };
  left: Part;
  right: Part;
  /** Rider's height on screen, as a share of the picture */
  tall: number;
  /** Seen pixels of board and feet that lie under text or buttons */
  under: number;
  /** Where the landing spot is on screen, -1 to 1 both ways */
  land: [number, number];
  cam: [x: number, y: number, z: number];
}

const TEXT = '.hud-say, .hud-tag, .hud-combo, .hud-balance, .hud-prompt, .hud-pick, .hud-goals, .pad, .stick';
const red = new THREE.MeshBasicMaterial({ color: 0xff0000, toneMapped: false, fog: false, side: THREE.DoubleSide });
const paint = (feetOnly: boolean): THREE.MeshBasicMaterial => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide });
  if (feetOnly) m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if (max(vColor.g, vColor.b) < 0.5) discard;'); };
  m.customProgramCacheKey = () => `sight${feetOnly}`;
  return m;
};
const body = paint(false), feet = paint(true);

/** Left foot green, right foot blue, the rest of the rider black */
function mark(mesh: THREE.SkinnedMesh): void {
  const g = mesh.geometry;
  if (g.userData.sight) return;
  const bones = mesh.skeleton.bones.map((b) => (/Foot|Toe/.test(b.name) ? (/Left/.test(b.name) ? 1 : 2) : 0));
  const { skinIndex: ix, skinWeight: w } = g.attributes, n = ix.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const b = bones[ix.getComponent(i, k)]; if (b) c[i * 3 + b] += w.getComponent(i, k); }
  g.userData.sight = new THREE.BufferAttribute(c, 3);
}

let target: THREE.WebGLRenderTarget | null = null;

/* eslint-disable @typescript-eslint/no-explicit-any */
export function sight(game: any): Sight {
  const renderer: THREE.WebGLRenderer = game.renderer, scene: THREE.Scene = game.scene, camera: THREE.PerspectiveCamera = game.followCam.camera;
  const W = innerWidth, H = innerHeight;
  if (!target || target.width !== W || target.height !== H) target = new THREE.WebGLRenderTarget(W, H);
  const rider: THREE.Object3D = game.skaterModel.group, board: THREE.Object3D = scene.getObjectByName('boardRoot')!;
  const swapped: [THREE.Mesh, THREE.Material | THREE.Material[], THREE.BufferAttribute | undefined][] = [];
  const dress = (root: THREE.Object3D, material: THREE.Material | null) => root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const old = m.geometry.attributes.color as THREE.BufferAttribute | undefined;
    swapped.push([m, m.material, old]);
    if (material) { m.material = material; return; }
    if (m.isSkinnedMesh) { mark(m); m.geometry.setAttribute('color', m.geometry.userData.sight); m.material = body; }
    else m.material = new THREE.MeshBasicMaterial({ color: 0 });
  });
  const auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, was = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const px = new Uint8Array(W * H * 4);
  const read = () => { renderer.readRenderTargetPixels(target!, 0, 0, W, H, px); return px; };
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  try {
    // The world alone, for what it hides
    renderer.clear();
    rider.visible = board.visible = false;
    renderer.render(scene, camera);
    rider.visible = board.visible = true;
    renderer.setClearColor(0, 0);
    renderer.clear(true, false, false);
    dress(board, red);
    dress(rider, null);
    renderer.render(board, camera);
    renderer.render(rider, camera);
    const out: Sight = { board: { all: 0, seen: 0, long: 0 }, left: { all: 0, seen: 0 }, right: { all: 0, seen: 0 }, tall: 0, under: 0, land: [0, 0], cam: camera.position.toArray() as [number, number, number] };
    const boxes = [...document.querySelectorAll<HTMLElement>(TEXT)].filter((e) => e.offsetParent && !e.hidden && getComputedStyle(e).opacity !== '0').map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    const count = (i: number, k: 'all' | 'seen') => {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      const part = r > 128 ? out.board : g > 128 ? out.left : b > 128 ? out.right : null;
      if (part) part[k]++;
      return part;
    };
    read();
    for (let i = 0; i < W * H; i++) {
      if (!count(i, 'seen')) continue;
      const x = i % W, y = H - 1 - Math.floor(i / W);
      if (boxes.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) out.under++;
    }
    renderer.clear();
    renderer.render(board, camera);
    read();
    // Longest side: the spread along the main direction of its pixels
    let n = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < W * H; i++) if (count(i, 'all')) { const x = i % W, y = Math.floor(i / W); n++; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y; }
    if (n) {
      const a = xx / n - (sx / n) ** 2, d = yy / n - (sy / n) ** 2, b = xy / n - (sx * sy) / n / n;
      out.board.long = Math.round(Math.sqrt(12 * ((a + d) / 2 + Math.hypot((a - d) / 2, b))));
    }
    renderer.clear();
    let top = -1, low = H;
    renderer.render(rider, camera);
    read();
    for (let i = 0; i < W * H; i++) if (px[i * 4 + 3]) { const y = Math.floor(i / W); top = Math.max(top, y); low = Math.min(low, y); }
    out.tall = Math.max(0, top - low) / H;
    rider.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.Mesh).material = feet; });
    renderer.clear();
    renderer.render(rider, camera);
    read();
    for (let i = 0; i < W * H; i++) count(i, 'all');
    const s = game.skater, left = s.isAirborne ? s.flightLeft : 0;
    const spot = new THREE.Vector3(s.feet.x + Math.sin(s.yaw) * s.speed * left, s.groundY, s.feet.z + Math.cos(s.yaw) * s.speed * left).project(camera);
    out.land = [spot.x, spot.y];
    return out;
  } finally {
    for (const [m, material, old] of swapped.reverse()) { m.material = material; if (old) m.geometry.setAttribute('color', old); else m.geometry.deleteAttribute('color'); }
    renderer.setRenderTarget(was);
    renderer.autoClear = auto;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.setClearColor(colour, alpha);
    rider.visible = board.visible = true;
  }
}

/** A plain wall to ride, from corner to corner, standing on the ground. Gone with the page */
export function wall(game: any, [x0, z0, x1, z1]: [number, number, number, number], height = 4): void {
  const size = new THREE.Vector3(x1 - x0, height, z1 - z0), at = new THREE.Vector3((x0 + x1) / 2, height / 2, (z0 + z1) / 2);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshStandardMaterial({ color: 0xb9ab97, roughness: 1 }));
  mesh.position.copy(at);
  game.scene.add(mesh);
  const body = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2)) });
  body.position.set(at.x, at.y, at.z);
  game.physics.world.addBody(body);
  game.physics.refresh();
}

/** Something solid between the rider's chest and the camera, or the camera inside it: how far off the camera it is, metres. 0 is a free view */
export function blocked(game: any): number {
  const eye = game.followCam.camera.position, s = game.skater.position, hit = new CANNON.RaycastResult();
  const ray = (a: any, b: any) => game.physics.world.raycastClosest(new CANNON.Vec3(a.x, a.y, a.z), new CANNON.Vec3(b.x, b.y, b.z), { collisionFilterMask: 1, skipBackfaces: true }, hit);
  return ray({ x: s.x, y: s.y + 0.3, z: s.z }, eye) ? +hit.hitPointWorld.distanceTo(new CANNON.Vec3(eye.x, eye.y, eye.z)).toFixed(2) || 0.01 : 0;
}
