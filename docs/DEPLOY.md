# Deploy and set up

Read this before deploying, converting models, or setting up a computer. The MacBook holds the original asset packs. This repo is public: no private emails, tokens or notes here.

## Deploy to skate.var.it.com

Ask Anan first, every time.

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

**On the Windows laptop** the build needs two things, or it fails:

- Developer Mode on (search for it in Windows Settings). Without it the build stops with an `EPERM ... symlink` error.
- Vercel 65.0.0. Version 69.2.0 stops with `Cannot find module '@vercel/static-build/package.json'`, because the links it makes to its own files do not work on Windows.

```sh
npx vercel@65.0.0 build --prod && npx vercel@65.0.0 deploy --prebuilt --prod --yes
```

Never use plain `vercel --prod`: it uploads the source files, including the licensed people models, and builds in the cloud. Afterwards, open the site and check that people are walking around.

## Rules that protect the project

- **Run `npm run assets` on the MacBook only.** It needs the source packs, and if it runs without the people models it removes all the people from `catalog.gen.ts`.
- After converting new models on the MacBook, commit the kits and `catalog.gen.ts`, push, and deploy straight away. The Windows laptop then repeats step 5 of "Set up a new computer". If the number of people changed, update every 132 in this file.
- Never commit `public/assets/people/` or `assets-src/`, and never force them in with `git add -f`.
- Before merging a pull request on GitHub, turn on "Keep my email addresses private" in GitHub Settings, Emails. Otherwise GitHub puts the account's email in the public merge commit, whatever the laptop's git settings say. While it is off, merge on a laptop instead (`git merge --no-ff`, then push `main`): GitHub still marks the pull request as merged.
- Never run `git push --all`, `--mirror` or `--force`.
- Put decisions and designs in `docs/superpowers/`, not only in a chat, so the other laptop has them.

## If `git push` hangs

It does on the MacBook. Use this instead:

```sh
GIT_TERMINAL_PROMPT=0 git -c credential.helper= \
  -c credential.helper='!f() { test "$1" = get && printf "username=x-access-token\npassword=%s\n" "$(gh auth token)"; }; f' \
  push -u origin HEAD
```

## What is not in GitHub

| Thing | Where it is | On the Windows laptop |
|---|---|---|
| People models, `public/assets/people/` | the MacBook and the live site | step 5 below |
| Source packs, `assets-src/` (1 GB) | the MacBook only | not needed to write code, play or deploy |
| Vercel link, `.vercel/` | each laptop | step 6 below |
| Game saves (unlocks, rider, pickups) | each browser | start fresh |
| Branch `main-pre-rewrite` | the MacBook only | never push it |

## Set up a new computer

Commands are for a Mac terminal. On Windows, run them in Git Bash. Both of Anan's laptops are already set up.

**1. Install** Node 24 (the version GitHub builds with; `a89412d` made the tests work on Node 25 and newer too), git, the GitHub CLI (`gh`) and Google Chrome (the screenshot tools use it).

**2. Sign in.** Anan runs these, because they open a browser:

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

**4. Set the commit identity for this repo only.** The noreply address keeps a private email out of public history. Anan runs this, because the guard hook stops Claude from changing git identity:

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
