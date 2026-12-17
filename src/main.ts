import * as THREE from 'three';
import '@/ui/ui.css';
import { createSky, createLights, createComposer } from '@/core/environment';
import { Engine } from '@/core/Engine';
import { InputManager } from '@/core/InputManager';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import { Skater, SkaterInput } from '@/player/Skater';
import { RiderMode } from '@/player/RiderMode';
import { Board } from '@/player/board/Board';
import { Walker } from '@/player/Walker';
import { readTricks } from '@/player/tricks/TrickInput';
import { judgeLanding, judgeWallHit, type BailReason } from '@/player/LandingJudge';
import { newlyUnlocked } from '@/progression/DeckUnlocks';
import { DECKS, deckById } from '@/world/decks';
import { FollowCamera } from '@/player/Camera';
import { TrickFraming } from '@/player/TrickFraming';
import { firstHit } from '@/player/physicsRays';
import { TrickSystem } from '@/player/TrickSystem';
import { SpecialMeter } from '@/player/SpecialMeter';
import { isSignature } from '@/player/tricks/moves';
import type { Region } from '@/world/OpenWorld';
import { buildOpenWorld, WORLD_LIMITS } from '@/world/worldLayout';
import { HUD } from '@/ui/HUD';
import { PauseMenu } from '@/ui/PauseMenu';
import { MainMenu } from '@/ui/MainMenu';
import { SaveManager } from '@/progression/SaveManager';
import { ChallengeManager, Challenge } from '@/progression/ChallengeManager';
import { UnlockManager } from '@/progression/UnlockManager';
import { GrindDetector } from '@/player/GrindDetector';
import { mergeGrindPaths } from '@/player/grindMerge';
import { AudioManager } from '@/core/AudioManager';
import { SparkSystem } from '@/effects/SparkSystem';
import { CameraShake } from '@/effects/CameraShake';
// SpeedLines uses CSS overlay instead of shader
import { TimeWarp } from '@/effects/TimeWarp';
import { HARD_COMBO, landingLevel, type ImpactLevel } from '@/effects/Impact';
import { ComboTimer } from '@/ui/ComboTimer';
import { ComboWindow } from '@/player/ComboWindow';
import { Customization } from '@/player/Customization';
import { CustomizeMenu } from '@/ui/CustomizeMenu';
import { StatsTracker } from '@/progression/StatsTracker';
import { BoardTrail } from '@/effects/BoardTrail';
import { SkaterModel, loadOriginalSkater } from '@/player/SkaterModel';
import { availableSkins, skinById, SkinLoader, SkinSwitcher } from '@/player/skins';
import { renderPortraits } from '@/player/skinPortraits';
import { library } from '@/world/assets/AssetLibrary';
import { TrickListOverlay } from '@/ui/TrickListOverlay';
import { Minimap } from '@/ui/Minimap';
import { ZoneTransition } from '@/effects/ZoneTransition';
import { Pedestrians, type Reaction } from '@/world/people/Pedestrians';
import { Collectibles } from '@/progression/Collectibles';

// --- Renderer ---
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// --- Scene ---
const scene = new THREE.Scene();

const sky = createSky(scene);
const sun = createLights(scene);
const SUN_OFFSET = new THREE.Vector3(60, 80, 30);
const _local = new THREE.Vector3();

// --- Physics ---
const physics = new PhysicsWorld();
// Ground plane provided by each zone (with proper physics bodies for raycasting)

// --- Open world: every zone loads at once, joined by the connector boulevards ---
const openWorld = buildOpenWorld(scene, physics.world);
const bootZone = openWorld.load((done, total) => mainMenu.setLoading(done, total));

const zoneIds = ['skate_park', 'street', 'old_amman'] as const;
let currentZoneIndex = 0;
const regionOf = (id: string) => openWorld.regions.find((r) => r.zone.config.id === id)!;

// --- Skater ---
const skater = new Skater(physics.world, openWorld.spawnOf(regionOf('skate_park')));
const board = new Board();
const walker = new Walker();
const riderMode = new RiderMode(skater, board, walker);

// --- Animated skater model; the rider (skin) loads async ---
const skaterModel = new SkaterModel(scene);

// --- Grind Detector ---
const grindDetector = new GrindDetector();

