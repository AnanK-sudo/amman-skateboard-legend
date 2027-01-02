import { assetUrl } from '@/core/assetUrl';
import { countLoads, keepForOffline } from '@/core/offline';
import * as THREE from 'three';
import '@/ui/ui.css';
import { createSky, createLightRig, createComposer, SkyLight, followSun, CityShadow } from '@/core/environment';
import { TimeOfDay } from '@/core/TimeOfDay';
import { createMurals } from '@/world/Murals';
import { Lamps } from '@/world/Lamps';
import { Engine } from '@/core/Engine';
import { InputManager } from '@/core/InputManager';
import { GamepadInput, releaseKeys, setKey } from '@/core/Gamepad';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import { QualityControl } from '@/core/Quality';
import { ClipCamera, ClipRecorder, ClipShoot } from '@/core/ClipRecorder';
import { Haptics } from '@/core/Haptics';
import { ReplayTape } from '@/player/replay/ReplayTape';
import { ReplayCamera } from '@/player/replay/ReplayCamera';
import { Replay } from '@/player/replay/Replay';
import { TodayGoals, type Deed } from '@/progression/today/TodayGoals';
import { ReplayScreen } from '@/ui/ReplayScreen';
import { ClipScreen } from '@/ui/ClipScreen';
import { Music } from '@/core/Music';
import { GAPS, GapTracker } from '@/world/gaps';
import { HEIGHTS, Settings } from '@/core/Settings';
import { AudioManager } from '@/core/AudioManager';
import { panOf } from '@/core/hearing';
import { Skater, trickName, type SkaterInput } from '@/player/Skater';
import { RiderMode } from '@/player/RiderMode';
import { SafeSpot } from '@/player/SafeSpot';
import { CityTricks } from '@/player/city/CityTricks';
import { Board } from '@/player/board/Board';
import { Walker } from '@/player/Walker';
import { readTricks } from '@/player/tricks/TrickInput';
import { judgeLanding, judgeWallHit, landingQuality, type BailReason, type LandingQuality } from '@/player/LandingJudge';
import { FollowCamera } from '@/player/Camera';
import { nextView, viewName } from '@/player/cameraViews';
import { TrickFraming } from '@/player/TrickFraming';
import { contactUnder, firstHit, sightHit, groundHit } from '@/player/physicsRays';
import { TrickSystem } from '@/player/TrickSystem';
import { SpecialMeter } from '@/player/SpecialMeter';
import { StyleRank } from '@/player/StyleRank';
import { SignatureWord, WORD } from '@/player/SignatureWord';
import { ComboWindow } from '@/player/ComboWindow';
import { GrindDetector } from '@/player/GrindDetector';
import { mergeGrindPaths } from '@/player/grindMerge';
import { isSignature } from '@/player/tricks/moves';
import { isStall } from '@/player/tricks/stalls';
import { Customization } from '@/player/Customization';
import { SkaterModel, loadOriginalSkater, type SkaterAnimState } from '@/player/SkaterModel';
import { Ghost } from '@/player/ghost/Ghost';
import { availableSkins, skinById, SKINS, SkinLoader, SkinSwitcher } from '@/player/skins';
import { renderPortraits } from '@/player/skinPortraits';
import { tuningOf } from '@/player/riderStats';
import { DECKS, deckById } from '@/world/decks';
import type { Region } from '@/world/OpenWorld';
import { BASIN } from '@/world/zones/layouts/connectors';
import { buildOpenWorld, WORLD_LIMITS } from '@/world/worldLayout';
import { createDowntownTraffic } from '@/world/traffic/downtown';
import { VehicleLights } from '@/world/traffic/VehicleLights';
import { ReflectionPass } from '@/effects/ReflectionPass';
import { Particles } from '@/effects/Particles';
import { breeze } from '@/shaders/wind';
import { Water } from '@/world/water/Water';
import { LensPass } from '@/effects/LensPass';
import { MOST_MOVERS, MotionBlurPass, type Mover } from '@/effects/MotionBlurPass';
import { shadeTheTown, softenShadows } from '@/shaders/softShadow';
import { Opening } from '@/ui/Opening';
import { loadScans } from '@/shaders/scans';
import { keepPictureSound } from '@/shaders/soundPicture';
import { VapourPass } from '@/effects/VapourPass';
import { CloudDome } from '@/shaders/clouds';
import { createHills } from '@/world/Hills';
import { lookAtPlants } from '@/world/foliage/farView';
import { mapShapes } from '@/world/mapShapes';
import { kitUrl, library } from '@/world/assets/AssetLibrary';
import { Crowd } from '@/world/people/Crowd';
import { Pedestrians, type Reaction } from '@/world/people/Pedestrians';
import { SaveManager } from '@/progression/SaveManager';
import { ChallengeManager, TOWN } from '@/progression/ChallengeManager';
import { CoffeeLayer } from '@/progression/coffee/CoffeeLayer';
import { CARTS, type Cart } from '@/world/coffeeStops';
import { CHALLENGES } from '@/progression/challenges';
import { FIRST_RIDE, FirstRide, LESSON_START, RING, type RideStep } from '@/progression/FirstRide';
import { Marker } from '@/world/objects/Marker';
import { GOAL_PAYS, Wallet } from '@/progression/shop/Wallet';
import { gearById, type Worn } from '@/progression/shop/items';
import { ShopMenu } from '@/ui/ShopMenu';
import { UnlockManager } from '@/progression/UnlockManager';
import { newlyUnlocked } from '@/progression/DeckUnlocks';
import { StatsTracker } from '@/progression/StatsTracker';
import { ScoreRun } from '@/progression/ScoreRun';
import { RunBoards } from '@/progression/boards/RunBoards';
import { LocalLeaderboardStore } from '@/progression/boards/LocalLeaderboardStore';
import { houseScores } from '@/progression/boards/house';
import { standing } from '@/progression/boards/medals';
import type { DailyPlan } from '@/progression/boards/daily';
import { Collectibles } from '@/progression/Collectibles';
import { GoalsLayer } from '@/progression/runGoals/GoalsLayer';
import { SparkSystem } from '@/effects/SparkSystem';
import { CameraShake } from '@/effects/CameraShake';
import { TimeWarp } from '@/effects/TimeWarp';
import { BoardTrail } from '@/effects/BoardTrail';
import { Dust } from '@/effects/Dust';
import { LandingMarks } from '@/effects/LandingMarks';
import { TrickGlow } from '@/effects/TrickGlow';
import { WheelMarks } from '@/effects/WheelMarks';
import { GroundShadow } from '@/effects/GroundShadow';
import { SpeedStreaks } from '@/effects/SpeedStreaks';
import { ZoneTransition } from '@/effects/ZoneTransition';
import { HARD_COMBO, landingLevel, type ImpactLevel } from '@/effects/Impact';
import { startLanguage } from '@/ui/language';
import { HUD } from '@/ui/HUD';
import { num } from '@/ui/boardText';
import { FriendScreen } from '@/ui/FriendScreen';
import { FriendRide } from '@/online/FriendRide';
import { FriendRider } from '@/online/FriendRider';
import { codeIn, keepRide, keptRide, linkFor } from '@/online/wire';
import { Minimap } from '@/ui/Minimap';
import { Hints } from '@/ui/Hints';
import { TitleDemo } from '@/ui/TitleDemo';
import { StageCamera, type Stage } from '@/ui/StageCamera';
import type { Screen } from '@/ui/Screen';
import { MainMenu } from '@/ui/MainMenu';
import { PauseMenu } from '@/ui/PauseMenu';
import { CustomizeMenu } from '@/ui/CustomizeMenu';
import { SettingsMenu } from '@/ui/SettingsMenu';
import { GoalsMenu } from '@/ui/GoalsMenu';
import { TrickList } from '@/ui/TrickList';
import { NEW_TRICK_PAYS, TrickBook } from '@/progression/TrickBook';
import { ResultScreen } from '@/ui/ResultScreen';
import { ShiftScreen } from '@/ui/ShiftScreen';
import { jd } from '@/ui/CoffeeHud';
import type { ShiftResult } from '@/progression/coffee/CoffeeShift';
import { BoardsMenu } from '@/ui/BoardsMenu';
import { TouchControls, isTouch } from '@/ui/TouchControls';
import { catchBack, fillScreen, keepAwake } from '@/ui/phone';
import { keyNames, nameKeys } from '@/ui/dom';

countLoads();

// --- Renderer and scene ---
softenShadows();
shadeTheTown();
keepPictureSound();
startLanguage();
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Asking after errors makes the browser wait for each material, which is most of the freeze when new ones come into view
renderer.debug.checkShaderErrors = import.meta.env.DEV;
// The composer does the tone mapping
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const clouds = new CloudDome(renderer);
const water = new Water(renderer);
const particles = new Particles(renderer, scene);
const AWAY = new THREE.Vector3(0, -99, 0), STILL = { x: 0, z: 0 };
const sky = createSky(scene, clouds);
const lightRig = createLightRig(scene);
const skyLight = new SkyLight(renderer, scene, sky);
const sun = lightRig.sun;
/** Plenty on a small screen, and half the memory */
const townShadow = new CityShadow(lightRig.fill, renderer, isTouch() ? 2048 : 3072);
let lamps: Lamps | null = null;
let vehicleLights: VehicleLights | null = null;
const timeOfDay = new TimeOfDay(scene, sky, lightRig, clouds, (level, sunOffset) => { lamps?.set(level); vehicleLights?.set(level); skyLight.refresh(); townShadow.refresh(sunOffset); });
scene.add(createHills());

const settings = new Settings();
const save = SaveManager.load();

// --- World: every zone loads at once, joined by the connector boulevards ---
const physics = new PhysicsWorld();
const openWorld = buildOpenWorld(scene, physics.world);
const zones = ['skate_park', 'street', 'old_amman', 'wadi'].map((id) => {
  const region = openWorld.regions.find((r) => r.zone.config.id === id)!;
  return { id, name: region.zone.config.name, region };
});
/** With the places that have no two-minute run: the ride down from the Citadel, and the end of the road */
const places = [...zones, ...['citadel', TOWN].flatMap((id) => openWorld.regions.filter((r) => r.zone.config.id === id).map((region) => ({ id, name: region.zone.config.name, region })))];
let zone = zones.find((z) => z.id === save.startZone) ?? zones[0];
/** The part of town that a run or the title screen would be in */
const runZone = () => (zones.includes(zone) ? zone : zones[0]);
let currentRegion: Region | null = null;

// --- Rider ---
const homeOf = (region: Region) => {
  const s = openWorld.spawnOf(region);
  return { x: s.x, y: groundHit(physics.world, s.x, s.z, s.y + 0.5)?.y ?? s.y - 1, z: s.z, yaw: region.zone.facing ?? Math.PI };
};
const skater = new Skater(physics.world, openWorld.spawnOf(zone.region));
const board = new Board();
const walker = new Walker();
const riderMode = new RiderMode(skater, board, walker);
const safeSpot = new SafeSpot(homeOf(zone.region));
const skaterModel = new SkaterModel(scene);
skaterModel.solid = physics.world;
skaterModel.setStance(save.stance);
skaterModel.setDeck(save.equippedBoard);
const grindDetector = new GrindDetector();
skater.findCoping = (at, reach) => grindDetector.nearest(at, reach);

const customization = new Customization();
const skins = availableSkins(import.meta.env.VITE_PEOPLE !== 'off');
const skinLoader = new SkinLoader(library, loadOriginalSkater);
const skinSwitcher = new SkinSwitcher(skinLoader, (s) => skaterModel.setCharacter(s.root, s.tintable));
const ghost = new Ghost(scene, (id) => skinLoader.fresh(skinById(id, skins)), () => settings.values.ghost);
/** Set further down: the rider is dressed before anybody can ride along */
let friends: FriendRide | undefined;
const pickSkin = (id: string) => {
  skater.rider = tuningOf(skinById(id, skins).id);
  friends?.greet();
  return skinSwitcher.pick(skinById(id, skins)).catch((e) => console.error('[skins] rider failed to load', e));
};

