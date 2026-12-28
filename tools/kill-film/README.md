# Filming and measuring the paired kills

A knight kills one man in one shared moment, painted over the recorded battle. The simulation never changes.

## Where things stand

| Scene | State | Blind judges, of 100 |
|---|---|---|
| Knight beheads an axeman | done, ten rounds | 78.7 (original 49) |
| Knight takes a footman's shield arm | done, three rounds and a repair | 76.3 (round 3 74.3, original 49.7) |
| Knight takes a shield bearer's raised sword arm | round 1 being built on the Mac, not here yet | |

Scores compare only within one judging. The footman stopped there because round 3 and the repair each gained 2 points, under the limit of 3. What the judges still dislike is in `measure/repair-judges.json`.

Code: `src/game/view/headsman.ts` runs both scenes, `shieldman.ts` the footman up to the cut, `shorn.ts` the loose arm, `posing.ts` shared poses, `ragdoll.ts` the fall.

## Who does what

The cloud builds, measures and tests. The Mac with the graphics card films: ten shots take it minutes, and a cloud machine about an hour a shot (`CLOUD.md`).

1. In the cloud: change the game on this branch, measure, run `npx tsc --noEmit` and `npm test`, commit and push. Then ask the owner to have version fN filmed.
2. On the Mac: `tools/kill-film/mac.sh fN`. It films the newest pushed commit and sends the ten sheets to the branch `films/fN`.
3. In the cloud: `git fetch origin films/fN && git restore --source=FETCH_HEAD -- tools/kill-film/fN`, look at the sheets, fix, and repeat.
4. On the Mac: blind judges compare the single pictures, which stay there. Their words come back into `measure/`.

Only one side changes the game code at a time.

## Rules

1. Takeover at tick -16, cut at 0. Live play knows only 18 ticks ahead, and live and replay look alike.
2. The same tick gives the same picture played, jumped to or live. No clock, no `Math.random`, no change in `src/sim`.
3. The axeman's scene must not change at all while another one is worked on.
4. Everything holds over at least 40 real kills, not only the filmed ones.
5. Never change the cameras, ticks or battles in `film.mjs` between versions.
6. Merges into `main` need the owner's OK.

Read `LESSONS.md` before starting a new kill.

## Use

```bash
tools/kill-film/setup.sh                                   # once
npm run dev -- -p 4427                                     # leave running
node tools/kill-film/film.mjs f3                           # all ten shots
node tools/kill-film/film.mjs trial a-open,d1-mix12306-game            # two shots only
cd tools/kill-film && python3 cmp.py trial reference       # how alike two films are
```

`--still` takes eight pictures a shot for a quick look. Never compare those with a full film: people ease from picture to picture, so big steps leave them elsewhere.

The lens is held at 46 degrees. Films made before this was so (all up to footman round 3 and its repair) zoom in slowly from about tick +56, so film an older version again before comparing late pictures.

`reference/` holds eight pictures each (ticks -46, -16, -2, 0, 8, 24, 48, 104, numbered as in the full film) of two shots of round 2, made on a Mac. Film the same two shots on a new machine with the code of commit 40dcc176 (round 2) before trusting its films. Pictures from another graphics driver are never equal byte for byte, so look at them side by side. Never judge films from two machines against each other.

Measuring (three processes side by side take about a minute):

```bash
cd tools/kill-film/measure
for i in 0 1 2; do node --experimental-strip-types --no-warnings foot.ts $i & done; wait; python3 sum.py
for i in 0 1 2; do node --experimental-strip-types --no-warnings axe.ts before $i & done; wait   # again as "after", then: python3 same.py before after
```

Tests: `npm test`. "forty people and four hundred pieces" measures speed and fails on a busy or slow machine.
