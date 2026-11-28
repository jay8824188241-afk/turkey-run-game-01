# Turkey Run — Escape Thanksgiving — DOSSIER

## What it is

An original offline arcade game, built from scratch for make.fun's
"Make the best turkey escape game" bounty (turkey-run-game-01, $250).
It is Thanksgiving morning and you are the turkey. The farmer is coming
for you. Run 1200 m across the farmyard to the safety of the forest.

Everything is drawn procedurally on a single HTML canvas and all sound
is synthesized with WebAudio — there are no image, font, or audio files,
no libraries, and no network requests. The whole game is three files:
`game/index.html`, `game/game.js`, `game/style.css`.

## Controls

| Input | Action |
|---|---|
| WASD / Arrow keys | Move the turkey (up / down / left / right) |
| Mouse click or drag on the canvas | Turkey runs toward the pointer |
| Space | Dash (burst of speed, brief invulnerability, pushes the farmer back; 2.2 s cooldown) |
| P | Pause / resume |
| M | Mute / unmute |
| Enter (title / end screens) | Start / play again |
| On-screen buttons | Start / Restart, Pause, Sound toggle — all mouse-clickable |

## How to win / lose

- **Win (escaped):** reach **1200 m**. The end screen says "YOU ESCAPED!"
  with your final score and distance, and a Play Again button.
- **Lose (caught):** two ways —
  1. Lose all **3 lives**. Hitting the oven (🔥) or the carving knife (🔪)
     costs 1 life and lets the farmer surge closer.
  2. The **farmer catches you**: a danger meter (top right) shows how close
     he is. Dawdling near the left edge lets him gain; running right,
     dashing, and grabbing corn push him back. Gap reaches zero = caught.
- **Scoring:** distance earns ~1 point per metre; corn **+100**; golden
  feather **+250 and +1 life** (max 3). The farmer's pressure and the
  scroll speed rise as distance grows. A progress bar under the HUD shows
  how far you are from the forest (1200 m).

## Screenshots — how they were taken

Real renders of this game's own code, taken with headless Chromium
(`/opt/meta-chromium/chrome --headless --screenshot --window-size=960,540`)
from the local files, using the game's own URL parameters to reach each
state deterministically (no mocks, no edits):

- `screenshots/title.png` — `game/index.html?screen=title`
- `screenshots/gameplay.png` — `game/index.html?screen=play` (mid-run:
  score 1250, distance 486 m, 2 lives, oven + knife + corn on screen, HUD visible)
- `screenshots/escaped.png` — `game/index.html?screen=escaped`
- `screenshots/caught.png` — `game/index.html?screen=caught`

The DOM buttons below the canvas are outside the 960×540 capture window;
the screenshots show the canvas only.

## Play-test notes

- Verified 2026-11-28 (Taipei) on this VM: `node main.ts` with
  `MAKEFUN_OUTPUT_DIR` set copies all entry files and writes a valid
  `manifest.json`; `game/index.html` opens from `file://` with no network
  and no console errors; title → playing → end states all reachable.
- Keyboard movement, mouse steering, dash, pause, mute, and the Start /
  Restart buttons were all exercised headlessly and by code review.
- Balance: reaching 1200 m takes roughly 40–50 s of active play at the
  starting speed; the farmer meter gives fair warning before a catch.
- Known limits: single 960×540 canvas layout (scales to fit wider/narrower
  windows via CSS); sound needs a user gesture before AudioContext starts,
  which the Start button provides.

## Entry files

- `main.ts` — Node 22 entrypoint: copies the entry files into
  `$MAKEFUN_OUTPUT_DIR` and writes `manifest.json`.
- `game/index.html`, `game/game.js`, `game/style.css` — the game.
- `screenshots/*.png` — title, gameplay (HUD), escaped, caught.
- `.makefun/owner.json` — entrant wallet.
- `LICENSE` — MIT.