// --- Audio ---
const audio = new AudioManager();
let rollSound: ReturnType<typeof audio.playRollLoop> = null;
let grindSound: ReturnType<typeof audio.playGrindLoop> = null;

// --- Effects ---
const sparks = new SparkSystem(scene);
const cameraShake = new CameraShake();
const timeWarp = new TimeWarp();
const comboTimer = new ComboTimer();
const comboWindow = new ComboWindow();

// Speed lines (CSS-based overlay for simplicity)
const speedLinesEl = document.createElement('div');
speedLinesEl.style.cssText = `
  position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;
  background:radial-gradient(ellipse at center, transparent 40%, rgba(255,255,255,0.03) 100%);
  opacity:0;transition:opacity 0.3s;z-index:1;
`;
document.getElementById('hud')!.appendChild(speedLinesEl);

// --- New effects ---
const boardTrail = new BoardTrail(scene);
const trickList = new TrickListOverlay();
const minimap = new Minimap();
const zoneTransition = new ZoneTransition();

// --- Customization ---
const customization = new Customization();

// --- Stats ---
const stats = new StatsTracker();

// Scan scene for objects with grindPath and register them
function registerGrindables() {
  for (const grindPath of mergeGrindPaths(openWorld.grindPaths())) grindDetector.register({ grindPath });
}
// skinReady is assigned once the save is read, before any of this resolves
Promise.all([bootZone.then(() => { openWorld.bake(); registerGrindables(); populate(); }), bootZone.then(() => skinReady)])
  .then(() => mainMenu.setLoading(1, 1));


// --- Blob shadow under skater ---
const shadowTex = new THREE.TextureLoader().load(
  'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="black" stop-opacity="0.5"/><stop offset="100%" stop-color="black" stop-opacity="0"/></radialGradient><circle cx="32" cy="32" r="32" fill="url(#g)"/></svg>'
  )
);
const blobShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1.5, 1.5),
  new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
);
blobShadow.rotation.x = -Math.PI / 2;
scene.add(blobShadow);

// --- Dust particle system ---
const dustCount = 50;
const dustGeo = new THREE.BufferGeometry();
const dustPositions = new Float32Array(dustCount * 3);
const dustVelocities = new Float32Array(dustCount * 3);
const dustLifetimes = new Float32Array(dustCount);
dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPositions, 3));
const dustMat = new THREE.PointsMaterial({
  color: 0x888888, size: 0.15, transparent: true, opacity: 0.4, depthWrite: false,
});
const dustParticles = new THREE.Points(dustGeo, dustMat);
scene.add(dustParticles);
let dustIndex = 0;

function emitDust(x: number, y: number, z: number) {
  for (let i = 0; i < 5; i++) {
    const idx = (dustIndex % dustCount) * 3;
    dustPositions[idx] = x + (Math.random() - 0.5) * 0.5;
    dustPositions[idx + 1] = y;
    dustPositions[idx + 2] = z + (Math.random() - 0.5) * 0.5;
    dustVelocities[idx] = (Math.random() - 0.5) * 2;
    dustVelocities[idx + 1] = Math.random() * 1.5 + 0.5;
    dustVelocities[idx + 2] = (Math.random() - 0.5) * 2;
    dustLifetimes[dustIndex % dustCount] = 1.0;
    dustIndex++;
  }
}

// --- Camera ---
const followCam = new FollowCamera(window.innerWidth / window.innerHeight);
const trickFraming = new TrickFraming();
// Rolling back down a quarter pipe swings the camera behind the rider, which is into the ramp: stop in front of it
followCam.occluder = (from, to) => firstHit(physics.world, from, to);

// --- Post-processing (pmndrs/postprocessing) ---
// HalfFloatType buffers required for HDR bloom to work correctly.
// renderer.toneMapping = NoToneMapping -- ToneMappingEffect handles it here.
// DOF auto-tracks the skater -- reads this Vector3 reference each frame
const { composer, chromaticAberrationEffect } = createComposer(renderer, scene, followCam.camera, skaterModel.group.position);

// --- Input ---
const input = new InputManager();
input.attach(document);


function getSkaterInput(flipHeld: string | null): SkaterInput {
  return {
    flipHeld,
    forward: input.isDown('KeyW'),
    backward: input.isDown('KeyS'),
    left: input.isDown('KeyA'),
    right: input.isDown('KeyD'),
    ollieHeld: input.isDown('Space'),
    spinLeft: input.isDown('KeyQ'),
    spinRight: input.isDown('KeyE'),
  };
}

