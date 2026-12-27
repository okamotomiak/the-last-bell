# First job on a cloud machine: can it film the game?

Change no game code. Work on your own branch, cut from `origin/cloud/knight-footman`. `main` does not have these tools.

1. Read `README.md` here, then run `setup.sh`. If a step fails because of the machine or its network rules, note the exact error and look for a way that needs no secrets and no changed security settings, such as a Chromium that is already installed, passed as `executablePath`.
2. Check out the round 2 game code if this branch has moved past it: `git checkout 40dcc176 -- src tests` (put it back afterwards, do not commit it). The reference pictures were made with it.
3. Run `npm run dev -- -p 4427` and leave it running.
4. Film two shots in full, never with `--still`, and time each: `node tools/kill-film/film.mjs cloudtest a-open-front,d1-mix12306-game`. Without a graphics card the 90 and 120 second limits in `film.mjs` may be too short: raise them if needed. Never change cameras, ticks or battles.
5. `cd tools/kill-film && python3 cmp.py cloudtest reference`. Make one side-by-side sheet a shot (reference left, cloud right, all eight pictures) and look at them. The men must stand in the same places at every tick. Are blood, shadows, grass, sky and sharpness the same?
6. Run `foot.ts` in three processes, then `sum.py`, and time it. Run `npm test`; the speed test "forty people and four hundred pieces" may fail on a slow machine. Give counts, time and any other failure.

Done means: the two sheets (JPG, under 1 MB each) and a short `CLOUD.md` beside this file, with what it took, the timings, how alike the pictures are and a plain verdict: yes, yes but slow, or no. Commit and push them to your own branch only. No pull request, no merge, nothing to `main` or `cloud/knight-footman`. The repository is public: no secrets or personal details in any file.
