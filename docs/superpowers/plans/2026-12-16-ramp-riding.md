# Ramp Riding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Riding on ramps feels like real skating: the board sits on the slope, slopes change speed, ramps launch with their angle, quarter pipes send the rider straight up and back down, and the ollie works anywhere.

**Architecture:** Extend the kinematic `Skater` controller. A new contact sampler in `physicsRays.ts` reads the surface under both trucks and returns height, pitch, roll and edge flags. Pure slope maths lives in a new `src/player/slope.ts`. `Skater` rides along the contact plane, carries surface velocity into the air, and lands back onto any slope. `SkaterModel` tilts the rider to the reported pitch and roll. Two new ramp objects replace the flat wedges where they stand.

**Tech Stack:** TypeScript, Three.js, cannon-es (static trimesh bodies and raycasts only), Vitest with jsdom.

**Spec:** `docs/superpowers/specs/2026-12-15-ramp-riding-design.md`

## Global Constraints

- Game gravity is `GRAVITY = 9.82 * 2` (as in `Skater.ts`); every slope and air calculation uses it.
- `STEP_HEIGHT = 0.3` (in `physicsRays.ts`) stays the line between a step you roll over and a ledge you must ollie.
- Flat-ground riding, pushing, ollies, grinds, manuals and ledges behave exactly as today: every existing test in `tests/` passes unchanged, except the one test this plan explicitly rewrites (Task 7).
- Pitch convention: radians, positive when the nose is higher than the tail (climbing). Roll: radians, positive when the rider's right side (relative to heading) is lower.
- Ramp convention, the same as today's `Ramp`: at `rotation = 0` the ramp climbs toward +X; `rotation` is a Y-axis rotation in radians; `position` is the ramp's footprint centre on the ground.
- The repo folder is shared with other sessions: work in a git worktree on branch `feat/ramp-riding`, never switch branches in the main checkout, never push to `main`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Transition between flat and slope at speed (the kink at a ramp's foot): no jitter, no hop, no frame of sinking. Pinned in Task 4.
2. Rolling back down a slope while holding W or Space: no push up the face, and the ollie charge still works once rolling the other way. Pinned in Task 4.
3. Grinding onto or off a rail that sits on or near a slope: the grind code still owns position while grinding, and slope code doesn't fight it. Pinned in Task 5.
4. Spawning, resetting or fast-travelling onto a slope (`reset()` on a ramp face): the rider lands on the surface without falling through or launching. Pinned in Task 4.
5. Very low frame rates (delta clamped to 0.1 s by `Engine`): a fast rider doesn't tunnel through a quarter pipe face or the ground. Pinned in Task 5.

---

### Task 0: Worktree and docs

**Files:**
- Add: `docs/superpowers/specs/2026-12-15-ramp-riding-design.md`, `docs/superpowers/plans/2026-12-16-ramp-riding.md` (both already written, uncommitted in the main checkout)

- [ ] **Step 1:** From the main checkout, run `git worktree add ../amman-skateboard-legend-ramps -b feat/ramp-riding`, copy the two docs into the worktree, and `npm ci` there.
- [ ] **Step 2:** Run `npm run test:run`. Expected: 305 passed.
- [ ] **Step 3:** Commit the two docs: `docs: ramp riding design and plan`.

---

### Task 1: Slope maths

**Files:**
- Create: `src/player/slope.ts`
- Test: `tests/player/slope.test.ts`

**Interfaces:**
- Produces:
  - `export const SLOPE_GRAVITY = 9.82 * 2`
  - `export const PUSH_MAX_PITCH = THREE.MathUtils.degToRad(15)`: no pushing above this pitch
  - `export const VERT_PITCH = THREE.MathUtils.degToRad(80)`: takeoff steeper than this is vert air
  - `export const LAUNCH_BEND = THREE.MathUtils.degToRad(45)`: a bend over the top sharper than this launches
  - `slopeAccel(pitch: number): number`: speed change per second from gravity along the heading, `-SLOPE_GRAVITY * Math.sin(pitch)`
  - `takeoffVelocity(speed: number, pitch: number): { horizontal: number; vertical: number }`: horizontal along the heading, vertical up; horizontal is 0 when `pitch > VERT_PITCH`
  - `equivalentDrop(vx: number, vy: number, vz: number, nx: number, ny: number, nz: number): number`: the drop height that would give the same impact, `vn^2 / (2 * SLOPE_GRAVITY)` where `vn` is the velocity component into the surface (0 if moving away)

- [ ] **Step 1: Write the failing tests**

```ts
describe('slope maths', () => {
  it('slows a climb and speeds a descent by g sin(pitch)', () => {
    expect(slopeAccel(0)).toBeCloseTo(0);
    expect(slopeAccel(Math.PI / 6)).toBeCloseTo(-9.82);
    expect(slopeAccel(-Math.PI / 6)).toBeCloseTo(9.82);
  });
  it('carries surface speed into the air along the slope', () => {
    const v = takeoffVelocity(12, Math.PI / 6);
    expect(v.horizontal).toBeCloseTo(12 * Math.cos(Math.PI / 6));
    expect(v.vertical).toBeCloseTo(6);
  });
  it('sends vert air straight up', () => {
    const v = takeoffVelocity(8, THREE.MathUtils.degToRad(85));
    expect(v.horizontal).toBe(0);
    expect(v.vertical).toBeCloseTo(8 * Math.sin(THREE.MathUtils.degToRad(85)));
  });
  it('makes a flat landing from 2.5 m and a transition landing feel different', () => {
    const vy = -Math.sqrt(2 * SLOPE_GRAVITY * 2.5);
    expect(equivalentDrop(0, vy, 0, 0, 1, 0)).toBeCloseTo(2.5);
    // Same fall onto a 70 deg face, moving along it: most of the speed is along the surface
    const n = [Math.sin(THREE.MathUtils.degToRad(70)), Math.cos(THREE.MathUtils.degToRad(70)), 0];
    expect(equivalentDrop(0, vy, 0, n[0], n[1], n[2])).toBeLessThan(0.4);
  });
  it('ignores motion away from the surface', () => {
    expect(equivalentDrop(0, 3, 0, 0, 1, 0)).toBe(0);
  });
});
```

- [ ] **Step 2:** Run `npx vitest run tests/player/slope.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `src/player/slope.ts` with the exports above.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(riding): slope maths`.

---

### Task 2: Contact sampler

**Files:**
- Modify: `src/player/physicsRays.ts`
- Test: `tests/player/physicsRays.test.ts` (new)

**Interfaces:**
- Produces:
  - `export const TRUCK_OFFSET = 0.4`: metres from the board centre to each truck
  - `export interface Contact { y: number; pitch: number; roll: number; nx: number; ny: number; nz: number; frontOff: boolean; backOff: boolean }`. `y` is the contact plane's height under the centre; `n*` its unit normal; `frontOff`/`backOff` are true when that truck's ray finds no surface within `STEP_HEIGHT` below the plane through the other truck.
  - `sampleContact(world: CANNON.World, x: number, z: number, yaw: number, fromY: number): Contact | null`: rays down from `fromY` at the centre, front truck, back truck, and 0.12 m either side of the centre across the heading. Null when the centre ray misses.

- [ ] **Step 1: Write the failing tests.** Build tiny worlds in the test file: a ground plane, a 30 degree trimesh wedge climbing +X (reuse `new Ramp({ position: new THREE.Vector3(0, 0, 0), width: 4, height: 1.1547, depth: 2, rotation: 0 }, world)`), and a 0.5 m box.

```ts
it('reads flat ground as level', () => {
  const c = sampleContact(flatWorld(), 0, 0, 0, 3)!;
  expect(c.y).toBeCloseTo(0); expect(c.pitch).toBeCloseTo(0); expect(c.roll).toBeCloseTo(0);
  expect(c.frontOff || c.backOff).toBe(false);
});
it('reads a 30 degree face as pitch +30 climbing and -30 descending', () => {
  const w = wedgeWorld();
  expect(THREE.MathUtils.radToDeg(sampleContact(w, 0, 0, Math.PI / 2, 3)!.pitch)).toBeCloseTo(30, 0);
  expect(THREE.MathUtils.radToDeg(sampleContact(w, 0, 0, -Math.PI / 2, 3)!.pitch)).toBeCloseTo(-30, 0);
});
it('reads riding across the face as roll, not pitch', () => {
  const c = sampleContact(wedgeWorld(), 0, 0, 0, 3)!; // heading +Z, slope rises to the rider's left (+X)
  expect(Math.abs(c.pitch)).toBeLessThan(0.05);
  expect(Math.abs(THREE.MathUtils.radToDeg(c.roll))).toBeCloseTo(30, 0);
});
it('puts the plane height under the centre, not under a truck', () => {
  expect(sampleContact(wedgeWorld(), 0, 0, Math.PI / 2, 3)!.y).toBeCloseTo(1.1547 / 2, 2);
});
it('flags the front truck off when it hangs over a box edge', () => {
  const c = sampleContact(boxWorld(), 0.95, 0, Math.PI / 2, 3)!; // box spans x -1..1, front truck at 1.35
  expect(c.frontOff).toBe(true); expect(c.backOff).toBe(false); expect(c.y).toBeCloseTo(0.5);
});
```

- [ ] **Step 2:** Run `npx vitest run tests/player/physicsRays.test.ts`. Expected: FAIL, `sampleContact` not exported.
- [ ] **Step 3:** Implement `sampleContact` in `physicsRays.ts`. Fit the plane from the hits that are on the surface (front, back, side rays), falling back to the centre hit's normal when only the centre hits. Reuse `groundHit`.
- [ ] **Step 4:** Run the same command. Expected: PASS. Then `npm run test:run`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat(riding): sample the surface under both trucks`.

---

### Task 3: Quarter pipe and launch ramp objects

**Files:**
- Create: `src/world/objects/QuarterPipe.ts`, `src/world/objects/LaunchRamp.ts`
- Test: `tests/world/rampObjects.test.ts`

**Interfaces:**
- Produces:
  - `export interface QuarterPipeConfig { position: THREE.Vector3; width: number; height: number; radius?: number /* default = height */; deckDepth?: number /* default 1.2 */; rotation?: number }`
  - `class QuarterPipe { readonly mesh: THREE.Object3D; readonly body: CANNON.Body; constructor(config: QuarterPipeConfig, world: CANNON.World) }`. The transition is a circular arc from flat at the foot to 85 degrees at the top (coping at `height`), then a flat deck `deckDepth` deep at `height`, then a vertical back to the ground. At least 16 arc segments. Footprint runs from the foot (low, -X side at rotation 0) to the back of the deck (+X side).
  - `export interface LaunchRampConfig { position: THREE.Vector3; width: number; height: number; lipAngleDeg?: number /* default 30 */; rotation?: number }`
  - `class LaunchRamp { readonly mesh: THREE.Object3D; readonly body: CANNON.Body; constructor(config: LaunchRampConfig, world: CANNON.World) }`. A gentle curve from flat at the foot to `lipAngleDeg` at the lip, open behind (vertical back face), length chosen so the curve reaches `height` at the lip.
  - Both classes expose `readonly footLocalX: number` and `readonly topLocalX: number` (local X of the foot, and of the coping or lip, at rotation 0) so tests and later layouts can place them.
  - Materials: `createTexturedToon('concrete_bare', ...)` as `Ramp.ts` uses; the coping is a thin grey cylinder along the top edge.

- [ ] **Step 1: Write the failing tests.** Probe the built surface with `groundBelow` from `physicsRays`.

```ts
it('builds a quarter pipe that rises from flat to near vertical, with a deck', () => {
  const w = world(); new QuarterPipe({ position: new THREE.Vector3(0, 0, 0), width: 4, height: 2.5 }, w);
  // heights increase monotonically along +X and the slope gets steeper
  const xs = Array.from({ length: 20 }, (_, i) => footX(w) + i * 0.12);
  const ys = xs.map((x) => groundBelow(w, x, 0, 5)!);
  for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1] - 1e-6);
  expect(sampleContact(w, copingX(w) - 0.05, 0, Math.PI / 2, 5)!.pitch).toBeGreaterThan(THREE.MathUtils.degToRad(70));
  expect(groundBelow(w, copingX(w) + 0.5, 0, 5)).toBeCloseTo(2.5);
});
it('builds a launch ramp whose lip is at its height and angle, with nothing behind', () => {
  const w = world(); new LaunchRamp({ position: new THREE.Vector3(0, 0, 0), width: 3, height: 1.2 }, w);
  expect(THREE.MathUtils.radToDeg(sampleContact(w, lipX(w) - 0.15, 0, Math.PI / 2, 5)!.pitch)).toBeCloseTo(30, -1);
  expect(groundBelow(w, lipX(w) + 0.2, 0, 5)).toBeCloseTo(0);
});
it('turns with rotation like Ramp: PI/2 climbs toward -Z', () => { /* rebuild at rotation PI/2, probe along -Z */ });
```

  `footX`, `copingX` and `lipX` in the tests read `footLocalX` / `topLocalX` plus `position.x`.

- [ ] **Step 2:** Run `npx vitest run tests/world/rampObjects.test.ts`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement both classes. Build each profile as a 2D shape, extrude across `width` like `Ramp.ts` does, and index the vertices into a `CANNON.Trimesh` the same way.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(world): curved quarter pipe and launch ramp`.