// --- Trick System ---
const trickSystem = new TrickSystem();
const special = new SpecialMeter();

// --- Progression: Save, Challenges, Unlocks ---
const CHALLENGES: Challenge[] = [
  { id: 'park_ollie_5',      zone: 'skate_park', name: 'Ollie Master',      type: 'trick_count',    target: 5,     description: 'Land 5 ollies',          trickName: 'ollie' },
  { id: 'park_kickflip_3',   zone: 'skate_park', name: 'Flip It',           type: 'trick_count',    target: 3,     description: 'Land 3 kickflips',        trickName: 'kickflip' },
  { id: 'park_combo_2k',     zone: 'skate_park', name: '2K Combo',          type: 'combo_score',    target: 2000,  description: 'Land a 2000+ combo' },
  { id: 'park_combo_5k',     zone: 'skate_park', name: '5K Combo',          type: 'combo_score',    target: 5000,  description: 'Land a 5000+ combo' },
  { id: 'park_grind_rail',   zone: 'skate_park', name: 'Rail Master',       type: 'grind_distance', target: 5,     description: 'Grind 5+ meters' },
  { id: 'street_heelflip_5', zone: 'street',     name: 'Heel Yeah',         type: 'trick_count',    target: 5,     description: 'Land 5 heelflips',        trickName: 'heelflip' },
  { id: 'street_combo_5k',   zone: 'street',     name: 'Street 5K',         type: 'combo_score',    target: 5000,  description: 'Land a 5000+ combo' },
  { id: 'street_combo_10k',  zone: 'street',     name: '10K Club',          type: 'combo_score',    target: 10000, description: 'Land a 10000+ combo' },
  { id: 'street_treflip_3',  zone: 'street',     name: 'Tre Flip Pro',      type: 'trick_count',    target: 3,     description: 'Land 3 tre flips',        trickName: 'tre_flip' },
  { id: 'street_grind_8',    zone: 'street',     name: 'Long Grind',        type: 'grind_distance', target: 8,     description: 'Grind 8+ meters' },
  { id: 'amman_combo_10k',   zone: 'old_amman',  name: 'Amman 10K',         type: 'combo_score',    target: 10000, description: 'Land a 10000+ combo' },
  { id: 'amman_kickflip_10', zone: 'old_amman',  name: 'Kickflip Legend',   type: 'trick_count',    target: 10,    description: 'Land 10 kickflips',       trickName: 'kickflip' },
  { id: 'amman_grind_10',    zone: 'old_amman',  name: 'Stone Rail',        type: 'grind_distance', target: 10,    description: 'Grind 10+ meters' },
  { id: 'amman_combo_20k',   zone: 'old_amman',  name: 'King of Amman',     type: 'combo_score',    target: 20000, description: 'Land a 20000+ combo' },
  { id: 'amman_540_3',       zone: 'old_amman',  name: 'Big Spin',          type: 'trick_count',    target: 3,     description: 'Land 3 540 spins',        trickName: 'spin_540' },
];

const save = SaveManager.load();

// People and pickups live in each region's local space, so they get the skater's position relative to it
const collected = new Set(save.collected);
const population = openWorld.regions.map((region) => ({ region, people: new Pedestrians(), pickups: new Collectibles(undefined, collected) }));
// People further than this from the skater stand still, which keeps the per-frame IK cost to nearby regions
const PEOPLE_ACTIVE_RANGE = 90;
function populate(): void {
  for (const p of population) {
    if (p.region.zone.people) p.people.spawn(p.region.root, p.region.zone.people);
    if (p.region.zone.pickups) p.pickups.spawn(p.region.root, p.region.zone.pickups);
  }
}
let currentRegion: Region | null = null;
function showPickups(): void {
  const p = population.find((q) => q.region === currentRegion);
  const c = p ? p.pickups.counts() : { found: 0, total: 0 };
  hud.setPickups(c.found, c.total);
}
skaterModel.setStance(save.stance);
let totalScore = save.highScore;
const challengeManager = new ChallengeManager(CHALLENGES);
challengeManager.loadCompleted(save.completedChallenges);
const unlockManager = new UnlockManager(save.completedChallenges);

