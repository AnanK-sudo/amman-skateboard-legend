# Trick camera: design

Status: approach and decisions settled with Anan 2026-12-16; awaiting his approval of this document.
Piece 2 of the feel-check fixes. Builds on piece 1 (`feat/ramp-riding`, PR #2), which added camera occlusion.

## Intent

Anan's note: the camera swings to the side too fast for the trick to be seen. The point of the swing is to show the trick: the board flipping, the grab. Today the swing starts when the board pops and is still moving when the board lands.

## What happens today (measured 2026-12-15)

- A kickflip on the flat lasts about 0.55 s.
- The swing (40 degrees toward the rider's chest, pulled in to 3.0 m) follows a spring (omega 8). It reaches about 33 degrees only at the landing, then swings back. The whole flip plays while the view moves.
- The swing is triggered by `cameraMoment` from the animation frame: true for flips, grabs and grinds, false for ollies and manuals.
- A flip on the ground pops the instant J is pressed (fixed pop, `FLIP_POP` 6). Only Space has a charge.
- After quarter pipe air (piece 1), the camera's look-at point (`currentLookTarget`, smoothed at rate 8) trails behind the rider, so for a few frames it looks up at where the rider was.

## Goals

1. The camera is already at the side when a charged flip pops, and stays there until the landing.
2. The swing is calm: a steady pace, never a snap.
3. A plain ollie never moves the camera off the line ahead.
4. Flips and grabs pressed in the air still get the side view, more gently.
5. The camera looks at where the rider is, not where they were.

## Non-goals

- Grind framing: unchanged (a grind lasts long enough for today's swing).
- Bails and the get-up camera (piece 3).
- Slow motion, new camera modes, replay cameras.

## Anti-goals

- Losing sight of where you're going when you ollie onto a ledge or over a gap.
- Swings fast enough to feel like whiplash.

## Decisions (Anan, 2026-12-16)

- **J works like Space:** hold J to crouch and charge, release to pop the flip. The camera swings while J is held.
- **No swing on Space:** a plain ollie keeps the camera behind. A flip or grab pressed in the air after an ollie swings gently and holds until the landing.
- **Approach: explicit trick framing** (below).

## Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| Explicit trick framing: the rider reports a framing amount (0 to 1), the camera follows it at a fixed pace | One small, testable rule for charge, air tricks, hold and return | Chosen |
| Keep `cameraMoment` from the animation frame, trigger it earlier and slow its springs | Smaller change, but the animation frame only knows a trick once it plays; the charge would have to be threaded through the animation system, and a spring still sets the timing | Rejected |

## Design

### J charge (Skater, main.ts, TrickInput)

- On the ground, pressing J starts a flip charge: the rider crouches as for Space, and the charge time counts up.
- Releasing J pops: pop strength from the charge exactly as Space (`OLLIE_MIN` 5 to `OLLIE_MAX` 7.5 over `OLLIE_CHARGE` 0.4 s), along the surface normal as in piece 1, then the flip starts. The flip is chosen from the direction keys held at release (same table as today).
- In the air, J flips at once, as today.
- If the rider leaves the ground while J is held (rolls off a ledge), releasing J throws the flip in the air with no pop.
- In a manual or a grind, J charges the same way; releasing pops out of it into the flip, as Space pops out of a manual today. (My call.)
- A bail or a zone switch drops the charge (`clearHeld`).
- Space and J don't stack: whichever is held first owns the charge; the other is ignored until release. (My call.)
- Pop sound and flip swoosh play at release, not at press.
- Control hints follow: the main menu hint (`MainMenu.ts`, which still lists K heelflip and J+K tre flip from an older scheme) and the trick list overlay say "hold J, release to flip".

### Trick framing (new pure module)

`framing` is 0 (chase, behind) to 1 (fully at the chest side). Each frame it moves toward a target at a pace, linearly:

| Situation | Target | Pace |
|---|---|---|
| J charge on the ground | 1 | full in 0.33 s (90% at a 0.3 s charge, per the success criteria; the first draft said 0.4 s, which contradicted them) |
| Flip after a J pop, until landing | 1 | full in 0.3 s (finishes a short charge) |
| Flip or grab pressed in the air | 1 | full in 0.5 s |
| Grinding | 1 | as today's swing-in |
| Plain ollie, manual, riding, after landing | 0 | back to 0 in 0.6 s, eased at the end |
| Bail or walking | 0 | at once |

The values in the pace column are starting points for the builder to tune in play.

- The camera takes `framing` in place of `cameraMoment` and drops its own swoop easing; swing angle, distance and pitch scale with `framing` as they do with `moment` today (40 degrees, 3.0 m, pitch 0.12).
- The yaw spring (omega 8) stays for following the heading. The swing angle is added on top of the heading the spring follows, so framing sets the swing pace, not the spring.
- Chest side as today (`SkaterModel.chestSide`).

### Look-at lag

- The look-at point still smooths (rate 8), but never trails the rider by more than 0.5 m. This fixes the look-up after quarter pipe air without making normal riding jittery.

## Success criteria

- A kickflip charged for 0.3 s or more: the camera is at 90% or more of the side angle when the board pops, and stays there until landing.
- A tapped J flip (charge under 0.1 s): the camera reaches the side within 0.35 s of the pop.
- A plain Space ollie: the camera yaw changes by less than 2 degrees from the chase angle (other than following the heading).
- A flip pressed in the air: the camera reaches the side within 0.5 s, holds until landing.
- After landing, the camera is back behind within 0.8 s.
- After full-speed quarter pipe air, the look-at point stays within 0.5 m of the rider.
- J charge pop heights match Space charge pop heights.
- All existing tests pass (camera tests that assert the old swoop timing get rewritten to the new rule).

## Left to the builder

- Module name and the exact inputs the framing rule reads from Skater.
- Easing shape at the end of the return.
- How the crouch animation is shared between the two charges.
- Test structure; a frame-stepped visual check of a charged kickflip, a tapped one, a plain ollie and an air grab before calling it done.
