# Plan: next level

Design: `../specs/2026-12-25-next-level-design.md`. Branch `feat/next-level`; every piece is its own branch from it and is merged back one by one.

| Piece | Branch | Owns | Status |
|---|---|---|---|
| Cruise | `feat/next-level` | `Skater.ts`, `PushCycle.ts` | done |
| Ramps and lip tricks | `feat/next-level` | `Skater.ts`, `SkaterModel.ts`, `player/anim/`, `tricks/` | done, merged |
| Style | `feat/nl-style` | `TrickSystem.ts`, `LandingJudge.ts`, `StyleRank.ts`, `Music.ts` | done, merged |
| City | `feat/nl-city` | `world/traffic/`, `player/city/` | done, merged |
| Boards | `feat/nl-boards` | `progression/boards/`, `ui/BoardsMenu.ts`, `ResultScreen.ts` | done, merged |
| Ghost | `feat/nl-ghost` | `player/ghost/` | done, merged |
| Riders | `feat/nl-riders` | `player/riderStats.ts`, `CustomizeMenu.ts` | done, merged |
| Run goals | `feat/nl-goals` | `progression/runGoals/`, `world/spots.ts` | done, merged |
| Street tricks | after ramps | `player/tricks/` | done, merged |
| Camera views | `feat/next-level` | `player/cameraViews.ts`, `Camera.ts` | done |

Left to do by a person: hear the new sounds, play full runs and set `MEDAL_TARGETS` and the scores in `world/spots.ts`, which are estimates.