// --- Camera and picture ---
const _head = new THREE.Vector3(), _gaze = new THREE.Quaternion();
const followCam = new FollowCamera(window.innerWidth / window.innerHeight);
const trickFraming = new TrickFraming();
/** Turning harder than this between tricks, the way ahead matters more than the side view */
const TURNS_AWAY = 0.6;
const stageCam = new StageCamera();
const titleDemo = new TitleDemo(skater);
const SEEN = 'anan_skate_seen_opening';
/** Whoever has never been here sees the town at its best, whatever the hour is */
const newcomer = (() => { try { return !localStorage.getItem(SEEN); } catch { return false; } })();
const opening: Opening = new Opening(() => {
  mainMenu.opening = false;
  focusPass.enabled = stage !== null;
});
/** Takes the picture that stood there while loading away, and starts the film. short: nobody is to wait for it */
function raiseCurtain(film: boolean): void {
  const poster = document.getElementById('poster');
  poster?.classList.add('gone');
  setTimeout(() => poster?.remove(), 1200);
  if (!film || state !== 'title' || !mainMenu.isVisible || matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  mainMenu.opening = true;
  focusPass.enabled = false;
  opening.start(newcomer);
  try { localStorage.setItem(SEEN, '1'); } catch { /* seen again next time */ }
  const skip = (e: Event) => {
    for (const kind of ['keydown', 'pointerdown']) window.removeEventListener(kind, skip, { capture: true });
    if (!opening.on) return;
    e.preventDefault();
    e.stopPropagation();
    opening.end();
  };
  for (const kind of ['keydown', 'pointerdown']) window.addEventListener(kind, skip, { capture: true });
}
// Rolling back down a quarter pipe swings the camera behind the rider, which is into the ramp: stop in front of it
followCam.occluder = stageCam.occluder = (from, to) => sightHit(physics.world, from, to);
const { composer, aberration, focusPass, contact, grade, finish } = createComposer(renderer, scene, followCam.camera, skaterModel.group.position);
const reflections = new ReflectionPass(followCam.camera);
composer.addPass(reflections, 1);
const vapour = new VapourPass(followCam.camera, sun, clouds.cube, lightRig.fill);
composer.addPass(vapour, 3);
const motionBlur = new MotionBlurPass(followCam.camera), lens = new LensPass();
composer.addPass(motionBlur, 4);
composer.addPass(lens, 5);
/** Played with thumbs on glass */
const onPhone = isTouch();
const quality = new QualityControl(renderer, composer, sun, { contact, reflections, vapour, lens, finish }, onPhone);

// --- Sound ---
const audio = new AudioManager();
const music = new Music();
const haptics = new Haptics();
const clipCamera = new ClipCamera(canvas, () => audio.tap(music.tap()));
const clips = new ClipRecorder(clipCamera, () => hud.tag('Clip kept: see Pause', 'gold', 2.5));
let rollSound: ReturnType<typeof audio.playRollLoop> = null;
let grindSound: ReturnType<typeof audio.playGrindLoop> = null;
let citySound: ReturnType<typeof audio.playCity> = null;
let truckSound: ReturnType<typeof audio.playGasTruck> = null;
/** One for every vehicle on the road */
let engineSounds: ReturnType<typeof audio.playEngine>[] = [];
/** A key or a click came in: before that a browser plays nothing */
let touched = false;
let lastPush = 'none';
let wasSliding = false;
function stopLoops(): void {
  rollSound?.stop();
  grindSound?.stop();
  rollSound = grindSound = null;
  citySound?.stop();
  citySound = null;
  truckSound?.stop();
  truckSound = null;
  for (const e of engineSounds) e?.stop();
  engineSounds = [];
  music.setAside(0);
}

// --- Effects ---
const sparks = new SparkSystem(scene);
const dust = new Dust(scene);
const wheelMarks = new WheelMarks(scene);
const landingMarks = new LandingMarks(scene, (x, z, fromY) => groundHit(physics.world, x, z, fromY), onPhone ? 10 : 30);
const trickGlow = new TrickGlow(scene);
const _board = new THREE.Vector3();
/** How much the move under way glows: 0 for none, 1 for a special */
let glowing = 0;
const groundShadow = new GroundShadow(scene);
const boardTrail = new BoardTrail(scene);
const cameraShake = new CameraShake();
const timeWarp = new TimeWarp();
const streaks = new SpeedStreaks(document.getElementById('hud')!);
const cover = new ZoneTransition();

// --- Replay of the last trick ---
const tape = new ReplayTape();
const replay = new Replay(tape, skaterModel, new ReplayCamera((from, to) => sightHit(physics.world, from, to)), {
  pop: () => audio.playOlliePop(0.8),
  flip: () => audio.playFlipSwoosh(),
  land: (at) => { audio.playLand(0.7); dust.emit(at.x, at.y, at.z, 8, 0.4, STILL); },
  fall: () => audio.playBail(),
  grinding: (dt, { grinding, feet, yaw, speed }) => {
    if (!grinding) { grindSound?.stop(); grindSound = null; return; }
    sparks.grind(dt, feet.x, feet.y, feet.z, Math.sin(yaw) * speed, Math.cos(yaw) * speed);
    grindSound ??= audio.playGrindLoop();
    grindSound?.update(speed * replay.speed);
  },
});
const shoot = new ClipShoot(clipCamera);

// --- Score and progress ---
const trickSystem = new TrickSystem();
const comboWindow = new ComboWindow();
/** Near misses and tows. The last argument: nothing solid stands between two places on the street */
const cityTricks = new CityTricks(skater, trickSystem, (a, b) => [0.4, 1].every((h) => firstHit(physics.world, { x: a.x, y: h, z: a.z }, { x: b.x, y: h, z: b.z }) === null));
const special = new SpecialMeter();
const style = new StyleRank();
const word = new SignatureWord();
const stats = new StatsTracker();
const run = new ScoreRun();
// Names only: the house scores need none of the models, which GitHub Pages lacks
const boards = new RunBoards(new LocalLeaderboardStore(houseScores(SKINS.filter((s) => s.character))));
trickSystem.worth = (id) => run.pay(id);
const goals = new ChallengeManager(CHALLENGES);
goals.loadCompleted(save.completedChallenges);
goals.loadProgress(save.progress);
const unlockManager = new UnlockManager(save.completedChallenges);
const today = new TodayGoals(save.today);
const wallet = new Wallet(save.purse, save.unlockedBoards);
const book = new TrickBook(save.tricks);
void boards.importShift(save.coffee.best, 0).catch(() => {});
/** What the rider wears, rides and leaves behind them */
function dressUp({ worn, board: deck }: { worn: Worn; board: string }): void {
  const color = gearById(worn.trail)?.color;
  skaterModel.setGear(worn);
  skaterModel.setDeck(deck);
  boardTrail.tint = color === undefined ? null : new THREE.Color(color);
  friends?.greet();
}
dressUp({ worn: wallet.worn, board: save.equippedBoard });
function showMoney(up = false): void {
  hud.setMoney(jd(wallet.balance), up);
  mainMenu.setMoney(jd(wallet.balance));
}
let sessionScore = 0;

const foundGaps = new Set(save.gaps);
const gaps = new GapTracker(GAPS, foundGaps);

// People and pickups live in each region's local space, so they get the skater's position relative to it
const collected = new Set(save.collected);
const population = openWorld.regions.map((region) => ({ region, people: new Pedestrians(), crowd: new Crowd(), pickups: new Collectibles(undefined, collected) }));
// People further than this from the skater stand still, which keeps the per-frame IK cost to nearby regions
const PEOPLE_ACTIVE_RANGE = isTouch() ? 45 : 90;

// --- HUD ---
const minimap = new Minimap();
const hud = new HUD(minimap, onPhone);
const runGoals = new GoalsLayer(save.goals, openWorld.regions, {
  save: () => SaveManager.save(save),
  tag: (text, tone, seconds) => hud.tag(text, tone, seconds),
  sound: (kind) => { if (kind === 'letter') audio.playScoreDing(); else if (kind === 'tape') audio.playGap(); else audio.playSpecial(); },
  burst: (at) => sparks.emit(at.x, at.y, at.z, 70),
  pay: (points) => { run.bonus(points); refreshScore(); hud.say('A-M-M-A-N', { points, big: true, tone: 'special' }); },
  spots: (list) => { minimap.spots = list; },
});
const coffee = new CoffeeLayer(scene, {
  tag: (text, tone, seconds) => hud.tag(text, tone, seconds),
  say: (text, big) => hud.say(text, { big, tone: 'special' }),
  sound: (kind) => { if (kind === 'order') audio.playGap(); else if (kind === 'delivered') audio.playTill(); else if (kind === 'spill') audio.playSpill(); else audio.playTick(); },
  way: (points) => { minimap.way = points; },
  bag: (on) => skaterModel.setBag(on),
  ground: (at) => groundHit(physics.world, at.x, at.z, 3)?.y ?? 0,
  // Shin and chest high, and as wide as a rider
  clear: (a, b) => {
    const long = Math.hypot(b.x - a.x, b.z - a.z) || 1, sx = (b.z - a.z) / long * 0.7, sz = -(b.x - a.x) / long * 0.7;
    return [-1, 0, 1].every((s) => [0.36, 1].every((h) => firstHit(physics.world, { x: a.x + s * sx, y: h, z: a.z + s * sz }, { x: b.x + s * sx, y: h, z: b.z + s * sz }) === null));
  },
  delivered: ({ hot, full, count }) => {
    save.coffee.delivered++;
    SaveManager.save(save);
    goals.onTrickLanded('delivery');
    todayDid({ kind: 'delivery' });
    if (hot) goals.onTrickLanded('delivery_hot');
    if (full) goals.onTrickLanded('delivery_full');
    if (count === 6) goals.onTrickLanded('shift_6');
    checkGoals();
    crowd('cheer');
  },
});
/** On foot the one button always gets the rider back on: the board in reach, or a fresh start on it */
const touch = onPhone ? new TouchControls({ onBoard: () => { const key = riderMode.canMount ? 'KeyE' : 'KeyR'; setKey(key, true); setKey(key, false); } }) : null;
skater.easySpin = onPhone;
document.body.classList.toggle('has-touch', touch !== null);
if (touch) for (const [k, v] of [['Space', 'Jump'], ['J', 'Flip'], ['L', 'Grab'], ['F', 'Grind'], ['K', 'Move'], ['Shift', 'Manual'], ['W', '\u2191'], ['S', '\u2193'], ['A', '\u2190'], ['D', '\u2192']]) keyNames.set(k, v);

/** What the player has managed so far, for the first-run hints */
const did = new Set<string>();
const hints = touch ? new Hints([
  { text: 'Left thumb: push up to roll', done: () => did.has('push') },
  { text: 'Slide it sideways to steer', done: () => did.has('steer') },
  { text: 'Hold [Space], let go to jump', done: () => did.has('ollie') },
  { text: 'Tap [J] for a kickflip', done: () => did.has('flip') },
  { text: 'Slide it down to brake', done: () => did.has('brake') },
  { text: 'Two tricks in a row multiply', done: () => did.has('combo') },
  { text: 'Tap the points to bank them', done: () => did.has('bank') },
  { text: 'Hold [F] near a rail', done: () => did.has('grind') },
  { text: 'In the air, slide sideways to spin', done: () => did.has('spin') },
  { text: '[Shift] rolls on two wheels', done: () => did.has('manual') },
  { text: 'Off a ramp, tap [K] in the air', done: () => did.has('move') },
  { text: 'Hold [J] and flick it a way: another flip', done: () => did.has('flicked') },
  { text: 'Tap [J] and then [L] in one jump', done: () => did.has('chain') },
  { text: 'On a rail, tap [L] to change the grind', done: () => did.has('swap') },
  { text: 'Tap [L] just before a low wall: up and over', done: () => did.has('wallie') },
  { text: 'Flick [L] to the left before a low rail: jump it, the board rolls under', done: () => did.has('hippie') },
  { text: 'Pause to try a two-minute run', done: () => did.has('run') },
], true, 'anan_skate_hints_touch') : new Hints([
  { text: '[W] to push, [A] [D] to steer', done: () => did.has('push') },
  { text: 'Let go and you keep rolling. [C] holds your speed for you', done: () => did.has('cruise') || did.has('ollie') },
  { text: 'Hold [Space], let go to jump', done: () => did.has('ollie') },
  { text: 'Let go of [W] and press [J] for a kickflip. With [W] [A] [S] [D] it is another flip', done: () => did.has('flip') },
  { text: 'Hold [F] beside a rail or ledge to grind, balance with [A] [D]', done: () => did.has('grind') },
  { text: '[Shift] lifts into a manual. Balance with [W] [S]', done: () => did.has('manual') },
  { text: 'Link different tricks before the bar runs out: each one multiplies', done: () => did.has('combo') },
  { text: 'In one jump, press [J] and then [A] + [J] or [L]: two tricks', done: () => did.has('chain') },
  { text: 'On a rail or in a manual, press [L] to change the trick', done: () => did.has('swap') },
  { text: 'Press [L] just before a low wall: up and over', done: () => did.has('wallie') },
  { text: 'Press [A] + [L] before a low rail: jump it, the board rolls under', done: () => did.has('hippie') },
  { text: 'Ride straight up a quarter pipe holding [F] to stop on the edge. Let go to drop back in', done: () => did.has('stall') },
  { text: 'Go up a quarter pipe and press [K] in the air', done: () => did.has('move') },
]);

/** Before the hints: the first two minutes, for who has never skated here */
const firstRide = new FirstRide(did, hints.started || save.bestCombo > 0);
const teaching = () => firstRide.active && settings.values.hints;
const lessonStart = () => ({ ...LESSON_START, y: groundHit(physics.world, LESSON_START.x, LESSON_START.z, 3)?.y ?? 0 });
const lessonMark = new Marker(RING, 0xffc83d, 30);
lessonMark.group.visible = false;
scene.add(lessonMark.group);
/** The step whose place is marked now */
let marked: RideStep | null = null;
function markStep(step: RideStep | null): void {
  if (step === marked) return;
  marked = step;
  lessonMark.group.visible = step?.at !== undefined;
  minimap.way = step?.at ? [step.at, step.at] : [];
  if (step?.at) lessonMark.group.position.set(step.at.x, groundHit(physics.world, step.at.x, step.at.z, 3)?.y ?? 0, step.at.z);
}
/** The lesson goes on, and says what to show */
function teach(dt: number, riding: boolean): string | null {
  const going = teaching() && riding && !run.active && !coffee.shift.active && firstRide.near(_focus);
  if (!going) { markStep(null); return null; }
  const news = firstRide.update(dt, _focus, skater.isAirborne);
  if (news === 'done') { hud.tag('Done', 'green', 1.2); audio.playScoreDing(); }
  if (news === 'finished') {
    const all = firstRide.managed === firstRide.count;
    // The hints go on from what was taught, also in an earlier visit
    for (const id of ['steer', ...FIRST_RIDE.map((s) => s.did)]) if (id) did.add(id);
    hud.say(all ? 'You can skate' : 'Off you go', { big: true, tone: 'special' });
    audio.playSpecial();
    showGoals();
  }
  const step = firstRide.now;
  markStep(step);
  if (step?.at) lessonMark.update(dt, Math.hypot(step.at.x - _focus.x, step.at.z - _focus.z));
  const words = (trickSystem.comboActive && step?.open) || step;
  return words ? `${firstRide.number}/${firstRide.count}: ${touch ? words.thumbs : words.keys}` : null;
}

// --- Screens. One at a time; a screen opened from another goes back to it ---
/** title: the menu over the live city. play: riding. stopped: a menu over the frozen game */
let state: 'title' | 'play' | 'stopped' = 'title';
/** The live picture behind a menu, or null when the game's own picture stands still */
let stage: Stage | null = 'title';
let ready = false;
/** The game has just been kept on this device: to say once, while riding */
let keptNews = false;
let city: ReturnType<typeof createDowntownTraffic> | null = null;
/** What the replay remembers of the cars */
let cars: THREE.Object3D[] = [];

function openFrom(parent: Screen, child: Screen, view: Stage | null = stage): void {
  parent.hide();
  child.show();
  setStage(view);
}

function closeTo(child: Screen): void {
  child.hide();
  if (state === 'title') { mainMenu.show(); setStage('title'); }
  else { pauseMenu.show(); setStage(null); }
}

function setStage(next: Stage | null): void {
  stage = next;
  focusPass.enabled = next !== null;
  if (next) engine.resume();
  else {
    stageCam.release(followCam.camera);
    if (state === 'stopped') engine.pause();
  }
}

function play(): void {
  // The title rider may be in the middle of a flip
  if (state === 'title') placeAt(teaching() && runZone() === zones[0] ? lessonStart() : homeOf(runZone().region));
  for (const s of [mainMenu, pauseMenu, trickList, result, shiftResult]) s.hide();
  state = 'play';
  setStage(null);
  setLight();
  // Keys pressed in the menu, and any held before it, mean nothing now
  releaseKeys();
  input.clear();
  input.capture = true;
  hud.setVisible(true);
  if (touch) {
    touch.setVisible(true);
    catchBack(pause);
    void fillScreen();
    void keepAwake(true);
  }
  music.setAway(false);
  engine.resume();
}

function stop(): void {
  state = 'stopped';
  cityTricks.letGo();
  input.capture = false;
  touch?.setVisible(false);
  void keepAwake(false);
  music.setAway(true);
  stopLoops();
  clips.stop();
  engine.pause();
}

function pause(): void {
  if (state !== 'play' || cover.isActive) return;
  stop();
  pauseMenu.open(stats.getSession(), run.active, coffee.shift.active, teaching(), clips.any, tape.take() !== null);
}

/** Nothing carried over from the skating before: rank, letters, stale tricks */
function freshStart(): void {
  trickSystem.startOver();
  style.reset();
  word.reset();
}

function toTitle(): void {
  dropCombo();
  freshStart();
  music.setIntensity(null);
  run.cancel();
  runGoals.endRun();
  handIn();
  zone = runZone();
  hud.setClock(null);
  setLight();
  placeAt(homeOf(zone.region));
  state = 'title';
  hud.setVisible(false);
  mainMenu.setZone(zone.id);
  mainMenu.show();
  void showRecord();
  setStage('title');
}

async function showRecord(): Promise<void> {
  const [records, today] = await Promise.all([Promise.all(zones.map(async (z) => [z.id, await boards.record(z.id)] as const)), boards.todayRecord()]);
  mainMenu.setRecords({ zones: Object.fromEntries(records), today });
}

/** A daily run brings its own light */
function setLight(): void { timeOfDay.set(run.active && boards.daily ? boards.daily.time : newcomer && settings.values.time === 'auto' ? 'sunset' : settings.values.time); }

/** Puts the rider on the board there, with nothing held over from before */
function placeAt(spot: { x: number; y: number; z: number; yaw: number }, speed = 0): void {
  riderMode.resetToSpawn(spot, spot.yaw, speed);
  ghost.cut();
  friends?.cut();
  tape.cut();
  gaps.forget();
  cityTricks.forget();
  endGrind();
  timeWarp.cancel();
  followCam.hero = false;
  hardCatch = false;
  airTime = 0;
  boardTrail.clear();
  followCam.snap(new THREE.Vector3(spot.x, spot.y + 0.9, spot.z), spot.yaw);
}

/** Behind a cover, to the start spot of a zone */
async function travel(to: (typeof zones)[number], then?: () => void, note = then ? 'Two minutes' : '', spot = homeOf(to.region)): Promise<void> {
  if (cover.isActive) return;
  if (state !== 'title') {
    cashOut();
    play();
  }
  // Nobody rides a tray of coffee through a wall. What was earned so far is kept
  handIn();
  // A run belongs to the part of town it started in
  if (!then && run.active) { dropRun(); hud.tag('Run ended'); }
  hud.setClock(null);
  clips.stop();
  engine.pause();
  await cover.play(to.name, note, () => {
    zone = to;
    safeSpot.set(spot);
    placeAt(spot);
    then?.();
  });
  if (state === 'play') { input.clear(); engine.resume(); }
}

function dropRun(): void {
  run.cancel();
  runGoals.endRun();
  word.reset();
  hud.setClock(null);
  setLight();
  refreshScore();
}

function startRun(daily: DailyPlan | null = null): void {
  const at = daily ? zones.find((z) => z.id === daily.zone)! : runZone();
  void travel(at, () => {
    freshStart();
    special.bail();
    run.start(daily?.twist);
    boards.begin(at.id, daily);
    // A daily run scores by its own rules: no best run to ride against, no letters or targets
    if (!daily) {
      ghost.start(at.id, at.region.offset, riderId(), save.stance, stats.best(at.id).bestRun);
      runGoals.startRun(at.id);
    }
    play();
    if (daily) hud.tag(daily.twist.rule, 'gold', 5);
    engine.pause();
    refreshScore();
  }, daily?.twist.rule);
}

/** The same kind of run once more, where the last one was */
function runAgain(): void {
  if (boards.daily) { startRun(boards.today()); return; }
  zone = zones.find((z) => z.id === boards.zone) ?? zone;
  startRun();
}

/** From the cart the rider stands at, or behind a cover from the one downtown */
function startShift(here: Cart | null): void {
  const begin = (at: Cart) => {
    dropCombo();
    run.cancel();
    runGoals.endRun();
    freshStart();
    coffee.start(at.stand);
    // Facing the first customer, not whatever the cart faces
    if (!here) placeAt({ x: at.stand.x, y: groundHit(physics.world, at.stand.x, at.stand.z, 3)?.y ?? 0, z: at.stand.z, yaw: coffee.heading(at.stand) });
    showGoals();
  };
  if (here) { begin(here); return; }
  const cart = CARTS[0], { x, z } = cart.stand;
  void travel(zones.find((z) => z.id === 'street')!, () => { begin(cart); play(); engine.pause(); }, 'Coffee shift', { x, y: groundHit(physics.world, x, z, 3)?.y ?? 0, z, yaw: cart.yaw - Math.PI / 2 });
}

/** Ends the shift under way, if any, and writes down what it earned */
function handIn(): ShiftResult {
  const was = coffee.shift.active, r = coffee.end();
  if (!was || r.deliveries === 0) return r;
  wallet.earn(r.earned);
  showMoney(true);
  void boards.shift(r.earned, r.deliveries, r.spilled, riderId()).catch(() => {});
  save.coffee.best = Math.max(save.coffee.best, r.earned);
  save.coffee.top = [...save.coffee.top, r.earned].sort((a, b) => b - a).slice(0, 5);
  SaveManager.save(save);
  hud.tag(`Shift over: ${jd(r.earned)} earned`, 'gold', 3);
  return r;
}

function finishShift(): void {
  const best = save.coffee.best, r = handIn();
  hud.setClock(null);
  showGoals();
  stop();
  if (r.earned > best) audio.playCheer();
  shiftResult.open(r, best, save.coffee.top);
}

const zoneChoices = zones.map(({ id, name }) => ({ id, name }));
const pauseMenu = new PauseMenu(places.map(({ id, name }) => ({ id, name })), {
  onResume: play,
  onRun: () => { if (run.active) runAgain(); else startRun(); },
  onEndRun: () => { dropCombo(); dropRun(); play(); },
  onShift: () => { if (!coffee.shift.active) { startShift(null); return; } dropCombo(); play(); finishShift(); },
  onFriend: () => openFriend(pauseMenu),
  onClip: () => { if (!clips.best) return; pauseMenu.hide(); clipScreen.open(clips.best, () => pauseMenu.show()); },
  onReplay: () => { pauseMenu.hide(); if (!openReplay(() => pauseMenu.show())) pauseMenu.show(); },
  onBoards: () => openFrom(pauseMenu, boardsMenu),
  onGoals: () => openFrom(pauseMenu, goalsMenu),
  onCustomize: () => { openFrom(pauseMenu, customizeMenu, 'rider'); void makePortraits(); },
  onShop: () => openFrom(pauseMenu, shopMenu, 'rider'),
  onTricks: () => openFrom(pauseMenu, trickList),
  onLesson: () => {
    if (teaching()) { firstRide.skip(); showGoals(); play(); return; }
    settings.set('hints', true);
    void travel(zones[0], undefined, 'First ride', lessonStart());
    firstRide.restart();
    showGoals();
  },
  onSettings: () => openFrom(pauseMenu, settingsMenu),
  onTravel: (id) => void travel(places.find((z) => z.id === id)!),
  onQuit: () => { pauseMenu.hide(); toTitle(); },
});
const mainMenu = new MainMenu(zoneChoices, zone.id, {
  onPlay: play,
  onRun: () => { play(); startRun(); },
  onDaily: () => { play(); startRun(boards.today()); },
  onShift: () => { play(); startShift(null); },
  onFriend: () => openFriend(mainMenu),
  onBoards: () => openFrom(mainMenu, boardsMenu),
  onGoals: () => openFrom(mainMenu, goalsMenu),
  onCustomize: () => { openFrom(mainMenu, customizeMenu, 'rider'); void makePortraits(); },
  onShop: () => openFrom(mainMenu, shopMenu, 'rider'),
  onTricks: () => openFrom(mainMenu, trickList),
  onSettings: () => openFrom(mainMenu, settingsMenu),
  onZone: (id) => {
    zone = zones.find((z) => z.id === id)!;
    save.startZone = id;
    SaveManager.save(save);
    safeSpot.set(homeOf(zone.region));
    placeAt(homeOf(zone.region));
  },
});
const clipScreen = new ClipScreen();

// --- Riding with a friend ---
const friendRider = new FriendRider(scene, (id) => skinLoader.fresh(skinById(id, skins)));
/** The code this page was opened with, until it is answered */
let invitation = codeIn(location.hash);
/** This side made the link, and can send it again */
let inviter = false;
const showFriend = () => friendScreen.render(friends!.state, invitation !== null, inviter);
friends = new FriendRide(friendRider, () => ({ skin: riderId(), stance: save.stance, deck: save.equippedBoard, worn: wallet.worn }), {
  changed: (now, before) => {
    showFriend();
    if (now === 'riding') hud.tag('Your friend is here', 'green', 3);
    else if (now === 'offline') hud.tag('No internet. Your friend has to wait', 'plain', 3);
    else if (before === 'riding' && now === 'looking') hud.tag('Your friend left', 'plain', 3);
    else if (now === 'blocked') hud.tag('No connection to your friend', 'plain', 3);
  },
  combo: (points) => hud.tag(`Your friend: ${num(points)}`),
});
const friendScreen: FriendScreen = new FriendScreen({
  onInvite: () => { inviter = true; void friends!.start(); keepRide({ code: friends!.code, inviter }); },
  onJoin: () => { const code = invitation!; invitation = null; inviter = false; void friends!.start(code); keepRide({ code, inviter }); },
  onGoTo: goToFriend,
  onStop: () => { friends!.stop(); keepRide(null); },
  onBack: () => closeTo(friendScreen),
  link: () => linkFor(friends!.code, location.href),
});

function openFriend(from: Screen): void {
  showFriend();
  openFrom(from, friendScreen);
}

/** Next to them when there is room, else where they stood */
function goToFriend(): void {
  const at = friendRider.spot;
  if (!at) return;
  const eye = { x: at.x, y: at.y + 1, z: at.z };
  const beside = [1, -1].map((side) => ({ x: at.x + Math.cos(at.yaw) * 2 * side, z: at.z - Math.sin(at.yaw) * 2 * side }))
    .map(({ x, z }) => ({ x, z, y: groundHit(physics.world, x, z, at.y + 1)?.y ?? -99, yaw: at.yaw }))
    .find((p) => Math.abs(p.y - at.y) < 0.6 && sightHit(physics.world, eye, { x: p.x, y: p.y + 1, z: p.z }) === null);
  const spot = beside ?? { ...at, y: groundHit(physics.world, at.x, at.z, at.y + 1)?.y ?? at.y };
  const near = zones.reduce((a, b) => (apart(b, at) < apart(a, at) ? b : a));
  friendScreen.hide();
  if (state === 'title') play();
  void travel(near, undefined, 'To your friend', spot);
}
function apart(z: (typeof zones)[number], at: { x: number; z: number }): number { const h = homeOf(z.region); return Math.hypot(h.x - at.x, h.z - at.z); }

/** Tells the friend how this rider moves, and moves theirs */
function rideAlong(delta: number): void {
  friends!.update(delta, look);
  friendRider.update(delta, followCam.camera.position);
}

/** Set while the replay is on, to where it goes back to */
let afterReplay: (() => void) | null = null;
/** The game's own picture, to return to */
const _shotAt = new THREE.Vector3(), _shotWay = new THREE.Quaternion();
let _shotFov = 60;
const replayScreen: ReplayScreen = new ReplayScreen({
  onPlay: () => { if (replay.ended) replay.seek(replay.take!.from); replay.playing = !replay.playing; },
  onSeek: (time) => { replay.playing = false; replay.seek(time); },
  onSpeed: (speed) => { replay.speed = speed; },
  onView: (view) => { if (view === 'free') replay.camera.takeOver(followCam.camera, replay.middle); else replay.camera.view = view; },
  onTurn: (x, y) => { if (shoot.running) return; replay.camera.takeOver(followCam.camera, replay.middle); replay.camera.turn(x, y); },
  onZoom: (by) => { if (shoot.running) return; replay.camera.takeOver(followCam.camera, replay.middle); replay.camera.zoom(by); },
  onSave: filmReplay,
  onBack: () => {
    if (shoot.running) { shoot.drop(); replayScreen.saving = false; replay.playing = false; return; }
    closeReplay();
  },
}, ClipCamera.kind !== null);

/** False with nothing to show. The game is stopped already */
function openReplay(back: () => void): boolean {
  if (!replay.open(cars)) return false;
  afterReplay = back;
  _shotAt.copy(followCam.camera.position);
  _shotWay.copy(followCam.camera.quaternion);
  _shotFov = followCam.camera.fov;
  boardTrail.clear();
  ghost.hide();
  friendRider.hide();
  hud.setVisible(false);
  replayScreen.open(replay.take!);
  engine.resume();
  return true;
}

function closeReplay(): void {
  const back = afterReplay!, cam = followCam.camera;
  afterReplay = null;
  replayScreen.hide();
  replay.close();
  stopLoops();
  engine.pause();
  hud.setVisible(true);
  // The picture the menu lies over is the one the game stopped on
  cam.position.copy(_shotAt);
  cam.quaternion.copy(_shotWay);
  cam.fov = _shotFov;
  cam.clearViewOffset();
  cam.updateProjectionMatrix();
  const { feet, yaw } = riderMode.pose();
  _focus.set(feet.x, feet.y + 0.9, feet.z);
  shadeGround(feet, yaw);
  city?.follow();
  surround();
  composer.render(1 / 60);
  back();
}

/** Plays it from the start, and makes a video of that */
function filmReplay(): void {
  const { from, links, score } = replay.take!;
  const started = shoot.start(links, score, (clip) => {
    replayScreen.saving = false;
    if (!clip || !afterReplay) return;
    replayScreen.hide();
    stopLoops();
    engine.pause();
    clipScreen.open(clip, () => { replayScreen.show(); engine.resume(); });
  });
  if (!started) return;
  replayScreen.saving = true;
  replay.seek(from);
  replay.playing = true;
}

/** Radians a second round the rider, with the right stick all the way over */
const PAD_TURN = 2;

function updateReplay(delta: number): void {
  const { innerWidth: w, innerHeight: h } = window;
  // The rider in the middle of what the bar leaves free. A video has the whole picture
  if (shoot.running) followCam.camera.clearViewOffset();
  else followCam.camera.setViewOffset(w, h, 0, replayScreen.covered / 2, w, h);
  if (!shoot.running && (pad.look.x !== 0 || pad.look.y !== 0)) {
    replay.camera.takeOver(followCam.camera, replay.middle);
    replay.camera.turn(pad.look.x * PAD_TURN * delta, pad.look.y * PAD_TURN * delta);
  }
  replay.update(delta, followCam.camera);
  const { look } = replay;
  _focus.copy(look.feet).setY(look.feet.y + 0.9);
  shadeGround(look.feet, look.yaw);
  const step = replay.playing ? delta * replay.speed : 0;
  dust.update(step);
  sparks.update(step);
  if (!replay.playing) { grindSound?.stop(); grindSound = null; }
  city?.follow();
  surround();
  replayScreen.update(replay.time, replay.playing, replay.speed, replay.camera.view);
}
const settingsMenu = new SettingsMenu(settings, () => closeTo(settingsMenu), () => haptics.feel('big'));
const goalsMenu = new GoalsMenu([...zoneChoices, { id: TOWN, name: 'Around town' }], goals, gaps, save.goals, today, () => closeTo(goalsMenu));
const boardsMenu = new BoardsMenu(zoneChoices, { store: boards.store, here: () => runZone().id, today: () => boards.today(), riderName: (id) => SKINS.find((s) => s.id === id)?.name ?? '' }, () => closeTo(boardsMenu));
/** Opened with T while riding, it goes straight back to riding */
let listFromRide = false;
const trickList: TrickList = new TrickList(() => {
  if (!listFromRide) { closeTo(trickList); return; }
  listFromRide = false;
  play();
}, onPhone, () => book.landed);
const result = new ResultScreen({ onAgain: () => { result.hide(); runAgain(); }, onDone: play, onTag: (text) => boards.rename(text) });

const shiftResult = new ShiftScreen({ onAgain: () => { shiftResult.hide(); startShift(null); }, onDone: play });
const customizeMenu = new CustomizeMenu(customization, () => skaterModel.setBodyColor(customization.getStyle().shirtColor));
customizeMenu.setOnClose(() => closeTo(customizeMenu));
if (skins.length > 1) {
  customizeMenu.addSkinRow(skins, skinById(save.skin, skins).id, (id) => skinSwitcher.swap(skinById(id, skins), () => {
    skater.rider = tuningOf(id);
    save.skin = id;
    SaveManager.save(save);
    friends?.greet();
  }).catch(() => false));
} else customizeMenu.showRider(skins[0]);
customizeMenu.addDeckRow(DECKS, () => save.unlockedBoards, save.equippedBoard, (id) => {
  save.equippedBoard = id;
  SaveManager.save(save);
  skaterModel.setDeck(id);
  friends?.greet();
});
customizeMenu.addStanceToggle(save.stance, (stance) => {
  save.stance = stance;
  SaveManager.save(save);
  skaterModel.setStance(stance);
  friends?.greet();
});
if (onPhone) customizeMenu.splitParts();
const shopMenu: ShopMenu = new ShopMenu(wallet, {
  show: dressUp,
  board: () => save.equippedBoard,
  ride: (id) => { save.equippedBoard = id; },
  changed: (bought) => {
    if (bought) audio.playTill();
    SaveManager.save(save);
    customizeMenu.refreshDecks(save.equippedBoard);
    showMoney();
  },
}, () => closeTo(shopMenu), onPhone);
showMoney();
let portraitsMade = false;
async function makePortraits(): Promise<void> {
  if (portraitsMade || skins.length < 2) return;
  portraitsMade = true;
  const there = await Promise.all(skins.map((s) => skinLoader.has(s)));
  // Without internet some may be missing: looked for again the next time
  portraitsMade = there.every(Boolean);
  const items = await Promise.all(skins.filter((_, i) => there[i]).map(async (s) => ({ id: s.id, root: await skinLoader.fresh(s) })));
  for (const [id, url] of renderPortraits(items)) customizeMenu.setSkinPortrait(id, url);
}

// --- Loading ---
const skinReady = pickSkin(save.skin);
Promise.all([
  openWorld.load((done, total) => mainMenu.setLoading(done, total + 1)).then(() => {
    physics.refresh();
    openWorld.bake();
    const lines = mergeGrindPaths(openWorld.grindPaths());
    for (const grindPath of lines) grindDetector.register({ grindPath });
    minimap.setWorld(WORLD_LIMITS, mapShapes(physics.world), lines.map(({ start, end }) => ({ x0: start.x, z0: start.z, x1: end.x, z1: end.z })));
    // After the map is drawn and the scenery merged: these move
    city = createDowntownTraffic(physics.world, (id) => library.instance(id));
    cityTricks.traffic = city.traffic;
    cars = city.traffic.vehicles.map((v) => v.vehicle.mesh);
    scene.add(...city.meshes);
    vehicleLights = new VehicleLights(city.traffic.vehicles);
    lamps = new Lamps(openWorld.lampHeads(), openWorld.floods());
    scene.add(lamps.group);
    vapour.lamps = lamps.lights;
    setLight();
    for (const r of openWorld.regions) void createMurals(r.zone.config.id).then((m) => r.root.add(m));
    for (const p of population) {
      p.people.lights = city.signals;
      const { x, y, z } = p.region.offset;
      p.people.ground = (ax, az, fromY) => { const hit = groundHit(physics.world, ax + x, az + z, fromY + y); return hit && { y: hit.y - y }; };
      if (p.region.zone.people) p.people.spawn(p.region.root, p.region.zone.people);
      if (p.region.zone.crowd) p.crowd.spawn(p.region.root, p.region.zone.crowd, onPhone);
      if (p.region.zone.pickups) p.pickups.spawn(p.region.root, p.region.zone.pickups);
    }
    placeAt(homeOf(zone.region));
  }),
  skinReady,
  loadScans(onPhone),
]).then(async () => {
  // The materials of the other parts of town too, or arriving there stops the game for seconds. Made for the picture the composer draws into
  renderer.setRenderTarget(composer.inputBuffer);
  const made = renderer.compileAsync(scene, followCam.camera);
  renderer.setRenderTarget(null);
  await made;
  // The first picture of the whole town stops everything while its materials are made, seconds of it on a slow computer: still loading
  for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  ready = true;
  mainMenu.setLoading(1, 1);
  const friendly = invitation || keptRide() !== null;
  raiseCurtain(!friendly);
  if (invitation) {
    // Kept out of the address, or a reload would ask again
    history.replaceState(history.state, '', location.pathname + location.search);
    if (mainMenu.isVisible) openFriend(mainMenu);
  } else {
    const ride = keptRide();
    if (ride) {
      inviter = ride.inviter;
      void friends!.start(ride.code);
      if (mainMenu.isVisible) openFriend(mainMenu);
    }
  }
  // Once the title has settled: most of it comes straight out of the browser's cache
  setTimeout(() => void keepForOffline([assetUrl('models/skater.fbx'), ...skins.flatMap((s) => (s.character ? [kitUrl(`people/${s.character}`)] : []))]).then((news) => { keptNews = news; }), 5000);
}).catch((e) => console.error('[boot] the city failed to load', e));

// --- Riding: state that lasts a trick ---
/** Metres per second into something, from which it is heard */
const BUMP_HEARD = 2;
/** The last flip was caught with a freeze */
let hardCatch = false;
let grindDistance = 0;
/** Metres per second on the readout */
let shownSpeed = 0;
/** The wall round the town stops riders by itself. This only catches who jumps it, just inside its face */
const EDGE_OVER = 0.5;
let airTime = 0;
/** Seconds in the air since the last trick was finished */
let settled = 0;
/** Seconds in the air worth a mention */
const BIG_AIR = 1.3;

const _gazeAt = new THREE.Vector3();
/** Metres up from which a wall ends a jump rather than stopping it */
const OFF_GROUND = 0.45;
const _focus = new THREE.Vector3(), _middle = new THREE.Vector3();
/** Where the gas seller's tune comes from */
const _horn = new THREE.Vector3(), _look = new THREE.Vector3();
/** How often the walls beside the rider are looked for, seconds, and how far */
const WALLS_EVERY = 0.2, WALLS_TO = 22;
let wallsIn = 0;
/** Which ear hears something at this place */
const panTo = (x: number, z: number): number => panOf(x - _focus.x, z - _focus.z, _look.x, _look.z);
/** The nearest wall to one side of the camera, metres */
function wallBeside(side: 1 | -1): number | null {
  const from = { x: _focus.x, y: _focus.y + 1.2, z: _focus.z };
  const found = [-0.5, 0, 0.5].map((ahead) => firstHit(physics.world, from, { x: from.x + (-_look.z * side + _look.x * ahead) * WALLS_TO, y: from.y, z: from.z + (_look.x * side + _look.z * ahead) * WALLS_TO })).filter((d): d is number => d !== null);
  return found.length ? Math.min(...found) : null;
}
/** Points for every metre ground and every second of a manual, on top of the trick itself */
const GRIND_METRE = 30;
const MANUAL_SECOND = 120;
const STALL_SECOND = 260;
/** Each revert leaves this much of the time a combo stays open */
const REVERT_TIRES = 0.8;

/** Room kept between a vehicle and the middle of the rider, and the speed at which its nose knocks them down */
const RIDER_WIDTH = 0.32;
const KNOCKED_DOWN = 2;

const _local = new THREE.Vector3();
const _takeoff = new THREE.Vector3();

function readInput(flipHeld: string | null, stall: string | null): SkaterInput {
  const rolling = skater.isGrounded && skater.manualTrick === null && skater.grindType === null;
  return {
    flipHeld, stall,
    wallHeld: input.isDown('KeyF'),
    // Balancing and landings read down as it is; rolling along it may only be the way to a trick
    forward: touch && rolling ? touch.pushes && !touch.brakes : input.isDown('KeyW'),
    backward: touch && rolling ? touch.brakes : input.isDown('KeyS'),
    steer: touch ? touch.steer : pad.steer, left: input.isDown('KeyA'), right: input.isDown('KeyD'),
    ollieHeld: input.isDown('Space'), spinLeft: input.isDown('KeyQ'), spinRight: input.isDown('KeyE'),
  };
}

/** Lets go of any grind line, after a bail or a zone switch */
function endGrind(): void {
  skater.setGrinding(null);
  grindDetector.release();
  grindDistance = 0;
  grindSound?.stop();
  grindSound = null;
}

function dropCombo(): void {
  trickSystem.bail();
  runGoals.dropped();
  hud.updateCombo([], 0, 0, null);
}

const BAIL_WORDS: Record<BailReason, string> = { unfinished: 'Trick not finished', grab: 'Still holding the grab', crooked: 'Landed crooked', drop: 'Too big a drop', wall: 'Hit too hard', manual: 'Lost balance' };

/** Rider and board separate; the combo is lost. A wall hit passes the speed it was hit at */
function bail(reason: BailReason, impactSpeed?: number, why = BAIL_WORDS[reason]): void {
  tape.ended('fall');
  riderMode.bail(reason, impactSpeed);
  cityTricks.forget();
  endGrind();
  dropCombo();
  special.bail(skater.rider.meterKept);
  style.bail();
  hud.say(touch ? why : 'Bail', { tone: 'bail' });
  audio.playBail();
  haptics.feel('fall');
  cameraShake.trigger(0.4);
  timeWarp.cancel();
  followCam.hero = false;
  hardCatch = false;
  airTime = 0;
  if (crowd('flinch') > 0) audio.playGasp();
  stats.onBail();
  run.onBail();
  gaps.forget();
  coffee.spill();
}

/** Back to the last flat ground the rider rolled over; an open combo is lost. After a fall at the speed they came with, for another go at the same thing */
function retry(): void {
  const { spot } = safeSpot, again = riderMode.mode === 'bailing';
  dropCombo();
  placeAt(spot, again ? spot.speed : 0);
}

/** Seconds into a fall before a thumb still at a trick can start the next try */
const FALL_SEEN = 0.5;
let fallen = 0;

/** Something a goal of the day may count */
function todayDid(deed: Deed): void {
  if (teaching()) return;
  for (const g of today.did(deed)) {
    hud.tag(`Goal of the day: JD ${g.pays}`, 'green', 3);
    wallet.earn(g.pays);
    SaveManager.save(save);
    showMoney(true);
    audio.playSpecial();
  }
}

/** People near the rider react; returns how many */
function crowd(kind: Reaction): number {
  return population.reduce((n, p) => { _local.copy(skater.position).sub(p.region.offset); return n + p.people.react(kind, _local) + p.crowd.react(kind, _local); }, 0);
}

/** Where the board is going, metres a second */
const boardGoing = () => ({ x: Math.sin(skater.yaw) * skater.speed, z: Math.cos(skater.yaw) * skater.speed });

/** The weight of a clean landing: every level adds to the one below */
function landWith(level: ImpactLevel, perfect = false): void {
  haptics.feel(level === 'small' ? 'land' : level === 'medium' ? 'heavy' : 'big');
  audio.playLand(level === 'small' ? 0.35 + 0.4 * skater.shock : level === 'medium' ? 1 : 1.3);
  cameraShake.trigger(level === 'small' ? 0.04 + 0.1 * skater.shock : 0.22);
  const f = skater.feet;
  dust.emit(f.x, f.y, f.z, level === 'small' ? 5 : 16, level === 'small' ? skater.shock * 0.5 : 0.8, boardGoing());
  const wasSpecial = glowing === 1;
  glowing = 0;
  if (level === 'small') return;
  if (!skater.wading) {
    const lie = { at: f, yaw: skater.yaw, pitch: skater.slopePitch, roll: skater.slopeRoll };
    landingMarks.burst(lie, level, perfect || wasSpecial);
    if (wasSpecial) landingMarks.paint(lie);
  }
  followCam.kick();
  // Not twice in one air: a hard catch already had its freeze
  if (!hardCatch) timeWarp.freeze();
  if (level === 'big') { crowd('cheer'); audio.playCheer(); }
  else crowd('watch');
}

/** Goals, stats and the name on screen for every newly landed trick */
function reportLanded(big = false): void {
  for (const t of trickSystem.consumeLanded()) {
    const signature = isSignature(t.ids[0]);
    for (const id of t.ids) { goals.onTrickLanded(id); if (id === 'wallie') did.add('wallie'); if (id.startsWith('hippie')) did.add('hippie'); }
    todayDid({ kind: 'trick', ids: t.ids });
    if (signature) goals.onTrickLanded('signature');
    if (/_[23]$/.test(t.ids[0])) goals.onTrickLanded('double');
    stats.onTrickLanded();
    style.land(t.ids[0], t.points);
    if (book.add(t.ids[0])) {
      wallet.earn(NEW_TRICK_PAYS);
      showMoney(true);
      hud.tag(`New trick: ${trickName(t.ids[0])}, JD ${NEW_TRICK_PAYS}`, 'green', 2.5);
    }
    if (signature && word.land(t.ids[0], run.active) && word.held) { hud.tag(`${WORD}: special is on the house`, 'gold', 3); audio.playSpecial(); }
    runGoals.landed(t, skater.position, zone.id);
    // A stall or a grind may have earned a fraction more already
    hud.say(t.name, { points: Math.round(t.points), stale: t.stale, big: big || signature, tone: signature ? 'special' : undefined });
    checkGoals();
  }
}

/** Goals finished just now, the boards they earn, and the list on screen */
function checkGoals(): void {
  const done = goals.consumeCompleted();
  for (const g of done) hud.tag(`Goal done: ${g.name}, JD ${GOAL_PAYS}`, 'green', 3);
  if (done.length) { wallet.earn(done.length * GOAL_PAYS); showMoney(true); }
  if (done.length) audio.playSpecial();
  const won = newlyUnlocked({ completed: goals.completedIds, allChallenges: CHALLENGES.map((c) => c.id), bestCombo: save.bestCombo, owned: save.unlockedBoards });
  for (const id of won) {
    save.unlockedBoards.push(id);
    hud.tag(`New board: ${deckById(id).name}`, 'gold', 3.5);
    customizeMenu.refreshDecks();
  }
  if (done.length || won.length) {
    save.completedChallenges = goals.completedIds;
    unlockManager.updateCompleted(goals.completedIds);
    save.unlockedZones = unlockManager.unlockedZones;
  }
  save.progress = goals.unfinished;
  SaveManager.save(save);
  showGoals();
}

function showGoals(): void {
  if (teaching()) { hud.setGoals([]); return; }
  const open = goals.getForZone(coffee.shift.active ? TOWN : zone.id).filter((g) => !goals.isCompleted(g.id)).map((g) => ({ id: g.id, text: g.description, progress: goals.getProgress(g.id), target: g.target, combo: g.type === 'combo_score' }));
  // One big combo to aim for at a time: the next one up
  const combos = open.filter((g) => g.combo).sort((a, b) => a.target - b.target).slice(1);
  // One far above the best so far waits behind what is in reach
  const far = (g: (typeof open)[number]) => Number(g.combo && g.target > Math.max(2000, save.bestCombo * 3));
  const list = open.filter((g) => !combos.includes(g)).sort((a, b) => far(a) - far(b) || b.progress / b.target - a.progress / a.target);
  // One of the day's among them, first when it has just moved: a phone shows only the first
  const left = today.list.filter((t) => !t.done), day = left.find((t) => t.goal.id === today.lately) ?? left[0];
  if (day) list.splice(day.goal.id === today.lately ? 0 : 1, 0, { id: `today_${day.goal.id}`, text: `Today: ${day.goal.text}`, progress: day.progress, target: day.goal.target, combo: false });
  // And a trick never landed yet, with its keys, so there is always something new to go for
  const fresh = book.next();
  if (fresh) list.splice(2, 0, { id: `book_${fresh.id}`, text: `New to you: ${fresh.name} (${fresh.keys})`, progress: 0, target: 1, combo: false });
  hud.setGoals(list);
}

function refreshScore(): void { hud.updateScore(run.active ? run.current.score : sessionScore); }

function announceSpecial(wasReady: boolean): void {
  if (special.ready && !wasReady) { hud.tag(touch ? 'Special ready: Move' : `Special ready: press ${keyNames.get('K') ?? 'K'}`, 'gold'); audio.playSpecial(); }
}

function cashOut(): void {
  if (!trickSystem.comboActive) return;
  const links = trickSystem.comboChain.length;
  const wasReady = special.ready;
  // A signature move does not pay for the next one
  special.bank(trickSystem.comboIds.filter((id) => !isSignature(id)), skater.rider.flow);
  announceSpecial(wasReady);
  const score = trickSystem.cashOut(style.bonus);
  runGoals.banked();
  hud.updateCombo([], 0, 0, null);
  if (score <= 0) return;
  // On a shift a combo is a tip already
  if (coffee.shift.active) coffee.combo(score);
  else if (wallet.combo(score) > 0) showMoney(true);
  sessionScore += score;
  run.onCombo(score, links);
  clips.banked(links, score);
  tape.ended('combo', links, score);
  friends?.combo(score);
  refreshScore();
  if (links > 1) {
    hud.say(`${links} trick combo`, { points: score });
    did.add('combo');
  }
  stats.onComboCashed(score);
  audio.playScoreDing();
  cameraShake.trigger(0.08);
  // A daily run pays by its own rules, so its combos stay off the records
  const plain = !(run.active && boards.daily);
  if (plain && zones.includes(zone)) void boards.combo(zone.id, score, links, riderId()).catch(() => {});
  // The very first score in a zone beats nothing, so it is not announced
  if (plain && stats.record(zone.id, 'bestCombo', score)) hud.tag(`Best combo in ${zone.name}`, 'gold');
  save.highScore = Math.max(save.highScore, sessionScore);
  save.bestCombo = Math.max(save.bestCombo, score);
  SaveManager.save(save);
  goals.onComboCashed(score);
  todayDid({ kind: 'combo', score, links });
  checkGoals();
}

function finishRun(): void {
  const r = run.finish();
  if (!r) return;
  word.reset();
  const { zone: at, daily } = boards, best = stats.best(at).bestRun;
  if (daily) { ghost.hide(); todayDid({ kind: 'daily_run' }); SaveManager.save(save); }
  else {
    stats.record(at, 'bestRun', r.score);
    ghost.finish(r.score);
    runGoals.finishRun(at, r.score);
  }
  hud.setClock(null);
  refreshScore();
  stop();
  if (!daily && r.score > best) audio.playCheer();
  result.open(daily ? 'Daily run' : zones.find((z) => z.id === at)!.name, r, daily ? null : standing(at, r.score));
  boards.finish(r, riderId()).then((p) => result.setPlace(p, boards.tag.value)).catch(() => {});
}

/** The rider on screen, for the boards */
function riderId(): string { return skinById(save.skin, skins).id; }

const TRICK_KEYS = ['Space', 'KeyJ', 'KeyL', 'KeyF', 'KeyK', 'ShiftLeft'];
/** Seconds since one of those was down, and when a phone's rider counts as only rolling */
let idle = 0;
const IDLE_RAMP = 4;

/** Milliseconds between two hints that a jump was too low for another flip */
const LOW_EVERY = 8000;
let lowSaid = -LOW_EVERY;

/** One step on the board: tricks, grinds, landings, bails */
function ride(delta: number): void {
  const presses = readTricks(touch?.tricks(input) ?? input);
  // On the ground J charges and flips on release (in Skater); in the air it flips at once
  // J again in the middle of a flip adds a turn
  if (presses.flip && skater.isAirborne) {
    const flipped = skater.pressFlip(presses.flip, presses.aimed);
    if (flipped === 'now') { audio.playFlipSwoosh(); did.add('flip'); }
    else if (flipped === 'next') did.add('chain');
    // It comes off the ground instead: say why, now and then
    else if (flipped === 'later' && performance.now() > lowSaid + LOW_EVERY) { lowSaid = performance.now(); hud.tag('Jump too low, hold longer'); }
  }
  if (presses.move) skater.pressMove(special.ready, presses.move.twist, presses.move.forward);
  // On a rail and on two wheels L changes one trick into another
  const railed = skater.grindType !== null || skater.manualTrick !== null;
  if (presses.swap && railed) {
    if (skater.swapGrind(presses.swap.to) || skater.pivot()) { audio.playCatch(); haptics.feel('catch'); did.add('swap'); }
  } else if (presses.step && skater.isGrounded) { if (skater.startStep(presses.step)) { audio.playOlliePop(); haptics.feel('pop'); did.add('step'); } }
  else if (presses.grab) skater.pressGrab(presses.grab);
  if (presses.grabReleased) skater.releaseGrab();
  // Shift lifts into a manual and sets it down again, or reverts on a quarter pipe
  skater.manualLevel = trickSystem.manualsInCombo;
  if (presses.manual) skater.pressShift(presses.manual);
  // Q and E spin in the air; on the ground the same turn is a revert, and on two wheels a pivot
  if (skater.isGrounded && (input.justPressed('KeyQ') || input.justPressed('KeyE')) && !skater.pivot()) skater.pressShift('revert');
  const wasGrounded = skater.isGrounded;
  _takeoff.copy(skater.position).sub(zone.region.offset);
  skater.chest = skaterModel.chestSide > 0 ? 1 : -1;
  skater.update(delta, readInput(presses.flipHeld, presses.stall));
  if (skater.consumeFlipPop()) { audio.playOlliePop(); haptics.feel('pop'); audio.playFlipSwoosh(); did.add('flip'); }
  if (skater.consumeChained()) audio.playFlipSwoosh();
  if (wasGrounded && skater.isAirborne && input.justReleased('Space')) { audio.playOlliePop(); haptics.feel('pop'); did.add('ollie'); }
  if (wasGrounded && skater.isAirborne) gaps.leave(_takeoff.x, _takeoff.z);
  const sliding = Math.abs(skater.powerslide) > 0.4;
  if (sliding && !wasSliding) audio.playSlide();
  wasSliding = sliding;
  const pushing = skater.pushState.phase;
  if (pushing === 'contact' && lastPush !== 'contact') audio.playPush();
  lastPush = pushing;
  if (skater.speed > 4) did.add('push');
  if (touch) {
    // One push up is enough: the rider keeps rolling, and the thumb is free to steer and pick tricks. Down brakes
    if (skater.speed > 4.5 && skater.isGrounded && !skater.cruising && touch.pushes) skater.toggleCruise();
    if (skater.speed > 3 && Math.abs(touch.steer) > 0.2) did.add('steer');
    if (skater.isAirborne && (input.isDown('KeyQ') || input.isDown('KeyE'))) did.add('spin');
    if (run.active) did.add('run');
    if (touch.flicking) did.add('flicked');
    if (skater.braking && skater.speed > 1) did.add('brake');
  }
  if (skater.manualTrick !== null) did.add('manual');
  airTime = skater.isAirborne ? airTime + delta : airTime;
  if (skater.isAirborne) settled = skater.trick === 'none' || skater.trick === 'ollie' ? settled + delta : 0;

  const move = skater.consumeMove();
  if (move === 'short') hud.tag('Needs more air');
  else if (move) {
    audio.playFlipSwoosh();
    did.add('move');
    glowing = move.signature ? 1 : 0.45;
    if (move.signature) { special.spend(); audio.playSpecial(); }
  }

  // --- Catches and big moments ---
  const caught = skater.consumeCatch();
  if (caught) {
    audio.playCatch();
    haptics.feel('catch');
    hardCatch = settings.values.slowMotion && trickSystem.multiplierWith(caught) >= HARD_COMBO;
    if (hardCatch) timeWarp.freeze();
  }
  if (skater.consumeBigMoment() && !skater.floats && settings.values.slowMotion && timeWarp.slow()) {
    // Already looking down at the landing: dropping below the rider from there would be a lurch
    followCam.hero = !skater.overLanding && settings.values.trickCamera;
    crowd('watch');
  }
  // The low shot belongs to the top; on the way down the landing matters more
  if (skater.isGrounded || skater.overLanding) followCam.hero = false;
  // Off something huge the way down matters more than the pose
  followCam.dive = skater.floats;
  followCam.drop = skater.overLanding && !skater.floats;

  // --- The street: a tow behind a vehicle, and going close past vehicles and people ---
  const street = cityTricks.ride(delta, { hold: input.isDown('KeyF') && !grindDetector.isGrinding, pop: input.isDown('Space'), left: input.isDown('KeyA'), right: input.isDown('KeyD') }, wasGrounded, population.flatMap((p) => p.people.spots(p.region.offset)));
  if (street.grabbed) {
    audio.playCatch();
    haptics.feel('catch');
    did.add('skitch');
    if (coffee.shift.active) { goals.onTrickLanded('coffee_tow'); checkGoals(); }
  }
  if (street.slung) { audio.playOlliePop(); haptics.feel('pop'); did.add('ollie'); }
  // Off a tow counts from where it was let go
  if (skater.towing) gaps.leave(skater.position.x - zone.region.offset.x, skater.position.z - zone.region.offset.z);

  // --- Grinds: the direction held when locking on picks the grind ---
  const wasGrinding = grindDetector.isGrinding;
  // Popped off the rail with Space or J
  if (wasGrinding && skater.grindType === null) grindDetector.release();
  const grind = grindDetector.update(skater.feet, input.isDown('KeyF') && !skater.lipBound && !skater.stallTrick && !skater.towing, delta, { yaw: skater.yaw, speed: skater.speed, ready: skater.readyToGrind });
  if (grind) {
    if (wasGrinding) skater.rideRail(grind.position, grind.yaw);
    else skater.startGrind(presses.grind ?? 'fifty_fifty', grind);
    if (wasGrinding) trickSystem.extend(skater.speed * delta * GRIND_METRE);
    grindDistance += skater.speed * delta;
    sparks.grind(delta, grind.position.x, grind.position.y, grind.position.z, Math.sin(skater.yaw) * skater.speed, Math.cos(skater.yaw) * skater.speed);
    grindSound ??= audio.playGrindLoop();
    grindSound?.update(skater.speed);
    // Off a rail counts from where the rail was left
    gaps.leave(skater.position.x - zone.region.offset.x, skater.position.z - zone.region.offset.z);
    did.add('grind');
  } else {
    if (wasGrinding && grindDistance > 0) {
      goals.onGrindDistance(grindDistance);
      todayDid({ kind: 'grind', metres: grindDistance });
      grindDistance = 0;
      checkGoals();
    }
    if (skater.grindType !== null) skater.leaveRail();
    grindSound?.stop();
    grindSound = null;
  }

  // --- Bails: botched landings, hard wall hits, lost balance ---
  const wallHit = skater.consumeWallHit();
  // Whoever is still finding the stick only stops at a wall
  const learning = settings.values.hints && (teaching() || (touch !== null && hints.early));
  const wallBail = wallHit && !learning ? judgeWallHit(wallHit.before, wallHit.after, skater.rider, skater.isAirborne && skater.feet.y - (groundHit(physics.world, skater.feet.x, skater.feet.z, skater.feet.y + 0.1)?.y ?? 0) > OFF_GROUND) : null;
  if (wallHit && !wallBail && wallHit.before > BUMP_HEARD && wallHit.after < wallHit.before * 0.5) audio.playLand(Math.min(1, wallHit.before / 9));
  if (wallHit && wallBail) bail(wallBail, wallHit.before);
  else if (skater.consumeManualFail()) bail('manual');
  else if (skater.consumeGrindFail() || street.lost) bail('crooked', undefined, BAIL_WORDS.manual);
  else {
    const landing = skater.consumeLanding();
    if (landing) {
      const verdict = judgeLanding(landing.snapshot, skater.rider);
      // A first flip pressed too late is let off, and says so
      if (!verdict.clean && learning && verdict.reason === 'unfinished') { skater.landClean(0); hud.say('Flip sooner'); }
      else if (!verdict.clean) bail(verdict.reason);
      else land(landing);
    }
    if (skater.wallRiding) trickSystem.extend(skater.speed * delta * GRIND_METRE);
    if (skater.manualTrick !== null && trickSystem.comboActive) trickSystem.extend(delta * MANUAL_SECOND);
    for (const id of skater.consumeStarted()) {
      trickSystem.landTrick(id);
      if (id === 'revert' || id === 'pivot') audio.playSlide();
      if (!isStall(id)) continue;
      did.add('stall');
      audio.playLand(0.6);
      sparks.emit(skater.feet.x, skater.feet.y, skater.feet.z, 8);
    }
    if (skater.stallTrick !== null) trickSystem.extend(delta * STALL_SECOND);
  }
  // Only plain riding runs the combo down, and then it is banked
  // With thumbs only, a half-pipe rolls on by itself: up and down it with no trick for a while is plain riding too
  idle = TRICK_KEYS.some((k) => input.isDown(k)) ? 0 : idle + delta;
  const linking = ((skater.isAirborne || skater.onRamp) && !(touch && idle > IDLE_RAMP)) || skater.grindType !== null || skater.manualTrick !== null || skater.stallTrick !== null || cityTricks.linking || street.passed || sliding;
  // Crouched for the next pop the time runs at half speed. Turning on the spot holds a combo for less each time
  const window = skater.rider.flow * (marked?.slow ?? 1) * REVERT_TIRES ** trickSystem.revertsInCombo;
  if (comboWindow.update(skater.crouched ? delta / 2 : delta, trickSystem.comboActive, linking, window)) cashOut();
  hud.setPick(skater.framingCue === 'charge' && presses.flipHeld ? trickName(presses.flipHeld) : null);
  special.update(delta, trickSystem.comboActive);
  safeSpot.update(delta, skater);
  Object.assign(skater.home, safeSpot.spot);
}

function land(landing: NonNullable<ReturnType<Skater['consumeLanding']>>): void {
  const fakieBefore = landing.fromFakie;
  const airTurn = landing.airTurn === 0 ? null : landing.airTurn * skater.chest > 0 ? 'Frontside' : 'Backside';
  const quality = landingQuality(landing.snapshot, { tricks: landing.airTricks.length, halfTurns: (airTurn ? 0 : landing.halfTurns) + landing.moveTurns, settled }, skater.rider);
  if (trickSystem.landAir({ ...landing, airTurn }, fakieBefore, quality).length > 0) showQuality(quality);
  skater.landClean(landing.halfTurns + landing.moveTurns);
  clearGaps();
  if (landing.airTricks.length > 1) hud.tag(`${landing.airTricks.length} tricks in one jump`, 'gold');
  const level = landingLevel(landing, trickSystem.comboMultiplier);
  landWith(level, quality === 'perfect');
  if (level === 'big') reportLanded(true);
  hardCatch = false;
  if (airTime > BIG_AIR && !touch) hud.tag(`${airTime.toFixed(1)} seconds of air`);
  airTime = 0;
  if (skater.fakie !== fakieBefore && !touch) hud.tag(skater.fakie ? 'Fakie' : 'Regular');
}

/** One word for a landing that was better or worse than clean */
function showQuality(quality: LandingQuality): void {
  if (quality === 'clean') return;
  const perfect = quality === 'perfect', wasReady = special.ready;
  if (perfect || !touch) hud.tag(perfect ? 'Perfect' : 'Sketchy', perfect ? 'gold' : 'plain', 1);
  audio.playLandingQuality(perfect);
  if (perfect) { special.perfect(); todayDid({ kind: 'perfect' }); }
  announceSpecial(wasReady);
}

/** Named jumps cleared by the air that just ended: they join the combo as a trick of their own */
function clearGaps(): void {
  const at = _takeoff.copy(skater.position).sub(zone.region.offset);
  for (const { gap, first } of gaps.land(zone.id, at.x, at.z)) {
    trickSystem.landTrick(`gap_${gap.id}`, { name: gap.name, points: gap.points });
    audio.playGap();
    todayDid({ kind: 'gap' });
    if (!first) continue;
    hud.tag(`New gap: ${gap.name}`, 'gold', 3);
    save.gaps = [...foundGaps];
    SaveManager.save(save);
    goals.onGap(gaps.foundIn(zone.id));
  }
}

/** The rider as last drawn, for the ghost to write down */
let look: SkaterAnimState;

/** Moves the visible rider and board to where the physics has them */
function drawRider(delta: number, pose: ReturnType<RiderMode['pose']>): void {
  const riding = riderMode.mode === 'riding';
  look = {
    mode: riderMode.mode, feet: pose.feet, yaw: pose.yaw,
    speed: skater.speed, maxSpeed: skater.maxSpeed, isGrounded: skater.isGrounded, shock: skater.shock,
    trick: skater.trick, trickProgress: skater.trickProgress, somersault: skater.somersault, pushState: skater.pushState,
    turn: skater.turnInput, braking: skater.braking,
    grinding: riding && (skater.stallTrick !== null || grindDetector.isGrinding || skater.towing), grindType: skater.stallTrick ?? skater.grindType, vertAir: skater.vertAir, powerslide: skater.powerslide,
    crouch: skater.crouch, airTuck: skater.airTuck, manualBalance: skater.manualBalance, grindBalance: skater.grindBalance ?? skater.stallBalance ?? cityTricks.needle, spinAngle: skater.spinAngle, fakie: skater.fakie,
    slopePitch: pose.pitch, slopeRoll: pose.roll,
    bail: riderMode.bailView, mountProgress: riderMode.mountProgress,
    walkSpeed: walker.speed, stridePhase: walker.stridePhase,
    board: { position: board.position, yaw: board.yaw, pitch: board.pitch, roll: board.roll, wheelsUp: board.wheelsUp, speed: Math.hypot(board.velocity.x, board.velocity.z) },
  };
  skaterModel.update(delta, look);
  _focus.set(pose.feet.x, pose.feet.y + 0.9, pose.feet.z);
  // The middle of the body: on a wall it is out over the ramp, not above the board
  _middle.set(0, 0.9, 0).applyQuaternion(skaterModel.group.quaternion).add(pose.feet);
  shadeGround(pose.feet, pose.yaw);
}

function shadeGround({ x, y, z }: THREE.Vector3, yaw: number): void {
  const under = contactUnder(physics.world, x, y, z, yaw, y + 0.3);
  if (under) groundShadow.update(x, under.y, z, Math.max(0, y - under.y), under);
}

/** What lives around the rider, whoever is in control */
function updateWorld(delta: number, pickUp: boolean): void {
  for (const p of population) {
    _local.copy(_focus).sub(p.region.offset);
    const b = p.region.bounds;
    const near = !b || (_focus.x > b.x0 - PEOPLE_ACTIVE_RANGE && _focus.x < b.x1 + PEOPLE_ACTIVE_RANGE && _focus.z > b.z0 - PEOPLE_ACTIVE_RANGE && _focus.z < b.z1 + PEOPLE_ACTIVE_RANGE);
    if (near) { p.people.update(delta, _local); p.crowd.update(delta, _local); }
    if (!pickUp) continue;
    const picked = p.pickups.update(delta, _local);
    if (!picked) continue;
    save.collected = [...collected];
    SaveManager.save(save);
    audio.playScoreDing();
    hud.tag(`Found: ${p.pickups.nameOf(picked)}`, 'gold');
    showPickups();
  }
  drive(delta);
  surround();
}

/** Sun shadows and sky follow the rider across the city */
function surround(): void {
  lamps?.update(_focus);
  followSun(sun, timeOfDay.sunOffset, _focus, followCam.camera);
  sky.position.copy(followCam.camera.position);
  openWorld.cull(followCam.camera.position, onPhone ? 0.6 : 1);
  lookAtPlants(followCam.camera.position, onPhone ? 0.6 : 1);
}

/** The traffic moves on, looks out for the rider and the loose board, and shoves aside what it still hits */
function drive(delta: number): void {
  if (!city) return;
  const { traffic } = city, riding = riderMode.mode === 'riding';
  const crossing = population.flatMap((p) => p.people.onRoad(p.region.offset));
  traffic.update(delta, riding ? [riderMode.pose().feet, ...crossing] : [riderMode.pose().feet, board.position, ...crossing]);
  if (riding) {
    const knock = traffic.push(skater.body.position, skater.feet.y, RIDER_WIDTH);
    if (knock) cityTricks.touched();
    if (knock?.nose && knock.speed > KNOCKED_DOWN && !skater.rider.carProof && state === 'play') bail('wall', Math.max(knock.speed, skater.speed));
  } else {
    traffic.push(riderMode.riderFeet, riderMode.riderFeet.y, RIDER_WIDTH);
    traffic.push(walker.position, walker.position.y, RIDER_WIDTH);
    traffic.push(board.position, board.position.y, RIDER_WIDTH);
  }
  city.follow();
  vehicleLights?.update(delta);
  const honks = traffic.consumeHonks();
  if (touched) for (const h of honks) audio.playHorn(Math.hypot(h.x - _focus.x, h.z - _focus.z), h.pitch, panTo(h.x, h.z));
}

function showPickups(): void {
  const c = population.find((q) => q.region === currentRegion)?.pickups.counts() ?? { found: 0, total: 0 };
  hud.setPickups(c.found, c.total);
}

/** Crossing into another part of town */
function trackZone(): void {
  const region = openWorld.regionAt(_focus.x, _focus.z);
  if (!region || region === currentRegion) return;
  currentRegion = region;
  zone = places.find((z) => z.region === region) ?? zone;
  goals.zone = zone.id;
  hud.updateZone(region.zone.config.name);
  cityTricks.arrived(region.zone.config.name);
  showPickups();
  showGoals();
}

/** The picture behind a menu: the rider stands, the city goes on */
function updateStage(delta: number, view: Stage): void {
  ghost.hide();
  if (ready && state === 'title') titleDemo.update(delta);
  const pose = riderMode.pose();
  drawRider(delta, pose);
  rideAlong(delta);
  if (ready) updateWorld(delta, false);
  const panel = document.querySelector<HTMLElement>('.screen:not([hidden]) .panel');
  skaterModel.headless = false;
  stageCam.update(delta, followCam.camera, view, pose.feet, pose.yaw, (panel?.offsetWidth ?? 0) * opening.settled);
  if (opening.on) {
    const cam = followCam.camera;
    opening.update(delta, cam, pose.feet);
    followSun(sun, timeOfDay.sunOffset, opening.look, cam);
    sky.position.copy(cam.position);
    openWorld.cull(cam.position, onPhone ? 0.6 : 1);
  }
  boardTrail.clear();
}

function updatePlay(rawDelta: number): void {
  timeWarp.update(rawDelta);
  const delta = rawDelta * timeWarp.timeScale;
  quality.frame(rawDelta);
  stats.play(rawDelta);

  if (input.justPressed('Escape')) { pause(); return; }
  if (input.justPressed('KeyT')) {
    stop();
    listFromRide = true;
    trickList.show();
    return;
  }
  if (input.justPressed('Tab') && coffee.shift.active) hud.tag('No short cuts with coffee on your back');
  else if (input.justPressed('Tab')) { void travel(zones[(zones.indexOf(zone) + 1) % zones.length]); return; }
  if (input.justPressed('KeyP')) { stop(); if (openReplay(play)) return; play(); }
  if (input.justPressed('KeyR')) retry();
  if (input.justPressed('KeyV')) { settings.set('view', nextView(settings.values.view)); hud.tag(`Camera: ${viewName(settings.values.view)}`); }
  if (input.justPressed('KeyC') && riderMode.mode === 'riding') { hud.tag(skater.toggleCruise() ? 'Cruising' : 'Cruise off'); did.add('cruise'); }

  // The street under the thumb goes with it
  const drag = touch?.takeLook() ?? null;
  if (drag) followCam.freeLook(true, -drag.x * 2, -drag.y * 1.5);
  else followCam.freeLook(input.isMouseDown(2) || pad.look.x !== 0 || pad.look.y !== 0, input.mouseDelta.x + pad.look.x * 700 * rawDelta, input.mouseDelta.y + pad.look.y * 400 * rawDelta);
  const riding = riderMode.mode === 'riding';
  if (riding) ride(delta);
  else {
    riderMode.update(delta, {
      walk: {
        forward: input.isDown('KeyW'), back: input.isDown('KeyS'), left: input.isDown('KeyA'), right: input.isDown('KeyD'),
        move: touch ? touch.walk : pad.stick ?? undefined,
        jog: touch?.far || input.isDown('ShiftLeft') || input.isDown('ShiftRight'),
      },
      mount: input.justPressed('KeyE'),
    }, followCam.getCameraYaw(), physics.world);
  }
  reportLanded();
  const cart = riding && !run.active && !trickSystem.comboActive ? coffee.cartAt(skater.position) : null;
  if (cart && (input.justPressed('Enter') || (input.justPressed('KeyF') && skater.speed < 4))) startShift(cart);
  else if (input.justPressed('Enter')) { if (trickSystem.comboActive) did.add('bank'); cashOut(); }

  const pose = riderMode.pose();
  drawRider(delta, pose);
  rideAlong(rawDelta);
  if (city) tape.record(delta, look, cars, riding && !skater.isAirborne && skater.grindType === null, trickSystem.comboActive);
  trackZone();
  const mode = riding ? 'ride' : riderMode.mode === 'bailing' ? 'bail' : 'walk';
  followCam.tall = skaterModel.tall ?? followCam.tall;
  followCam.height = riding ? skater.height : 0;
  followCam.grind = riding && skater.grindType !== null && settings.values.trickCamera;
  followCam.split = riding && skater.hippie;
  followCam.combo = riding && settings.values.trickCamera ? trickSystem.comboChain.length : 0;
  const linking = trickSystem.comboActive && Math.abs(skater.turnInput) < TURNS_AWAY;
  followCam.update(delta, riding ? _middle : _focus, riding ? skater.speed : 0, skater.maxSpeed, pose.yaw, trickFraming.update(delta, riding ? skater.framingCue : 'off', linking), skaterModel.chestSide, mode);
  const inEyes = followCam.view === 'eyes' && riding && skaterModel.eyes(_head, _gaze, skater.spinAngle);
  skaterModel.headless = inEyes;
  if (inEyes) followCam.throughEyes(delta, _head, _gaze, skater.speed / skater.maxSpeed);
  cameraShake.apply(delta, followCam.camera, settings.values.shake);

  // --- HUD ---
  const rail = skater.grindBalance ?? skater.stallBalance ?? cityTricks.needle;
  const balance = riding ? rail ?? skater.manualBalance : null;
  hud.setBalance(balance, rail === null ? ['S', 'W'] : ['A', 'D']);
  const bumper = riding && cityTricks.inReach && !did.has('skitch') ? 'Hold [F] to grab the bumper' : null;
  const lesson = teach(delta, riding);
  const offer = cart ? touch ? 'Start a coffee shift' : '[F] starts a coffee shift' : null;
  const hint = offer ?? (settings.values.hints && riding && !(touch && (run.active || coffee.shift.active || skater.isAirborne)) ? bumper ?? lesson ?? (firstRide.active ? null : hints.update(delta)) : null);
  fallen = riderMode.mode === 'bailing' ? fallen + rawDelta : 0;
  pad.fallen = fallen > FALL_SEEN;
  touch?.update({ riding, fallen: fallen > FALL_SEEN, walking: riderMode.mode === 'walking', airborne: riding && skater.isAirborne && skater.grindType === null, special: special.ready });
  const quiet = trickSystem.comboActive && !marked?.open;
  if (touch) hud.setPrompt(riding && balance === null && !quiet ? hint : null, offer !== null);
  else hud.setPrompt(fallen > FALL_SEEN ? '[R] to try that again, [P] to see it' : riderMode.canMount ? '[E] back on the board' : riderMode.mode === 'walking' ? 'Walk to your board, or [R] to be back on it now' : balance === null && !quiet ? hint : null);
  style.update(delta, trickSystem.comboActive);
  if (trickSystem.comboActive) hud.updateCombo(trickSystem.comboChain, trickSystem.comboMultiplier, trickSystem.comboScore / trickSystem.comboMultiplier, comboWindow.ratio, style.bonus);
  word.update(delta);
  special.held = word.held;
  music.setIntensity(style.intensity);
  hud.setStyle(style);
  hud.setWord(word.lit, word.held);
  hud.setSpecial(special.value, special.ready);
  if (keptNews) { keptNews = false; hud.tag('Now plays without internet too', 'green', 3); }
  // In the air only the level part of the speed is left, and over a vert ramp that is nothing: the last speed on wheels stays up
  if (!riding || !skater.isAirborne) shownSpeed = riding ? skater.speed : 0;
  // Slung off a bus that stood still
  else shownSpeed = Math.max(shownSpeed, skater.speed);
  hud.setSpeed(shownSpeed, riding && skater.cruising);
  minimap.friend = friendRider.live ? friendRider.look.feet : null;
  minimap.update(_focus.x, _focus.z, pose.yaw);
  runGoals.update(delta, _focus, zone.id, riding && !coffee.shift.active);
  followCam.camera.getWorldDirection(_gazeAt);
  coffee.update(rawDelta, pose.feet, Math.atan2(_gazeAt.x, _gazeAt.z), skater.towing);
  if (coffee.shift.active) hud.setClock(coffee.shift.timeLeft);

  // --- Speed and dust ---
  const fast = riding ? skater.speed / skater.maxSpeed : 0;
  const fringe = Math.max(0, (fast - 0.6) / 0.4) * 0.0012;
  aberration.offset.set(fringe, fringe * 0.4);
  streaks.update(delta, Math.max(0, (fast - 0.72) / 0.28));
  if (!riding || (skater.isGrounded && skater.grindType === null)) glowing = 0;
  trickGlow.update(delta, skaterModel.boardAt(_board), glowing);
  landingMarks.update(delta);
  boardTrail.special = special.ready || glowing === 1;
  boardTrail.update(delta, pose.feet, riding ? skater.speed : 0, skater.isAirborne || skater.grindType !== null);
  if (riding && skater.isGrounded && skater.speed > 5 && Math.random() < delta * skater.speed * (wasSliding ? 5 : 1)) dust.emit(pose.feet.x, pose.feet.y, pose.feet.z, wasSliding ? 2 : 1, wasSliding ? 0.3 : 0.05, boardGoing());
  dust.update(delta);
  wheelMarks.update(delta, riding && wasSliding && skater.isGrounded && !skater.wading && skater.speed > 1 ? { at: pose.feet, yaw: pose.yaw, turned: skater.spinAngle, pitch: pose.pitch, roll: pose.roll, dark: Math.min(1, skater.speed / 7) } : null);
  sparks.update(delta);

  if (riding && skater.isGrounded && skater.speed > 0.5) {
    rollSound ??= audio.playRollLoop();
    rollSound?.update(skater.speed);
  } else {
    rollSound?.stop();
    rollSound = null;
  }
  updateWorld(delta, true);

  // The edge of the ground under the city
  for (const pos of [skater.body.position, walker.position]) {
    pos.x = Math.max(WORLD_LIMITS.x0 - EDGE_OVER, Math.min(WORLD_LIMITS.x1 + EDGE_OVER, pos.x));
    pos.z = Math.max(WORLD_LIMITS.z0 - EDGE_OVER, Math.min(WORLD_LIMITS.z1 + EDGE_OVER, pos.z));
  }

  if (run.active) {
    const before = Math.ceil(run.timeLeft);
    run.tick(rawDelta);
    if (!boards.daily) ghost.update(rawDelta, look, run.current.score, followCam.camera.position);
    if (run.timeLeft < 10 && Math.ceil(run.timeLeft) < before) audio.playTick();
    hud.setClock(run.timeLeft);
    const passed = boards.rival.passed(run.current.score);
    if (passed) hud.tag(`Past ${passed}`, 'green');
    if (run.overtime && !trickSystem.comboActive) finishRun();
  } else ghost.hide();
  if (coffee.shift.over && !trickSystem.comboActive) finishShift();
  hud.setRival(run.active ? boards.rival.line(run.current.score) : null);
}

// --- Input ---
const input = new InputManager();
input.attach(document);
const pad = new GamepadInput();
if (!touch) pad.onSwitch = (names) => {
  nameKeys(names);
  hud.renamed();
};

/** The board rolling through the basin, or null */
function paddling(): { x: number; z: number; speed: number } | null {
  const { x, y, z } = riderMode.pose().feet;
  if (state !== 'play' || riderMode.mode !== 'riding' || y > BASIN.water + 0.12 || Math.abs(x - BASIN.x) > BASIN.w / 2 || Math.abs(z - BASIN.z) > BASIN.d / 2) return null;
  return { x, z, speed: skater.speed };
}

const _lastFeet = new THREE.Vector3();
/** The rider and the cars near by, for the smear of each */
function whatMoves(dt: number): Mover[] {
  // In the air whatever hangs below the board is the rider's too; on the ground only what stands on it
  const { x, y, z } = _focus, per = 1 / Math.max(dt, 1e-3), pose = riderMode.pose(), up = riderMode.mode === 'riding' && skater.isAirborne;
  const me: Mover = { x, y: y - (up ? 1.2 : 0.9), z, yaw: 0, half: 0.95, back: -0.95, front: 0.95, top: 2.5, vx: (x - _lastFeet.x) * per, vy: (y - _lastFeet.y) * per, vz: (z - _lastFeet.z) * per };
  _lastFeet.copy(_focus);
  const climb = up ? 0 : Math.tan(THREE.MathUtils.clamp(pose.pitch, -1.2, 1.2)), bank = up ? 0 : Math.tan(THREE.MathUtils.clamp(pose.roll, -1.2, 1.2)), fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw);
  motionBlur.slope.set(climb * fx + bank * fz, climb * fz - bank * fx);
  const cars = (city?.traffic.vehicles ?? []).map((v) => ({ v, d: (v.x - x) ** 2 + (v.z - z) ** 2 })).filter(({ d }) => d < 70 ** 2).sort((a, b) => a.d - b.d).slice(0, MOST_MOVERS - 1);
  return [me, ...cars.map(({ v }): Mover => ({ x: v.x, y: 0, z: v.z, yaw: v.yaw, half: v.half + 0.15, back: -Math.abs(v.back) - 0.1, front: Math.abs(v.front) + 0.1, top: v.top + 0.4, vx: Math.sin(v.yaw) * v.speed * timeWarp.timeScale, vy: 0, vz: Math.cos(v.yaw) * v.speed * timeWarp.timeScale }))];
}