---

### Task 4: Ride on the surface

**Files:**
- Modify: `src/player/Skater.ts`, `src/player/physicsRays.ts` (`findWall`)
- Test: `tests/player/Skater.test.ts` (new `describe('Skater on slopes')`)

**Interfaces:**
- Consumes: `sampleContact`, `Contact`, `TRUCK_OFFSET` (Task 2); `slopeAccel`, `PUSH_MAX_PITCH` (Task 1); `QuarterPipe`, `LaunchRamp` (Task 3).
- Produces on `Skater`: `get slopePitch(): number` and `get slopeRoll(): number` (smoothed, radians, Global Constraints convention; ease toward 0 in the air), used by Task 6.

Behaviour (from the spec, Riding on the surface):
- Grounded height comes from `sampleContact(...).y`; the existing ledge rule (a near-flat top more than `STEP_HEIGHT` above the feet stops the rider) stays.
- Each grounded frame: `speed += slopeAccel(pitch) * delta`. Pushing is ignored while `pitch > PUSH_MAX_PITCH`. On a slope (`|pitch| > ~3 deg`) rolling friction uses the light 0.3 rate instead of 2.
- When speed drops below 0 on a slope: `_yaw += Math.PI`, `_fakie = !_fakie`, `speed = -speed`.
- Horizontal motion per frame is `speed * cos(pitch) * delta` along the heading.
- `findWall` ignores a hit face whose top continues the surface the rider is on (a ridden transition), so a quarter pipe's steep upper face is never a wall. Its vertical side and back stay walls.

