# Working on this game from two laptops

GitHub is the only bridge between the laptops. If it is not pushed, the other laptop does not have it.

- **Laptop A**: the original Mac. It holds the source asset packs.
- **Laptop B**: the second laptop.

Claude: read this whole file at the start of every session, on either laptop. Follow "Start" before touching code and "Finish" before closing. This repo is public, so never write private emails, tokens or private notes here.

## Current state

Overwrite this section at the end of every session. It stands in for Claude's memory, which stays on the laptop where it was written.

- **Updated:** 2026-12-15, laptop B
- **Branch with the latest work:** `main`
- **Live:** https://skate.var.it.com, gameplay from `48e6938` (14 riders, open world, geometry colliders)
- **Laptop B:** set up (Windows 11, Node 24, people models, Vercel linked). Steps 1 to 7 done.
- **In progress:** design talk on Anan's feel check, no code changed yet. Notes so far, confirmed by testing on laptop B:
  - Trick camera: the swoop (`Camera.ts`) swings in within about 0.35 s, during the flip itself, and leaves when it ends, so the trick is hard to see.
  - Walking off the board looks unnatural (`SkaterModel.walkFootLocal`: sliding sine feet, no heel-toe or hip motion; arms only twist).
  - Bails: the body tips over stiff as one piece around the feet, lies frozen, then swings back up. Proposed: falls that match the cause and speed, keep momentum, arms and knees break the fall, get up through hands and knees.
  - Ramps: one ground ray at the body centre and no slope tilt, so the board and legs sink into ramps. Off a lip the rider leaves with zero vertical speed and just drops. Ollies on a ramp get cancelled as the ground rises under the rider.
  - Layouts: the skate park "quarter pipes" are flat wedges facing sideways with 2.5 m vertical backs. Anan wants all three zones rebuilt.
  - Decided: both kinds of ramp. Curved quarter pipes (ride up, slow down, air straight up and land back on the face) and launch ramps that throw you forward.
- **Next:** finish the questions (what made the layouts feel wrong is open), then write the design in `docs/superpowers/specs/` before building.
- **Where to tune:** `LandingJudge.ts` (bail strictness), `src/player/tricks/catalog.ts` (trick timing), `src/player/anim/poses.ts` and `src/player/anim/tricks.ts` (poses). With `npm run dev` running, `/pose-lab.html` shows poses from four angles.

## Set up laptop B (once)

Commands are for a Mac terminal. On Windows, run them in Git Bash.

**1. Install** Node 24 (the version GitHub builds with; `a89412d` made the tests work on Node 25 and newer too), git, the GitHub CLI (`gh`) and Google Chrome (the screenshot tools use it).

**2. Sign in.** Anan runs these himself, because they open a browser:

```sh
gh auth login -h github.com -p https -w -s workflow
npx vercel login
gh api user --jq .login
```

The last line must print `AnanK-sudo`. If it prints anything else, stop and fix that first.

**3. Clone the repo:**

```sh
git clone https://github.com/AnanK-sudo/amman-skateboard-legend.git
cd amman-skateboard-legend
npm ci
```

**4. Set the commit identity for this repo only.** The noreply address keeps a private email out of public history. Anan runs this himself, because the guard hook stops Claude from changing git identity:

```sh
git config user.name "AnanK-sudo"
git config user.email "279118269+AnanK-sudo@users.noreply.github.com"
```

**5. Get the people models.** They are not in git because their license forbids re-uploading the files. This copies them from our own live game, for our own laptops only (132 files, 12 MB):

```sh
mkdir -p public/assets/people
grep -o '"people/[A-Za-z0-9_]*"' src/world/assets/catalog.gen.ts | tr -d '"' | sort -u | while read -r id; do
  curl -fsS --retry 5 --retry-all-errors -o "public/assets/$id.glb" "https://skate.var.it.com/assets/$id.glb" </dev/null
done
ls public/assets/people/*.glb | wc -l
```

The count must be 132. If it is lower, run the block again.