const engine = new Engine({
  update: (delta) => {
    if (touched) {
      followCam.camera.getWorldDirection(_look).setY(0).normalize();
      if ((wallsIn -= delta) <= 0) {
        wallsIn = WALLS_EVERY;
        const out = state === 'play' && ready;
        audio.setWalls(out ? wallBeside(-1) : null, out ? wallBeside(1) : null);
      }
      citySound ??= audio.playCity();
      citySound?.update(delta);
      if (ready && city) {
        truckSound ??= audio.playGasTruck();
        const { vehicles } = city.traffic;
        vehicles.forEach((v, i) => {
          engineSounds[i] ??= audio.playEngine(v.vehicle.engine);
          engineSounds[i]?.update(Math.hypot(v.x - _focus.x, v.z - _focus.z), v.speed, delta, panTo(v.x, v.z));
        });
        // Two tunes at once is a racket: the band is out of the way by the time the truck is halfway up
        music.setAside(Math.min(1, 2 * (truckSound?.update(_focus.distanceTo(_horn.copy(city.truck.position).setY(2)), panTo(_horn.x, _horn.z)) ?? 0)));
      }
    }
    if (state === 'play') updatePlay(delta);
    else if (afterReplay) updateReplay(delta);
    else if (stage) updateStage(delta, stage);
    input.update();
  },
  render: () => {
    clouds.update(engine.delta);
    const splash = paddling();
    skater.wading = splash !== null;
    breeze.time.value += engine.delta;
    water.flowing = quality.air > 0;
    water.update(engine.delta, followCam.camera.position, splash);
    particles.update(engine.delta, quality.air, followCam.camera.position, timeOfDay.sunOffset, sun.color, state === 'play' && riderMode.mode === 'riding' ? riderMode.pose().feet : AWAY, state === 'play' ? boardGoing() : STILL, splash ? Math.min(1, splash.speed / 9) : 0);
    vapour.look = timeOfDay.vapour;
    lens.look = timeOfDay.lens;
    grade.look = timeOfDay.grade;
    motionBlur.enabled = quality.has('blur') && settings.values.blur && state === 'play';
    if (motionBlur.enabled) motionBlur.movers = whatMoves(engine.delta);
    composer.render(engine.delta);
    shoot.draw(engine.delta);
    if (shoot.running && replay.ended) shoot.finish();
    if (state === 'play' && settings.values.clips && ready) clips.update(engine.delta, trickSystem.comboActive, riderMode.mode !== 'riding' || (!skater.isAirborne && skater.grindType === null));
  },
});

