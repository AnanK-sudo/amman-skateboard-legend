import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Zone, ZoneConfig } from '../ZoneBase';
import { Rail } from '../objects/Rail';
import { Bowl } from '@/world/objects/Bowl';
import { LaunchRamp } from '../objects/LaunchRamp';
import { Ledge } from '../objects/Ledge';
import { Platform } from '../objects/Platform';
import { createConcreteMaterial, createTextured } from '@/shaders/GraffitiMaterial';
import { lightAtNight } from '@/shaders/night';
import { boxWithWorldUVs, planeWithWorldUVs } from '@/world/geometry/worldUV';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { mergeStatic } from '@/world/geometry/mergeStatic';
import { placeAll, kitsFor } from '@/world/assets/place';
import { OLD_AMMAN_PEOPLE } from './layouts/oldAmman.people';
import { OLD_AMMAN_PICKUPS } from './layouts/oldAmman.pickups';
import { roofGear } from '../objects/RoofGear';
import { signSheet } from '../objects/PaintedSign';
import { stoneHouse } from '../objects/StoneHouse';
import { OLD_AMMAN_LAYOUT, OLD_AMMAN_BUILDINGS, OLD_AMMAN_MINARETS, OLD_AMMAN_ROOFS, shopFronts, shopKind, type BuildingSpec, type MinaretSpec } from './layouts/oldAmman';

// 7 Hills Skate Park, Amman, Jordan — daytime, limestone architecture
/** Plain grey for everything that is skated, so it stands out from the warm stone around it */
const RIDDEN = 0xbcb9b2;

/** Height of the wall in front of the shops */
const WALL = 0.75;

const SHOP_BOARD = { width: 3.4, height: 0.62 };
/** Its shutter comes with a tyre shop's sign, which a balcony may half hide */
const TYRE_SHOP = 'facades/wall_shutter2';
const SHOP_BOARDS = [
  { text: 'إطارات وزيوت', back: '#1f2c6a', ink: '#ffffff' },
  { text: 'قهوة الدرج', back: '#5a2f1c', ink: '#f3dfb4' }, { text: 'عطارة البلد', back: '#24503a', ink: '#f2d680' },
  { text: 'فلافل وحمص', back: '#b8281f', ink: '#fff4dc' }, { text: 'خياط رجالي', back: '#efe7d3', ink: '#22314f' },
  { text: 'خضار وفواكه', back: '#2f7a3a', ink: '#ffffff' }, { text: 'تصليح ساعات', back: '#1f2c4a', ink: '#e9d9b0' },
  { text: 'حلويات شرقية', back: '#7d1230', ink: '#f3dc7a' }, { text: 'نحاسيات وتحف', back: '#2b2a27', ink: '#e0a95a' },
];

export class OldAmman implements Zone {
  readonly kits = kitsFor(OLD_AMMAN_LAYOUT.placements);
  readonly layout = OLD_AMMAN_LAYOUT;
  readonly people = OLD_AMMAN_PEOPLE;
  readonly pickups = OLD_AMMAN_PICKUPS;
  readonly config: ZoneConfig = {
    id: 'old_amman',
    name: 'Old Amman',
    spawnPoint: new THREE.Vector3(0, 1, 5),
  };

  readonly lamps = [-20, -10, 5.4, 12, 20].map((x) => new THREE.Vector3(x, 4.26, -22.7));

  private objects: THREE.Object3D[] = [];
  private bodies: CANNON.Body[] = [];
  private ctx: ZoneContext | null = null;
  private board: ((n: number) => THREE.Mesh) | null = null;
  private shops = 0;

  private addMesh(scene: THREE.Scene, mesh: THREE.Object3D): void {
    scene.add(mesh);
    this.objects.push(mesh);
  }

  private addBody(world: CANNON.World, body: CANNON.Body): void {
    world.addBody(body);
    this.bodies.push(body);
  }

