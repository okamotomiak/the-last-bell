# Graphics benchmark

Nineteen fixed scenes, the same ticks and cameras every time, for comparing branches.

```bash
node --experimental-strip-types tools/graphics-bench/battles.ts        # once: records the battles from fixed seeds (about 6 minutes, not in git)
npx next build && cp -r out /tmp/before                                # a build of each branch to compare
node tools/graphics-bench/serve.mjs /tmp/before 4700 &
node tools/graphics-bench/bench.mjs http://localhost:4700 before.json --frames 8 --shots shots-before
node tools/graphics-bench/bench.mjs http://localhost:4700 before.json men50,closeup --q medium
node tools/graphics-bench/who-yard.mjs http://localhost:4700 castle,frost --top 20   # which mesh draws what at one moment
```

- Set `BENCH_CACHE` to keep the recordings somewhere else, and `GPU=1` to use a real graphics card.
- The page's clock is held, so each picture is one sixtieth of a second and every branch draws the same moments. The game's own slow-frame controllers therefore stay out of it.
- **Exact on any machine:** draw calls, triangles (`by` splits them by render target size, the 2048 square is the sun's shadow, 3072 or 4096 when shadows are enhanced), GPU memory, shader programs, bytes uploaded a frame, bytes downloaded.
- **`cpuMs`** is the JavaScript of one frame. Compare it only between runs on the same quiet machine.
- **`gpuMs`, `fps`, `low1`** include drawing. When `gpu` says SwiftShader the processor drew the pictures: these are software-rendered numbers and say nothing about frame rates on a graphics card. `low1` is the slowest picture of the run.
- **`coldWorstMs`** is the worst picture of the first pass, where shaders and models arrive.
- **`who-yard.mjs`** counts without drawing, so it takes a few seconds a scene. It splits the calls and triangles of every mesh into the main view, the sun's shadow map and everything else, which is mostly the mirror of the water.
- `who.mjs http://localhost:4700 men100` counts one picture object by object and pass by pass, in under a minute. `--of footman-2 --at 420 --near 3 --shots folder` looks at one body instead, and `--and "&whole"` draws everybody without levels of detail.