// The pad is read on its own, because the engine stands still under a menu
const pollPad = () => {
  pad.poll(state !== 'play');
  requestAnimationFrame(pollPad);
};
pollPad();

matchMedia?.('(orientation: portrait)').addEventListener('change', (e) => { if (e.matches && touch) pause(); });
window.addEventListener('blur', () => { input.clear(); pause(); });
let hiddenAt = 0;
window.addEventListener('online', () => void friends!.online());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pause(); hiddenAt = Date.now(); if (friends!.state !== 'off') keepRide({ code: friends!.code, inviter }); }
  // Gone to send the link, a phone hangs up for the page: call again with the same code
  else void friends!.back(Date.now() - hiddenAt);
  music.setHidden(document.hidden);
});
window.addEventListener('hashchange', () => { if (codeIn(location.hash)) location.reload(); });
for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, () => { touched = true; music.unlock(); }, { capture: true });
document.addEventListener('focusin', (e) => { if (touched && state !== 'play' && e.target instanceof HTMLButtonElement) audio.playMenu(); });
document.addEventListener('click', (e) => { if (touched && (e.target as HTMLElement).closest?.('button, a')) audio.playMenu(true); }, { capture: true });
// Gives the graphics memory back at once: browsers hold on to it for a while, and a few loads in a row fill it up
window.addEventListener('pagehide', (e) => { if (!e.persisted) renderer.forceContextLoss(); });
window.addEventListener('resize', () => {
  quality.resize();
  followCam.camera.aspect = window.innerWidth / window.innerHeight;
  followCam.camera.updateProjectionMatrix();
});

