# Trick Camera Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The camera is already at the side when a trick happens and holds there until the landing; J charges flips like Space charges ollies; plain ollies never move the camera.

**Architecture:** A new pure `TrickFraming` module turns a per-frame cue from `Skater` (charging, popped flip, air trick, grind, none) into a paced 0-to-1 framing value. `FollowCamera` takes that value instead of the `cameraMoment` boolean and adds the swing on top of its heading spring. `Skater` gains a J charge via an optional `flipHeld` input. `main.ts` wires the three.

**Tech Stack:** TypeScript, Three.js, Vitest with jsdom.

**Spec:** `docs/superpowers/specs/2026-12-16-trick-camera-design.md`

## Global Constraints

- Charge numbers are Space's: `OLLIE_MIN` 5, `OLLIE_MAX` 7.5, `OLLIE_CHARGE` 0.4 s (in `Skater.ts`).
- Swing size stays: `SWOOP_SWING` 40 degrees, `SWOOP_DISTANCE` 3.0 m, `SWOOP_PITCH` 0.12; chest side from `SkaterModel.chestSide`.
- Framing paces (starting values, tunable): charge full in 0.4 s; after a J pop full in 0.3 s; air trick full in 0.5 s; grind full in 0.35 s; return to 0 within 0.6 s, slower at the end; bail and walking to 0 at once.
- A plain Space ollie never raises framing.
- Look-at point never more than 0.5 m from the rider's look target.
- Work in the worktree `../amman-skateboard-legend-trickcam` on `feat/trick-camera` (branched from `feat/ramp-riding`); never push to `main`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Holding J, then rolling off a ledge before release: the flip throws in the air with no second pop, and is not thrown twice. Pinned in Task 2.
2. Holding Space and J together, in either order: only the first one charges and pops; no double pop. Pinned in Task 2.
3. Bail or zone switch while J is held: no flip fires on the later release, framing drops to 0. Pinned in Task 2 (clearHeld) and Task 1 (off cue).
4. Pressing J in the air after a Space ollie while J was not held on the ground: flips at once, framing gentle (air pace), held until landing. Pinned in Task 2.
5. The heading flipping (roll-back on a ramp) while framing is up: the camera still swings behind within 0.6 s, swing applied on the new heading. Pinned in Task 3.

---

### Task 1: TrickFraming

**Files:**
- Create: `src/player/TrickFraming.ts`
- Test: `tests/player/TrickFraming.test.ts`

**Interfaces:**
- Produces:
  - `export type FramingCue = 'charge' | 'popped' | 'air' | 'grind' | 'none' | 'off'`
  - `class TrickFraming { get value(): number; update(delta: number, cue: FramingCue): number }`: `charge`, `popped`, `air`, `grind` move the value toward 1 at their pace (linear); `none` moves it toward 0, slowing as it nears 0 (reaches below 0.02 within 0.6 s from 1); `off` sets 0 at once. Returns the new value.

- [ ] **Step 1: Write the failing tests**

```ts
const run = (f: TrickFraming, cue: FramingCue, s: number) => { for (let t = 0; t < s - 1e-9; t += 1 / 60) f.update(1 / 60, cue); return f.value; };
it('swings in over a full 0.4 s charge', () => { const f = new TrickFraming(); expect(run(f, 'charge', 0.2)).toBeCloseTo(0.5, 1); expect(run(f, 'charge', 0.2)).toBeCloseTo(1, 2); });
it('is 75% in after a 0.3 s charge', () => { expect(run(new TrickFraming(), 'charge', 0.3)).toBeGreaterThan(0.72); });
it('finishes a short charge within 0.3 s of the pop', () => { const f = new TrickFraming(); run(f, 'charge', 0.05); expect(run(f, 'popped', 0.3)).toBeCloseTo(1, 2); });
it('swings in gently for an air trick: full in 0.5 s', () => { const f = new TrickFraming(); expect(run(f, 'air', 0.25)).toBeCloseTo(0.5, 1); expect(run(f, 'air', 0.25)).toBeCloseTo(1, 2); });
it('holds while the cue stays up', () => { const f = new TrickFraming(); run(f, 'popped', 1); expect(run(f, 'popped', 2)).toBe(1); });
it('eases back out within 0.6 s, slower at the end than at the start', () => {
  const f = new TrickFraming(); run(f, 'air', 1);
  const first = 1 - run(f, 'none', 0.1); const mid = run(f, 'none', 0.4); const before = f.value; const last = before - run(f, 'none', 0.1);
  expect(first).toBeGreaterThan(last); expect(f.value).toBeLessThan(0.02); expect(mid).toBeGreaterThan(0);
});
it('drops at once for a bail or walking', () => { const f = new TrickFraming(); run(f, 'air', 1); expect(f.update(1 / 60, 'off')).toBe(0); });
it('never moves for a plain ride', () => { expect(run(new TrickFraming(), 'none', 2)).toBe(0); });
```

