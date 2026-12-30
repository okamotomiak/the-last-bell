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

## Loading

`load.mjs` opens a build with an empty cache over a network held to one speed and says how long it takes until the title, an empty Sandbox, a battle of fifty (record it first with `battles.ts`) and the first campaign yard are there.

```sh
npx next build && node tools/graphics-bench/serve.mjs out 4700
node tools/graphics-bench/load.mjs http://localhost:4700 load.json sandbox,campaign --mbit 40 --ms 30 --shots shots
```

- `first`: the first draw call on the canvas. On the title and what is opened from there that is the title's tower.
- `done`: from here on the picture stays as it is, so everything in view has its real model and surface. This is the number to compare.
- `ready`: when the game itself takes the cover off (the mark `yard-ready`, from `src/game/arrivals.ts`). Builds from before that have none.
- `quiet` and the total: with `--all` it waits until everything that is only fetched ahead of time has come too.

Bytes and requests are exact. Times are SwiftShader's: the first picture of a yard includes seconds of putting shaders together that a graphics card does in a fraction of that. The clock of the shaders stands still and only one picture every `--every` ms is drawn, so that a processor that also has to draw does not hide what loading costs. `ground`, `wood` and the like are fetched by the page and only taken apart in a worker, so they are counted.

## Does it give back what it took?

`walk.mjs` goes through ten maps and the title in one page, over and over, and counts what the living canvases hold after each: textures and their megabytes, buffers, programs, contexts, and the heap after a collection. Whatever still grows from one round to the next is a leak. `--shots folder --size 960x900` keeps a picture of every map, without the menus.

```
node tools/graphics-bench/walk.mjs http://localhost:4700 --rounds 3
```

## Models

`models.mjs` without files lists every model that is not compressed, holds vertices twice or draws its triangles in a poor order. With two files it compares them: raw, gzip and brotli sizes, and the largest difference in any decoded value.