// --- HUD ---
const hud = new HUD();
hud.updateZone('Skate Park');
hud.updateScore(totalScore);

// --- Trick input window state ---
let ollieTime = 0;
let didOllie = false;
let spinRegistered = false;
/** The last flip was caught with a freeze */
let hardCatch = false;
let grindDistanceAccum = 0; // meters ground during current grind, for challenge tracking

// --- Engine (declared early so menus can reference it) ---
let engine: Engine;

// --- Menus ---
const pauseMenu = new PauseMenu({
  onResume: () => {
    pauseMenu.hide();
    engine.resume();
  },
  onRestart: () => {
    pauseMenu.hide();
    engine.resume();
  },
  onQuitToMenu: () => {
    pauseMenu.hide();
    mainMenu.show();
    engine.pause();
  },
  onCustomize: () => {
    pauseMenu.hide();
    customizeMenu.show();
    void makePortraits();
  },
});

const mainMenu = new MainMenu({
  onPlay: () => {
    engine.resume();
  },
});
mainMenu.setLoading(0, 1);

// Customize menu — DONE returns to pause menu
const customizeMenu = new CustomizeMenu(customization, () => {
  skaterModel.setBodyColor(customization.getStyle().shirtColor);
});
const skins = availableSkins(import.meta.env.VITE_PEOPLE !== 'off');
const skinLoader = new SkinLoader(library, loadOriginalSkater);
const skinSwitcher = new SkinSwitcher(skinLoader, (s) => skaterModel.setCharacter(s.root, s.tintable));
const skinReady = skinSwitcher.pick(skinById(save.skin, skins)).catch((e) => console.error('[skins] rider failed to load', e));
if (skins.length > 1) {
  customizeMenu.addSkinRow(skins, skinById(save.skin, skins).id, (id) => {
    save.skin = id;
    SaveManager.save(save);
    skinSwitcher.pick(skinById(id, skins)).catch((e) => console.error('[skins] rider failed to load', e));
  });
}
let portraitsMade = false;
async function makePortraits(): Promise<void> {
  if (portraitsMade || skins.length < 2) return;
  portraitsMade = true;
  const items = await Promise.all(skins.map(async (s) => ({ id: s.id, root: await skinLoader.fresh(s) })));
  for (const [id, url] of renderPortraits(items)) customizeMenu.setSkinPortrait(id, url);
}
customizeMenu.addDeckRow(DECKS, () => save.unlockedBoards, save.equippedBoard, (id) => {
  save.equippedBoard = id;
  SaveManager.save(save);
  skaterModel.setDeck(id);
});
skaterModel.setDeck(save.equippedBoard);
customizeMenu.addStanceToggle(save.stance, (stance) => {
  save.stance = stance;
  SaveManager.save(save);
  skaterModel.setStance(stance);
});
customizeMenu.setOnClose(() => {
  pauseMenu.show(); // return to pause menu
});

// Also listen for Escape while customize is open (engine is paused, so we use DOM listener)
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && customizeMenu.isVisible) {
    customizeMenu.hide();
    pauseMenu.show();
  }
});

/** Lets go of any grind line, after a bail or a zone switch */
function endGrind(): void {
  skater.setGrinding(null);
  grindDetector.release();
  grindDistanceAccum = 0;
  if (grindSound) { grindSound.stop(); grindSound = null; }
}

/** Rider and board separate; the combo is lost. A wall hit passes the speed it was hit at */
function bail(reason: BailReason, impactSpeed?: number): void {
  riderMode.bail(reason, impactSpeed);
  endGrind();
  trickSystem.bail();
  special.bail();
  hud.updateCombo([], 0, 0);
  hud.flashTrick('BAIL', 0);
  audio.playBail();
  cameraShake.trigger(0.4);
  timeWarp.cancel();
  followCam.hero = false;
  hardCatch = false;
  if (crowd('flinch') > 0) audio.playGasp();
  stats.onBail();
}

/** People near the rider react; returns how many */
function crowd(kind: Reaction): number {
  return population.reduce((n, p) => n + p.people.react(kind, _local.copy(skater.position).sub(p.region.offset)), 0);
}

