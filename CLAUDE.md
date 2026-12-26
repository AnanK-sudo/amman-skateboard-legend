# Amman Skateboard Legend

Browser-based 3D skateboarding game set in Amman. Repo `AnanK-sudo/amman-skateboard-legend` (was anan-skate until 2026-10-10).

Worked on from two laptops. Read `TWO-LAPTOPS.md` first in every session: it has the current state, the start and finish steps, and the deploy checks.

## Stack
Three.js (rendering), cannon-es (physics), Vite (bundler), TypeScript

## Commands
```
npm run dev          # Dev server with HMR
npm run build        # Production build to dist/
npm test             # Tests (interactive/watch)
npm run test:run     # Tests (CI mode, single run)
```

## Structure
```
src/main.ts       entry point, scene init
src/core/         game loop, engine utilities
src/player/       player controller, input handling, rider stats, ghost, traffic tricks
src/world/        terrain, obstacles, level geometry
src/effects/      visual effects, particles
src/shaders/      custom GLSL shaders
src/ui/           HUD, menus
src/progression/  scoring, unlocks, boards and medals, run goals
api/, server/     the shared leaderboards on Vercel (Neon Postgres)
tests/            unit and integration tests
```

## Deploy
- GitHub Pages: every push to `main` runs `.github/workflows/pages.yml`, which builds with `GITHUB_PAGES=true` so the site lives under `/amman-skateboard-legend/`.
- Vercel project `anan-skate` deploys only from the CLI, prebuilt from a laptop that has all the people models (check in `TWO-LAPTOPS.md`) so the git-ignored people kit ships: `npx vercel build --prod && npx vercel deploy --prebuilt --prod --yes`, at base `/`. `.vercelignore` keeps `assets-src/` (licensed sources) out of any upload.
- GitHub Pages builds have no `public/assets/people/` (not in git) and compile the people requests out (`VITE_PEOPLE=off` via vite `define`).

## World assets (2026-12-06)
- `npm run assets` converts itch.io packs in `assets-src/` (git-ignored, ~1 GB) into kit GLBs in `public/assets/kits/` plus `src/world/assets/catalog.gen.ts`. Characters PSX output goes to `public/assets/people/`, git-ignored: its license forbids re-uploading, so never commit or push it.
- Open world (2026-12-06): `src/world/worldLayout.ts` places every zone at once (`OpenWorld`): downtown (Street Spot) at the origin, Old Amman at (-160, 0, -26) through its east gate, the Skate Park at (150, 0, -7.5) along downtown's south road, The Wadi (a full skatepark) at (121, 0, 112) south of the Skate Park, joined by `zones/Connectors.ts`. Traffic drives one closed line through all of it (`src/world/traffic/circuit.ts`). Zone code stays in local coordinates; `OpenWorld` shifts bodies and grind paths. Tab is fast travel. `node tools/shots/route.ts` sweeps the routes for blocking colliders.
- Rider skins (2026-12-06): `src/player/skins.ts` lists 14 riders (13 Characters PSX plus the original `skater.fbx`), Teta by default, picked in Customize and saved as `save.skin`. Any mixamo-rigged character works: the Rig levels A-pose arms so the T-pose trick poses fit, and a skin's `head` height rescales models built at another size (the alien comes in about 330 times too big). Portraits render in the browser at runtime. GitHub Pages only has the original. `node tools/shots/skins.ts` renders every rider riding, pushing, flipping and walking to `shots/skins/`.
- Character_Monster to _05 in Characters PSX 1.2 have no skeleton; copy the rigged ones from the older `Characters_psx.rar` (`Models/Killers/`) into `assets-src/characters/.../Rig/Killer_M/` before `npm run assets`.
- Look (2026-12-26): lit `MeshStandardMaterial` everywhere, made by `litMaterial` and `createSurface`; add shader edits with `patch()` in `src/shaders/patch.ts`. Shop signs are painted in code from `src/world/assets/shopSigns.ts`.
- Zone dressing is data: `src/world/zones/layouts/<zone>.ts` (placements, keepClear, cameras), `<zone>.people.ts`, `<zone>.pickups.ts`. Colliders and grind lines per asset come from `src/world/assets/kinds.ts`.
- `npm run shots -- <zone|all>` renders 4 views per zone to `shots/` on the GPU; `npm run assets:sheets` renders every kit as a contact sheet; `node tools/assets/usage.ts` reports kit usage; `node tools/assets/signs.ts` repaints the Arabic shop signs.

## Notes
- cannon-es is a maintained fork of cannon.js. Use its API, not the original cannon.js docs.
- Physics runs at a fixed timestep. Decouple physics updates from the render loop.
- GLSL in src/shaders/: Vite imports these as strings via ?raw or a shader plugin.
- Build asset URLs from `import.meta.env.BASE_URL`, never a leading `/`, or they 404 on GitHub Pages.
- The debug readout only renders on the dev server (`import.meta.env.DEV`).
- Physics is never stepped: riders, boards and falls move themselves and ask the world by ray. After moving a static body by hand, call `PhysicsWorld.refresh()`.
- Static scenery is merged after load (`OpenWorld.bake()`). Anything that must move or change later is added after the bake, as people and pickups are.
