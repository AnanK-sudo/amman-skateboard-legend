# Working on this game from two laptops

GitHub is the only bridge between the laptops. If it is not pushed, the other laptop does not have it.

- **Laptop A**: the original Mac. It holds the source asset packs.
- **Laptop B**: the second laptop.

Claude: read this whole file at the start of every session, on either laptop. Follow "Start" before touching code and "Finish" before closing. This repo is public, so never write private emails, tokens or private notes here.

## Current state

Overwrite this section at the end of every session. It stands in for Claude's memory, which stays on the laptop where it was written.

- **Updated:** 2026-12-17, laptop B
- **Branch with the latest work:** `feat/impact` (trick piece 2, on top of `feat/flow`, `feat/tricks` and `fix/walk-manual-benches`)
- **Live:** https://skate.var.it.com, gameplay from `ca2250f` (ramp riding, the trick camera and bails, deployed 2026-12-16).
- **Laptop B:** set up (Windows 11, Node 24, people models, Vercel linked). Steps 1 to 7 done. Deploying from it needs the two Windows fixes under "Deploy".
- **Feel-check fixes, five pieces.** Designs and plans are in `docs/superpowers/`:
  1. Ramps: merged (PR #2), live.
  2. Trick camera: merged (PR #3), live.
  3. Bails and get-up: merged (PR #4), live. Nine falls in `src/player/bail/falls.ts`, the body's motion in `BailBody.ts`, posing in `FallPoser.ts`.
  4. Walk: done on `fix/walk-manual-benches`, not merged. The cycle is `src/player/anim/walkCycle.ts` (the old one ran backwards).
  5. Layouts of all three zones, from real spots: 7Hills Skatepark, Al-Thaqafeh Street in Shmeisani, the Al-Kalha stairs. Not started.
- **Manual:** same branch. Shift starts it and sets it down; W and S only lean after being released once; slower needle (`ManualBalance.ts`).
- **Grind heights:** merged (PR #5), not live yet. A rail's `position.y` is what its posts stand on, and `height` is from there to the top of the pipe. `Skater.rideRail` puts the feet on the line. Rails are solid now: rolling into one without F is a wall hit.
- **Known problems, grinds and props:** fixed on `feat/flow`: grinds follow the rider's heading and speed, and are balanced with A and D. The invisible street benches are fixed on `fix/walk-manual-benches` (`toonify`). Old Amman's `addBank` wedges slope a quarter turn off; fix them in piece 5.
- **Trick pieces** (`docs/superpowers/specs/2026-12-17-tricks-design.md`, approved): 1 Flow is built on `feat/flow`, not merged. 2 Impact is built on `feat/impact`, not merged. 3 Air and 4 Special are not started. Combos now stay open 0.8 s after a landing (`ComboWindow.ts`) and only a bail loses them. Effect levels are in `src/effects/Impact.ts`; until Air lands, a spinning flip or grab off a quarter pipe is the only big move. Flip strips: `pose-lab.html?s=flips&board=0`.
- **Next:** Anan plays `feat/impact`. Then Air.
- **Where to tune:** `LandingJudge.ts` (bail strictness), `src/player/tricks/catalog.ts` (trick timing), `src/player/anim/poses.ts` and `src/player/anim/tricks.ts` (poses). With `npm run dev` running, `/pose-lab.html` shows poses from four angles, and `/pose-lab.html?s=fall&fall=all` shows every fall frame by frame (`&skin=alien`, `&view=front`, `&side=-1`).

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

**On laptop B (Windows)** the build needs two things, or it fails:

- Developer Mode on (search for it in Windows Settings). Without it the build stops with an `EPERM ... symlink` error.
- Vercel 65.0.0. Version 69.2.0 stops with `Cannot find module '@vercel/static-build/package.json'`, because the links it makes to its own files do not work on Windows.

```sh
npx vercel@65.0.0 build --prod && npx vercel@65.0.0 deploy --prebuilt --prod --yes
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