settings.onChange((s) => {
  haptics.on = s.vibration;
  audio.setVolume(s.sound);
  music.setVolume(s.music);
  if (s.sound <= 0) stopLoops();
  if (!s.clips) clips.stop();
  quality.choose(s.quality);
  followCam.view = s.view;
  followCam.widen = s.wide;
  followCam.raise = HEIGHTS[s.height];
  trickFraming.on = s.trickCamera;
  if (touch) {
    touch.turning = s.turning;
    touch.fixed = s.stickFixed;
  }
  skater.findLine = s.steerHelp ? (at, yaw) => grindDetector.ahead(at, yaw) : null;
  if (lamps) setLight();
});
goals.zone = zone.id;
hud.setVisible(false);
refreshScore();
void boards.importBests(zones.map((z) => z.id), (id) => stats.best(id)).catch(() => {}).then(showRecord);
mainMenu.show();
engine.start();

if (import.meta.env.DEV) {
  // For the browser console and the scripts in tools/
  Object.assign(window, { __game: { engine, opening, grade, friends, friendRider, clips, landingMarks, trickGlow, tape, replay, shoot, renderer, composer, scene, sun, followCam, skater, riderMode, grindDetector, openWorld, population, physics, hud, special, style, word, music, trickSystem, cityTricks, run, boards, goals, runGoals, quality, settings, ghost, coffee, wallet, vapour, reflections, water, particles, motionBlur, lens, clouds, startShift, skaterModel, pickSkin, placeAt, timeOfDay, get city() { return city; } } });
}