- [ ] **Step 1: Write the failing tests** (helpers: `qpWorld()` = ground plane plus a `QuarterPipe` 2.5 m high, foot at z = -6, climbing -Z; `setSpeed(s, v)` = `(s as any)._speed = v`).

```ts
it('keeps the board on a 35 degree face: both trucks within 3 cm of the surface', () => { /* ride up qpWorld at 10 m/s; each frame while grounded and pitch near 35 deg, compare feet height to groundBelow under each truck */ });
it('slows climbing and speeds descending', () => { /* speed at mid-face < entry speed; after roll-back, speed at the foot > speed at the stall point */ });
it('stops below the coping at 6 m/s and rolls back down fakie', () => { /* setSpeed 6, coast; peak feet y < 2.5; later fakie === true and z increasing */ });
it('does not push up a steep face while W is held', () => { /* setSpeed 3, forward: true for 120 frames; peak feet y < peak with forward: false + 0.05 */ });
it('rolls up the fun box bank onto the top with no hop', () => { /* SkatePark world (as in SkateParkBanks.test.ts), from spawn at max speed; feet y never exceeds 0.7 + 0.05 while crossing onto the box */ });
it('carves onto a quarter pipe at 45 degrees and comes back down', () => { /* yaw 45 deg off the climb; rides up then down without speed going to 0 against a wall */ });
it('lands on the surface when reset onto a ramp face', () => { /* reset({ x, y: faceHeight, z }, yaw) mid-face; after 10 frames grounded and feet within 3 cm of the surface */ });
it('rides the kink at the foot of a ramp without a jitter', () => { /* at 12 m/s through the foot: frame-to-frame change in feet y never exceeds 12 * delta * sin(pitchAhead) + 0.01 */ });
it('keeps rolling back down when Space is held, and still pops once off the slope', () => {});
```

