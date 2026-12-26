import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Zone, ZoneConfig } from '../ZoneBase';
import { Rail } from '../objects/Rail';
import { QuarterPipe } from '../objects/QuarterPipe';
import { Bank } from '@/world/objects/Bank';
import { Pyramid } from '../objects/Pyramid';
import { Bowl } from '@/world/objects/Bowl';
import { LaunchRamp } from '../objects/LaunchRamp';
import { FloodMast, type Flood } from '../objects/FloodMast';
import { Ledge } from '../objects/Ledge';
import { Platform } from '../objects/Platform';
import { ART_WALL, ART_WALLS } from '@/world/artWalls';
import { createTextured, RIDDEN, ROAD_TINT } from '@/shaders/GraffitiMaterial';
import { boxWithWorldUVs, planeWithWorldUVs } from '@/world/geometry/worldUV';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAll, kitsFor } from '@/world/assets/place';
import { roofGear, roofsOf } from '../objects/RoofGear';
import { SKATE_PARK_LAYOUT } from './layouts/skatePark';
import { SKATE_PARK_PEOPLE } from './layouts/skatePark.people';
import { SKATE_PARK_PICKUPS } from './layouts/skatePark.pickups';

/** Size of a hill's flat top, next to its foot */
const TOP = 0.4;

/** The park side of the hedges to the street side of the fence, half the width of the gate, and how high the edge stops riders */
const PARK_EDGE = [25.5, 27.05], PARK_GATE = 3.2, EDGE_HEIGHT = 4.5;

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
    width: number, depth: number, height: number
  ) {
    const hill = new Pyramid({ position: new THREE.Vector3(x, 0, z), width, depth, height, topWidth: width * TOP, topDepth: depth * TOP }, world);
    this.addMesh(scene, hill.mesh);
    this.bodies.push(hill.body);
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

  /** In the slot between hedge and fence, where nobody rides */
  readonly floods: Flood[] = [{ x: -13, z: -26.45, aim: [-9, -11] }, { x: 13, z: -26.45, aim: [10, -11] }, { x: -16, z: 26.45, aim: [-9, 9] }, { x: 16, z: 26.45, aim: [10, 9] }];

  load(scene: THREE.Scene, world: CANNON.World): void {
    for (const f of this.floods) { const m = new FloodMast(f, world); this.addMesh(scene, m.mesh); this.bodies.push(m.body); }
    // === GROUND ===
    const ground = new THREE.Mesh(
      planeWithWorldUVs(80, 80),
      createTextured('sidewalk', 3, 0xf2e8d5),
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

    // Bank leading up to the platform (south face): its top is the platform's edge
    this.createBank(scene, world, 0, -11.5, 12, platHeight, 3, 0);

    // Rail on top of the elevated platform, along the way up the bank and not across it
    const topRail = new Rail({
      position: new THREE.Vector3(2.6, platHeight, -18.2),
      length: 7, height: 0.5, rotation: Math.PI / 2,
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
    this.createBank(scene, world, 0, 2.25, 4, 0.7, 1.5, 0);
    this.createBank(scene, world, 0, -2.25, 4, 0.7, 1.5, Math.PI);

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
      position: new THREE.Vector3(6, 0, -11),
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
    const pyramid = new Pyramid({
      position: new THREE.Vector3(-9.7, 0, -8),
      width: 7, depth: 7, height: 1.0, topWidth: 3.4, topDepth: 3.4,
    }, world);
    this.addMesh(scene, pyramid.mesh);
    this.bodies.push(pyramid.body);

    // === The street outside the gate ===
    const outskirts = new THREE.Mesh(planeWithWorldUVs(150, 150), createTextured('asphalt', 6));
    outskirts.rotation.x = -Math.PI / 2;
    outskirts.position.y = -0.03;
    outskirts.receiveShadow = true;
    this.addMesh(scene, outskirts);

    const sidewalk = new THREE.Mesh(planeWithWorldUVs(80, 4), createTextured('sidewalk', 2));
    sidewalk.rotation.x = -Math.PI / 2;
    sidewalk.position.set(0, 0.02, 29);
    sidewalk.receiveShadow = true;
    this.addMesh(scene, sidewalk);

    const road = new THREE.Mesh(planeWithWorldUVs(80, 9), createTextured('road2', 6, ROAD_TINT));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, 35.5);
    road.receiveShadow = true;
    this.addMesh(scene, road);

    this.closeHedges(world);

    this.ctx = new ZoneContext(scene, world);
    placeAll(this.ctx, SKATE_PARK_LAYOUT.placements);
    roofsOf(SKATE_PARK_LAYOUT.placements).forEach((r, i) => this.ctx!.add(roofGear(r, 100 + i)));
  }

  /** Hedge, fence and the slot between them are one wall, higher than anybody flies: there is no way out of that slot */
  private closeHedges(world: CANNON.World): void {
    const [inner, outer] = PARK_EDGE, middle = (inner + outer) / 2, deep = outer - inner, half = (outer - PARK_GATE) / 2;
    for (const [x, z, w, d] of [[0, -middle, outer * 2, deep], [-middle, 0, deep, outer * 2], [middle, 0, deep, outer * 2], [-PARK_GATE - half, middle, half * 2, deep], [PARK_GATE + half, middle, half * 2, deep]]) {
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(w / 2, EDGE_HEIGHT / 2, d / 2)) });
      body.position.set(x, EDGE_HEIGHT / 2, z);
      this.addBody(world, body);
    }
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
