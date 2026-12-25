# Visual upgrade, rails and a full skatepark: where it stands

State on 2026-12-26. Built and checked, on top of `201a523`.

## What Anan asked for
"go on all of the options - also i dont like the rails colors as they look out of context with the lime green and the baby blue. alsao maybe we need to change the layout OR actually create a new layout map that is a full skatepark"

The options were:
1. Picture fixes: smooth textures, sharper shadows, contact shading, stronger colour, a light edge on the rider.
2. Amman look: limestone buildings, lit windows, Arabic signs, roof tanks and dishes, better dust and board trail.
3. Realistic materials: surface detail and reflections.

Shared leaderboards are out of scope.

## Built
From the earlier request, finished and tested:
- Vehicle lights (`src/world/traffic/VehicleLights.ts`) and an engine sound per vehicle (`AudioManager.playEngine`).

From this request, first version, seen in captures of three zones:
- **Materials:** `litMaterial` and `createTextured` (were `toonify` and `createTexturedToon`) in `src/shaders/GraffitiMaterial.ts` now make `MeshStandardMaterial`. The toon ramps and `createNeonMaterial` are gone. All kit textures are drawn smoothly.
- **Surfaces:** `src/shaders/surface.ts` has procedural relief and roughness, faded out between 16 and 34 m.
- **Shader edits stack** through `patch()` in `src/shaders/patch.ts`; `worldVaryings()` gives `vWorldP` and `vWorldN`.
- **Sky light and reflections:** `SkyLight` in `src/core/environment.ts`, refreshed when the time of day changes.
- **Shadows:** `followSun` keeps an 84 m wide shadow area ahead of the camera, moving in whole texels. High uses a 4096 map, Medium 2048, Low none.
- **Contact shading:** new dependency `n8ao` 2.1.2 (CC0), typed in `src/n8ao.d.ts`, High only.
- **Grade:** contrast and saturation effects in the composer; light levels per time of day in `src/core/TimeOfDay.ts`.
- **Rider edge light:** `src/shaders/rim.ts`, on the `people/` models only.
- **Limestone:** `src/shaders/limestone.ts`, applied in `dress()` in `src/world/assets/AssetLibrary.ts` to `facades`, `elbo-buildings` (both above 4.4 m) and `urban-buildings`; those kits also get night windows.
- **Rails and ledges:** rails are galvanised steel with dull posts and bolted feet, ledges are concrete with angle iron on both long edges. Grind paths and colliders are unchanged.

Added after the first version, all built:
- **Amman:** warm lit windows, roof tanks, solar heaters and dishes (`RoofGear.ts`), a skyline from photos (`Landmarks.ts`), Arabic shop signs with the names Anan gave (`shopSigns.ts`), the QahwaBlk logo (`qahwaBlk.ts`).
- **The Wadi:** the fourth zone, id `wadi`, at (121, 0, 112). A new zone and not a changed one, so the gaps, spots, goals and medals of the other three stay as they are.
- **Dust and trail:** noise-shaped dust lit by the time of day; a soft warm ribbon behind the board.
- **Traffic:** 11 vehicles with drivers who differ (`Traffic.ts`, `downtown.ts`, `KitCar.ts`).

## Checks, 2026-12-26
- Type-check, all 1392 tests, the production build and the GitHub Pages build pass. The Pages build was played without the people folder: no errors, nothing missing. The route sweep is clear.
- Every zone seen by day, sunset and night at High. Medium and Low were looked at in one or two places. Menus with four zones, fast travel, the ghost and a phone-sized screen were looked at.
- Not checked: any sound by ear, a real phone, a weaker laptop, how hard the Wadi's goals and medals are for a person.

## Frame cost
RTX 4050, 1600x900, High, 40 frames per place, in ms (draw calls). Before this work: 1.5 to 3.3 ms, 370 to 910 draw calls.

| Place | Day | Sunset | Night |
|---|---|---|---|
| Street Spot | 3.25 (746) | 3.51 (897) | 3.95 (699) |
| Skate Park | 2.43 (347) | 2.82 (436) | 2.72 (355) |
| Old Amman | 3.13 (415) | 3.27 (424) | 3.46 (394) |
| The Wadi, from the terrace | 3.88 (889) | 4.30 (1022) | 4.09 (889) |
| The Wadi, in the bowl | 2.17 (279) | 2.55 (415) | 2.32 (287) |

### What a new zone touches
- Code: the zone class and `layouts/<zone>.ts`, `.people.ts`, `.pickups.ts`, `.goals.ts`; `layouts/goals.ts`; `src/main.ts` zones array; `src/world/worldLayout.ts`; `zones/Connectors.ts` and `layouts/connectors.ts`; `src/world/gaps.ts`, `spots.ts`, `Murals.ts`, `artWalls.ts`; `src/progression/boards/daily.ts` and `medals.ts`, `challenges.ts`, `UnlockManager.ts`; `src/dev/shots.ts`; `tools/shots/shots.ts`.
- Tests: `tests/world/rideZone.ts` (`ZONE_BUILDERS`), `gaps.test.ts` (`build`), `runGoals.test.ts` (`WAYS`), `spots.test.ts` (four to six spots a zone, none overlapping), `railHeights.test.ts`, `riderReach.test.ts`, `layouts/`.
- Every gap, letter and tape is ridden to by the real rider in those tests.
- The daily run picks from `ZONES` by its length, so a fourth zone changes which zone each day gets.

## Numbers to compare with
RTX 4050, 1600x900, High. Before this work: 1.5 to 3.3 ms a frame over the zones, 370 to 910 draw calls. The throwaway prototype downtown by day: 3.5 to 3.7 ms with contact shading, 2.53 ms without. No weaker laptop or phone has been measured.

## Working notes
- Use `npx vitest run --dir tests`. Without `--dir` it also runs old copies under `.claude/worktrees/`.
- Run one dev server and point every capture at it. Three at once fought over `node_modules/.vite`.
- `OpenWorld.bake()` merges static scenery by material, so share materials and add moving things after it.
