# Ramp riding: design

Date: 2026-12-15. Status: approach and open questions settled with Anan 2026-12-16; awaiting his approval of this document. Piece 1 of 5 from the 2026-12-15 play-test notes (order: ramps, trick camera, bails and get-up, walk, layouts).

## Intent

Anan played the game and found ramps feel wrong: the ramp "eats" the board and legs, riding up a high ramp just ends in a drop, the rider can't jump on a ramp, and entering a ramp from an angle or partway up doesn't work. He wants riding on ramps to feel like real skating, and he wants both kinds of high ramp: quarter pipes (up the face and back down into it) and launch ramps (forward air, landing beyond).

## What happens today (measured 2026-12-15 in a frame-stepped headless run)

| Problem | Cause in code |
|---|---|
| Board and shins sink into ramps: 0.24 m on the 31 deg launch wedge, 0.29 m on the 35 deg park wedges | `Skater` reads one ground ray at the body centre and snaps the feet to it; the board and body never tilt (`SkaterModel.boardPitch` only carries trick pitch) |
| No air off ramps: at the lip the rider just drops | Vertical velocity is always 0 while grounded; leaving the ground calls `leaveGround(0)` |
| Same speed climbing and descending; a slow rider parks mid-slope and never rolls back | Speed changes only with push, brake and friction; slopes play no part |
| Ollie mid-ramp does nothing at speed | Pop is 5 to 7.5 m/s straight up; on a 35 deg face at 12 m/s the ground rises 8.3 m/s, so the next frame counts as a touchdown |
| "Quarter pipes" fling the rider off the back | They are flat `Ramp` wedges with a vertical back, not curved ramps |
| Side approach blocked | Wedge side faces are vertical walls (correct for a real ramp, see Decisions) |

Code touched: `src/player/Skater.ts`, `src/player/physicsRays.ts`, `src/player/LandingJudge.ts`, `src/player/SkaterModel.ts` (plus the frame feed in `src/main.ts`), `src/world/objects/Ramp.ts`, `src/world/zones/SkatePark.ts`, `src/world/zones/OldAmman.ts`.

## Goals

1. The board sits on the surface on any slope, and the rider leans with it, perpendicular to the surface, like a real skater on a transition.
2. Slopes act on speed: climbing slows the rider, descending speeds them up.
3. A rider who runs out of speed on a slope stops and rolls back down, riding backward (fakie), as in real skating.
4. Leaving any surface keeps the velocity the rider had along it: a launch ramp throws the rider forward and up; a quarter pipe sends them straight up.
5. Quarter pipe air comes back down onto the face. With no spin the rider rides back down fakie; a 180 spin in the air brings them down riding forward. Landing back on the curved face is soft.
6. The ollie works anywhere on a ramp at any speed: the pop adds to the velocity along the surface.
7. Carving: the rider can ride onto a ramp's face at an angle, across it, and start partway up it (for example dropping onto it from a ledge).
8. Two real ramp types replace the flat wedges: a curved quarter pipe and a launch ramp (kicker).

## Non-goals

- New park and street layouts (piece 5). This piece only swaps the existing wedges for the new ramp types where they stand, turned to face the riding area, so the game stays playable and testable.
- Lip tricks: grinding or stalling on the quarter pipe's coping, rock-to-fakie, axle stalls.
- Pumping for speed.
- Handing the rider to the physics engine (rejected below).
- Camera, bail, walk and trick animation changes (pieces 2 to 4). This piece adds only the slope lean to the model.

## Anti-goals (a failure even if it technically works)

- Floaty or slippery control on flat ground. Flat riding, pushing, ollies, grinds, manuals and ledges must feel exactly as they do now.
- Curbs and stair steps (0.3 m and lower) launching the rider into the air.
- The rider getting stuck, jittering or sliding sideways on a slope.
- Bailing for no visible reason when landing on a transition.

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Extend the current kinematic controller: sample the ground under both trucks, ride on the surface plane, carry velocity along it, take off with it | Keeps the tight arcade control and every existing system (grinds, tricks, landing judge, board after bails) | Chosen by Anan |
| B | Make the rider a dynamic cannon-es body and let the physics engine handle slopes | Physically "true" but floaty; rewrites riding, tricks and grinds | Rejected |
| C | Pre-authored path per ramp that the rider follows | Smoothest on quarter pipes, but angled and side entry get awkward and every ramp needs its own path | Rejected |

