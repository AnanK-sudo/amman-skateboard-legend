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
- [ ] Tests, pose strips looked at, real-game check: 1.1 s or more from a 20 m run-up, every move lands
- [ ] Merge and deploy

## B. Review (write findings here, then build all of them)

Seen so far:
- [ ] Keys stay stuck when the window loses focus while one is held (`InputManager`)
- [ ] Restart in the pause menu only resumes
- [ ] The blob shadow sits at a fixed height, so it is under ramps and decks
