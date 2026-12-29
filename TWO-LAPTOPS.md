# Working on this game from two laptops

GitHub is the only bridge between the laptops. If it is not pushed, the other laptop does not have it.

- **Laptop A**: the original Mac. It holds the source asset packs.
- **Laptop B**: the second laptop.

Claude: read this whole file at the start of every session, on either laptop. Follow "Start" before touching code and "Finish" before closing. This repo is public, so never write private emails, tokens or private notes here.

## Current state

Overwrite this section at the end of every session. It stands in for Claude's memory, which stays on the laptop where it was written.

- **Updated:** 2026-12-28, laptop B
- **Branch with the latest work:** `main`
- **Live:** https://skate.var.it.com, same as `main` (the visual upgrade, The Wadi, the grind fix, then traffic through the whole town and the east end, then the wheels, plates and the square round the pitch, then coffee shifts and The East End, then the shop and the fast lifts, then the sky, hills, water and lens round, then the phone version; deployed 2026-12-29). Run `npm ci` after pulling: `n8ao` is a new package.
- **Laptop B:** set up (Windows 11, Node 24, people models, Vercel linked). Steps 1 to 7 done. Deploying from it needs the two Windows fixes under "Deploy".
- **Feel-check fixes, five pieces.** Designs and plans are in `docs/superpowers/`:
  1. Ramps: merged (PR #2), live.
  2. Trick camera: merged (PR #3), live.
  3. Bails and get-up: merged (PR #4), live. Nine falls in `src/player/bail/falls.ts`, the body's motion in `BailBody.ts`, posing in `FallPoser.ts`.
  4. Walk: merged. The cycle is `src/player/anim/walkCycle.ts` (the old one ran backwards).
  5. Layouts of all three zones, from real spots: 7Hills Skatepark, Al-Thaqafeh Street in Shmeisani, the Al-Kalha stairs. Partly done: real bowls (`Bowl.ts`) in the park and Old Amman, a half-pipe, stair decks and kickers downtown.
- **Manual:** merged. Shift starts it and sets it down; W and S only lean after being released once; slower needle (`ManualBalance.ts`).
- **Grind heights:** merged (PR #5). A rail's `position.y` is what its posts stand on, and `height` is from there to the top of the pipe. `Skater.rideRail` puts the feet on the line. Rails are solid now: rolling into one without F is a wall hit.
- **Known problems, grinds and props:** fixed: grinds follow the rider's heading and speed, and are balanced with A and D. The invisible street benches are fixed (`litMaterial`). Old Amman's banks are fixed too.
- **Trick pieces** (`docs/superpowers/specs/2026-12-17-tricks-design.md`, approved): All four are merged. K moves are data in `src/player/tricks/moves.ts`, the meter is `SpecialMeter.ts`. Combos now stay open 0.8 s after a landing (`ComboWindow.ts`) and only a bail loses them. Effect levels are in `src/effects/Impact.ts`. Flip strips: `pose-lab.html?s=flips&board=0`, K moves: `?s=moves`.
- **Structure added 2026-12-17:** `src/main.ts` runs three states (title, play, stopped) and the screens in `src/ui/`. Scenery is merged per 48 m block after loading (`bakeStatic.ts`), and physics has no step, only rays (`StaticGrid.ts`). Surfaces are drawn by `src/shaders/surface.ts`. Named jumps are data in `src/world/gaps.ts`, each ridden in `tests/world/gaps.test.ts`. All sound is code: `AudioManager.ts`, `Music.ts`, with the tune in `score.ts`.
- **Visual upgrade (2026-12-26):** checks and frame cost are in `docs/superpowers/plans/2026-12-26-visual-upgrade.md`.
  - Look: every material is a lit `MeshStandardMaterial` (`litMaterial`, `createSurface`); the toon look is gone. Shader edits stack through `src/shaders/patch.ts`. `Material.clone()` drops them, so copy `onBeforeCompile` and `customProgramCacheKey` too (see `KitCar.ts`).
  - Limestone on the buildings (`limestone.ts`), roof tanks and solar heaters (`RoofGear.ts`), the skyline from photos (`Landmarks.ts`, `Hills.ts`).
  - Shop names are data in `src/world/assets/shopSigns.ts`, painted at load. Anan chose the names; keep the spelling. The QahwaBlk logo is traced in `qahwaBlk.ts`.
  - Rails are steel, ledges are concrete with angle iron.
  - The Wadi (`zones/TheWadi.ts`, at (121, 0, 112)): a fourth zone that is a full skatepark, reached by the road south of the Skate Park.
  - Anan has listened to the sound and likes it. Not checked by a person: how hard the Wadi's goals and medals are.
- **Light:** `TimeOfDay.ts` holds the day, sunset and night looks; by default the hour in Amman picks. Lit windows are in `src/shaders/night.ts`, lamps in `src/world/Lamps.ts`.
- **Newest tricks:** copings grind all the way round the bowls (`GrindDetector.carryOn`); wall rides are `catchWall` and `rideWall` in `Skater.ts`. Ground murals and the two painted walls are in `Murals.ts` and `artWalls.ts`. After a bail, walking up to the board gets you on it.
- **Town traffic (2026-12-26):** 20 vehicles on one closed line through the whole town (`traffic/circuit.ts`): downtown, the west road to Old Amman's gate and back, the east road past the Skate Park, round the circle at its end (الدوار التاسع), and back. The gas truck, two buses, three Coasters and 14 kit cars (`KitCar.ts`), four of them taxis. In `src/world/traffic/`: `StreetPath.ts` is the line, `Traffic.ts` the driving (each driver has a `Manner`; stops, queues, passing where the road is `WIDE`, brakes and horns for the rider), `Signals.ts` the traffic lights at the two zebra crossings, `downtown.ts` who drives. People cross on red (`crossing` in `people/walk.ts`, `layouts/connectors.people.ts`) and the traffic waits for them. Keep the line clear: `tests/world/traffic/` drives it against every solid prop in town, and `tests/player/city/Skitch.test.ts` is towed round all of it. Vehicles are KINEMATIC bodies, added after the bake.
- **Traffic at low frame rates (2026-12-26):** at 24 to 30 frames a second a nose can roll a little past a red line or a stop; distances to them are signed (`since`), so it still counts. `MOUTH` in `circuit.ts` is both the tarmac at the circle and what the test holds the cars to.
- **Towing:** the balance stops getting harder after `TIRES_FOR` seconds (`Skitch.ts`), so a lift right across town can be held. Arriving in another zone on a bumper is a trick ("Lift to ...").
- **A lift is worth it (2026-12-26):** the driver who is held steps on it (`RUSH`, `clearTheRoad` in `Traffic.ts`): what is ahead within 350 m hurries too, stops are skipped and lights stay green (`Signals.update(dt, stay)`). About 10 m/s over a lap, up to 19 on the straights. All tow tricks count once for the multiplier (`SAME_TOW` in `TrickSystem.ts`), and metres pay less after the first 100 (`Skitch.ts`).
- **Money and the shop (2026-12-26):** one purse in piastres in the save (`progression/shop/Wallet.ts`): shift wages, combos (a dinar per 2,000 points) and goals (JD 5) pay into it. `ShopMenu.ts` sells boards (`unlock: price` in `decks.ts`), things to wear and trail colours (`shop/items.ts`). Looks only, never better stats, so scores stay fair. Gear is built in code (`player/gear/models.ts`) and cut to each rider by measuring the head and neck (`gear/fit.ts`).
- **Shift board:** mode `shift` on the zone `town`, scored in piastres.
- **Camera:** beside something close or behind something narrow it swings round before it climbs (`wayRound` in `Camera.ts`).
- **Slow computers:** measured with the processor slowed 4 times, a drop in quality takes 13 ms. The first drawing of the town takes about 4 s there, so Loading stays up until it is done.
- **Night and the east end:** floodlights are data (`floods` on a zone, `FloodMast.ts`); walls take `lightAtNight(..., 'wall')`, murals `'paint'`. North of the circle is a car park, south of it a football pitch (`zones/eastEnd.ts`), both with ledges to grind.
- **Vehicles:** `GasTruck.ts`, `CityBus.ts`, `Coaster.ts` (paint jobs in `COASTER_PAINTS`), built with `Paintwork.ts`, lettered by `PaintedSign.ts`. The truck's tune is `playGasTruck` in `AudioManager.ts`, heard within 32 m; `Music.setAside` lowers the band beside it.
- **Coffee shifts (2026-12-26):** a second thing to play for beside the two-minute run. Rules, clock, tips and `WAGES` (its medals, estimates) are in `progression/coffee/CoffeeShift.ts`, the world part (marker, beam, route) in `CoffeeLayer.ts`, customers and carts in `world/coffeeStops.ts`, the roads for the arrow in `world/streets.ts`. `tests/world/coffeeStops.test.ts` holds every stop and every road clear, 0.9 m each side: run it after moving anything solid. A steady rider lasts 4 to 6 minutes. Its goals have the zone `connectors` (`TOWN`) and count anywhere.
- **Sky, land, water and lens (2026-12-26, second visual round):**
  - Cost on laptop B, High, 1600x900: 7 to 8.6 ms a frame. The first visit loads slower than before (15.7 s against 13.2 s, more shaders to compile); later visits do not.
  - Levels: `Quality.ts` lists what each level pays for (`with`). High has all of it, Medium the lens and motion blur, Low none.
  - Sky and air: clouds are marched into a map of the sky, a strip a frame (`shaders/clouds.ts`); fog and god rays are marched at a third of the size (`effects/VapourPass.ts`). Amounts per hour of the day are in `TimeOfDay.ts`.
  - Hills: ridged noise (`world/terrain.ts`) with a city laid out by rule on them (`world/hillCity.ts`).
  - The basin south of the pitch (`BASIN` in `layouts/connectors.ts`): waves from a JONSWAP spectrum (`world/water/`), ripples from the board and the fountains, a walk with a gap in it.
  - Mirrors: a material that calls `mirrored()` or `wettable()` (`shaders/wet.ts`) writes how much it mirrors into the picture's alpha, and `effects/ReflectionPass.ts` reads that straight after the scene. Nothing may write alpha in between.
  - Plants are grown in code (`world/foliage/`), wind is `shaders/wind.ts`. Drops, dust and leaves are simulated on the GPU (`effects/Particles.ts`).
  - Motion blur (`effects/MotionBlurPass.ts`) has to be told what moves by itself: `whatMoves()` in `main.ts`. It can be turned off in Settings.
  - `skater.position` is the body, 0.9 m up. For the wheels use `riderMode.pose().feet`.
- **The East End (2026-12-26):** the car park and the pitch are a place of their own (`here` on a region in `worldLayout.ts`), with goals, spots and three gaps but no two-minute run.
- **People in vehicles (2026-12-26):** `objects/cabin.ts` draws the inside of a car in its window, by ray, so parked cars merged into the scenery have it too. Seats are data. Buses are lit at night.
- **Small things** are merged apart and left out past 95 and 160 m (`SPECKS` in `bakeStatic.ts`, `OpenWorld.cull`), about a third fewer draws in Old Amman. The camera looks past poles (`sightHit`). Quality Low keeps the sun casting with its shadow at zero: switching `castShadow` recompiled every material.
- **Phones (2026-12-28), merged (PR #14):** upright shows "Turn your phone sideways"; Anan does not want a portrait layout.
  - Touch: `TouchControls.ts` is one layer over the picture that takes every finger (floating stick on the left 38%, six pads, drag to look, tap the points to bank). It presses the same keys a keyboard would. `tricks(keys)` and `brakes` decide when up and down mean a trick and not pushing or braking.
  - Steering (2026-12-29, on the branch `claude/project-thread-i2itd1`, not merged or deployed yet): the stick says how much, not only which way. `lean()` in `TouchControls.ts` turns pixels into `steer`, `pushes`, the brake and `walk`; `Skater` reads `steer` (absent for keyboard and gamepad, which turn as before) and is calmer at speed (`STEER_CALM`). The four direction keys still go out, for tricks, balance and spins. Numbers to tune by feel: `STICK_REACH`, `STEER_CURVE`, `STEER_CALM`.
  - Rules that hold on touch only, in `main.ts`: one push up cruises, spins settle on half turns (`Skater.easySpin`), no falls from walls or late flips until the first four hints are done (`hints.early`), a combo on a ramp banks after 4 s with no trick.
  - Look: all phone styles are under `.has-touch` at the end of `ui.css`. The HUD keeps to the edges; one small line for tricks. Menus are cut in parts by `partChips`.
  - `phone.ts`: full screen, screen kept awake, Back pauses. Quality starts at Medium on phones.
  - Every material is compiled before the title opens (`compileAsync` in `main.ts`): arriving downtown used to freeze for over 4 s.
  - Checked by touch in Chrome on a laptop only. Not on a real phone, an iPhone or a slow one.
  - What is left and eight ideas to build next: `docs/superpowers/plans/2026-12-29-phone-next.md`.
- **Wheels (2026-12-26):** the pack's tyres have their own X axis pointing at the ground, so turning them about it spun them like turntables. Now every wheel hangs on a hub (`objects/wheels.ts`): `Traffic.roll` turns the hub by the road that passed under it and steers the front ones. Hubs are empty after `createDowntownTraffic`: `WheelFleet` draws all wheels, one draw per kind, and blurs a hubcap over twice what it turned since the last picture, or it would seem to run backwards from about 20 km/h. Call `city.follow()` after every `traffic.update`.
- **Kit cars:** what is where on each car (windows, lamps, grille, plates) is measured data in `SHAPES` in `KitCar.ts`; a repaint leaves those alone. Tyres are rebuilt round by `roundTyre`. `plates.ts` hangs the number plates, `groundShade.ts` the dark under each car. Parked cars go through `parkedCar`. Taxi plates are white like the rest: their real colour is not confirmed.
- **Square round the pitch:** `PAVED`, `BEDS` and `PLANTER` in `layouts/connectors.ts`; the planters' walls are ledges to grind.
- **Vehicle lights and engines (2026-12-25):** `traffic/VehicleLights.ts` draws headlights, the road in front and brake lights after dark, placed by `lamps` on each vehicle. `playEngine` in `AudioManager.ts` runs one engine per vehicle, heard within 26 m, pitched by `engine`. Levels were measured, not checked by ear.
- **Next level (2026-12-25): merged (PR #13), live.** Design and table of pieces: `docs/superpowers/specs/2026-12-25-next-level-design.md` and the plan of the same name.
  - Riding: C cruises (`Skater.cruising`), W only pushes when speed is needed (`PushCycle.ts`), and rolling keeps speed. Pumping with W on a curve.
  - Ramps: airs turn round by themselves (hold S early to come back fakie), F straight up a ramp is a lip trick on the coping (`tricks/stalls.ts`, poses in `anim/rampPose.ts`), a slow roll off the deck drops in. Strips: `/pose-lab.html?s=pipe`, `?s=stalls`, `?s=steps`, `?s=powerslide`.
  - Camera: `cameraViews.ts`, V or Settings. Close is the default.
  - Scoring: `StyleRank.ts` (D to S+), landing quality in `LandingJudge.ts`, worn tricks in `Staleness`, the signature word. The music follows the rank.
  - Boards: `progression/boards/`, on this browser only; medals in `medals.ts`, the daily run in `daily.ts`. An online store would replace `LocalLeaderboardStore`.
  - Ghost: `player/ghost/`. A new field in `SkaterAnimState` must be added at the end of `channels.ts`, or the ghost will not show it.
  - Riders: stats and traits in `player/riderStats.ts`. New movement code should read `skater.rider`.
  - Runs: letters, tapes and spots in `progression/runGoals/`, places in `layouts/<zone>.goals.ts` and `world/spots.ts`.
  - Traffic tricks: `player/city/`, holding on to a bumper with F and near misses.
  - Not checked by a person: every new sound, and how hard the medal and spot scores are.
  - The block `tools/shots/route.ts` used to report at the Skate Park gate was the grind ledge at z 10.5, which belongs there. The sweep stops before it now.
- **Next:** what is unticked in `docs/superpowers/plans/2026-12-17-overnight.md`, section C.
- **Where to tune:** `LandingJudge.ts` (bail strictness), `src/player/tricks/catalog.ts` (trick timing), `src/player/anim/poses.ts` and `src/player/anim/tricks.ts` (poses). With `npm run dev` running, `/pose-lab.html` shows poses from four angles, and `/pose-lab.html?s=fall&fall=all` shows every fall frame by frame (`&skin=alien`, `&view=front`, `&side=-1`).

## Set up laptop B (once)

Commands are for a Mac terminal. On Windows, run them in Git Bash.

**1. Install** Node 24 (the version GitHub builds with; `a89412d` made the tests work on Node 25 and newer too), git, the GitHub CLI (`gh`) and Google Chrome (the screenshot tools use it).

**2. Sign in.** Anan runs these himself, because they open a browser:

```sh
gh auth login -h github.com -p https -w -s workflow
npx vercel login
gh api user --jq .login
```

The last line must print `AnanK-sudo`. If it prints anything else, stop and fix that first.

**3. Clone the repo:**

```sh
git clone https://github.com/AnanK-sudo/amman-skateboard-legend.git
cd amman-skateboard-legend
npm ci
```

**4. Set the commit identity for this repo only.** The noreply address keeps a private email out of public history. Anan runs this himself, because the guard hook stops Claude from changing git identity:

```sh
git config user.name "AnanK-sudo"
git config user.email "279118269+AnanK-sudo@users.noreply.github.com"
```

**5. Get the people models.** They are not in git because their license forbids re-uploading the files. This copies them from our own live game, for our own laptops only (132 files, 12 MB):

```sh
mkdir -p public/assets/people
grep -o '"people/[A-Za-z0-9_]*"' src/world/assets/catalog.gen.ts | tr -d '"' | sort -u | while read -r id; do
  curl -fsS --retry 5 --retry-all-errors -o "public/assets/$id.glb" "https://skate.var.it.com/assets/$id.glb" </dev/null
done
ls public/assets/people/*.glb | wc -l
```

The count must be 132. If it is lower, run the block again.

**6. Link Vercel from an empty folder.** Never run `vercel link` inside the repo: with `--yes`, or when Claude runs it, it also tries to connect the GitHub repo to Vercel. Every push would then deploy a build with no people.

```sh
T=$(mktemp -d)
npx vercel link --cwd "$T" --project anan-skate --scope anansredvercel-team --yes
cp -R "$T/.vercel" .
npx vercel pull --yes --environment=production --scope anansredvercel-team
```

**7. Check it works:**

```sh
npm run test:run
npm run dev
```

All tests pass, pedestrians walk the streets, and Customize shows 14 riders.

## Start (every session, both laptops)

```sh
git status -sb
git fetch origin
git switch main
git pull --ff-only
npm ci
```

- If the first command lists changed files, deal with them before going on.
- Then read "Current state" above. If it names a branch other than `main`, run `git switch <branch>` and `git pull --ff-only`.
- If `--ff-only` refuses, this laptop has commits that were never pushed. Run `git pull --rebase`, then the tests, then push.

## Finish (every session, both laptops)

1. Run `npm run test:run`.
2. Update "Current state" above.
3. Commit, then push with the command below.
4. Run `git status -sb`. It must show no changed files and no `ahead`.

**Finished work** goes to `main`. **Unfinished work** goes to a branch (`git switch -c wip/<topic>`), because every push to `main` publishes the GitHub Pages version. Then also update "Current state" on `main`, so the other laptop finds the branch.

This push command is for both laptops. Plain `git push` hangs on laptop A.

```sh
GIT_TERMINAL_PROMPT=0 git -c credential.helper= \
  -c credential.helper='!f() { test "$1" = get && printf "username=x-access-token\npassword=%s\n" "$(gh auth token)"; }; f' \
  push -u origin HEAD
```

Work on one laptop at a time. Finish on one before starting on the other.

## Deploy to skate.var.it.com (either laptop)

Pushing does not update skate.var.it.com. Deploy only from `main`, pushed, with all the people models present:

```sh
git fetch origin
git status -sb
git rev-parse HEAD origin/main
ls public/assets/people/*.glb | wc -l
```

Go ahead only if there are no changed files, the branch is `main`, both hashes match and the count is 132. Then:

```sh
npx vercel build --prod && npx vercel deploy --prebuilt --prod --yes
```

**On laptop B (Windows)** the build needs two things, or it fails:

- Developer Mode on (search for it in Windows Settings). Without it the build stops with an `EPERM ... symlink` error.
- Vercel 65.0.0. Version 69.2.0 stops with `Cannot find module '@vercel/static-build/package.json'`, because the links it makes to its own files do not work on Windows.

```sh
npx vercel@65.0.0 build --prod && npx vercel@65.0.0 deploy --prebuilt --prod --yes
```

Never use plain `vercel --prod`: it uploads the source files, including the licensed people models, and builds in the cloud. Afterwards, open the site and check that people are walking around.

## What does not travel through GitHub

| Thing | Where it is | On laptop B |
|---|---|---|
| People models, `public/assets/people/` | laptop A and the live site | setup step 5 |
| Source packs, `assets-src/` (1 GB) | laptop A only | not needed to write code, play or deploy |
| Vercel link, `.vercel/` | each laptop | setup step 6 |
| Claude's memory and personal skills | each laptop | use "Current state" and `CLAUDE.md` instead |
| Game saves (unlocks, rider, pickups) | each browser | start fresh |
| Branch `main-pre-rewrite` | laptop A only | never push it |

## Rules that protect the project

- **Run `npm run assets` on laptop A only.** It needs the source packs, and if it runs without the people models it removes all the people from `catalog.gen.ts`.
- After converting new models on laptop A, commit the kits and `catalog.gen.ts`, push, and deploy straight away. Laptop B then repeats setup step 5. If the number of people changed, update every 132 in this file.
- Never commit `public/assets/people/` or `assets-src/`, and never force them in with `git add -f`.
- Before merging a pull request on GitHub, turn on "Keep my email addresses private" in GitHub Settings, Emails. Otherwise GitHub puts the account's email in the public merge commit, whatever the laptop's git settings say. While it is off, merge on a laptop instead (`git merge --no-ff`, then push `main`): GitHub still marks the pull request as merged.
- Never run `git push --all`, `--mirror` or `--force`.
- Put decisions and designs in `docs/superpowers/`, not only in a chat, so the other laptop has them.

## First message for Claude on laptop B

> Clone https://github.com/AnanK-sudo/amman-skateboard-legend, read TWO-LAPTOPS.md and CLAUDE.md, and take me through "Set up laptop B" one step at a time. Skip what is already done. Pause when I need to sign in or run something myself. Verify each step before moving on, and don't deploy.
