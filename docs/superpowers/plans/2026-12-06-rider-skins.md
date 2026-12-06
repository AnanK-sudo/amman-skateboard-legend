# Rider Skins Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the player pick one of 14 riders (13 Characters PSX skins plus the original skater), Teta by default.

**Architecture:** Swap the character object under the existing SkaterModel and rebuild the Rig on it; the Rig normalises A-pose arms so the authored poses fit every skeleton. Skins load through the AssetLibrary; portraits render in the browser.

**Tech Stack:** Three.js 0.184, TypeScript strict, vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-06-rider-skins-design.md`

## Global Constraints
- Characters PSX GLBs never enter git; tests must pass without `public/assets/people/` (CI has none).
- `import.meta.env.VITE_PEOPLE === 'off'` on Pages: only Original is offered.
- No emojis, no em-dashes, no comments unless the WHY is non-obvious.

## Review Focus
- A saved skin id that no longer exists (or Pages with `teta` saved): falls back to the first available skin. Test in Task 2.
- A skin whose GLB fails to load: the rider falls back to Original instead of staying invisible. Test in Task 2.
- Picking two skins fast: only the last pick ends up on the skater. Test in Task 2.
- The original FBX skater must look exactly as before (no arm correction applied to a T-pose). Test in Task 1.
- A pedestrian never wears a skin character, including as a spare fill. Test in Task 4.

---

### Task 1: Rig straightens A-pose arms

**Files:** Modify `src/player/anim/Rig.ts`, `src/world/people/Pedestrians.ts`. Test `tests/player/Rig.test.ts`.

**Interfaces:** Produces `Rig` behaviour only; no new exports.

- [ ] Tests: `'straightens an A-pose arm so a zero pose holds it level'` (rotate the FBX LeftArm bone down 40 degrees about character Z before `new Rig`, `applyPose({})`, LeftHand y within 0.03 of LeftArm y); `'poses an A-pose arm like the T-pose original'` (same drooped rig with `frontArm: [0, 0, -70]` puts LeftHand within 0.03 of the undrooped rig's LeftHand); `'leaves a T-pose rig untouched'` (`applyPose({})` keeps LeftArm local quaternion equal to rest).
- [ ] Rig: per upper-arm bone, measure shoulder-to-elbow in root space; when it is more than 5 degrees off the pure lateral axis, store `C = setFromUnitVectors(dir, (sign(dir.x), 0, 0))`; `applyPose` uses `R * C` (or `C` alone when the joint is absent).
- [ ] Pedestrians: drop `restArmDropDeg`, arms use a constant 76 degree drop.
- [ ] `npm run test:run -- tests/player/Rig.test.ts tests/world/people.test.ts` passes.

### Task 2: Skins catalog and loader

**Files:** Create `src/player/skins.ts`, `tests/player/skins.test.ts`. Modify `src/progression/SaveManager.ts` (+`skin: string`, default `'teta'`).

**Interfaces:**
- `interface SkinDef { id: string; name: string; character: string | null }`
- `SKINS: SkinDef[]` (14, Teta first, Original last); `SKIN_CHARACTERS: Set<string>` of `people/<character>` ids
- `availableSkins(peopleOn: boolean): SkinDef[]`; `skinById(id: string, list: SkinDef[]): SkinDef`
- `class SkinLoader { constructor(lib: Pick<AssetLibrary,'preload'|'instance'>, loadOriginal: () => Promise<THREE.Object3D>); load(def: SkinDef): Promise<{ root: THREE.Object3D; tintable: boolean }> }` (falls back to Original when a person fails)
- `class SkinSwitcher { constructor(loader, apply: (root, tintable) => void); pick(def): Promise<void> }` (latest pick wins)

- [ ] Tests: every skin character exists in `CATALOG`; ids unique; `availableSkins(false)` is `[original]`; `skinById('gone', list)` returns `list[0]`; loader falls back to Original when `instance` returns null; two quick picks apply only the second.
- [ ] Implement; `npm run test:run -- tests/player/skins.test.ts tests/progression` passes.

### Task 3: SkaterModel takes any character

**Files:** Modify `src/player/SkaterModel.ts`, `tests/player/SkaterModel.test.ts`.

**Interfaces:** `setCharacter(root: THREE.Object3D, tintable: boolean): void`; `export function loadOriginalSkater(): Promise<THREE.Object3D>` (FBX, scaled and grounded). The constructor no longer loads anything.

- [ ] Test: `setCharacter` with the parsed skater FBX makes `loaded` true and parents the root under the model group; a second `setCharacter` removes the first; `setBodyColor` changes colour only on a tintable character.
- [ ] Implement; the SkaterModel tests pass.

### Task 4: Wiring, menu, pedestrians

**Files:** Modify `src/main.ts`, `src/ui/CustomizeMenu.ts`, `src/world/people/Pedestrians.ts`, `src/world/zones/layouts/oldAmman.people.ts`. Create `src/player/skinPortraits.ts`. Tests `tests/ui/CustomizeMenu.test.ts`, `tests/world/people.test.ts`.

**Interfaces:** `CustomizeMenu.addSkinRow(skins: SkinDef[], equipped: string, onPick: (id: string) => void): void`, `setSkinPortrait(id: string, url: string): void`; `renderPortraits(items: Array<{ id: string; root: THREE.Object3D }>): Map<string, string>`.

- [ ] Tests: skin row renders one button per skin, marks the equipped one, calls `onPick` and moves the mark; Pedestrians never place a `SKIN_CHARACTERS` id even as a spare.
- [ ] main.ts: boot loads `save.skin` alongside the world before PLAY; picks save and swap; portraits render the first time Customize opens; row only when more than one skin.
- [ ] Old Amman walker `Character_51_Female` becomes `Character_31_Female`.
- [ ] Full suite, `npm run build`, dev render of all 14 riding (dev shots `skins` mode), FPS check, commit.
