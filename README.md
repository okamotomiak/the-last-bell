# The Last Bell

Build a castle from logs and stone, let the siege run, then see what broke first.

## Play

```bash
npm install
npm run build
npx serve out
```

`npm run dev` works too, while editing. The build is a plain folder (`out/`) that any static host can serve. It needs a desktop browser with a mouse and keyboard.

| Key | Does |
|---|---|
| Space | Start, pause, play |
| B | Back to Build |
| 1 to 6 | Select, Post, Beam, Stone, Fastenings, Remove |
| R, Q, E | Rotate, lower, raise |
| D, Del | Duplicate, remove |
| , and . | Step one frame |
| Cmd or Ctrl + Z | Undo (add Shift to redo) |

## Check

```bash
npm test
```

Open the built page with `?bench` for the load test: 200 pieces, 20 raiders, 50 boulders, 45 seconds, three reported runs after a warm-up.

`tests/search.ts` tries hundreds of designs against one challenge and lists the winners. Run it after changing strengths, prices or boulders:

```bash
node --experimental-strip-types tests/search.ts timber
```

## Where things are

- `src/sim/` is the game's rules and physics, with no drawing. `sim.ts` has `TUNE`, every strength and limit in one place. `scenarios.ts` has the challenges.
- `src/game/` is the 3D view, panels, saving and replay.
- The physics runs in a worker and only as far ahead as the page has watched, so the live view and the replay are the same recording.

Rapier does not report the load on a joint. Fastenings are ball joints with springs, and the load is read from how far each spring bends (about 8% accurate in the calibration check). The load overlay is for comparing pieces, not for real engineering.
