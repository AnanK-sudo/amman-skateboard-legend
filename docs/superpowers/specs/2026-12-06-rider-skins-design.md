# Rider skins (2026-12-06)

## Intent
Anan picked Character_51_Female from Characters PSX as the skater's look, and asked for one character of each type in the pack plus five more of Claude's choosing, selectable by the player.

## Goals
- The player picks a rider in Customize; the pick is saved; Teta (Character_51_Female) is the default.
- Every skin plays the full procedural animation set: riding, pushing, tricks, grinds, bails, walking.
- The original skater stays as a skin and is the only one on GitHub Pages.

## Non-goals
- Unlocking skins through challenges (all free from the start, Claude's call).
- Per-skin colour tinting (presets keep tinting the Original only).

## Constraints
- Characters PSX may not be re-uploaded: the GLBs stay git-ignored and ship only in the prebuilt Vercel deploy. Portraits render at runtime in the browser, never as committed images.
- CI (`pages.yml`) runs tests without the people GLBs, so tests use the committed skater FBX only.

## Approaches
1. Swap the character under the existing SkaterModel and reuse Rig, IK and poses (picked). The PSX skeletons use the same mixamo bone names; pedestrians already run on the skater's Rig.
2. Baked animation clips per character: no clips exist for skating, rejected.
3. Retexture the original skater: loses the pack's silhouettes (killer, alien, bigfoot), rejected.

## Design
- Assets: the people kit now also converts `Rig/Killer_M` (killers and monsters). Characters PSX 1.2 ships Monster to Monster_05 unrigged; the rigged copies come from the older `Characters_psx.rar` and replace them in `assets-src/`.
- `src/player/skins.ts`: the 14 skins (id, name, character id or null for Original), `availableSkins(peopleOn)`, `skinById`, `SKIN_CHARACTERS` and a cached loader.
  - Teta 51_Female, Jiddo 30, Street Male_55, Punk Female_04, Police 18_Police, Firefighter 23_Firefighter, Doctor 23_Female_Doctor, Sheriff Sheriff_N, Killer Killer, Clown Killer_07, Bear Killer_10, Alien Monster, Bigfoot Monster_08, Original.
- Rig: PSX characters rest in an A-pose; the rig straightens each upper arm to the T-pose direction before applying a pose, so every authored pose means the same thing on any character. Pedestrians drop their own per-model arm measurement.
- SkaterModel: `setCharacter(root, tintable)` swaps the body and rebuilds the Rig; FBX loading moves out of the constructor.
- Pedestrians never use a skin character (no twins); the Old Amman walker that was Character_51_Female becomes another character.
- Customize: a RIDER row of portrait buttons, saved as `save.skin`, hidden when only Original exists.
- Boot waits for the saved skin before PLAY enables.

## Left to the builder
Portrait framing and lighting, button layout, the render check page.
