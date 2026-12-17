import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Zone, ZoneConfig } from '../ZoneBase';
import { Rail } from '../objects/Rail';
import { QuarterPipe } from '../objects/QuarterPipe';
import { Bank } from '@/world/objects/Bank';
import { Bowl } from '@/world/objects/Bowl';
import { LaunchRamp } from '../objects/LaunchRamp';
import { Ledge } from '../objects/Ledge';
import { Platform } from '../objects/Platform';
import { ART_WALL, ART_WALLS } from '@/world/artWalls';
import { createTexturedToon } from '@/shaders/GraffitiMaterial';
import { boxWithWorldUVs, planeWithWorldUVs } from '@/world/geometry/worldUV';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAll, kitsFor } from '@/world/assets/place';
import { SKATE_PARK_LAYOUT } from './layouts/skatePark';
import { SKATE_PARK_PEOPLE } from './layouts/skatePark.people';
import { SKATE_PARK_PICKUPS } from './layouts/skatePark.pickups';

/** Cool grey for everything that is skated, so it stands out from the paving */
const RIDDEN = 0xdfe8ee;
/** Size of a hill's flat top, next to its foot */
const TOP = 0.4;

export class SkatePark implements Zone {
  readonly kits = kitsFor(SKATE_PARK_LAYOUT.placements);
  readonly layout = SKATE_PARK_LAYOUT;
  readonly people = SKATE_PARK_PEOPLE;
  readonly pickups = SKATE_PARK_PICKUPS;
  private ctx: ZoneContext | null = null;
  readonly config: ZoneConfig = {
    id: 'skate_park',
    name: 'Skate Park',
    spawnPoint: new THREE.Vector3(0, 1, 8),
  };

  private objects: THREE.Object3D[] = [];
  private bodies: CANNON.Body[] = [];

  private addMesh(scene: THREE.Scene, mesh: THREE.Object3D) {
    scene.add(mesh);
    this.objects.push(mesh);
  }

  private addBody(world: CANNON.World, body: CANNON.Body) {
    world.addBody(body);
    this.bodies.push(body);
  }