**6. Link Vercel from an empty folder.** Never run `vercel link` inside the repo: with `--yes`, or when Claude runs it, it also tries to connect the GitHub repo to Vercel. Every push would then deploy a build with no people.

```sh
T=$(mktemp -d)
npx vercel link --cwd "$T" --project anan-skate --scope anansredvercel-team --yes
cp -R "$T/.vercel" .
npx vercel pull --yes --environment=production --scope anansredvercel-team
```

**7. Check it works:**

```sh
npm run test:run
npm run dev
```

All tests pass, pedestrians walk the streets, and Customize shows 14 riders.

## Start (every session, both laptops)

```sh
git status -sb
git fetch origin
git switch main
git pull --ff-only
npm ci
```

- If the first command lists changed files, deal with them before going on.
- Then read "Current state" above. If it names a branch other than `main`, run `git switch <branch>` and `git pull --ff-only`.
- If `--ff-only` refuses, this laptop has commits that were never pushed. Run `git pull --rebase`, then the tests, then push.

## Finish (every session, both laptops)

1. Run `npm run test:run`.
2. Update "Current state" above.
3. Commit, then push with the command below.
4. Run `git status -sb`. It must show no changed files and no `ahead`.

**Finished work** goes to `main`. **Unfinished work** goes to a branch (`git switch -c wip/<topic>`), because every push to `main` publishes the GitHub Pages version. Then also update "Current state" on `main`, so the other laptop finds the branch.

This push command is for both laptops. Plain `git push` hangs on laptop A.

```sh
GIT_TERMINAL_PROMPT=0 git -c credential.helper= \
  -c credential.helper='!f() { test "$1" = get && printf "username=x-access-token\npassword=%s\n" "$(gh auth token)"; }; f' \
  push -u origin HEAD
```

Work on one laptop at a time. Finish on one before starting on the other.

## Deploy to skate.var.it.com (either laptop)

Pushing does not update skate.var.it.com. Deploy only from `main`, pushed, with all the people models present:

```sh
git fetch origin
git status -sb
git rev-parse HEAD origin/main
ls public/assets/people/*.glb | wc -l
```

Go ahead only if there are no changed files, the branch is `main`, both hashes match and the count is 132. Then:

```sh
npx vercel build --prod && npx vercel deploy --prebuilt --prod --yes
```

Never use plain `vercel --prod`: it uploads the source files, including the licensed people models, and builds in the cloud. Afterwards, open the site and check that people are walking around.

## What does not travel through GitHub

| Thing | Where it is | On laptop B |
|---|---|---|
| People models, `public/assets/people/` | laptop A and the live site | setup step 5 |
| Source packs, `assets-src/` (1 GB) | laptop A only | not needed to write code, play or deploy |
| Vercel link, `.vercel/` | each laptop | setup step 6 |
| Claude's memory and personal skills | each laptop | use "Current state" and `CLAUDE.md` instead |
| Game saves (unlocks, rider, pickups) | each browser | start fresh |
| Branch `main-pre-rewrite` | laptop A only | never push it |

## Rules that protect the project

- **Run `npm run assets` on laptop A only.** It needs the source packs, and if it runs without the people models it removes all the people from `catalog.gen.ts`.
- After converting new models on laptop A, commit the kits and `catalog.gen.ts`, push, and deploy straight away. Laptop B then repeats setup step 5. If the number of people changed, update every 132 in this file.
- Never commit `public/assets/people/` or `assets-src/`, and never force them in with `git add -f`.
- Before merging a pull request on GitHub, turn on "Keep my email addresses private" in GitHub Settings, Emails. Otherwise GitHub puts the account's email in the public merge commit, whatever the laptop's git settings say.
- Never run `git push --all`, `--mirror` or `--force`.
- Put decisions and designs in `docs/superpowers/`, not only in a chat, so the other laptop has them.

## First message for Claude on laptop B

> Clone https://github.com/AnanK-sudo/amman-skateboard-legend, read TWO-LAPTOPS.md and CLAUDE.md, and take me through "Set up laptop B" one step at a time. Skip what is already done. Pause when I need to sign in or run something myself. Verify each step before moving on, and don't deploy.
