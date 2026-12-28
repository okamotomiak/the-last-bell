# Can a cloud machine film the game?

**Verdict: yes, but slow.** The pictures show the same battle as the Mac's and differ only in fine grain. A full shot takes about an hour. One fault in `film.mjs` made the last third of a shot zoom differently on each machine. It is fixed (see below).

Machine: 4 processor cores (2.3 GHz), 16 GB, Linux, no graphics card. Game code: the same as commit 40dcc176; `src` and `tests` had not moved past it.

## What it took

- `setup.sh` was not run whole. `npm ci` (11 s) and `playwright@1.61.1` (9 s) went through, and Pillow was there. The `playwright install --with-deps chromium` step was skipped, because this machine comes with its own Chromium (159) and asks not to install another. So whether that download works here is **not tested**.
- `lib.mjs`: `CHROMIUM=/path/to/browser` now chooses a browser. Without it nothing changes.
- `film.mjs`: longer waits (10 and 30 minutes), and since the test the fix for the zoom. Cameras, ticks and battles are untouched.
- `pair.py` is new and makes the side-by-side sheets.

```bash
CHROMIUM=/opt/pw-browsers/chromium node tools/kill-film/film.mjs cloudtest a-open-front
```

## Timings

| Job | Time | Result |
|---|---|---|
| Film `a-open-front`, 84 pictures | 55 min 34 s | no page errors, quality stayed high |
| Film `d1-mix12306-game`, 84 pictures | 65 min 54 s | no page errors, quality stayed high |
| `foot.ts` in three processes | 50 s | 80 kills, 61 taken |
| `npm test` | 17 min 26 s | 2365 tests, 2364 passed, 1 failed |

The two shots were filmed side by side, each in its own process, so both together took 66 minutes. Each alone was not timed. Kept pictures cost 14 to 17 s each; more than half the time goes on playing the battle from its start twice.

The one failure is the expected speed test, "forty people and four hundred pieces": 2.50 ms a tick, limit 1.5.

## How alike the pictures are

Sheets: `cloud-a-open-front.jpg`, `cloud-d1-mix12306-game.jpg` (reference left, cloud right).

| `cmp.py`, of 255 levels | Ticks -46 to 48 | Tick 104 | Tick 104, zoom cancelled |
|---|---|---|---|
| `a-open-front` | 3.7 to 3.9 | 16.9 | 5.8 |
| `d1-mix12306-game` | 5.2 to 5.3 | 17.1 | 7.1 |

No picture is equal byte for byte, as expected.

- **Men:** same places and poses at all eight ticks, apart from the zoom at 104.
- **Blood, shadows, sky:** no difference seen, also enlarged. Counts of blood-red pixels agree within about 1.5 %.
- **Grass and sharpness:** same plants in the same places. The cloud is slightly softer (6 to 9 % less fine contrast), seen as less sparkle in the grass.
- **Colour:** the cloud is brighter by less than 1 level.

## The fault, now fixed: a zoom that depended on the machine

The camera is meant to be fixed, but late in a shot the picture slowly zooms in, on the Mac too. In the two test films the reference is enlarged 1.050 times at tick 104 and the cloud 1.037 times. The numbers and sheets above are from before the fix.

`film.mjs` turns on `cinema`, and the game's own highlight film then sets the lens angle (`src/game/view/camera.tsx`). The film holds the camera's place and direction, but not that angle. In these battles the zoom starts 144 ticks before the end of the recording, and the recording stops whenever `film.mjs` notices that tick +200 has passed. Worked out from the game's formula, the cloud's zoom fits a stop at +210 in all seven pictures measured, the reference's at +201 in the one that shows it.

It could also differ between two films from one machine if they stopped at different ticks.

`film.mjs` now cuts the recording at tick +201 before it films, and stops with an error if it does not end there. The slow zoom stays, but it is the reference's on every machine, so old films stay comparable. Checked on four single pictures of `a-open-front`, not on a whole film: the lens at tick 104 is 44.04 degrees, which is 1.050 times, and the picture there differs from the reference by 8.1 levels instead of 16.8 (all three colours, whole picture; at tick 48 it is 5.4). Zooming in further does not bring it closer.

Films made on a slow machine before this fix still have their own zoom after about tick 56.

## Use

Good for full films overnight or while other work goes on, and for measuring. Too slow for quick looks. Compare cloud films only with cloud films.
