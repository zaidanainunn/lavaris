# lavaris

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/zaidanainunn/lavaris/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/zaidanainunn/lavaris/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A 2D side-view voxel sandbox whose one rule is bent: **break raises the lava, place lowers it.**

## The twist

LAVARIS is a floating island over a sea of lava, and the lava is a single horizontal line, not a
fluid. Every row below it is death. The line creeps upward on its own, and every block you break
pushes it up a step; every block you place pushes it down. Digging for ore buys you materials and
costs you ground. Building is the way to survive, and the only way to score.

You start with an island, a stack of blocks, and no choice but to go up.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts            # http://localhost:8080
```

No build step, no network requests, no external assets: plain Canvas 2D and ES modules.
`?seed=N` replays a different island, and `?shot=cover|save|title|over` stages one of the scenes
the screenshots were taken from.

| Control | Action |
| --- | --- |
| `WASD` / arrows | move, jump |
| Left click | break block |
| Right click | place block |
| `1` `2` `3` | select block slot |
| `E` | spend one ember crystal to freeze the lava for 10 s |
| `Esc` | pause |
| `R` | restart after game over |

## Scoring

Each block placed above the lava line scores, with a milestone bonus every 20 m climbed, ore
bonuses, and a large bonus for reaching the floating Sky Shrine.

## Repository layout

- `game/`: the game itself, static files (`index.html` plus one-job ES modules under `src/`)
- `screenshots/`: four real renders of the game, the cover first
- `main.ts`: hands the entry in: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`
- `serve.ts`: plays the game locally on port 8080
- `tools/`: development-only Chrome rigs used to shoot the screenshots and run the headless play test

Build the hand-in with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
