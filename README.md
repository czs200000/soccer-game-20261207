# Ember Cup — Foxes vs Herons

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/czs200000/soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/czs200000/soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Original five-a-side soccer game for the make.fun bounty **“Make the best soccer game”** ($100, entries close 2026-12-09 00:00 Beijing time).

Entered on [make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600) — see the bounty page at https://make.fun/bounty/best-soccer-game-20261207-1600.

## How to play

Open `game/index.html` in a desktop browser (Chrome). No server, no network requests — all files are local, all sound is synthesised live with WebAudio.

You play the **Ember Foxes** (orange) against the **Azure Herons** (blue) in a two-minute final. Most goals wins; the clock counts down and the full-time whistle ends the match.

- **WASD / arrows** move your player (the one with the gold ring). **Shift** sprints — watch the stamina bar under your player; an empty tank needs a breather.
- **Space** passes to the best-placed teammate, leading them up the pitch. **J** or **K** shoots — shots rise and arc over defenders.
- **Click the pitch** to pass or shoot toward that spot; click a goalmouth to pick a corner. **Click a Fox** to switch to them, or press **Tab** for the Fox nearest the ball.
- Without the ball, **Space** or **J** is a tackle. **R** restarts, **M** mutes.

Teammates make supporting runs, opponents press the carrier, and both keepers guard their line and dive at shots. A goal brings confetti, a roaring crowd and a GOAL! banner; the crowd also simmers when play gets near either goal.

The scoreboard shows both teams, the score, the match clock (flashing red in the last ten seconds), the match state and the shot count. Full time shows the result plus shots and possession.

## Build

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # Node 22.18+
# writes the playable game, screenshots and dossier.json to out/
# open out/game/index.html to play
```

`main.ts` only copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's vendored library. It makes no network requests and never writes into the repository itself.

## Screenshot scenes

Open these URLs in Chrome (1280×720) to reproduce the screenshots in `screenshots/`:

- `game/index.html?shot=start&seed=1` — title screen over the pitch (1-start.jpg)
- `game/index.html?shot=play&seed=1` — mid-match, Foxes building an attack (2-play.jpg)
- `game/index.html?shot=goal&seed=1` — the GOAL! banner, crowd roaring, confetti falling (3-goal.jpg)
- `game/index.html?shot=end&seed=1` — full-time result with shots and possession (4-end.jpg)

## Licence

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=mn0d9xfv&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
