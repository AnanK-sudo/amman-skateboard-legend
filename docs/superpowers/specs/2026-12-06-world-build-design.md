# World build: dress the three zones with the itch.io packs

Date: 2026-12-06. Branch: `feat/world-build`.

## Intent

The three zones (Skate Park, Street Spot, Old Amman) are built from code-made boxes, cone trees and flat colors. Anan downloaded 12 itch.io asset packs on 2026-11-29 and 6 gap packs on 2026-12-06. The goal is an actual world: real shopfronts, streets, furniture, cars, plants and people, using as much of the packs as fits a skate game set in Amman.

Evidence used for this design:
- Asset atlas (every model rendered, license-checked): https://claude.ai/artifact/RRAeBDTgvBaLPCWKt48cLw
- Look test (same street in three looks): https://claude.ai/artifact/HzV7tZkCpSscBMWjjGtWJh

## Decided by Anan

- **Look B, everything cel-shaded.** Every asset keeps its own texture and takes the game's toon ramp (`MeshToonMaterial` with the existing `gradientMap` ramps). The current renderer, sky, fog, lights and post-processing stay as they are.
- **Keep what exists and add on top.** Skate geometry, physics, tricks and challenges stay.
- **Fill gaps from the same itch.io creators.** Done 2026-12-06, all CC0: valsekamerplant URBAN stacked pack, Cones and Barriers, Hedges; elbolilloduro Cars, Buildings, Vegetation. Originals in `~/Downloads/itch-gap-packs-2026-12-06/`.
- **Execution by parallel agents.**

## Calls made for this design (Anan can overturn any)

1. **Scope is the three existing zones.** Joining them into one connected city is a later step. Everything built here (pipeline, library, placement, people) is reused by that step.
2. **Characters PSX stay out of git.** Their license allows commercial use with no credit but forbids re-uploading the files anywhere, and the repo is public. Converted character files live in a git-ignored folder and ship only in builds deployed from this Mac. GitHub Pages builds run without pedestrians, and the game must work without them.
3. **Convert at build time.** The browser never parses FBX/OBJ or loads 2048 px textures. Each pack becomes one optimized "kit" GLB with one named node per asset, so textures are shared within a pack.
4. **Arabic shop signs.** The 13 British shopfronts get Arabic (with small English) signs painted over their sign areas, with invented generic shop names, never real businesses.
5. **The existing box geometry gets textures from the packs** (road, sidewalk, concrete, brick, stone, plaster). The look test showed textured assets look pasted on next to flat tan boxes.
6. **Food and gadget props become collectibles**, 10 hidden per zone.
7. **Left out:** sci-fi pack (off-theme), base humanoid (replaced by Characters PSX), car interiors, Vegetation's non-plant props (survival items), killer/monster/hazmat/exotic-dancer characters, hedge seasons other than summer and dead. Duplicate copies (fences and cones inside URBAN, the 3 older character archives) are used once.

## Goals

- Each zone reads as a place in Amman at street level and from above.
- Most of the packs' fitting models appear somewhere (target: every kept pack has at least 60 percent of its models placed).
- Benches, jersey barriers, capped walls, planters and curbs that look skateable are grindable.
- Pedestrians walk sidewalks and step aside for the skater.
- 50+ fps at 1080p on Anan's MacBook in every zone; zone download 25 MB or less.

## Non-goals

- One open connected city, interiors, enterable cars, traffic simulation, new audio, multiplayer.
- New skate obstacles beyond grind edges on placed props.
- Changing tricks, physics feel, camera or progression rules (except adding collectibles).

## Anti-goals (failure even if it works)

- A zone that looks like a British high street. Signs must be Arabic-first.
- Props that block the existing skate lines (rails, ledges, banks, bowl, stairs) or make spawn points unsafe.
- Characters PSX files committed to git or published anywhere other than the deployed game build.
- A noticeably longer wait before PLAY on a normal connection.

## Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| Load source FBX/OBJ at runtime | No pipeline, but 400 MB of building textures, slow FBX parsing, Windows texture paths, cm/m mix | Rejected |
| Convert every model to its own GLB | Simple to address, but the same texture is embedded dozens of times (URBAN shares about 40 textures across 483 pieces) | Rejected |
| **One kit GLB per pack, one node per asset** | One request per pack, shared textures, catalog maps ids to node names | **Chosen** |

FBX/OBJ to GLB runs in headless Chrome with three's own loaders and `GLTFExporter`. This is the same path that rendered the atlas and the look test in this session, so the loaders are already proven on these files. It avoids FBX2glTF and Blender, neither of which is installed. `@gltf-transform` then resizes textures, dedups, prunes and applies meshopt compression.

## Architecture

### Asset sources (`assets-src/`, git-ignored, inside the repo folder)
One folder per pack, extracted from the original archives:
`buildings, characters, cityenv1, cityenv2, industrial1, industrial2, food, gadgets, fences, plants, urban, cars, elbo-buildings, vegetation, hedges`. Plus `overrides/` for replacement textures (Arabic signs). Folder names have no `&` or spaces.