## Design

### Ground contact

- Cast ground rays under the front truck, the back truck (about 0.4 m either side of the centre along the heading) and the centre, plus two across the width for roll. Build a contact plane from the hits: its height under the centre sets the feet height, and its normal sets the surface pitch (along the heading) and roll (across).
- Ray start height must be high enough to find the surface under a truck that is up a steep face, but a hit more than a step (`STEP_HEIGHT`, 0.3 m) above the feet on a near-flat top must still count as a ledge to stop at, not ground to jump onto. The existing rule stays.
- A truck whose ray finds nothing within reach (off a lip, an edge or a stair) counts as "off the surface". If both trucks are off, the rider leaves the ground.

### Riding on the surface

- The rider keeps a heading (yaw) and a signed speed along the heading, as today, now measured along the surface.
- Each frame, gravity adds `-g * sin(pitch)` to the speed, where pitch is the slope along the heading (positive climbing). Use the game's gravity (2 x 9.82) so slopes match its ollie and air feel.
- When speed reaches zero on a slope steeper than a few degrees, it goes negative: the rider rolls back down. When it does, flip the heading by 180 degrees and toggle `fakie`, so the speed is positive again and the rider rides backward down the slope, which is what fakie means. Landing and trick code already understand fakie.
- Motion each frame moves the rider along the surface: horizontal displacement is `speed * cos(pitch)` along the heading, and height follows the contact plane.
- Pushing, braking and rolling friction stay as they are on flat ground. On slopes (my call, from the builder check: today's push of 28 m/s^2 beats gravity even on a vertical face, and today's coasting drag of 2 x speed per second stops a rider before the coping):
  - No pushing on slopes steeper than about 15 degrees; the rider keeps the push pose off. Real skaters can't push up a transition either.
  - Rolling friction on slopes uses the light rate (the 0.3 used between strokes), so climbing is decided by gravity, and descending actually speeds the rider up.
  - "Full speed" in the success criteria means max speed (15 m/s) on the flat before the ramp, then coasting.
- Carving across a face: the slope along the current heading sets the gravity term, so riding straight across a face keeps speed and turning down the face speeds up. No sideways sliding.

### Leaving the surface

- When the rider leaves the ground, the air velocity becomes the surface velocity. Leaving happens only in two cases (my call, from the builder check):
  - the ground ahead drops away by more than a step (`STEP_HEIGHT`), as at a launch ramp's lip, a ledge edge or a stair set; or
  - the surface bends over the top by more than about 45 degrees in one go, as where a quarter pipe's near-vertical face meets its deck.
  Gentler bends keep the rider on the ground: riding up a 25 degree bank onto the fun box, the pyramid or a box top rolls over the edge as it does today, with no hop.
- Air velocity at takeoff: horizontal `speed * cos(pitch)` along the heading, vertical `speed * sin(pitch)`.
- Off a curb or a flat ledge edge the pitch is about 0, so there is no launch. This protects the anti-goal.
- Quarter pipe takeoff: when the takeoff pitch is steeper than about 80 degrees, set the horizontal component to zero, so the rider goes straight up and comes back down onto the face (real "vert" air). The builder tunes the threshold so a rider who goes just over the coping doesn't land on the deck behind it.
- Air spin, flips, grabs and the landing snapshot work as today.

### Landing

- A landing happens when the feet meet the contact plane, on flat or on a slope.
- Landing on a slope sets the speed to the air velocity's component along the surface in the heading direction.
- Quarter pipe re-entry: coming straight down onto the face with no spin, the rider is moving down the face backward, so flip the heading and toggle `fakie`. With an odd number of half turns of spin, `landClean` already toggles fakie; the combined result must be "came down forward". The builder resolves the order so both cases come out right.
- `LandingJudge` drop rule: judge the impact by the velocity component into the surface (along its normal), converted back to an equivalent drop height `v_n^2 / (2 g)`, instead of the raw height fallen. Landing on a transition from high air is then soft, as in real skating, and a flat landing from the same height still bails. The thresholds (`DROP_SAFE` 2.5 m, `DROP_CROUCHED` 6 m) stay.

### Ollie on a ramp