/** The weight of a clean landing: every level adds to the one below */
function landWith(level: ImpactLevel): void {
  audio.playLand(level === 'small' ? 0.35 + 0.4 * skater.shock : level === 'medium' ? 1 : 1.3);
  cameraShake.trigger(level === 'small' ? 0.04 + 0.1 * skater.shock : 0.22);
  for (let i = level === 'small' ? 1 : 4; i > 0; i--) emitDust(skater.position.x, skater.position.y - 0.85, skater.position.z);
  if (level === 'small') return;
  followCam.kick();
  // Not twice in one air: a hard catch already had its freeze
  if (!hardCatch) timeWarp.freeze();
  if (level === 'big') { crowd('cheer'); audio.playCheer(); }
  else crowd('watch');
}

/** Challenges, stats and the trick flash for every newly landed trick */
function reportLanded(big = false): void {
  for (const t of trickSystem.consumeLanded()) {
    for (const id of t.ids) {
      challengeManager.onTrickLanded(id);
      stats.onTrickLanded(id);
    }
    hud.flashTrick(t.name, t.points, big);
  }
}

function checkDecks(): void {
  for (const id of newlyUnlocked({
    completed: challengeManager.completedIds,
    allChallenges: CHALLENGES.map(c => c.id),
    bestCombo: save.bestCombo,
    owned: save.unlockedBoards,
  })) {
    save.unlockedBoards.push(id);
    hud.flashTag(`DECK UNLOCKED: ${deckById(id).name.toUpperCase()}`);
  }
  customizeMenu.refreshDecks();
}

function cashOut(): void {
  if (!trickSystem.comboActive) return;
  const links = trickSystem.comboChain.length;
  const wasReady = special.ready;
  // A signature move does not pay for the next one
  special.bank(trickSystem.comboIds.filter((id) => !isSignature(id)));
  if (special.ready && !wasReady) { hud.flashTag('SPECIAL READY: K'); audio.playSpecial(); }
  const comboScore = trickSystem.cashOut();
  if (comboScore <= 0) return;
  totalScore += comboScore;
  hud.updateScore(totalScore);
  hud.updateCombo([], 0, 0);
  if (links > 1) hud.flashTrick(`${links} trick combo`, comboScore);
  challengeManager.onComboCashed(comboScore);
  stats.onComboCashed(comboScore, links);
  audio.playScoreDing();
  cameraShake.trigger(0.08);
  const zoneId = zoneIds[currentZoneIndex];
  if (stats.checkZoneBest(zoneId, totalScore, comboScore, 0)) hud.flashNewBest();
  save.highScore = Math.max(save.highScore, totalScore);
  save.bestCombo = Math.max(save.bestCombo, comboScore);
  save.completedChallenges = challengeManager.completedIds;
  save.unlockedZones = unlockManager.unlockedZones;
  unlockManager.updateCompleted(challengeManager.completedIds);
  checkDecks();
  SaveManager.save(save);
}