  // Static box with physics
  private addBox(
    scene: THREE.Scene, world: CANNON.World,
    x: number, y: number, z: number,
    w: number, h: number, d: number,
    mat: THREE.Material, rotY = 0
  ): void {
    const mesh = new THREE.Mesh(boxWithWorldUVs(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.addMesh(scene, mesh);

    const body = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      position: new CANNON.Vec3(x, y + h / 2, z),
    });
    if (rotY !== 0) body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotY);
    this.addBody(world, body);
  }

  private addBuilding(scene: THREE.Scene, world: CANNON.World, spec: BuildingSpec): void {
    const shops = shopFronts(spec), group = stoneHouse(spec, shops);
    const house = OLD_AMMAN_BUILDINGS.indexOf(spec);
    shops.forEach((x, k) => {
      // Leaning out under the first floor, over the awning
      const board = this.board!(shopKind(house, k) === TYRE_SHOP ? 0 : 1 + (this.shops++ % (SHOP_BOARDS.length - 1)));
      board.position.set(x, Math.min(spec.h, 3) - 0.38, spec.d / 2 + 0.82);
      board.rotation.x = 0.12;
      group.add(board);
    });
    group.position.set(spec.x, spec.y0, spec.z);
    group.rotation.y = spec.rotY;
    this.addMesh(scene, group);

    const phys = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Box(new CANNON.Vec3(spec.w / 2, spec.h / 2, spec.d / 2)),
      position: new CANNON.Vec3(spec.x, spec.y0 + spec.h / 2, spec.z),
    });
    if (spec.rotY !== 0) phys.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), spec.rotY);
    this.addBody(world, phys);
  }

  // Minaret — tall slender tower with Islamic tiers, typical of Amman mosques
  private addMinaret(scene: THREE.Scene, world: CANNON.World, spec: MinaretSpec): void {
    const { x, z, h, y0 } = spec;
    const stoneMat  = createTextured('stonewall', 2.5, 0xd8c8a0);
    const accentMat = createTextured('stonewall', 2.5, 0xe8d8b0);
    const start = this.objects.length;
    const r = 0.7;

    // Shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 12), stoneMat);
    shaft.position.set(x, h / 2, z);
    shaft.castShadow = true;
    this.addMesh(scene, shaft);

    // Balcony tier at 2/3 height
    const tierY = h * 0.65;
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.5, r + 0.2, 0.4, 12), accentMat);
    tier.position.set(x, tierY, z);
    tier.castShadow = true;
    this.addMesh(scene, tier);

    // Tapering upper section above balcony
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r, h * 0.3, 12), stoneMat);
    upper.position.set(x, tierY + h * 0.15, z);
    upper.castShadow = true;
    this.addMesh(scene, upper);

    // Onion dome at top
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.75, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), accentMat);
    dome.position.set(x, h + 0.1, z);
    dome.castShadow = true;
    this.addMesh(scene, dome);

    // Pointed tip (cone)
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.0, 8), accentMat);
    tip.position.set(x, h + 0.9, z);
    this.addMesh(scene, tip);

    // Physics — simple cylinder
    const body = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Cylinder(r, r * 1.1, h, 8),
      position: new CANNON.Vec3(x, y0 + h / 2, z),
    });
    this.addBody(world, body);
    for (const o of this.objects.slice(start)) o.position.y += y0;
  }

  private addBank(
    scene: THREE.Scene, world: CANNON.World,
    x: number, z: number,
    width: number, height: number, depth: number,
    rotY = 0, color = RIDDEN,
  ): void {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(depth, 0);
    shape.lineTo(0, height);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.translate(-depth / 2, 0, -width / 2);
    // Drawn climbing along x; a bank at rotation 0 comes down toward +z
    geo.rotateY(-Math.PI / 2);

    const mesh = new THREE.Mesh(geo, createConcreteMaterial(color));
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.addMesh(scene, mesh);

    const posAttr = geo.attributes['position'] as THREE.BufferAttribute;
    const indexAttr = geo.index;
    const vertices: number[] = [];
    for (let i = 0; i < posAttr.count; i++) {
      vertices.push(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
    }
    const indices: number[] = [];
    if (indexAttr) {
      for (let i = 0; i < indexAttr.count; i++) indices.push(indexAttr.getX(i));
    } else {
      for (let i = 0; i < posAttr.count; i++) indices.push(i);
    }
    const trimesh = new CANNON.Trimesh(vertices, indices);
    const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    body.addShape(trimesh);
    body.position.set(x, 0, z);
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotY);
    this.addBody(world, body);
  }

  load(scene: THREE.Scene, world: CANNON.World): void {

    // =========================================================
    // GROUND — grass + concrete park surface
    // =========================================================
    const grassMat = createTextured('concrete_bare', 6, 0xcdbb94);
    const grass = new THREE.Mesh(planeWithWorldUVs(140, 140), grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    this.addMesh(scene, grass);

    const groundBody = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    this.addBody(world, groundBody);

    // Concrete park surface — real PBR texture from Poly Haven
    const concreteMat = createTextured('stonewall', 4, 0xe0cfa8);
    const concrete = new THREE.Mesh(planeWithWorldUVs(48, 36), concreteMat);
    concrete.rotation.x = -Math.PI / 2;
    concrete.position.set(0, 0.01, 2);
    concrete.receiveShadow = true;
    this.addMesh(scene, concrete);

    // =========================================================
    // THE THEATRE: a bowl open toward the square, after the Roman one across the valley
    // =========================================================
    const theatre = new Bowl({ position: new THREE.Vector3(-13, 0, 0), floorRadius: 6.6, height: 2.5, deck: 1.2, opening: 2.2 }, world);
    this.addMesh(scene, theatre.mesh);
    this.bodies.push(theatre.body);

    // =========================================================
    // BANKS
    // =========================================================
    this.addBank(scene, world, 2, -6, 6, 1.0, 3.0, 0);
    this.addBank(scene, world, 2, 8, 6, 1.0, 3.0, Math.PI);
    this.addBank(scene, world, -5, -6, 4, 0.8, 2.5, 0);
    this.addBank(scene, world, -5, 8, 4, 0.8, 2.5, Math.PI);

    // =========================================================
    // HUBBA / PLATFORM
    // =========================================================
    const platMat = createConcreteMaterial(RIDDEN);
    const hubba = new Platform({ position: new THREE.Vector3(12, 0, -8), width: 12, height: 0.6, depth: 6 }, world);
    hubba.mesh.material = platMat;
    this.addMesh(scene, hubba.mesh);
    this.bodies.push(hubba.body);

    this.addBank(scene, world, 12, -4.5, 10, 0.6, 1.5, 0);

    for (const [lx, lz, lr] of [[7, -8, 0], [17, -8, 0]] as [number, number, number][]) {
      const l = new Ledge({ position: new THREE.Vector3(lx, 0.6, lz), length: 6, height: 0.35, width: 0.5, rotation: lr }, world);
      this.addMesh(scene, l.mesh);
      this.bodies.push(l.body);
    }

    // On the flat beside the platform, 0.5 above its deck
    const hubbaRail = new Rail({ position: new THREE.Vector3(12, 0, -4.5), length: 5, height: 1.1, rotation: 0 }, world);
    this.addMesh(scene, hubbaRail.mesh);
    this.bodies.push(hubbaRail.body);

    // =========================================================
    // MANUAL PAD
    // =========================================================
    const manPad = new Platform({ position: new THREE.Vector3(14, 0, 8), width: 8, height: 0.3, depth: 4 }, world);
    manPad.mesh.material = createConcreteMaterial(RIDDEN);
    this.addMesh(scene, manPad.mesh);
    this.bodies.push(manPad.body);

    const padLedge = new Ledge({ position: new THREE.Vector3(14, 0.3, 6.2), length: 8, height: 0.3, width: 0.6, rotation: 0 }, world);
    this.addMesh(scene, padLedge.mesh);
    this.bodies.push(padLedge.body);

    // =========================================================
    // RAILS & LEDGES
    // =========================================================
    for (const [rx, ry, rz, rl, rh, rrot] of [
      [8, 0, 2, 7, 0.55, 0],
      [18, 0, 4, 6, 0.5, Math.PI / 8],
      [5, 0, 12, 5, 0.45, 0],
    ] as [number, number, number, number, number, number][]) {
      const r = new Rail({ position: new THREE.Vector3(rx, ry, rz), length: rl, height: rh, rotation: rrot }, world);
      this.addMesh(scene, r.mesh);
      this.bodies.push(r.body);
    }

    for (const [lx, ly, lz, ll, lh, lw, lrot] of [
      [10, 0, -2, 7, 0.45, 0.7, 0],
      [20, 0, -2, 6, 0.4, 0.6, Math.PI / 12],
      [6, 0, 15, 5, 0.5, 0.8, 0],
    ] as [number, number, number, number, number, number, number][]) {
      const l = new Ledge({ position: new THREE.Vector3(lx, ly, lz), length: ll, height: lh, width: lw, rotation: lrot }, world);
      this.addMesh(scene, l.mesh);
      this.bodies.push(l.body);
    }

    // Launch ramp
    const launch = new LaunchRamp({ position: new THREE.Vector3(20, 0, 12), width: 4, height: 1.2, rotation: Math.PI }, world);
    launch.mesh.traverse(c => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = createConcreteMaterial(RIDDEN); });
    this.addMesh(scene, launch.mesh);
    this.bodies.push(launch.body);

    // =========================================================
    // HILLSIDE TERRAIN — Amman valley walls
    // =========================================================
    // Hillside terrain — real PBR limestone/rock texture
    const hillMat = createTextured('stonewall', 5, 0xece0c4);
    const hillMatLight = createTextured('stonewall', 6, 0xf2e8d0);
    const hillMatAlt = createTextured('stonewall', 4, 0xe6d8b8);

    this.addBox(scene, world, 0, 0, -40, 90, 12, 18, hillMat);
    this.addBox(scene, world, 0, 0, -52, 100, 20, 12, hillMatLight);
    this.addBox(scene, world, 0, 0, 40, 90, 10, 16, hillMat);
    this.addBox(scene, world, 0, 0, 52, 100, 18, 12, hillMatLight);
    this.addBox(scene, world, -42, 0, 0, 16, 14, 70, hillMatAlt);
    this.addBox(scene, world, -54, 0, 0, 12, 20, 80, hillMatLight);
    // Split for the boulevard from downtown (local z -10 to 6)
    // Houses either side of it, with their fronts to whoever comes from there
    for (const [z, w, h, color] of [[-16.25, 12.5, 6.2, 0xe6d6b2], [-28.75, 12.5, 8.8, 0xdcc9a0], [12.75, 13.5, 8.8, 0xe2d0a8], [27.25, 15.5, 6.2, 0xead9b8]]) {
      const house = stoneHouse({ w, h, d: 14, color });
      house.position.set(42, 0, z);
      house.rotation.y = Math.PI / 2;
      this.addMesh(scene, house);
      this.addBody(world, new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(7, h / 2, w / 2)), position: new CANNON.Vec3(42, h / 2, z) }));
    }

    // =========================================================
    // LIMESTONE BUILDINGS — proper 3D architecture
    // =========================================================
    this.board = signSheet(SHOP_BOARDS, SHOP_BOARD.width, SHOP_BOARD.height);
    this.shops = 0;
    for (const spec of OLD_AMMAN_BUILDINGS) this.addBuilding(scene, world, spec);

    // =========================================================
    // RETAINING WALL + STREET LAMPS
    // =========================================================
    const wallMat = createTextured('stonewall', 3, 0xece0c4);
    // Low, and open in the middle, so the shops behind it are seen and can be walked to
    for (const [x0, x1] of [[-25, -2.4], [4.4, 25]]) this.addBox(scene, world, (x0 + x1) / 2, 0, -24, x1 - x0, WALL, 0.6, wallMat);
    this.addBox(scene, world, -25, 0, -16, 0.6, WALL, 16, wallMat);
    this.addBox(scene, world, 25, 0, -16, 0.6, WALL, 16, wallMat);

    // =========================================================
    // MINARETS — north and south hillsides
    // =========================================================
    for (const m of OLD_AMMAN_MINARETS) this.addMinaret(scene, world, m);

    // Street lamps along the wall; Lamps lights them after dark
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x888878, roughness: 0.3, metalness: 0.7 });
    const lampHeadMat = lightAtNight(new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.3 }), 'lamp');
    for (const { x: lx } of this.lamps) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.5, 8), lampMat);
      pole.position.set(lx, 2.25, -23.5);
      pole.castShadow = true;
      this.addMesh(scene, pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.8), lampMat);
      arm.position.set(lx, 4.5, -23.1);
      this.addMesh(scene, arm);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.3), lampHeadMat);
      head.position.set(lx, 4.42, -22.7);
      this.addMesh(scene, head);
    }

    // About 1200 code-built window, balcony and crenellation meshes collapse into one draw per material
    const merged = mergeStatic(scene, this.objects);
    for (const m of merged) { scene.add(m); this.objects.push(m); }

    this.ctx = new ZoneContext(scene, world);
    placeAll(this.ctx, OLD_AMMAN_LAYOUT.placements);
    OLD_AMMAN_ROOFS.forEach((r, i) => this.ctx!.add(roofGear(r, 300 + i)));
  }

  unload(scene: THREE.Scene, world: CANNON.World): void {
    for (const obj of this.objects) scene.remove(obj);
    for (const body of this.bodies) world.removeBody(body);
    this.ctx?.dispose();
    this.ctx = null;
    this.objects = [];
    this.bodies = [];
  }
}