### Pipeline (`tools/assets/`, `npm run assets`)
- `packs.config.mjs`: per pack, which source files to include, unit scale (cm packs: 0.01), up axis fixes, name filters (exclude list), texture max size, and the kit name.
- `convert.mjs`: starts a local static server, opens a converter page in headless system Chrome (`playwright-core`), loads each source, remaps textures by basename (FBX files point at the creator's Windows drive), applies the unit scale, moves each asset's origin to its bottom center, names the node `<assetId>`, and exports the kit with `GLTFExporter` (binary).
- `optimize.mjs`: `@gltf-transform` dedup, prune, weld, resize textures (512 px max, 256 for packs already at 256), meshopt compression.
- `catalog.mjs`: writes `src/world/assets/catalog.gen.ts` with `{ id, kit, node, size: [x, y, z] meters, tris }` per asset.
- Outputs: `public/assets/kits/<kit>.glb` (CC0, committed) and `public/assets/people/<characterId>.glb` (git-ignored, one skinned file per character).
- Idempotent: skips a kit whose sources and config are unchanged (hash file in `assets-src/.hashes.json`).

### Runtime
- `src/world/assets/AssetLibrary.ts`: `GLTFLoader` with `MeshoptDecoder`. `preload(kits, onProgress)` loads kits once. `instance(id)` returns a synchronous clone of the node, using `SkeletonUtils.clone` for skinned meshes. On first load, every material becomes toon through `toonify` (one toon material per source material, shared). Kits that fail to load (the people folder on Pages) resolve as empty rather than throwing.
- `src/shaders/GraffitiMaterial.ts`: export the existing ramps and add `toonify(material, ramp = ramp3)`, which keeps map, color, alpha test, transparency, side and vertex colors. Add `createTexturedToon(url, tileMeters, ramp)` for pack textures on code-made geometry.
- `src/world/geometry/worldUV.ts`: `boxWithWorldUVs(w, h, d)` so one tiling texture repeats at the same density on every box size.
- `src/world/assets/kinds.ts` (hand-written): gameplay metadata per asset id or prefix: collider (`none` | `box` | `boxes`), grind segments in local space, and "small" (no shadow casting).
- `src/world/assets/place.ts`: `placeAsset(ctx, id, { x, y?, z, rotY?, scale? })` adds the instance, a static box collider unless `none`, and one child `Object3D` with `userData.grindPath` per grind segment (so the existing `registerGrindables` traversal finds them). It tracks everything in a `ZoneContext` for unload.
- Zones: `Zone` gains `readonly kits: string[]`. `ZoneManager.switchTo` becomes async: `await library.preload(zone.kits)`, then `zone.load`. `main.ts` awaits the first zone before PLAY is enabled (progress shown on the title screen) and awaits inside the existing zone transition fade.
- Layout data: `src/world/zones/layouts/{skatePark,streetSpot,oldAmman}.ts` hold placement arrays, pedestrian routes and collectible spots, kept separate from zone logic so agents and later edits touch data only.
- `src/world/people/Pedestrians.ts`: spawns characters on routes (closed waypoint loops) and idle spots from the layout. Walking uses the game's `Rig` with `POSES.walk` plus the stride swing from `AnimStateMachine`. Idle uses a standing pose with slow breathing. When the skater comes within 1.6 m, a walker stops and turns toward the skater until it is 2.5 m away. No physics bodies. 12 people or fewer per zone. With no people kit, it does nothing.
- `src/progression/Collectibles.ts`: spots per zone (asset id + position), spinning and bobbing, pickup within 1.2 m, saved in `GameSave.collected: string[]`, and a HUD counter per zone ("Pickups 3/10").
- Arabic signs: `tools/assets/signs.mjs` plus `tools/assets/signs.config.mjs` (per shopfront texture: sign rectangle in pixels, background color, Arabic name, small English line). Renders in headless Chrome canvas with a system Arabic font and writes `assets-src/overrides/buildings/<texture>.png`. The buildings kit is then rebuilt.

### What goes where

| Zone | Character | Main kits |
|---|---|---|
| Skate Park | Fenced public park with spectators | URBAN metal fences, hedges, Vegetation trees, cityenv benches, bins, portaloo, lights, URBAN bollards and trash cans, cars parked at the entrance, plants, idle spectators, a police officer near the gate |
| Street Spot | Downtown shopping street | URBAN roads, sidewalks and traffic lights; shopfront facades (Arabic signs) over box buildings; elbolilloduro buildings at the ends; bus stop, ATM, payphone, mailbox, dumpsters, jersey barriers, cones; construction corner (industrial packs, placard walls); AC units, gas cylinders, pipes and vents on walls; power cables; parked cars; walking pedestrians |
| Old Amman | Limestone hillside and plaza | Existing limestone buildings and minarets retextured; drystone capped walls on terraces (grindable); plaster walls and gates; potted plants on stairs and doorways; rooftop water tanks and solar panels; shutters and garages at street level; cafe tables and chairs; Vegetation trees replacing cone trees; hedges; pedestrians |

Grindable kinds: street bench top, jersey barrier top, concrete roadblock top, drystone and plaster capped wall tops, planter edges, curb edges of sidewalk pieces.

### Error handling
Validate only at boundaries: the pipeline fails loudly on a missing source file or a node-name collision. At runtime, a kit that fails to load logs once and its placements are skipped. A layout id missing from the catalog is a unit test failure, never a runtime check.

### Testing
- Unit (vitest): catalog covers every id used in layouts; placement puts the bounding box bottom center at the target after rotation; grind segments transform to world space correctly; `toonify` keeps map and alpha; pedestrian route stepping and the avoid rule (pure functions); collectible pickup and save merge; `ZoneManager` awaits preload before load.
- Visual: `npm run shots` renders each zone from 4 fixed cameras to `shots/` (git-ignored) in headless Chrome. Agents check their zone with it.
- Gates: `npm run test:run` green (206 existing tests plus new ones), `npm run build` clean, then a manual play check by Anan.

### Deploy
`npx vercel build --prod` then `npx vercel deploy --prebuilt --prod --yes`, so the git-ignored people kit ships. After deploying, curl one people GLB and one kit on skate.var.it.com and expect 200. The Pages workflow is unchanged and runs without people.

## Left to the builder
Exact coordinates, which shopfront goes where, the routes, the shop names, and the camera positions for shots. All of these live in layout and config data so they are cheap to change after Anan plays it.