engine = new Engine({
  update: (rawDelta) => {
    // Freezes and slow motion
    timeWarp.update(rawDelta);
    const delta = rawDelta * timeWarp.timeScale;
    // --- Pause toggle ---
    if (input.justPressed('Escape')) {
      if (pauseMenu.isVisible) {
        pauseMenu.hide();
        engine.resume();
          } else if (customizeMenu.isVisible) {
        customizeMenu.hide();
        engine.resume();
      } else {
        pauseMenu.updateStats(stats.getSession());
        pauseMenu.show();
        engine.pause();
      }
      input.update(); // consume input
      return;
    }

    // --- Trick list toggle (T key) ---
    if (input.justPressed('KeyT')) {
      trickList.toggle();
      if (trickList.isVisible) { engine.pause(); } else { engine.resume(); }
      input.update();
      return;
    }

    // --- Zone switching (Tab) — all zones open ---
    if (input.justPressed('Tab')) {
      const next = regionOf(zoneIds[(currentZoneIndex + 1) % zoneIds.length]);
      cashOut();
      engine.pause();
      zoneTransition.play(next.zone.config.name, async () => {
        const spawn = openWorld.spawnOf(next);
        riderMode.resetToSpawn({ x: spawn.x, y: spawn.y - 0.9, z: spawn.z }, Math.PI);
        endGrind();
        timeWarp.cancel();
        followCam.hero = false;
      }).then(() => engine.resume());
    }

    // --- Rider, board and walker ---
    followCam.freeLook(input.isMouseDown(2), input.mouseDelta.x, input.mouseDelta.y);
    const riding = riderMode.mode === 'riding';
    if (riding) {
      const presses = readTricks(input);
      // On the ground J charges and flips on release (in Skater); in the air it flips at once
      // J again in the middle of a flip adds a turn
      if (presses.flip && skater.isAirborne && (skater.startFlip(presses.flip) || skater.addFlipTurn())) audio.playFlipSwoosh();
      if (presses.move) skater.pressMove(special.ready, presses.move.twist);
      if (presses.grab) skater.startGrab(presses.grab);
      if (presses.grabReleased) skater.releaseGrab();
      // Shift lifts into a manual and sets it down again, or reverts on a quarter pipe
      skater.manualLevel = trickSystem.manualsInCombo;
      if (presses.manual) skater.pressShift(presses.manual);
      const wasGrounded = skater.isGrounded;
      skater.update(delta, getSkaterInput(presses.flipHeld));
      if (skater.consumeFlipPop()) { audio.playOlliePop(); audio.playFlipSwoosh(); }
      if (wasGrounded && skater.isAirborne && input.justReleased('Space')) audio.playOlliePop();

      const move = skater.consumeMove();
      if (move === 'short') hud.flashTag('MORE AIR');
      else if (move) {
        audio.playFlipSwoosh();
        if (move.signature) { special.spend(); audio.playSpecial(); }
      }

      // --- Catches and big moments ---
      const caught = skater.consumeCatch();
      if (caught) {
        audio.playCatch();
        hardCatch = trickSystem.multiplierWith(caught) >= HARD_COMBO;
        if (hardCatch) timeWarp.freeze();
      }
      if (skater.consumeBigMoment() && timeWarp.slow()) {
        followCam.hero = true;
        crowd('watch');
      }
      if (skater.isGrounded) followCam.hero = false;

      // --- Grinds: the direction held when locking on picks the grind ---
      const wasGrinding = grindDetector.isGrinding;
      // Popped off the rail with Space or J
      if (wasGrinding && skater.grindType === null) grindDetector.release();
      const grindResult = grindDetector.update(skater.feet, input.isDown('KeyF'), delta, { yaw: skater.yaw, speed: skater.speed, ready: skater.readyToGrind });
      if (grindResult) {
        if (wasGrinding) skater.rideRail(grindResult.position);
        else skater.startGrind(presses.grind ?? 'fifty_fifty', grindResult);
        grindDistanceAccum += skater.speed * delta;
        sparks.emit(grindResult.position.x, grindResult.position.y, grindResult.position.z, 12);
        if (!grindSound) grindSound = audio.playGrindLoop();
      } else {
        if (wasGrinding && grindDistanceAccum > 0) {
          challengeManager.onGrindDistance(grindDistanceAccum);
          grindDistanceAccum = 0;
        }
        if (skater.grindType !== null) skater.leaveRail();
        if (grindSound) { grindSound.stop(); grindSound = null; }
      }

      // --- Bails: botched landings, hard wall hits, lost balance ---
      const wallHit = skater.consumeWallHit();
      const wallBail = wallHit ? judgeWallHit(wallHit.before, wallHit.after) : null;
      if (wallHit && wallBail) bail(wallBail, wallHit.before);
      else if (skater.consumeManualFail()) bail('manual');
      else if (skater.consumeGrindFail()) bail('crooked');
      else {
        const landing = skater.consumeLanding();
        if (landing) {
          const verdict = judgeLanding(landing.snapshot);
          if (!verdict.clean) bail(verdict.reason);
          else {
            const fakieBefore = skater.fakie;
            trickSystem.landAir(landing, fakieBefore);
            skater.landClean(landing.halfTurns + landing.moveTurns);
            const level = landingLevel(landing, trickSystem.comboMultiplier);
            landWith(level);
            if (level === 'big') reportLanded(true);
            hardCatch = false;
            if (skater.fakie !== fakieBefore) hud.flashTag(skater.fakie ? 'FAKIE' : 'REGULAR');
          }
        }
        for (const id of skater.consumeStarted()) trickSystem.landTrick(id);
      }
      // Only plain riding runs the combo down, and then it is banked
      const linking = skater.isAirborne || skater.grindType !== null || skater.manualTrick !== null || skater.onRamp;
      if (comboWindow.update(delta, trickSystem.comboActive, linking)) cashOut();
      special.update(delta, trickSystem.comboActive);
    } else {
      riderMode.update(delta, {
        walk: {
          forward: input.isDown('KeyW'), back: input.isDown('KeyS'),
          left: input.isDown('KeyA'), right: input.isDown('KeyD'),
          jog: input.isDown('ShiftLeft') || input.isDown('ShiftRight'),
        },
        mount: input.justPressed('KeyE'),
      }, followCam.getCameraYaw(), physics.world);
    }
    reportLanded();
    hud.setPrompt(riderMode.canMount ? 'E: HOP ON' : null);
    const rail = skater.grindBalance;
    hud.setBalance(riderMode.mode === 'riding' ? rail ?? skater.manualBalance : null, rail === null ? ['S', 'W'] : ['A', 'D']);

    const pose = riderMode.pose();
    const focus = new THREE.Vector3(pose.feet.x, pose.feet.y + 0.9, pose.feet.z);
    skaterModel.update(delta, {
      mode: riderMode.mode, feet: pose.feet, yaw: pose.yaw,
      speed: skater.speed, maxSpeed: skater.maxSpeed, isGrounded: skater.isGrounded, shock: skater.shock,
      trick: skater.trick, trickProgress: skater.trickProgress, pushState: skater.pushState,
      turn: skater.turnInput, braking: skater.braking,
      grinding: riding && grindDetector.isGrinding, grindType: skater.grindType,
      crouch: skater.crouch, airTuck: skater.airTuck, manualBalance: skater.manualBalance, grindBalance: skater.grindBalance, spinAngle: skater.spinAngle, fakie: skater.fakie,
      slopePitch: pose.pitch, slopeRoll: pose.roll,
      bail: riderMode.bailView, mountProgress: riderMode.mountProgress,
      walkSpeed: walker.speed, stridePhase: walker.stridePhase,
      board: { position: board.position, yaw: board.yaw, pitch: board.pitch, roll: board.roll, wheelsUp: board.wheelsUp, speed: Math.hypot(board.velocity.x, board.velocity.z) },
    });
    physics.step(delta);
    const camMode = riding ? 'ride' : riderMode.mode === 'bailing' ? 'bail' : 'walk';
    followCam.update(delta, focus, riding ? skater.speed : 0, skater.maxSpeed, pose.yaw, trickFraming.update(delta, riding ? skater.framingCue : 'off'), skaterModel.chestSide, camMode);

    // --- Combo window ---
    comboTimer.show(trickSystem.comboActive ? comboWindow.ratio : null);
    if (trickSystem.comboActive) {
      hud.updateCombo(trickSystem.comboChain, trickSystem.comboMultiplier, trickSystem.comboScore);
    }

    // --- Combo cash out (Enter) ---
    if (input.justPressed('Enter') && trickSystem.comboActive) cashOut();

    // --- Speed HUD + cinematic speed effects ---
    hud.updateSpeed(skater.speed / skater.maxSpeed);
    // Chromatic aberration scales with speed (kicks in above 40% max speed)
    const _caStrength = Math.max(0, (skater.speed / skater.maxSpeed - 0.4) / 0.6) * 0.003;
    chromaticAberrationEffect.offset.set(_caStrength, _caStrength * 0.4);

    // --- Update effects ---
    sparks.update(delta);
    const shakeOffset = cameraShake.update(delta);
    followCam.camera.position.add(shakeOffset);
    // Speed lines intensity based on speed
    const speedRatio = riding ? skater.speed / skater.maxSpeed : 0;
    speedLinesEl.style.opacity = speedRatio > 0.5 ? String((speedRatio - 0.5) * 2 * 0.6) : '0';

    // Board trail
    boardTrail.special = special.ready;
    boardTrail.update(focus, riding ? skater.speed : 0);
    hud.setSpecial(special.value, special.ready);

    // Minimap
    minimap.update(focus.x, focus.z, pose.yaw);

    // --- Rolling sound ---
    if (riding && skater.isGrounded && skater.speed > 0.5) {
      if (!rollSound) rollSound = audio.playRollLoop();
      rollSound?.update(skater.speed);
    } else {
      if (rollSound) { rollSound.stop(); rollSound = null; }
    }

    // --- People and pickups ---
    const region = openWorld.regionAt(focus.x, focus.z);
    if (region && region !== currentRegion) {
      currentRegion = region;
      currentZoneIndex = Math.max(0, zoneIds.indexOf(region.zone.config.id as typeof zoneIds[number]));
      hud.updateZone(region.zone.config.name);
      showPickups();
    }
    for (const p of population) {
      _local.copy(focus).sub(p.region.offset);
      const b = p.region.bounds;
      const near = !b || (focus.x > b.x0 - PEOPLE_ACTIVE_RANGE && focus.x < b.x1 + PEOPLE_ACTIVE_RANGE && focus.z > b.z0 - PEOPLE_ACTIVE_RANGE && focus.z < b.z1 + PEOPLE_ACTIVE_RANGE);
      if (near) p.people.update(delta, _local);
      const picked = p.pickups.update(delta, _local);
      if (picked) {
        save.collected = [...collected];
        SaveManager.save(save);
        hud.flashTag(`FOUND ${p.pickups.nameOf(picked).toUpperCase()}`);
        showPickups();
      }
    }

    // --- Sun shadows and sky follow the skater across the open world ---
    sun.position.copy(focus).add(SUN_OFFSET);
    sun.target.position.copy(focus);
    sky.position.copy(followCam.camera.position);

    // --- Blob shadow follows skater ---
    blobShadow.position.set(focus.x, 0.02, focus.z);
    // Scale shadow based on height (smaller when higher = further from ground)
    const shadowScale = Math.max(0.3, 1 - (focus.y - 0.9) * 0.15);
    blobShadow.scale.set(shadowScale, shadowScale, shadowScale);

    // --- Dust particles update ---
    if (riding && skater.speed > 2 && skater.isGrounded && Math.random() < 0.3) {
      emitDust(focus.x, pose.feet.y + 0.05, focus.z);
    }
    for (let i = 0; i < dustCount; i++) {
      if (dustLifetimes[i] > 0) {
        const idx = i * 3;
        dustPositions[idx] += dustVelocities[idx] * delta;
        dustPositions[idx + 1] += dustVelocities[idx + 1] * delta;
        dustPositions[idx + 2] += dustVelocities[idx + 2] * delta;
        dustVelocities[idx + 1] -= 2 * delta; // gravity on particles
        dustLifetimes[i] -= delta * 2;
        if (dustLifetimes[i] <= 0) {
          dustPositions[idx + 1] = -100; // hide expired
        }
      }
    }
    dustGeo.attributes.position.needsUpdate = true;

    // --- World boundary: the edge of the ground under the open world ---
    for (const pos of [skater.body.position, walker.position]) {
      pos.x = Math.max(WORLD_LIMITS.x0, Math.min(WORLD_LIMITS.x1, pos.x));
      pos.z = Math.max(WORLD_LIMITS.z0, Math.min(WORLD_LIMITS.z1, pos.z));
    }

    input.update();
  },
  render: () => { composer.render(); },
});

