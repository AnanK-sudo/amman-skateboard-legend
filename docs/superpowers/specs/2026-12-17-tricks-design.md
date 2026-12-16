# Tricks that link, fly and hit: design

Status: direction agreed with Anan 2026-12-17 (linked combos, special meter and impact first). This document is waiting for his approval.
Branch `feat/tricks`, started from `fix/walk-manual-benches` (not merged yet).

## Intent

Anan: "the tricks that the character can do is just too bland". He wants a build-up of excitement and tricks that look cool and tight, with the energy of the big arcade and simulation skateboarding games. We take the feel of the genre. Moves, names, look and places stay our own, set in Amman.

## What happens today

- **Combos cannot link.** `main.ts` calls `cashOut()` on every clean landing, so a kickflip always ends the combo at x1. Only a grind or manual before the landing adds to it.
- **The timer takes your points.** If the 3 s combo timer runs out, the combo is thrown away ("TIMEOUT"), not banked.
- **All 8 flips move the body the same way.** `flipAnim` changes only the board's rotation, a shoulder angle and one arm.
- **There is not enough air.** Measured on the 2.5 m quarter pipe, holding W:

| Run-up | Speed at the foot | Just riding up | Ollie near the lip |
|---|---|---|---|
| 10 m | 9.3 m/s | no air | 0.25 s |
| 20 m | 11.0 m/s | 0.38 s | 0.72 s |
| 35 m | 12.2 m/s | 0.55 s | 0.83 s |

- **Spins:** 540 degrees per second, so about 450 at best off a pipe. Scoring stops at 540.
- **Grinds** always run from the line's start to its end at 8 m/s, whatever way you came. There is no balance, and holding F stops you from ollieing off.
- **Slow motion** plays after a 3,000-point combo is banked, when the trick is already over.

## Goals

1. A player can chain flip, grind, manual, flip and a ramp air into one combo.
2. Big air is reachable from a normal run-up, and there are moves worth doing in it.
3. A meter builds up while you skate well and pays out in signature moves.
4. You can tell the flips apart by the rider's body, not just the board.
5. Good landings feel heavy and bails still cost something.

## Non-goals

- New ramps or layouts (piece 5 of the feel-check fixes), music, controller support, online play.
- Changing the wall, drop or crooked-landing limits in `LandingJudge`.

## Anti-goals

- Effects on every ollie. If everything is big, nothing is.
- Needing expert timing to see a cool move.
- Freezes or slow motion that make the controls feel laggy.

## Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| A. Fix the flow first, then moves, then the meter | Every piece is playable alone. The flashiest moves come last | Chosen |
| B. Add many tricks first | Fast to show, but they still would not link, and the ramps give no room for them | Rejected |
| C. Motion-capture clips for each trick | Lifelike bodies, but no clip system in the game, licences to check, and they would not follow the board | Rejected |

## 1. Combos that link

- A clean landing keeps the combo open for **0.8 s**. Start a manual, pop again, grind or go up a ramp in that time and it carries on.
- Time in the air, on a rail, in a manual or on a ramp face does not count.
- When the 0.8 s runs out, the combo is **banked**, never lost. Enter still banks early. Only a bail loses it.
- **Land into a manual:** pressing Shift up to 0.25 s before touchdown counts. Holding W gives a nose manual.
- **Revert:** on a quarter pipe, Shift from 0.25 s before to 0.3 s after landing turns the board 180 and keeps the combo open. There it always means revert, and the next Shift goes into a manual.
- **The multiplier counts different tricks.** A repeat still scores half each time, but does not raise it, so hopping on the spot goes nowhere.
- Manual balance starts a little harder after each manual in the same combo, so combos have an end.

Example: kickflip 200, 50-50 500, manual 100, 360 flip 450 = 1,250 x 4 = **5,000**. Existing challenges (2,000 to 20,000) and the 1,500-point deck stay as they are.

## 2. Grinds that follow you

- You grind the way you were heading, at the speed you arrived with (at least 4 m/s), and slow down gently.
- **Balance** with A and D, using the same needle as the manual. Losing it is a bail. A or D still held from choosing the grind does not count until it is let go, as W does in a manual.
- **Space or J ollies or flips out** while F is held, and you can land in a manual or on another rail.
- Two new grinds in the free slots: **Noseslide** (W+D) and **Tailslide** (S+A).

## 3. Bigger air