- [ ] **Step 2:** `npx vitest run tests/player/TrickFraming.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `src/player/TrickFraming.ts`. Return pace: `value -= delta * k * max(0.35, value)` with `k` chosen so 1 to under 0.02 takes at most 0.6 s.
- [ ] **Step 4:** Same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(camera): trick framing pace`.

---

### Task 2: Hold J to charge a flip

**Files:**
- Modify: `src/player/Skater.ts`
- Test: `tests/player/Skater.test.ts` (new `describe('J charge')`)

**Interfaces:**
- Consumes: `FramingCue` (Task 1).
- Produces:
  - `SkaterInput.flipHeld?: string | null`: the flip a held J would throw right now (direction keys applied), null or absent when J is up.
  - `startFlip(id: string, popVelocity = FLIP_POP): boolean`: unchanged behaviour by default; the release uses the charged pop.
  - `get framingCue(): FramingCue`: `grind` while `grindType` is set; `charge` while a J charge runs on the ground; `popped` while airborne after a J-charge pop with a trick thrown this air; `air` while airborne with any other trick thrown this air (`airTricks` non-empty); otherwise `none`. (`off` is main's, for bail and walking.)
  - `get flipPopped(): boolean` one-shot via `consumeFlipPop(): boolean`, true on the frame a J release pops on the ground (for the pop sound and swoosh).

Behaviour (spec, J charge):
- J held on the ground, with no Space charge running: crouch (`crouched` true, `crouch` as Space), charge counts up.
- J released: if the charge started on the ground and the rider is still on the ground (or in a manual or grind): clear the manual, `startFlip(id, OLLIE_MIN + (OLLIE_MAX - OLLIE_MIN) * min(charge / OLLIE_CHARGE, 1))`. If the rider has since left the ground: `startFlip(id)` in the air, no pop.
- The id is the last non-null `flipHeld` seen while held.
- Space held while J charges is ignored until J is released, and the reverse.
- `clearHeld()` drops the J charge.

- [ ] **Step 1: Write the failing tests** (helper `holdJ(world, s, frames, id = 'kickflip')` steps with `{ flipHeld: id }`, then one step with `{ flipHeld: null }`).

```ts
it('pops a flip on release, as high as a Space ollie charged as long', () => { /* hold J 0.4 s then release; peak feet vs the same with ollieHeld; within 0.02 m; skater.trick === 'kickflip' right after release */ });
it('crouches and reports a charge cue while J is held on the ground', () => { /* after 10 frames: crouched, framingCue === 'charge' */ });
it('reports popped until the landing after a J flip, then none', () => {});
it('throws the flip in the air with no second pop when the rider rolls off a ledge while J is held', () => { /* on a 1 m box moving toward its edge; hold J until airborne, release; verticalVel never above 0.1; flip started once (airTricks length 1 at landing) */ });
it('lets the first of Space and J own the charge', () => { /* Space held then J held, release both: one pop, landing.ollied true, no flip; and the reverse: a flip, ollied false */ });
it('drops a held J on clearHeld: nothing fires on the later release', () => {});
it('reports air for a flip or grab pressed in the air after a Space ollie, held until landing', () => {});
it('pops out of a manual into the flip on release', () => {});
it('never reports a cue for a plain Space ollie', () => { /* framingCue stays none through the whole air */ });
```

- [ ] **Step 2:** `npx vitest run tests/player/Skater.test.ts`. Expected: new tests FAIL.
- [ ] **Step 3:** Implement in `Skater.ts`.
- [ ] **Step 4:** `npx vitest run`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat(riding): hold J to charge a flip`.

---

### Task 3: Camera follows framing

**Files:**
- Modify: `src/player/Camera.ts`
- Test: `tests/player/Camera.test.ts` (rewrite the three swoop tests; add new)

**Interfaces:**
- Consumes: framing value 0 to 1 (Task 1).
- Produces: `update(delta, target, speed = 0, maxSpeed = 15, followYaw = 0, framing = 0, chestSide = 1, mode = 'ride')`: `framing` replaces the `moment` boolean. The heading spring follows `followYaw + PI` only; the camera yaw used for placement is that spring yaw plus `SWOOP_SWING * chestSide * framing`. Distance and pitch blend by `framing` as by `moment` today. Remove `SWOOP_IN`/`SWOOP_OUT` and the internal moment easing.
- Look-at: after the smoothing lerp, if `currentLookTarget` is more than 0.5 m from the look target, pull it to 0.5 m.

- [ ] **Step 1: Write the failing tests**

```ts
it('sits at the full swing the moment framing is full: no spring lag on top', () => { /* settle 3 s framing 0; one frame at framing 1; camera angle from behind = 40 deg toward chest side within 1 deg */ });
it('swings out to the chest side and closer at full framing', () => { /* rewrite of 'swoops closer...': x < -1.2 regular, distance < chase - 0.8 */ });
it('swings to the other side for goofy', () => {});
it('is behind at framing 0', () => {});
it('keeps the swing on the new heading after a heading flip', () => { /* framing 1, yaw 0 settle, then yaw PI for 0.6 s: angle from behind (on the PI heading) within 40 +/- 20 deg toward the chest side */ });
it('never lets the look-at point trail more than 0.5 m', () => { /* settle; move the target up 3 m in one frame; look target (via camera.getWorldDirection ray closest point, or expose for test) within 0.5 m */ });
```

  Expose the look-at point read-only (`get lookPoint(): THREE.Vector3`) for the last test.

- [ ] **Step 2:** `npx vitest run tests/player/Camera.test.ts`. Expected: new tests FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run`. Expected: all pass (the old swoop-timing tests are rewritten above; the reversal and occlusion tests from piece 1 stay).
- [ ] **Step 5:** Commit: `feat(camera): swing paced by trick framing, look-at never trails`.

---

### Task 4: Wire it in, hints, and play-check

**Files:**
- Modify: `src/player/tricks/TrickInput.ts`, `src/main.ts`, `src/ui/MainMenu.ts`, `src/ui/TrickListOverlay.ts`, `src/player/anim/AnimStateMachine.ts` (keep `cameraMoment` for anything else that reads it, or remove if `main.ts` was its only reader)
- Test: `tests/player/tricks/TrickInput.test.ts`

**Interfaces:**
- Consumes: Tasks 1-3.
- Produces: `TrickPresses.flipHeld: string | null` = `isDown('KeyJ') ? pick('flip', dir) : null`. `flip` (just pressed) stays, used only when airborne.

`main.ts`:
- `getSkaterInput()` passes `flipHeld: presses.flipHeld` (read once per frame).
- J just pressed: call `startFlip` only if `skater.isAirborne` (sounds as today).
- After `skater.update`: `if (skater.consumeFlipPop()) { audio.playOlliePop(); audio.playFlipSwoosh(); }`.
- One `TrickFraming` instance; each frame `framing.update(delta, riding ? skater.framingCue : 'off')`; pass the value to `followCam.update` in place of `skaterModel.cameraMoment`.

Hints:
- `MainMenu.ts`: `'WASD move • Space ollie (hold, release) • J flip (hold, release) • L grab • F grind • Shift manual • Tab zones • Esc pause'`.
- `TrickListOverlay.ts`: flip button label `'J (hold, release)'`.

- [ ] **Step 1: Write the failing test** in `TrickInput.test.ts`: `flipHeld` is the direction's flip while J is down (e.g. W+J held, no press this frame, gives `impossible`), null when J is up.
- [ ] **Step 2:** `npx vitest run tests/player/tricks`. Expected: FAIL.
- [ ] **Step 3:** Implement the wiring and hints.
- [ ] **Step 4:** `npx vitest run`, `npx tsc --noEmit -p .`, `npm run build`. Expected: all pass.
- [ ] **Step 5: Play-check** frame-stepped in headless Chrome (the scratchpad harness, pointed at this worktree, witness frames cleared before render). Record for each:
  - Kickflip with J held 0.4 s on the flat: camera at the side at the pop, the flip visible from the side, held to landing, back behind within 0.8 s.
  - Tapped J kickflip.
  - Plain Space ollie onto a ledge: camera stays behind.
  - Space ollie then L grab in the air: gentle swing, held to landing.
  - Full-speed quarter pipe air (piece 1): no look-up after re-entry.
- [ ] **Step 6:** Commit: `feat(tricks): hold J to flip, trick framing camera, hints`.
