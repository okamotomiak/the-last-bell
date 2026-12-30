# Graphics benchmark

Thirteen fixed scenes, the same ticks and cameras every time, for comparing branches.

```bash
node --experimental-strip-types tools/graphics-bench/battles.ts        # once: records the battles from fixed seeds (about 6 minutes, not in git)
npx next build && cp -r out /tmp/before                                # a build of each branch to compare
node tools/graphics-bench/serve.mjs /tmp/before 4700 &
node tools/graphics-bench/bench.mjs http://localhost:4700 before.json --frames 8 --shots shots-before
node tools/graphics-bench/bench.mjs http://localhost:4700 before.json men50,closeup --q medium
```

- Set `BENCH_CACHE` to keep the recordings somewhere else, and `GPU=1` to use a real graphics card.
- The page's clock is held, so each picture is one sixtieth of a second and every branch draws the same moments. The game's own slow-frame controllers therefore stay out of it.
- **Exact on any machine:** draw calls, triangles (`by` splits them by render target size, the 2048 square is the sun's shadow), GPU memory, shader programs, bytes uploaded a frame, bytes downloaded.
- **`cpuMs`** is the JavaScript of one frame. Compare it only between runs on the same quiet machine.
- **`gpuMs`, `fps`, `low1`** include drawing. When `gpu` says SwiftShader the processor drew the pictures: these are software-rendered numbers and say nothing about frame rates on a graphics card. `low1` is the slowest picture of the run.
- **`coldWorstMs`** is the worst picture of the first pass, where shaders and models arrive.

## The script of a frame

`profile.mjs` and `same.mjs` open the same scenes with the drawing itself switched off, so a software renderer does not get in the way of what is looked at.

```bash
node tools/graphics-bench/profile.mjs http://localhost:4700 men100,collapse        # self time, total time and allocation by function
node tools/graphics-bench/same.mjs http://localhost:4700 http://localhost:4800 men100,collapse
```

- Names in a profile are only readable in a build with `experimental: { turbopackMinify: false }` in `next.config.ts`.
- **`same.mjs` proves that two builds draw the same.** `witness.js` keeps a copy of what every buffer and bone texture on the card holds, and signs each draw call with all it is drawn from. Every picture has to agree bit for bit: played, after jumps forward and back, and with the camera turned away and back again. A change that was made in memory but never uploaded shows as well.