// Start the engine loop, but paused on main menu
engine.start();
engine.pause();
mainMenu.show();

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  followCam.camera.aspect = window.innerWidth / window.innerHeight;
  followCam.camera.updateProjectionMatrix();
});

// Debug readout: dev server only
if (import.meta.env.DEV) {
  // For the browser console and the scripts in tools/
  Object.assign(window, { __game: { renderer, composer, scene, sun, followCam, skater, riderMode, openWorld, population, physics, hud } });
  const debugEl = document.createElement('div');
  Object.assign(debugEl.style, {
    position: 'absolute', bottom: '50px', left: '16px',
    color: '#3fb950', fontFamily: 'monospace', fontSize: '11px',
    pointerEvents: 'none', zIndex: '999',
  });
  document.getElementById('hud')!.appendChild(debugEl);

  // Update debug info every frame via a second rAF (runs even when engine is paused)
  const debugLoop = () => {
    const p = skater.body.position;
    const v = skater.body.velocity;
    debugEl.textContent = `pos: ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)} | vel: ${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)} | spd: ${skater.speed.toFixed(1)} | grnd: ${skater.isGrounded}`;
    requestAnimationFrame(debugLoop);
  };
  debugLoop();
}

console.log('AMMAN SKATEBOARD LEGEND: click to start, WASD to move, Space to ollie, Enter to cash out combo, Tab to switch zones, Escape to pause');