- [ ] **Step 2:** Run `npx vitest run tests/player/Skater.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement the behaviour above in `Skater.update` and `findWall`.
- [ ] **Step 4:** Run `npm run test:run`. Expected: all pass, old and new.
- [ ] **Step 5:** Commit: `feat(riding): ride on slopes with gravity and roll-back`.

---

### Task 5: Takeoff, air and landing on slopes

**Files:**
- Modify: `src/player/Skater.ts`, `src/player/LandingJudge.ts` (doc comment on `dropHeight` only)
- Test: `tests/player/Skater.test.ts` (new `describe('Skater ramp air')`)

**Interfaces:**
- Consumes: `takeoffVelocity`, `equivalentDrop`, `VERT_PITCH`, `LAUNCH_BEND` (Task 1); `Contact.frontOff/backOff` (Task 2).
- Produces: `LandingSnapshot.dropHeight` now means "equivalent drop height from the impact into the surface" (set from `equivalentDrop`).

Behaviour (spec: Leaving the surface, Landing, Ollie on a ramp):
- Leave the ground only when (a) the ground ahead drops more than `STEP_HEIGHT` below the plane (both trucks off, or the front truck off and the drop is real), or (b) the pitch drops by more than `LAUNCH_BEND` between this frame's contact and the next one along the path. Then set the air velocity from `takeoffVelocity(speed, pitch)`.
- In the air, horizontal travel uses the takeoff horizontal speed (vert air: 0, so the rider rises and falls in place over the face).
- Landing: when the feet reach the contact plane under them. Speed becomes the air velocity's component along the surface in the heading direction. If that component points down the slope while the rider faces up it (vert re-entry), flip `_yaw` by PI and toggle `_fakie`, then apply `landClean`'s half-turn rule so a 180 in the air comes down riding forward.
- Ollie: the pop adds `popVelocity` along the contact normal to the surface velocity. Ignore touchdown for 6 frames (0.1 s) after a pop.
- While `grindType` is set, skip slope code (the grind owns position).
- Sub-step the ground check when `speed * delta` exceeds 0.25 m, so a 0.1 s frame can't tunnel.

- [ ] **Step 1: Write the failing tests**

```ts
it('launches off a 1.2 m launch ramp above the lip and lands beyond it', () => { /* max speed into LaunchRamp; peak feet y > 1.2 + 0.4; first touchdown at least 3 m past the lip */ });
it('does not launch off a 0.3 m curb at full speed', () => { /* addBox 0.3 high, ride off its far edge at 15 m/s; verticalVel never > 0.1 */ });
it('goes straight up from a quarter pipe at full speed and lands back on the face, clean', () => { /* max speed into qpWorld; peak > 2.5 + 0.5; touchdown on the face (feet y between 0.3 and 2.5); judgeLanding(snapshot).clean */ });
it('comes back down fakie with no spin and forward with a 180', () => {});
it('still bails dropping 3 m flat onto the ground', () => { /* spawn at y 3.9, speed 0: snapshot dropHeight about 3, judgeLanding -> drop */ });
it('ollies halfway up a quarter pipe at full speed and goes higher than without', () => { /* release Space at feet y 1.0; peak > peak without ollie + 0.3 */ });
it('lets the grind own position on a rail next to a bank', () => { /* setGrinding('50-50'); slopePitch stays 0 and y is untouched by slope code */ });
it('does not tunnel through a quarter pipe at delta 0.1', () => { /* max speed, delta 0.1; feet never below the surface by more than 3 cm */ });
```

- [ ] **Step 2:** Run `npx vitest run tests/player/Skater.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement the behaviour above.
- [ ] **Step 4:** Run `npm run test:run`. Expected: all pass, including `LandingJudge.test.ts` and the existing 'lands on top of a ledge after an ollie'.
- [ ] **Step 5:** Commit: `feat(riding): ramp takeoff, vert air, slope landings and ramp ollies`.