- **Lip boost:** releasing Space or J near the lip adds up to 4.5 m/s upward. Today it adds about 3 to 4.
- **Floatier pipe air:** 65% gravity, only in the air above a quarter pipe. Flat ollies stay as they are.
- Calculated result: about **1.2 s** from a 20 m run-up and **1.5 s** from 35 m.
- **Spins** speed up to 750 degrees per second in pipe air, and score up to 900.
- **Double and triple flips:** press J again during a flip to add a turn. It takes longer, so greed can make you bail.

## 4. Big moves and the special meter

**One new key: K.** What it does depends on where you are, and a full meter turns it into the signature version.

| Where | K | K with a full meter |
|---|---|---|
| Quarter pipe air | Backflip, 1,000 | **Seven Hills:** double backflip, 4,000 |
| Quarter pipe air, holding A or D | McTwist (upside-down 540), 1,500 | **Amman 900**, 5,000 |
| On the lip | Handplant, 800 | **Citadel Plant:** one hand, held, with a half turn, 3,500 |
| On a rail or ledge | Bluntslide, 800 | **Downtown Darkslide:** board upside down, 3,500 |
| In an ollie on the flat | Body varial: rider turns, board does not, 600 | **Qahwa Flip:** triple kickflip with a full body spin, 3,000 |

- If there is not enough air left to finish, K does nothing and the HUD says **MORE AIR**. It never starts a move you cannot land.
- Once a move starts it plays to the end. Landing it early is a bail.
- **Filling the meter:** each different trick in a combo adds points, harder tricks add more, and it fills when the combo is banked. About three good combos fill it.
- **Using it:** a signature move empties half, and K goes back to the normal moves until the meter is full again. A bail empties all of it. It drains slowly when no combo is open.
- Full meter: the bar glows, the board trail changes colour, and the HUD says SPECIAL.

The signature names are my suggestions. Anan can rename any of them.

## 5. Impact

Effects come in three levels, so big moments stand out:

| Level | When | What you get |
|---|---|---|
| Small | Ollies, single flips | A clear catch sound, knees absorb the landing |
| Medium | Doubles, grabs on a pipe, combos of 4 or more | 50 ms freeze on the catch, harder landing sound, dust, small camera kick |
| Big | Backflips, McTwists, all signature moves | Slow motion at the top (half speed for 0.4 s), low wide camera, crowd cheer, large trick name |

- Keys pressed during a freeze or slow motion always count.
- Slow motion plays during the move, at most once every 6 s. The old one after banking goes away.
- **Pedestrians within 15 m react:** they turn to watch, put their arms up for a big move, and flinch at a bail. Builds without people skip this.
- **A body for every flip:** the front foot flicks the heel side for a kickflip and the toe side for a heelflip, the back foot scoops shove-its, the back leg carries the impossible. Knees tuck higher the more air there is.
- All sounds are made in code, like the current ones. No new files.

## Order

Four pieces. Each is its own branch and pull request, and Anan plays each one before the next starts.

1. **Flow:** sections 1 and 2.
2. **Impact:** section 5, on the tricks we already have.
3. **Air:** section 3, plus K without the meter.
4. **Special:** the meter and the five signature moves.

Impact comes before the big moves because it improves everything at once, and the big moves then get it from day one.

## Done when

- **Flow:** in the real game, kickflip, grind, flip out, manual, 360 flip banks as one combo of 5. A grind entered from either end goes the way the rider was heading. Letting the window run out adds the points to the score.
- **Impact:** side-view frame strips of all 8 flips can be told apart with the board hidden. A normal ollie has no freeze and no slow motion.
- **Air:** a timed lip ollie gives at least 1.1 s from a 20 m run-up. Backflip and McTwist land cleanly from there, and come back down on the pipe, not the flat.
- **Special:** each signature move lands from a full meter in the game. K is refused when the air is too short.
- No head, hand or foot goes through the board or ramp by more than 5 cm in any new move. Checked on Teta (long skirt), the original skater and the alien.
- Every existing test passes, except those that pin the old combo, grind and slow motion rules, which get rewritten.

## My calls, easy to change

The 0.8 s window, 0.25 s and 0.3 s presses, 65% pipe gravity, all new scores, effect lengths, and half the meter per signature move. They go in one place in the code so Anan can ask for changes after playing.

## Left to the builder

- Module names, key poses, and how upside-down moves are posed on the rig.
- Meter points per trick and drain rate, within "about three good combos".
- How the side camera frames a rider who is upside down.
- `main.ts` is already over 600 lines. Combo rules move into their own tested module instead of growing it.
