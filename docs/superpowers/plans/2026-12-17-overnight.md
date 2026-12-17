# Overnight build, 2026-12-17

Anan asked for this while asleep: finish the tricks, review the whole game, build every finding, merge, deploy, then look again for more. Merging to `main` and deploying this work is approved. Rules in `CLAUDE.md` and `TWO-LAPTOPS.md` still apply (no force-push, no people models in git, deploy only from a clean pushed `main`).

**If you are picking this up:** read this file, `git status`, `git log -5`. Tick items as they land.

## A. Tricks (branch `feat/air`)

- [x] `tricks/moves.ts` (K moves as data), `SpecialMeter.ts`, `anim/flipCurve.ts`, catalog (doubles, triples, 720, 900, moves, bluntslide, darkslide)
- [x] `Skater.ts`: lip boost, floaty pipe air, 750 deg/s pipe spins that settle on half turns, J again adds a turn, K moves, handplant at the lip
- [x] `anim/tricks.ts`: share `flipCurve`, `FLIP_BODY` through `TRICKS[id].base`, poses for the K moves
- [x] `SkaterModel.ts`: turn rider and board with `bodyTurn()` about the body's centre, body varial turns the feet too, plant hand on the coping by IK, foot lifts along the board's up and not the world's, darkslide board upside down
- [x] `main.ts`: `presses.move`, J in the air adds a turn, meter (bank ids before `cashOut`, spend, bail, drain), `landClean(halfTurns + moveTurns)`, MORE AIR, HUD meter, trail colour
- [x] Trick list: K moves, J again, spins to 900
- [x] Tests, pose strips looked at, real-game check: 1.1 s or more from a 20 m run-up, every move lands
- [x] Merge and deploy

## B. Review findings, 2026-12-17 (branch `feat/polish`). Build all of them

Measured on laptop B (RTX 4050, 1280x720): 24 to 32 ms a frame in every zone. The CPU spends 14 to 19 ms on 1,070 to 1,950 draw calls; shadows are about half of it. Post-processing costs 1 to 3 ms.

### Broken
- [x] B1 Escape in the pause menu, and T in the trick list, do nothing: the engine is paused, so nobody reads the key. The trick list cannot be closed at all
- [x] B2 Keys stay stuck when the window loses focus while one is held
- [x] B3 Restart only resumes
- [x] B4 The minimap is blank away from the world origin, and shows nothing but the player
- [x] B5 15 challenges exist, but nothing shows them, their progress, or that one was completed. Every zone counts for every challenge
- [x] B6 Score starts at the high score, so NEW BEST shows on every banked combo
- [x] B7 Old Amman banks slope a quarter turn off
- [x] B8 Blob shadow and board trail sit at a fixed height, so they are under ramps and decks
- [x] B9 No way to mute or turn the sound down
- [x] B10 Time played counts from page load, menus included
- [x] B11 The bail fall-through reset puts the rider at the world origin, whatever zone they were in

### Speed
- [x] S1 Merge static scenery by material into blocks: far fewer draw calls
- [x] S2 Outline materials: one shared, not one per rail
- [x] S3 Trail, dust, focus and camera allocate every frame
- [x] S4 Quality setting (high, medium, low) plus automatic pixel ratio when frames run slow; nothing handles high-density screens today
- [x] S5 Split three.js out of the 1.3 MB bundle so it stays cached between deploys

### Looks
- [x] V1 Concrete is stretched into streaks down the sides of ramps, ledges and boxes. Give ramps real texture coordinates
- [x] V2 Old Amman ramps are flat cream with no texture
- [x] V3 Sky: sun glow, clouds, and a hazy skyline of Amman hills instead of a brown band on the horizon
- [x] V4 Shadows go nearly black, and the vignette is heavy. Lift them; warmer sun, cooler shade
- [x] V5 Depth of field blurs most of the street while riding. Keep it for big moves
- [x] V6 Plazas are one huge repeated texture: break it up with large soft variation
- [x] V7 Board trail is a one-pixel line. Make it a ribbon that follows the board
- [x] V8 Dust is grey squares. Soft puffs
- [x] V9 Speed lines are an invisible overlay. Real streaks at high speed
- [x] V10 Street lamps glow

### Screens
- [x] U1 Main menu: the game itself behind it with a slow camera, rider on show, continue, challenges, settings, controls
- [x] U2 Pause menu: challenges for this zone, real restart, settings, keyboard use
- [x] U3 Customize: one tidy screen that fits, decks shown as decks with their names, what unlocks them
- [x] U4 HUD: labels unreadable on light ground, messages land on top of each other, combo panel small and far away
- [x] U5 Trick list: grouped, in two columns, K moves and specials
- [x] U6 Zone switch and zone entry card
- [x] U7 First-run hints: a few prompts on the ground, gone once done
- [x] U8 Settings: sound, music, quality, camera shake, reduced motion, saved

### More game
- [x] G1 Two-minute run: a timed score attack with a result screen and best per zone
- [x] G2 Challenges for K moves, doubles, specials, manuals and gaps
- [x] G3 Gaps: named jumps with bonus points
- [x] G4 Music made in code, off in settings
- [x] G5 Better rolling, grind and pop sounds; city ambience
- [x] G6 Gamepad support
- [x] G7 Touch controls for phones
- [x] G8 Instant retry: R puts the rider back on the board at the last safe spot

## C. Second look

Play every zone again after B, list what is left here, build it, deploy.

## C. Second look (2026-12-17)
- [x] C1 Pops off kickers lost up to half the forward speed, and the air slowed the rider like ground. Both fixed: gaps can be cleared
- [x] C2 A full ollie off a kicker counted as too high a drop. Safe drop 2.5 to 4 m, crouched 6 to 8 m
- [x] C3 Downtown had no ramp: half-pipe, decks behind the stairs, hubbas, dumpster and dock kickers
- [x] C4 Both bowls were a ring of boxes above a hidden floor: real bowl, open on one side
- [x] C5 Time of day: day, sunset and night with lamps
- [x] C6 The title screen shows somebody skating
- [x] C7 Title screen: wrong start zone marked after travelling, record line cut off at 720p, did not fit a phone
- [x] C8 On a phone the hints named keys, and the map and speed sat under the buttons
- [x] C9 Copings could not be ground: now they can, all the way round the bowls (`GrindDetector.carryOn`)
- [x] C10 A long grind scored the same as a short one: grinds and manuals earn as they go
- [x] C11 Bare plazas: painted murals in all three zones (`Murals.ts`)
- [x] C12 Bowls and wedges were squares on the minimap
- [x] C13 Wall rides: F in the air beside a wall, Space to jump off. Painted walls downtown and in the Skate Park (`artWalls.ts`), a goal for it
- [x] C17 After a bail you had to find out about E: walking up to the board is enough
- [x] C16 With something solid right behind the rider the camera went inside it: it climbs over them now
- [ ] C14 A real phone and a real gamepad, by hand
- [ ] C15 Listen to every sound and the tune, and set the levels by ear