---

### Task 6: Tilt the rider, follow reversals with the camera

**Files:**
- Modify: `src/player/SkaterModel.ts` (`SkaterAnimState`, `update`), `src/main.ts` (pass the new fields)
- Test: `tests/player/SkaterModel.test.ts`, `tests/player/Camera.test.ts`

**Interfaces:**
- Consumes: `Skater.slopePitch`, `Skater.slopeRoll` (Task 4).
- Produces: `SkaterAnimState.slopePitch: number` and `SkaterAnimState.slopeRoll: number` (same convention). `SkaterModel` applies them to `group` with rotation order `'YXZ'` so yaw comes first, then pitch about the rider's side axis, then roll about the heading. In `main.ts` pass `riding ? skater.slopePitch : 0` and the same for roll.

- [ ] **Step 1: Write the failing tests**

```ts
// SkaterModel.test.ts
it('tilts the rider with the slope: front truck higher when climbing', () => {
  const m = make(); m.update(1 / 60, { ...state, slopePitch: THREE.MathUtils.degToRad(30), slopeRoll: 0 });
  const front = (m as any).frontMarker.getWorldPosition(new THREE.Vector3());
  const back = (m as any).backMarker.getWorldPosition(new THREE.Vector3());
  expect(front.y - back.y).toBeGreaterThan(0.3);
});
it('stays level on flat ground', () => { /* slopePitch 0: |front.y - back.y| < 0.01 */ });
// Camera.test.ts
it('swings back behind the rider within 0.6 s when the heading flips', () => {
  /* settle at yaw 0, then update with yaw PI for 36 frames; camera ends on the yaw PI side (behind), within 20 deg */
});
```