  private createHill(
    scene: THREE.Scene, world: CANNON.World,
    x: number, z: number,
    width: number, depth: number, height: number,
    color = RIDDEN
  ) {
    // A low pyramid, ridden over from any side. Seen and ridden on the same triangles
    const w = width / 2, d = depth / 2, tw = w * TOP, td = d * TOP;
    const corners = [[-w, 0, -d], [w, 0, -d], [w, 0, d], [-w, 0, d], [-tw, height, -td], [tw, height, -td], [tw, height, td], [-tw, height, td]];
    const faces = [[4, 7, 6, 5], [3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4]];
    const vertices = faces.flatMap(([p, q, r, t]) => [p, q, r, p, r, t]).flatMap((i) => corners[i]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, createTexturedToon('concrete_bare', 4, color));
    mesh.position.set(x, 0, z);
    this.addMesh(scene, mesh);
    this.addBody(world, new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Trimesh(vertices, vertices.slice(0, vertices.length / 3).map((_, i) => i)),
      position: new CANNON.Vec3(x, 0, z),
    }));
  }

  private createBank(
    scene: THREE.Scene, world: CANNON.World,
    x: number, z: number,
    width: number, height: number, depth: number,
    rotation = 0, color = RIDDEN
  ) {
    const bank = new Bank({ position: new THREE.Vector3(x, 0, z), width, height, depth, rotation, color }, world);
    this.addMesh(scene, bank.mesh);
    this.bodies.push(bank.body);
  }

  load(scene: THREE.Scene, world: CANNON.World): void {
    // === GROUND ===
    const ground = new THREE.Mesh(
      planeWithWorldUVs(80, 80),
      createTexturedToon('sidewalk', 3, 0xf2e8d5),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.addMesh(scene, ground);

    // Ground physics (flat infinite plane)
    const groundBody = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Plane(),
    });
    groundBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    this.addBody(world, groundBody);

    // === ELEVATED PLATFORM AREA (north side) ===
    // Raised platform you skate up to via banks
    const platHeight = 1.5;
    const plat = new Platform({
      position: new THREE.Vector3(0, 0, -18),
      width: 20, height: platHeight, depth: 10,
    }, world);
    this.addMesh(scene, plat.mesh);
    this.bodies.push(plat.body);
    const art = new Platform({ position: new THREE.Vector3(ART_WALLS.skate_park.x, 0, ART_WALLS.skate_park.z), ...ART_WALL }, world);
    this.addMesh(scene, art.mesh);
    this.bodies.push(art.body);

    // Bank leading up to the platform (south face)
    this.createBank(scene, world, 0, -12.5, 12, platHeight, 3, 0);

    // Rails on top of the elevated platform
    const topRail = new Rail({
      position: new THREE.Vector3(0, platHeight, -18),
      length: 8, height: 0.5,
    }, world);
    this.addMesh(scene, topRail.mesh);
    this.bodies.push(topRail.body);

    // Ledge on platform edge
    const platLedge = new Ledge({
      position: new THREE.Vector3(-6, platHeight, -14),
      length: 6, height: 0.4, width: 0.5,
    }, world);
    this.addMesh(scene, platLedge.mesh);
    this.bodies.push(platLedge.body);

    // === BOWL (west side) ===
    // Open toward the middle of the park, so the rider rolls straight in
    const bowl = new Bowl({ position: new THREE.Vector3(-18.4, 0, 0), floorRadius: 4.2, height: 2.1, deck: 0.9, opening: 1.95 }, world);
    this.addMesh(scene, bowl.mesh);
    this.bodies.push(bowl.body);

    // === QUARTER PIPES (east side) ===
    // Faces look back into the park (they climb east), decks and solid backs against the east fence
    const qp1 = new QuarterPipe({
      position: new THREE.Vector3(18, 0, -5),
      width: 8, height: 2.5,
    }, world);
    this.addMesh(scene, qp1.mesh);
    this.bodies.push(qp1.body);

    const qp2 = new QuarterPipe({
      position: new THREE.Vector3(18, 0, 5),
      width: 8, height: 2.5,
    }, world);
    this.addMesh(scene, qp2.mesh);
    this.bodies.push(qp2.body);

    // === HILLS (scattered) ===
    this.createHill(scene, world, 10, 10, 4.6, 4.6, 0.95);
    this.createHill(scene, world, -8, 12, 5, 3.4, 0.7);
    this.createHill(scene, world, 12, -8, 3.6, 5, 0.75);

    // === CENTER AREA — flat with features ===
    // Fun box
    const funbox = new Platform({
      position: new THREE.Vector3(0, 0, 0),
      width: 4, height: 0.7, depth: 3,
    }, world);
    this.addMesh(scene, funbox.mesh);
    this.bodies.push(funbox.body);

    // Bank up to fun box
    this.createBank(scene, world, 0, 2, 4, 0.7, 1.5, 0);
    this.createBank(scene, world, 0, -2, 4, 0.7, 1.5, Math.PI);

    // Center rail
    const rail1 = new Rail({
      position: new THREE.Vector3(5, 0, 3),
      length: 7, height: 0.6,
    }, world);
    this.addMesh(scene, rail1.mesh);
    this.bodies.push(rail1.body);

    // Angled rail
    const rail2 = new Rail({
      position: new THREE.Vector3(-5, 0, 5),
      length: 5, height: 0.5,
      rotation: Math.PI / 6,
    }, world);
    this.addMesh(scene, rail2.mesh);
    this.bodies.push(rail2.body);

    // Down rail (from platform area): 0.6 above the bank, one post through it and one on the flat beside it
    const downRail = new Rail({
      position: new THREE.Vector3(6, 0, -12),
      length: 5, height: 1.1,
      rotation: 0,
    }, world);
    this.addMesh(scene, downRail.mesh);
    this.bodies.push(downRail.body);

    // === SOUTH AREA — street-style features ===
    // Ledges in a line
    const ledge1 = new Ledge({
      position: new THREE.Vector3(-8, 0, 15),
      length: 6, height: 0.4, width: 0.6,
    }, world);
    this.addMesh(scene, ledge1.mesh);
    this.bodies.push(ledge1.body);

    const ledge2 = new Ledge({
      position: new THREE.Vector3(0, 0, 18),
      length: 5, height: 0.5, width: 0.5,
    }, world);
    this.addMesh(scene, ledge2.mesh);
    this.bodies.push(ledge2.body);

    // Launch ramp
    const launch = new LaunchRamp({
      position: new THREE.Vector3(8, 0, 15),
      width: 3, height: 1.2,
    }, world);
    this.addMesh(scene, launch.mesh);
    this.bodies.push(launch.body);

    // Small bank for flow
    this.createBank(scene, world, -12, 8, 6, 1.0, 2.5, Math.PI / 2);


    // === PYRAMID ===
    const pyramid = new Platform({
      position: new THREE.Vector3(-10, 0, -8),
      width: 4, height: 1.0, depth: 4,
    }, world);
    this.addMesh(scene, pyramid.mesh);
    this.bodies.push(pyramid.body);
    // Banks on all 4 sides of pyramid
    this.createBank(scene, world, -10, -5.5, 4, 1.0, 2, 0);
    this.createBank(scene, world, -10, -10.5, 4, 1.0, 2, Math.PI);
    this.createBank(scene, world, -7.5, -8, 4, 1.0, 2, Math.PI / 2);
    this.createBank(scene, world, -12.5, -8, 4, 1.0, 2, -Math.PI / 2);

    // === AMBIENT, ground wear and the street outside the gate ===
    const patchColors = [0x9a9080, 0xa8988a, 0x908878, 0x9c9282];
    for (let i = 0; i < 8; i++) {
      const patch = new THREE.Mesh(
        planeWithWorldUVs(3 + ((i * 7) % 4), 3 + ((i * 5) % 4)),
        createTexturedToon('sidewalk', 3, patchColors[i % patchColors.length]),
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(((i * 29) % 50) - 25, 0.01, ((i * 17) % 50) - 25);
      this.addMesh(scene, patch);
    }

    const outskirts = new THREE.Mesh(planeWithWorldUVs(150, 150), createTexturedToon('asphalt', 6));
    outskirts.rotation.x = -Math.PI / 2;
    outskirts.position.y = -0.03;
    outskirts.receiveShadow = true;
    this.addMesh(scene, outskirts);

    const sidewalk = new THREE.Mesh(planeWithWorldUVs(80, 4), createTexturedToon('sidewalk', 2));
    sidewalk.rotation.x = -Math.PI / 2;
    sidewalk.position.set(0, 0.02, 29);
    sidewalk.receiveShadow = true;
    this.addMesh(scene, sidewalk);

    const road = new THREE.Mesh(planeWithWorldUVs(80, 9), createTexturedToon('road2', 6));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, 35.5);
    road.receiveShadow = true;
    this.addMesh(scene, road);

    this.ctx = new ZoneContext(scene, world);
    placeAll(this.ctx, SKATE_PARK_LAYOUT.placements);
  }

  unload(scene: THREE.Scene, world: CANNON.World): void {
    for (const obj of this.objects) scene.remove(obj);
    for (const body of this.bodies) world.removeBody(body);
    this.objects = [];
    this.bodies = [];
    this.ctx?.dispose();
    this.ctx = null;
  }
}
