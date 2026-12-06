# World Build Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dress Skate Park, Street Spot and Old Amman with the downloaded itch.io packs, cel-shaded with the game's toon ramps, plus pedestrians, collectibles and Arabic shop signs.

**Architecture:** A build-time pipeline turns each source pack into one optimized kit GLB (one named node per asset) and writes a typed catalog. At runtime an `AssetLibrary` preloads a zone's kits, converts materials to toon once, and hands out synchronous clones; `placeAsset` adds colliders and grind paths from per-asset metadata. Zone layouts are data files, so three zone agents and two system agents can work in parallel without touching each other's files.

**Tech Stack:** Three.js 0.184, cannon-es, Vite 8, TypeScript strict, vitest + jsdom; pipeline in Node with `playwright-core` (system Chrome), `@gltf-transform/{core,functions,extensions}`, `meshoptimizer`, `sharp`.

**Spec:** `docs/superpowers/specs/2026-12-06-world-build-design.md`

## Global Constraints

- TypeScript strict; functional style matching the repo; no comments unless the why is non-obvious; no emojis; no em dashes in any user-facing copy.
- Asset URLs are built from `import.meta.env.BASE_URL`, never a leading `/`.
- Characters PSX output (`public/assets/people/`) and sources (`assets-src/`) are git-ignored and never committed, pushed or uploaded anywhere except the deployed Vercel build.
- All placed asset materials are `MeshToonMaterial` built by `toonify` with the existing ramps; no PBR maps (normal, roughness, metalness) ship.
- Texture max 512 px; packs already at 256 px stay at 256.
- 12 pedestrians or fewer per zone; zone kit download 25 MB or less; 50+ fps at 1080p on Anan's MacBook.
- Never place anything on the existing skate lines (rails, ledges, banks, bowl, stairs, ramps, manual pads) or within 4 m of a zone spawn point.
- Shop signs: Arabic first, small English line allowed, invented generic names only.
- `npm run test:run` stays green (206 existing tests) and `npm run build` stays clean after every task.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **GitHub Pages build has no people folder.** The game must boot, play and switch zones with zero pedestrians and no console errors. Test in Task 3 (`preload` resolves with a missing kit) and Task 9 (`Pedestrians` with no people spawns nothing).
2. **Tab pressed twice during a zone transition.** The second switch must wait for the first, and no meshes or bodies from the first zone may be left behind. Test in Task 5.
3. **A placed collider overlapping a skate line or the spawn point.** The skater would spawn inside a box or hit an invisible wall. Each layout declares `keepClear` rectangles; Task 4 provides `overlapsKeepClear`, and each zone task tests its layout against it.
4. **Grinding a rotated bench or barrier.** The grind path must run along the visible top edge after rotation and scale. Test in Task 4.
5. **A save written before this build (no `collected` field).** It must load with an empty collection and keep everything else. Test in Task 10.

---

## Wave 0: shared foundation (implemented inline, in order)

### Task 1: Asset sources and kit pipeline

**Files:**
- Modify: `.gitignore` (add `assets-src/`, `public/assets/people/`, `shots/`)
- Modify: `package.json` (devDependencies above; scripts `assets`, `assets:sheets`, `shots`)
- Create: `tools/assets/packs.config.mjs`, `tools/assets/convert.mjs`, `tools/assets/converter.html`, `tools/assets/converter.js`, `tools/assets/optimize.mjs`, `tools/assets/catalog.mjs`, `tools/assets/build.mjs`
- Create (generated, committed): `public/assets/kits/*.glb`, `public/assets/textures/*.jpg`, `src/world/assets/catalog.gen.ts`

**Interfaces:**
- Produces: `catalog.gen.ts` exporting
  ```ts
  export interface CatalogEntry { id: string; kit: string; node: string; size: [number, number, number]; tris: number }
  export const CATALOG: Record<string, CatalogEntry>;
  export const KITS: Record<string, { url: string; bytes: number; people: boolean }>;
  export const TILING: Record<string, string>; // texture name -> url relative to BASE_URL
  ```
  Asset id = `<kit>/<NodeName>`, node names sanitized to `[A-Za-z0-9_]`. Each node's origin is the bottom center of its bounding box; units are meters; +Y up.