- [ ] **Step 2:** Run `npx vitest run tests/player/SkaterModel.test.ts tests/player/Camera.test.ts`. Expected: the tilt tests FAIL. The camera test may already pass (the ride spring has omega 8). If it does, keep it as the guard and change nothing in `Camera.ts`.
- [ ] **Step 3:** Implement the tilt in `SkaterModel.update`, and pass the fields in `main.ts`. Fix every `SkaterAnimState` literal in tests and `src/dev/shots.ts` with `slopePitch: 0, slopeRoll: 0`.
- [ ] **Step 4:** Run `npm run test:run` and `npx tsc --noEmit -p .`. Expected: all pass, no type errors.
- [ ] **Step 5:** Commit: `feat(model): tilt the rider to the slope`.

---

### Task 7: Swap the wedges in the zones, then check it in the game

**Files:**
- Modify: `src/world/zones/SkatePark.ts`, `src/world/zones/OldAmman.ts`
- Test: `tests/world/SkateParkBanks.test.ts`; rewrite 'still rides up a ramp' in `tests/player/Skater.test.ts` to use `LaunchRamp`

**Interfaces:**
- Consumes: `QuarterPipe`, `LaunchRamp` (Task 3).

Swaps (positions are each zone's local coordinates):
- Skate Park: `qp1` and `qp2` become `QuarterPipe({ width: 8, height: 2.5 })` at `(18, 0, ±5)` turned so the rider climbs toward +X (east, away from the park centre), the foot facing the park. Check against the fence at x = 25.65: the footprint must end before x = 24.5. The launch wedge at `(8, 0, 15)` becomes `LaunchRamp({ width: 3, height: 1.2 })`, same rotation.
- Old Amman: the four 2.5 m wedges become `QuarterPipe({ width: 10, height: 2.5 })` at the same positions and rotations; the launch wedge at `(20, 0, 12)` becomes `LaunchRamp({ width: 4, height: 1.2 })`. They stay until piece 5 replaces Old Amman's skate features.
- `Ramp.ts` stays (other tests use it).

- [ ] **Step 1: Write the failing test** in `SkateParkBanks.test.ts`: `it('launches from the spawn lane into the east quarter pipes and comes back down', ...)`. Ride east at max speed from `(10, 0.9, -5)` with yaw +X; peak feet y > 2.5; the rider ends on the ground west of x = 18.
- [ ] **Step 2:** Run `npx vitest run tests/world`. Expected: FAIL.
- [ ] **Step 3:** Make the swaps.
- [ ] **Step 4:** Run `npm run test:run`, `npx tsc --noEmit -p .` and `npm run build`. Expected: all pass, build succeeds.
- [ ] **Step 5: Play-check in the dev server** (`npm run dev`, then Tab to the Skate Park). Record what you saw for each item:
  - A side close-up on a quarter pipe face: board on the surface, no shins inside the ramp.
  - Coasting into a quarter pipe slowly: stops below the coping, rolls back fakie, the camera swings behind in about half a second.
  - Full speed into a quarter pipe: straight up past the coping, back down onto the face, clean landing.
  - Full speed off the launch ramp: air above the lip, landing on the flat beyond.
  - Ollie halfway up a quarter pipe: visible extra height.
  - Banks onto the fun box and the pyramid: no hop. Curbs and stairs in the Street Spot: no launch.
- [ ] **Step 6:** Commit: `feat(world): real quarter pipes and launch ramps in the park and Old Amman`.
