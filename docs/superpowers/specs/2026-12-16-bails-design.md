# Bails and get-up: design

Status: fall style and approach settled with Anan 2026-12-16; awaiting his approval of this document.
Piece 3 of the feel-check fixes. Branch `feat/bails`, started from `feat/trick-camera` (PR #3, not merged yet).

## Intent

Anan's note: "when the skater falls, it falls too statically face down". A bail should look like a skater crashing and catching themselves, and it should look like the mistake that caused it.

## What happens today

- `RiderMode.bail` separates rider and board and runs a fixed 1.6 s `bailing` mode.
- `AnimStateMachine` holds one `bail` pose and tips the whole body about the feet (`bodyTilt`): pitch 1.4 rad for most reasons, roll 1.25 for `crooked`, pitch 1.2 for `drop`. Legs are set straight. The get-up plays the same tip backward.
- Speed only changes how far the body slides (half the riding speed, friction 3/s).
- Nobody falls backward, and a wall bail tips the body into the wall.
- The falling body ignores walls (`riderFeet` moves with no wall check) and slopes (tilt is 0 when not riding), and sinks into the ground while tipping.
- The trick spin resets to 0 on the bail frame, so a crooked landing snaps the body straight before it falls.
- The loose board lies flat on slopes and does not roll down them.

## Goals

1. Each cause gives its own fall, and speed changes it.
2. The rider reacts: hands go out, knees bend, hips or shoulder take the hit.
3. The get-up starts from how the rider landed, never the fall played backward.
4. The body stays on the surface: no sinking, no going through walls, lies along slopes.
5. No snap at either end: from riding into the fall, or from the get-up into standing.

## Non-goals

- Ragdoll physics, injuries, bail scoring, slow motion.
- When a bail happens (`LandingJudge` thresholds stay).
- The walk (piece 4), and walking back to the board and pressing E (stays).
- New sounds or particles. The bail camera stays as piece 2 left it.

## Anti-goals

- Waiting on the ground long enough to be annoying.
- Comedy flailing, or limbs in impossible positions.

## Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| A. Falls posed in code: key poses per fall, with slide, roll and bounce driven by real speed, walls and slope | Fits the existing rig and all 14 riders, no new files; poses need tuning by eye | Chosen by Anan |
| B. Motion-capture clips | Most lifelike body movement, but fixed length and distance, no clip system in the game, files to download and a licence to check | Rejected |
| Ragdoll, or ragdoll for big falls only | Every crash different, but odd shapes and uneven recovery | Rejected at the style choice |

## The falls (Anan approved the table)

Slow is under 5 m/s at the bail, fast is 5 m/s and over. (5 is my call.)

| Cause (`BailReason`) | Slow | Fast |
|---|---|---|
| `unfinished`, `grab` | Stumble: drops to hands and knees | Hands down, rolls over one shoulder, slides out |
| `crooked` | Drops onto a hip | Slides on hip and forearm |
| `manual` | Sits down backward | Falls back, slides on the back |
| `drop` | Legs crumple, then onto the side | Legs crumple into a roll |
| `wall` | (cannot happen under 9 m/s) | Bounces off, lands on the back |

- Every fall picks left or right at random.
- Directions are relative to travel, so riding fakie falls the right way too.
- Falls end in one of three rests, each with its own get-up: hands and knees (push up, one foot under, stand), on the side (push up to sitting, then stand), on the back or sitting (sit up, tuck feet, stand).
- Falls may share key poses. Nine separate animations are not required, but each row and speed must read as different from the side.

## Timing (my calls, tunable)

- Total time from bail to walking: 1.2 s at 2 m/s or less, rising evenly to 2.2 s at 12 m/s or more. `drop` is never under 1.6 s.
- The get-up takes about the last 0.6 to 0.8 s and starts only once the body has nearly stopped (under 0.5 m/s).
- Hard limit of 4 s in total, whatever the ground does.

## Motion

- The body keeps part of the riding speed and slides to a stop. On flat ground at 12 m/s it travels 2 to 4 m; at 2 m/s, under 0.7 m.
- The wall bounce uses the speed **before** the hit (`judgeWallHit` already has it, `bail` has to receive it): the body moves back away from the wall 0.5 to 1.5 m.
- The body stops at walls, as the walker does, and drops under gravity off ledges instead of snapping down.
- On slopes the body lies along the surface. Over 10 degrees it also slides down, and the get-up waits for gentler ground (up to the 4 s limit).
- The loose board tilts with the surface, and over 10 degrees it rolls or scrapes down. Under 10 degrees it settles as today, so it never rolls away down a gentle street. (My call; carried over from piece 1.)

## Body

- The fall turns the body about the hips, not the feet. Hips height, body rotation, arms and legs are all posed per key.
- The fall starts from the body's real heading on the bail frame, spin included, and eases into the first key.
- At the end the rider stands where the get-up finished, facing within 30 degrees of the way they were going, and walking takes over there.
- Hands and knees that should be on the ground are on it. All 14 riders share the same falls, adjusted to each one's leg and arm length.
- Teta is the default rider and wears a long skirt, so her knees-bent poses get checked first.

## Success criteria

- Side-view frame strips of all nine falls: each is recognisable as its description, and Anan agrees.
- During any fall on flat ground, no head, hand, elbow, hip, knee or foot bone goes more than 5 cm below the surface. At rest the lowest of them is within 10 cm of it.
- On the bail frame, and on the frame walking takes over, the hips move under 10 cm and the body turns under 15 degrees beyond its normal motion.
- No part of the motion carries the body's centre through a wall, at any speed up to 15 m/s.
- Bail at 2 m/s: walking within 1.3 s. Bail at 12 m/s on flat ground: walking within 2.3 s.
- A bail halfway up a quarter pipe: the body lies along the face, slides down, and gets up at the bottom within 4 s. The board ends up off the face too.
- Switching zone mid-bail puts the rider back riding with a normal pose.
- All existing tests pass. Tests that pin the old tipping get rewritten.

## Left to the builder

- Module names, the key pose format, and how hand placement is done.
- Exact key poses and friction numbers, inside the limits above.
- How the pose lab (`poseLab.ts`) shows falls for tuning.
- Frame-by-frame check in the game of all nine falls, one on a slope, one into a wall, and at least Teta, the original skater and the alien (the most oddly sized rider).