- Kits (from `packs.config.mjs`): `facades` (dream-search-repeat OBJ, minus LowPoly duplicates), `cityprops` (cityenv1 + cityenv2, scale 0.01), `industrial` (industrial1 + 2, scale 0.01), `pickups` (food + gadgets, scale 0.01), `plants` (pots and plants GLB), `urban-roads` (URBAN Roads/*), `urban-street` (URBAN Traffic lights, Bus stops, Litter, Cones & Barriers, Pipes, Vents), `urban-walls` (URBAN Walls & Fences only; skip the duplicate `Fences` dir and the `all_fences` pack models), `urban-buildings` (URBAN Building Parts + Buildings Prebuild), `cars` (Car_01..05, no interiors), `elbo-buildings` (split the single GLB by top-level node), `trees` (Vegetation FBX split by top-level node, keep only names matching trees/shrubs/bushes/rocks/logs/grass after inspecting the node list), `hedges` (bushes_summer, bushes_dead and their roots dirs), and `people` (Characters PSX `Rig/` curated list: all civilians, police, doctors, firefighters, sheriffs; exclude Killer, Monster, HM, Exotic_dancer), one GLB per character.
- Tiling textures copied to `public/assets/textures/`: from all_fences `textures/` (`concrete_bare, sidewalk, road1_alt, road2, brick_wall, stonewall, sctucco, plackard_wall, rooftiles, low_wooden_wall`) and buildings `textures/` (`seamless-tilable-bricks, Metal_seamless2_ch16, background-1411379004Euy` as `asphalt`), resized to 512 max, JPEG q82.

- [ ] **Step 1: Extract sources.** Extract each original archive (Downloads 2026-11-29 batch and `~/Downloads/itch-gap-packs-2026-12-06/`) with `bsdtar -xf` into its own folder under `assets-src/<pack>/`, renaming any path segment containing `&` or spaces. Skip `Characters_psx.rar`, `Characters_Extras*.rar/zip` (subsets of 1.2), `Base Humanoid Mesh.zip`, `ScifiProps.rar`, `Cones & Barriers.zip` (inside URBAN).
- [ ] **Step 2: Install dev dependencies.** `npm i -D playwright-core @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp`. Expected: install succeeds, `npm run build` still clean.
- [ ] **Step 3: Write the converter.** `convert.mjs` serves the repo root over a local HTTP port, opens `tools/assets/converter.html` in headless system Chrome (`--use-angle=swiftshader --enable-unsafe-swiftshader`), and for each kit calls `window.convertKit(spec)`. The page loads every source with `FBXLoader`/`OBJLoader`+`MTLLoader`/`GLTFLoader` through a `LoadingManager` whose URL modifier resolves any texture by lowercased basename, checking `assets-src/overrides/<pack>/` first. For cm packs it applies the 0.01 scale. Packs whose FBX has no texture reference get the sibling `*Base_Color*`/`*BaseColor*`/`*Albedo*`/`*Diffuse*` file as `map`. Normal, roughness and metal maps are dropped. Each asset is wrapped in a group named `<NodeName>`, translated so its bounding box bottom center is at the origin, and added to one scene. `GLTFExporter.parse(scene, { binary: true })` produces the kit, which the page returns to Node through `page.exposeFunction('saveKit', ...)` as base64. People export one GLB per character, with skin.
- [ ] **Step 4: Write `optimize.mjs`.** With `NodeIO` and `KHRONOS_EXTENSIONS` + `EXTMeshoptCompression`: `dedup()`, `prune()`, `weld()`, `textureCompress({ encoder: sharp, targetFormat: 'jpeg' for opaque and 'png' for alpha, resize: [max, max] })`, then `meshopt({ encoder: MeshoptEncoder, level: 'medium' })`.
- [ ] **Step 5: Write `catalog.mjs` and `build.mjs`.** `catalog.mjs` reads every kit, lists the scene's top-level nodes, computes bounds with `getBounds` and the triangle count, and writes `src/world/assets/catalog.gen.ts` (sorted keys, stable output). `build.mjs` runs convert, optimize and catalog per kit and skips a kit whose source file list, sizes and config entry hash match `assets-src/.hashes.json`. Script: `"assets": "node tools/assets/build.mjs"`.
- [ ] **Step 6: Run it.** `npm run assets`. Expected: every kit listed above exists in `public/assets/kits/`, people GLBs exist in `public/assets/people/`, the catalog has more than 900 entries, the sum of kit bytes printed is under 60 MB, and no single kit is over 15 MB. The pipeline prints the 5 largest kits.
- [ ] **Step 7: Check git ignores.** `git status --porcelain public/assets/people assets-src` prints nothing. `git check-ignore public/assets/people/Character_06.glb` prints the path.
- [ ] **Step 8: Commit** (`tools/assets/**`, `package.json`, `package-lock.json`, `.gitignore`, `public/assets/kits`, `public/assets/textures`, `src/world/assets/catalog.gen.ts`): `feat(assets): kit pipeline and generated catalog`.

### Task 2: Toon conversion, tiling textures and world-space UVs

**Files:**
- Modify: `src/shaders/GraffitiMaterial.ts`
- Create: `src/world/geometry/worldUV.ts`
- Modify: `src/world/objects/Ledge.ts`, `Platform.ts`, `Stairs.ts`, `Ramp.ts` (concrete and stone textures; Rail unchanged)
- Test: `tests/shaders/toonify.test.ts`, `tests/world/worldUV.test.ts`

**Interfaces:**
- Produces:
  - `export const RAMPS: { r2: DataTexture; r3: DataTexture; r3warm: DataTexture }` (the existing three ramps, same values)
  - `export function toonify(src: THREE.Material, ramp?: THREE.DataTexture): THREE.MeshToonMaterial`. It keeps `map`, `color`, `alphaTest` (raised to 0.5 when `transparent` and a map with alpha exists), `transparent`, `opacity`, `side`, `vertexColors`, `name`. It returns the same instance for the same source (WeakMap cache).
  - `export function createTexturedToon(name: keyof typeof TILING, tileMeters: number, tint?: number, ramp?: THREE.DataTexture): THREE.MeshToonMaterial` (RepeatWrapping, SRGB, map repeat 1/tileMeters, so it must be used with world-UV geometry; cached per name+tile+tint)
  - `export function boxWithWorldUVs(w: number, h: number, d: number): THREE.BoxGeometry` (UVs of each face scaled to that face's size in meters)
  - `export function planeWithWorldUVs(w: number, d: number): THREE.PlaneGeometry`

- [ ] **Step 1: Write failing tests.** `toonify keeps map and side`: a `MeshPhongMaterial({ map: tex, side: DoubleSide })` gives a `MeshToonMaterial` with the same `map`, `side` and `gradientMap === RAMPS.r3`. `toonify caches per source`: two calls return the same instance. `toonify sets alphaTest for transparent maps`: `transparent: true` gives `alphaTest === 0.5`. `boxWithWorldUVs scales uvs`: for `(4, 2, 1)`, the +Z face's max u is 4 and max v is 2; the +X face's max u is 1 and max v is 2.
- [ ] **Step 2: Run** `npx vitest run tests/shaders tests/world/worldUV.test.ts`. Expected: FAIL (missing exports).
- [ ] **Step 3: Implement** the signatures above. Keep existing factory functions and their outputs unchanged so the current zones render the same.
- [ ] **Step 4: Retexture the shared skate objects.** Ledge and Platform use `boxWithWorldUVs` + `createTexturedToon('concrete_bare', 2)`; Stairs uses `createTexturedToon('sidewalk', 1.5)`; Ramp surfaces use `createTexturedToon('concrete_bare', 2)`. Neon strips and rails keep their materials.
- [ ] **Step 5: Run** `npm run test:run && npm run build`. Expected: all green, build clean.
- [ ] **Step 6: Commit** `feat(world): toonify, tiling textures, world-space UVs on skate objects`.

### Task 3: AssetLibrary

**Files:**
- Create: `src/world/assets/AssetLibrary.ts`
- Test: `tests/world/AssetLibrary.test.ts`

**Interfaces:**
- Consumes: `CATALOG`, `KITS` (Task 1); `toonify` (Task 2).
- Produces:
  ```ts
  export interface KitLoader { load(url: string): Promise<THREE.Object3D> }
  export class AssetLibrary {
    constructor(loader?: KitLoader)            // default: GLTFLoader + MeshoptDecoder, returns gltf.scene
    preload(kits: string[], onProgress?: (done: number, total: number) => void): Promise<void>
    has(id: string): boolean                    // kit loaded and node present
    instance(id: string): THREE.Object3D | null // sync; SkeletonUtils.clone for skinned nodes; null if missing
    peopleIds(): string[]                       // ids of loaded people
  }
  export const library: AssetLibrary;          // shared instance used by zones and main
  ```
  People kits are keyed `people/<CharacterName>` and loaded from `KITS` entries with `people: true`.
- [ ] **Step 1: Write failing tests** with a fake `KitLoader` that returns a `Group` holding named children: `preload loads each kit once` (two `preload(['cars'])` calls give 1 loader call); `instance returns a clone with toon materials` (`instance('cars/Car_01')` is not the cached node and its mesh material is a `MeshToonMaterial`); `missing kit resolves and instance returns null` (the loader rejects for `people/...`, `preload` resolves, `instance` returns `null`, and `console.warn` is called once); `progress reports done/total` (`onProgress` called with `(1,2)` then `(2,2)`).
- [ ] **Step 2: Run** `npx vitest run tests/world/AssetLibrary.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Toon conversion runs once per kit on load (traverse meshes, `toonify`), and meshes get `castShadow = receiveShadow = true` unless the entry's largest dimension is under 0.5 m (cast off).
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(world): AssetLibrary with toon conversion and tolerant preload`.

### Task 4: Asset kinds and placement

**Files:**
- Create: `src/world/assets/kinds.ts`, `src/world/assets/place.ts`, `src/world/assets/ZoneContext.ts`
- Test: `tests/world/place.test.ts`

**Interfaces:**
- Consumes: `library.instance`, `CATALOG`.
- Produces:
  ```ts
  export type Collider = 'none' | 'box';
  export interface Kind { collider: Collider; grind?: Array<[THREE.Vector3Tuple, THREE.Vector3Tuple]> } // local space, meters
  export function kindOf(id: string): Kind  // exact id match first, then the longest matching prefix rule, default { collider: 'box' }
  export class ZoneContext {
    constructor(scene: THREE.Scene, world: CANNON.World)
    add(obj: THREE.Object3D): void; addBody(b: CANNON.Body): void
    dispose(): void   // removes everything it added
  }
  export interface Placement { id: string; x: number; z: number; y?: number; rotY?: number; scale?: number }
  export function placeAsset(ctx: ZoneContext, p: Placement): THREE.Object3D | null
  export function placeAll(ctx: ZoneContext, list: Placement[]): number   // count placed
  export interface Rect { x: number; z: number; w: number; d: number }  // centered, axis-aligned
  export function footprint(p: Placement): Rect                           // from CATALOG size, rotation and scale
  export function overlapsKeepClear(p: Placement, keepClear: Rect[]): boolean
  ```
- `kinds.ts` rules to write now: `collider: 'none'` for `pickups/`, `plants/` pots under 0.6 m, `urban-street/Trash*`, `urban-roads/` (ground pieces; the zone ground handles physics), `hedges/` roots, small litter. Grind segments: `cityprops/StreetBench` (top of backrest-free seat front edge at seat height), `urban-street/Jersey_barrier*` (top center line), `cityprops/RoadBlock` and `cityprops/Roadblock02` (top), `urban-walls/drystone_wall_capped`, `urban-walls/drystone_wall_half_capped`, `urban-walls/plaster_wall`, `urban-walls/plaster_wall_half` (top center line), curbs on `urban-roads/*side*` pieces (outer top edge). Heights come from `CATALOG[id].size[1]`.
- [ ] **Step 1: Write failing tests:** `placeAsset puts bottom center at target` (y of the bbox min is `p.y ?? 0`, center x/z within 1 cm); `rotated grind path follows top edge` (a bench at `rotY = PI/2` gives a world grind path along Z at the seat height, with the length of the bench); `box collider matches footprint` (body half extents equal size/2 times scale, quaternion matches rotY); `collider none adds no body`; `overlapsKeepClear` (true when the footprint intersects a rect, false when 0.1 m apart); `ZoneContext.dispose removes meshes and bodies`.
- [ ] **Step 2: Run** `npx vitest run tests/world/place.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Grind segments are child `Object3D`s with `userData.grindPath = { start, end }` in world coordinates, computed after the placement transform.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(world): asset kinds, placement, colliders and grind paths`.

### Task 5: Async zone loading, boot progress, shared environment

**Files:**
- Modify: `src/world/ZoneBase.ts` (add `readonly kits: string[]` to `Zone`), `src/world/ZoneManager.ts`, the three zone classes (add `kits = []` for now), `src/main.ts`, `src/ui/MainMenu.ts`
- Create: `src/core/environment.ts` (moved from `main.ts`: `createSky(scene)`, `createLights(scene)`, `createComposer(renderer, scene, camera, dofTarget)` returning the same objects main uses now)
- Test: `tests/world/ZoneManager.test.ts` (extend)

**Interfaces:**
- Produces: `ZoneManager.constructor(scene, world, lib: Pick<AssetLibrary, 'preload'>)`; `switchTo(id): Promise<void>` (serialized: a call made while one is running waits for it, then runs); `MainMenu.setLoading(done: number, total: number): void` (PLAY disabled with "Loading 3/7" until done equals total).
- [ ] **Step 1: Write failing tests:** `switchTo awaits preload before load` (fake lib with a deferred promise; `load` not called until it resolves); `concurrent switches run in order` (switch A then B immediately; A loads, A unloads, B loads; final active is B; zone A's unload called once); `preload receives zone kits`.
- [ ] **Step 2: Run** `npx vitest run tests/world/ZoneManager.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** ZoneManager, then wire `main.ts`: the first `switchTo` starts at boot with `MainMenu.setLoading` as progress; `registerGrindables()` runs after it resolves; the Tab handler awaits `switchTo` inside the transition. Extract the sky, lights and composer setup into `environment.ts` without changing values.
- [ ] **Step 4: Run** `npm run test:run && npm run build`. Expected: green and clean. Then `npm run dev`, open the game, press PLAY and Tab through all three zones. Expected: same visuals as before, no console errors.
- [ ] **Step 5: Commit** `feat(world): async zone loading with kit preload and boot progress`.

### Task 6: Shots and kit contact sheets

**Files:**
- Create: `shots.html` (dev-only page, like `pose-lab.html`), `src/dev/shots.ts`, `tools/shots/shots.mjs`, `tools/shots/sheets.mjs`
- Create: `src/world/zones/layouts/types.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface ShotCamera { pos: THREE.Vector3Tuple; target: THREE.Vector3Tuple }
  export interface ZoneLayout {
    placements: Placement[];
    keepClear: Rect[];
    cameras: [ShotCamera, ShotCamera, ShotCamera, ShotCamera];
  }
  ```
  `npm run shots -- <zoneId|all>` starts Vite programmatically, opens `shots.html?zone=<id>&cam=<n>` at 1600x900 in headless Chrome, waits for `window.__ready`, and writes `shots/<zone>-<n>.png` plus `shots/<zone>.json` (`{ drawCalls, triangles, placed, kitsBytes }` from `renderer.info` and the library). The page builds the zone with the real `environment.ts`, zone class and library.
  `npm run assets:sheets` writes `shots/kits/<kit>-<page>.png`: a labeled grid of every node in each kit, so agents can see the assets.
- [ ] **Step 1: Implement** the page and both scripts. Zone classes read their layout's `cameras`; until a zone has a layout, `shots.ts` uses 4 default cameras around the spawn point.
- [ ] **Step 2: Run** `npm run shots -- all && npm run assets:sheets`. Expected: 12 zone PNGs, one JSON per zone and one or more sheet PNGs per kit, with no page errors in the output.
- [ ] **Step 3: Commit** `feat(dev): zone shots and kit contact sheets`.

---

## Wave 1: zone dressing (3 agents in parallel, one worktree each)

Each agent starts from `feat/world-build` after Wave 0. Setup in the worktree: `ln -s <main checkout>/node_modules node_modules`, `ln -s <main checkout>/assets-src assets-src`, `mkdir -p public/assets && ln -s <main checkout>/public/assets/people public/assets/people`. First look at `shots/kits/*.png` (run `npm run assets:sheets` if missing) and the atlas notes in the spec.

**Asset notes measured in Wave 0:**
- Road pieces (`urban-roads/road_*`) are 0.16 m (no sides) or 0.32 m (small sides) thick with no collider; place them at `y: -0.15` so the surface sits flush with the zone ground. `urban-roads/road_side_*` sidewalks are 0.32 m curbs with box colliders and grindable edges.
- `trees/Tree*` are 18 to 24 m tall; scale them 0.3 to 0.5. Rocks run 2 to 14 m.
- `facades/*` are flat 5 m panels facing +Z; put them in front of textured box volumes you build in the zone class (`boxWithWorldUVs` + `createTexturedToon`, with a static CANNON box), tracked for unload.
- Catalog sizes for `people/*` are bind-pose and wrong (they read 2 m tall); the real height is 1.5 to 1.8 m. People are not placed in Wave 1.
- `kitsFor(placements)` in `place.ts` gives a zone its `kits` list.

**Rules for all zone agents:**
- Files you may change: your zone class, your layout file, and new tests for your zone. Do not edit `kinds.ts`, `AssetLibrary.ts`, `place.ts`, `catalog.gen.ts`, the pipeline, `main.ts` or another zone. Put needed kind additions in your final report.
- Layout ids must exist in `CATALOG`. Every placement with a collider must pass `overlapsKeepClear` against your `keepClear` list, which must cover every existing skate object and a 4 m radius (as a square) around the spawn point.
- Replace flat-color code geometry with `createTexturedToon` + world-UV geometry. Keep sizes, positions and physics the same.
- Iterate with `npm run shots -- <zone>` until all 4 camera views read as the place described; check `shots/<zone>.json`: draw calls 2000 or fewer (Old Amman starts at 1194 from its code-built windows and balconies, measured 2026-12-06; the 900 figure in the first draft could not hold).
- Finish with `npm run test:run && npm run build` green, then commit in the worktree.

### Task 7a: Skate Park

**Files:** Modify `src/world/zones/SkatePark.ts`; create `src/world/zones/layouts/skatePark.ts`; test `tests/world/layouts/skatePark.test.ts`.

**Interfaces:** Consumes `ZoneLayout`, `placeAll`, `createTexturedToon`. Produces `export const SKATE_PARK_LAYOUT: ZoneLayout` and `SkatePark.kits` listing every kit it uses.

- [ ] **Step 1: Write failing test** `skate park layout is valid`: every id is in `CATALOG`; no collider placement overlaps `keepClear`; at least 120 placements; at least 6 different kits used.
- [ ] **Step 2: Run** it. Expected: FAIL (no layout).
- [ ] **Step 3: Build the layout.** A fenced public park: URBAN metal fence perimeter with a gate, hedges along the fence inside, Vegetation trees replacing the cone trees, benches and bins between obstacles, portaloo, street lights, bollards at the entrance, 2 or 3 parked cars outside the gate, potted plants at the entrance, AC units and a water tank on any building edges. Retexture the ground (`concrete_bare`) and surroundings.
- [ ] **Step 4: Run** the test and shots; iterate until the views read right. Expected: PASS, 4 shots reviewed.
- [ ] **Step 5: Commit** `feat(skate-park): dress with fences, trees, furniture and cars`.

### Task 7b: Street Spot

**Files:** Modify `src/world/zones/StreetSpot.ts`; create `src/world/zones/layouts/streetSpot.ts`; test `tests/world/layouts/streetSpot.test.ts`.

**Interfaces:** Produces `export const STREET_SPOT_LAYOUT: ZoneLayout` and `StreetSpot.kits`.

- [ ] **Step 1: Write failing test** `street spot layout is valid`: ids in `CATALOG`; no collider overlap with `keepClear`; at least 200 placements; uses `facades`, `urban-roads`, `urban-street`, `cars`, `cityprops`, `industrial`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Build the layout.** A downtown shopping street: URBAN road and sidewalk pieces along the existing curbs, traffic lights at the ends; shop rows on both sides made of `facades` panels on textured box volumes (plaster or brick) with upper floors from apartment facades; `elbo-buildings` or `urban-buildings` at the street ends; bus stop, ATM, payphone, mailboxes, dumpsters, jersey barriers, cones; a construction corner (cement mixer, cable drum, pallets, work lights, placard walls); AC units, pipes and vents on walls; gas cylinders by shop doors; power cables between buildings; 4 to 6 parked cars at the curb. The existing stairs, rails, ledges, dock and curbs stay where they are.
- [ ] **Step 4: Run** the test and shots; iterate. Expected: PASS.
- [ ] **Step 5: Commit** `feat(street-spot): dress as a downtown shopping street`.

### Task 7c: Old Amman

**Files:** Modify `src/world/zones/OldAmman.ts`; create `src/world/zones/layouts/oldAmman.ts`; test `tests/world/layouts/oldAmman.test.ts`.

**Interfaces:** Produces `export const OLD_AMMAN_LAYOUT: ZoneLayout` and `OldAmman.kits`. Remove the dead `building_a.glb`/`building_b.glb` placements and their `loadBuilding` calls.

- [ ] **Step 1: Write failing test** `old amman layout is valid`: ids in `CATALOG`; no collider overlap with `keepClear`; at least 160 placements; at least 10 rooftop placements (y over 5 m); uses `urban-walls`, `plants`, `cityprops`, `trees`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Build the layout.** Keep the limestone buildings and minarets and retexture walls with `stonewall`/`sctucco` and hills with `stonewall`. Add drystone capped walls on terrace edges, plaster walls with gates, potted plants on stairs and doorways, rooftop water tanks and solar panels on most roofs, shutters and garage fronts at street level, cafe tables and chairs near the plaza, Vegetation trees replacing the cone trees, and hedges.
- [ ] **Step 4: Run** the test and shots; iterate. Expected: PASS.
- [ ] **Step 5: Commit** `feat(old-amman): stone textures, terraces, rooftops and plants`.

### Task 8: Merge Wave 1 (inline)

- [ ] **Step 1:** Merge the three lane branches into `feat/world-build`; apply the kind additions the agents reported to `kinds.ts`.
- [ ] **Step 2:** `npm run test:run && npm run build && npm run shots -- all`. Expected: green, and 12 shots reviewed.
- [ ] **Step 3:** Usage report: `node tools/assets/usage.mjs` prints, per kit, distinct ids placed across all layouts over the kit's id count. Any kept kit under 60 percent (road-piece variants count as one family) gets more placements in the zone that suits it, or a line in the final report saying why not.
- [ ] **Step 4: Commit** the merge, the kinds update and `tools/assets/usage.mjs`.

---

## Wave 2: people, collectibles, signs (2 agents in parallel)

### Task 9: Pedestrians

**Files:** Create `src/world/people/Pedestrians.ts`, `src/world/people/walk.ts`, `src/world/zones/layouts/{skatePark,streetSpot,oldAmman}.people.ts`; modify the three zone classes (spawn and dispose people) and `main.ts` (one `pedestrians.update(dt, skaterPos)` call per frame); tests `tests/world/people.test.ts`.

**Interfaces:**
```ts
export interface Route { points: THREE.Vector3Tuple[]; speed: number }   // closed loop, m/s
export interface PeopleLayout { walkers: Array<{ character: string; route: Route; offset: number }>; idlers: Array<{ character: string; x: number; z: number; rotY: number }> }
export function stepAlongRoute(route: Route, distance: number): { pos: THREE.Vector3Tuple; heading: number }
export function avoidState(prev: 'walk' | 'yield', distToSkater: number): 'walk' | 'yield'  // yield under 1.6 m, walk again over 2.5 m
export class Pedestrians { constructor(lib: AssetLibrary); spawn(ctx: ZoneContext, layout: PeopleLayout): number; update(dt: number, skater: THREE.Vector3): void; clear(): void }
```
- [ ] **Step 1: Write failing tests:** `stepAlongRoute wraps the loop` (distance equal to the perimeter returns the first point); `heading faces the next point`; `avoidState hysteresis` (`walk` at 1.5 m gives `yield`, `yield` at 2.0 m stays `yield`, `yield` at 2.6 m gives `walk`); `no people kit spawns nothing` (library with no people returns 0 and `update` does not throw); `at most 12 per zone` (layout tests for all three people files).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Each person uses `new Rig(instance)` with `POSES.walk` plus the arm and spine swing from `AnimStateMachine` (`swing = sin(stridePhase) * min(speed / 1.6, 1.4) * 22`), with stride phase advancing at `speed / 0.7` rad per meter. Idlers use a standing pose with arms down (`frontArm z -76, backArm z 76`) and a slow hip bob of 0.01 m. A yielding walker turns to face the skater. Routes run on sidewalks and paths, never across skate lines. Use only character ids from `library.peopleIds()`; if the named one is missing, pick the next available.
- [ ] **Step 4: Run** the tests, `npm run build`, and `npm run shots -- all`. Expected: PASS; people visible in shots, standing on the ground, not floating.
- [ ] **Step 5: Commit** `feat(people): walking and idle pedestrians that yield to the skater`.

### Task 10: Collectibles and Arabic signs

**Files:** Create `src/progression/Collectibles.ts`, `src/world/zones/layouts/{skatePark,streetSpot,oldAmman}.pickups.ts`, `tools/assets/signs.mjs`, `tools/assets/signs.config.mjs`; modify `src/progression/SaveManager.ts` (`collected: string[]`, default `[]`), `src/ui/HUD.ts` (`setPickups(found: number, total: number): void`), the zone classes (spawn and clear pickups), `main.ts` (update per frame, save on pickup); tests `tests/progression/Collectibles.test.ts`, extend `tests/progression/SaveManager.test.ts`.

**Interfaces:**
```ts
export interface PickupSpot { key: string; id: string; x: number; y: number; z: number }  // key unique across zones, e.g. 'street-03'
export class Collectibles {
  constructor(lib: AssetLibrary, collected: Set<string>)
  spawn(ctx: ZoneContext, spots: PickupSpot[]): void
  update(dt: number, skater: THREE.Vector3): string | null   // returns the key picked up this frame
  counts(): { found: number; total: number }
}
```
- [ ] **Step 1: Write failing tests:** `pickup within 1.2 m` (skater 1.1 m away returns the key; 1.3 m returns null); `collected spots do not respawn`; `counts per zone`; `old save without collected loads with []` (raw JSON without the field gives `collected: []` and keeps `highScore`); `10 spots per zone, keys unique across zones`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement collectibles.** Pickups spin at 1.5 rad/s and bob 0.1 m at 1.2 Hz. Use `pickups/*` ids (food and gadgets), scaled so the largest side is about 0.45 m, placed on ledges, rooftops, behind obstacles and at the end of lines. On pickup: HUD flash "Found <name>", `setPickups`, save.
- [ ] **Step 4: Implement signs.** `signs.config.mjs` lists each shopfront texture in the `facades` kit sources with the sign rectangle in pixels (measured from the texture), background and text colors, an Arabic name and an optional small English line. Use invented generic names (for example: مخبز الحارة / Neighborhood Bakery, صيدلية النور / Al Noor Pharmacy, حلويات الشام, بقالة أبو سمير, مطعم فلافل, محل خلويات, ملحمة, قهوة). `signs.mjs` renders each in headless Chrome canvas with a system Arabic font (Geeza Pro, then Al Bayan, then Noto Naskh Arabic), writes `assets-src/overrides/buildings/<texture>.png`, then runs `npm run assets` to rebuild `facades`.
- [ ] **Step 5: Run** the tests, `npm run build`, and `npm run shots -- street_spot`. Expected: PASS; signs readable in Arabic in the street shots.
- [ ] **Step 6: Commit** `feat: collectibles per zone and Arabic shop signs`.

---

## Wave 3: integrate, review, ship (inline)

### Task 11: Merge, performance, review, deploy

- [ ] **Step 1:** Merge Tasks 9 and 10 into `feat/world-build`. Run `npm run test:run && npm run build && npm run shots -- all`. Expected: green; every `shots/<zone>.json` has 900 or fewer draw calls; kit bytes per zone 25 MB or less.
- [ ] **Step 2:** Play check on the dev server in system Chrome at 1080p: frame rate per zone from the debug readout, 50+ fps. If a zone is under, merge static props per kit into `InstancedMesh` for repeated ids (more than 8 copies) and remeasure.
- [ ] **Step 3:** One fresh whole-branch review (Opus, high effort) against the spec and this plan's Review Focus. Fix what it confirms.
- [ ] **Step 4:** Merge `feat/world-build` into `main`, push with the gh-token helper, deploy with `npx vercel build --prod && npx vercel deploy --prebuilt --prod --yes`, then `curl -sI https://skate.var.it.com/assets/kits/cityprops.glb` and one people GLB. Expected: 200 for both. The Pages workflow runs on push without people.
- [ ] **Step 5:** Update memory (`project_anan_skate.md`) and `TASKS.md`.