- The pop adds its velocity along the surface normal (perpendicular to the board) on top of the velocity along the surface. Charge and pop strength stay as today. On flat ground this is exactly today's ollie.
- After a pop, ignore touchdown for a short window (a few frames) so the slope rising under the rider can't cancel the jump.

### Rider tilt (model)

- `Skater` exposes the smoothed surface pitch and roll. `SkaterModel` tilts the rider (board, feet and body) about the board's centre to match, so the board sits on the surface and the body stays perpendicular to it.
- Smooth over a couple of frames so a kink between flat and slope doesn't snap, but fast enough that the board never visibly cuts into the surface. On a curved quarter pipe this follows the curve.
- In the air the tilt eases back toward level (or holds the takeoff tilt briefly on vert air so the rider doesn't flip upright mid-air). Builder's call on the curve.

#### Camera when the direction reverses

- Rolling back and coming down from quarter pipe air both reverse the direction of travel, so the follow camera (which sits behind the heading) has to get behind the rider again. Decision (Anan, 2026-12-16): the camera swings around behind the rider over about half a second, so the player always looks the way they travel. This is the one camera change in this piece; the trick-camera work stays in piece 2.

### Wall probe on steep faces

- `findWall` treats any face steeper than about 60 degrees as a wall, which would block the top of a quarter pipe. Faces that are part of a ridden transition must not count as walls. The builder decides how, for example by skipping faces whose hit continues the contact plane.

## Ramp types

- `QuarterPipe` (replaces the wedge use in `Ramp.ts`): a curved transition with a radius about equal to its height, reaching close to vertical at the top, a thin coping, a flat deck behind, and a solid back. Physics is a trimesh with enough segments that the contact plane follows the curve smoothly. Sizes: a small one (1.2 m) and a large one (2.5 m, the current height).
- `LaunchRamp` (kicker): a short ramp, flat or slightly curved, about 25 to 35 degrees at the lip, open behind (the rider flies off and lands on the flat), 0.6 to 1.2 m tall.
- Banks (`createBank` in `SkatePark.ts`, `addBank` in `OldAmman.ts`) stay as they are. They get the tilt and slope gravity for free; they launch the rider only where they end in a drop, not where they meet a box top (see Leaving the surface).
- Side faces stay vertical walls, as on real ramps. "Riding on from the side" means carving onto the face at an angle, not riding through the side wall. Where a real park would let you roll on from a side, piece 5 can add angled ends (wings or hips).
- Swap in place for this piece: the two Skate Park wedges become large quarter pipes facing into the park; its launch wedge becomes a launch ramp; the four Old Amman wedges and its launch wedge stay until piece 5 replaces Old Amman's skate features entirely, but get the new types so nothing flings riders off a vertical back meanwhile.

## Success criteria

- On a 35 degree slope the board's lowest point is within 3 cm of the surface (today 29 cm), checked in a test and in a side close-up.
- Riding at 6 m/s into a 2.5 m quarter pipe: the rider slows, stops below the coping, and rolls back down fakie.
- Riding at full speed into a 2.5 m quarter pipe: the rider leaves the coping going straight up, comes back down onto the face, and lands clean.
- Riding at full speed off a 1.2 m launch ramp at about 30 degrees: the rider gains height above the lip and lands on the flat several metres beyond it.
- An ollie released halfway up a quarter pipe at full speed raises the rider above where the slope alone would take them.
- Riding onto a quarter pipe face at 45 degrees works, and the rider carves across and back down without sticking.
- All existing tests pass, including riding up banks onto the fun box and pyramid, rolling over a low curb, stopping at walls and landing on ledges after an ollie.
- Riding off a 0.3 m curb at full speed produces no upward launch.
- Riding up the fun box and pyramid banks at full speed rolls onto the top with no hop.
- Holding W on a quarter pipe face does not push the rider up it.

## Left to the builder

- Ray layout and counts, smoothing constants, the vert-air threshold, the post-pop touchdown window.
- Ramp mesh resolution, coping look and materials (match the existing toon concrete).
- How pitch and roll are passed from `Skater` to `SkaterModel` and fed through `main.ts`.
- Test structure: unit tests in `tests/player/Skater.test.ts` and `tests/world/` against small test worlds; a frame-stepped visual check of the side close-ups before calling it done.
