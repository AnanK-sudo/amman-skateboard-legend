# Next level: what the best games have that ours does not

Asked for by Anan on 2026-12-25: study the top games, find what is missing, build it. He gave the go-ahead to build without stopping for approval. Merging to `main` and deploying are still separate questions to him.

Two complaints come first: the rider could only push, never cruise, and ramp tricks do not look like a skater, going up, in the air or coming down, with nothing to do on the edge of the ramp.

## What we studied

| Game | What it does well | Do we have it |
|---|---|---|
| Tony Hawk's Pro Skater 1 to 4, Underground | Repeats go stale (100, 75, 50, 25, 10%). Perfect and sloppy landings. Lip tricks with a balance meter. Letters, tape and score tiers in a two-minute run. Skitching. Stats per skater | Combos, manuals, reverts, gaps, two-minute run. Not the rest |
| Skate, Session, Skater XL | Cruise, pump the transitions, own the spot | No |
| OlliOlli World, Bomb Rush | Perfect landings, a rival one place above you, daily league | No |
| Devil May Cry 5, Hi-Fi Rush, Bayonetta | A live style rank that drains; music that builds with it | Meter only |
| Forza, Burnout, SSX | Near misses, threading, spelling a word with specials | We have traffic, but it pays nothing |
| Trackmania, Trials | Bronze, silver, gold and author medals, ghosts, daily cup | Local best only |

Sources and numbers came from four research agents on 2026-12-25. Several classic-game numbers come from fan guides, so ours are tuned for our game and not copied.

## What we build

1. **Cruise.** Letting go of W rolls on. W at speed rides out each push. C holds a speed.
2. **Ramps.** One leg extension per wall gives speed (pump). In the air the rider stays square to the face and turns about the deck, so the nose leads back down. Lip tricks on the coping with a balance needle.
3. **Style.** Stale repeats, perfect and sketchy landings, a live rank D to S+, music that builds with the rank, and a word spelled by signature moves.
4. **City.** Near misses with vehicles and people, threading, and skitching: hold the bumper of a Coaster.
5. **Boards.** Local top ten per zone for today, this week and all time; medals; a daily run that is the same for everyone, seeded by the date in Amman.
6. **Ghost.** Your best run in each zone rides beside you.
7. **Riders.** Five stats and one trait each. Every rider has the same total, so boards stay fair.
8. **Run goals.** Letters A-M-M-A-N, three score tiers and a hidden cassette in each zone; spot battles.
9. **Street tricks.** Powerslide, boneless, no comply. (Wall plant was planned and left out: K up a quarter pipe already gives handplants.)
10. **Camera views.** Close (the new default, the rider about twice as large), Far (the old one), Film and Rider's eyes. V steps through them, and Settings has a row.

## Left out, on purpose

- **Global boards.** They need a database account and a server secret, which are Anan's to create. The store is an interface, so a remote one drops in.
- **Buying stats, permanent multipliers.** They make scores on the boards incomparable.
- **Online play, park editor, replay editor.** Each is a project of its own.
- **King of the Hill, Horse.** They need a second player.

## Rules for everything

- Numbers live in one named constant per rule, at the top of the module that owns it.
- Names, places and look are ours. No other game's names, letters, music or art.
- Terse, dry on-screen copy, no emojis, no exclamation marks beyond what is there.
- GitHub Pages has only the original rider and no people: everything must work there.
- `localStorage` may be missing, full or hold rubbish. Nothing may crash on it.
