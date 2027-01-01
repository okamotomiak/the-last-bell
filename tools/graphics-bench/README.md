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

## The script of a frame

`profile.mjs` and `same.mjs` open the same scenes with the drawing itself switched off, so a software renderer does not get in the way of what is looked at.

```bash
node tools/graphics-bench/profile.mjs http://localhost:4700 men100,collapse        # self time, total time and allocation by function
node tools/graphics-bench/same.mjs http://localhost:4700 http://localhost:4800 men100,collapse
```

- Names in a profile are only readable in a build with `experimental: { turbopackMinify: false }` in `next.config.ts`.
- **`same.mjs` proves that two builds draw the same.** `witness.js` keeps a copy of what every buffer and bone texture on the card holds, and signs each draw call with all it is drawn from. Every picture has to agree bit for bit: played, after jumps forward and back, and with the camera turned away and back again. A change that was made in memory but never uploaded shows as well.
- The broken stones share one buffer, so each of them is signed by itself, wherever in it it lies. The first pictures are let go by, until the game has practised (`--settle`, 330 pictures; `undead` needs 640). The game stays under review: while it plays, a build differs from itself in `undead`.
- `profile.mjs --in person,draw` also lists what those functions call and which of their lines take the time. `JSF="--trace-opt"` in front of any of these scripts hands flags to the browser's JavaScript engine.
- Now and then a build differs from itself, on `main` too: one person's leg bones lie about 0.2 mm elsewhere for the whole run, depending on which model loaded first. `same.mjs` therefore tries a scene up to four times (`--tries`) and prints every difference it sees. A change that really moves something differs every time.
- **`paces.mjs`** times the script of two builds turn and turn about: `node tools/graphics-bench/paces.mjs http://localhost:4700 http://localhost:4800 men100 --worst`. In the first pictures of a page (`first`) the game also practises what comes later, and `bench.mjs` measures in just that time. `steady` is what a frame costs from then on.
- `more.ts` records two battles more for these scripts, `undead` and `dwarfs`, with those who are in none of the thirteen scenes.

## Loading

`load.mjs` opens a build with an empty cache over a network held to one speed and says how long it takes until the title, an empty Sandbox, a battle of fifty (record it first with `battles.ts`) and the first campaign yard are there.

```sh
npx next build && node tools/graphics-bench/serve.mjs out 4700
node tools/graphics-bench/load.mjs http://localhost:4700 load.json sandbox,campaign --mbit 40 --ms 30 --shots shots
```

- `shown`: the first picture of the place itself on its own canvas that is not one plain colour. Main shows a yard before it is complete, so `shown` can come long before `done`.
- `first`: the first draw call on any canvas, hidden ones included. On the title and what is opened from there that is the title's tower.
- `done`: from here on the picture stays as it is, so everything in view has its real model and surface. This is the number to compare.
- `ready`: when the game itself takes the cover off (the mark `yard-ready`, from `src/game/arrivals.ts`). Builds from before that have none.
- `stall`: the longest the page stood still. Use `--all` for it: without that most pictures are left out, and the small ones that `prepare.ts` draws under the cover would all pile up in the next one that is drawn.
- `--dwell 9000` waits on the title that long before it opens the yard. Compare `done` less `opened` then.
- `quiet` and the total: with `--all` it waits until everything that is only fetched ahead of time has come too.

Bytes and requests are exact. Times are SwiftShader's: the first picture of a yard includes seconds of putting shaders together that a graphics card does in a fraction of that. The clock of the shaders stands still and only one picture every `--every` ms is drawn, so that a processor that also has to draw does not hide what loading costs. `ground`, `wood` and the like are fetched by the page and only taken apart in a worker, so they are counted.

## Does it give back what it took?

`walk.mjs` goes through ten maps, a new Long Siege and the title in one page, over and over, and counts what the living canvases hold after each: textures and their megabytes, buffers, programs, contexts, and the heap after a collection. Whatever still grows from one round to the next is a leak. `--shots folder --size 960x900` keeps a picture of every map, without the menus.

```
node tools/graphics-bench/walk.mjs http://localhost:4700 --rounds 3
```

## Models

`models.mjs` without files lists every model that is not compressed, holds vertices twice or draws its triangles in a poor order. With two files it compares them: raw, gzip and brotli sizes, and the largest difference in any decoded value.

## Film

`pops.mjs` moves the camera smoothly away from people, beasts, siege machines, a yard and ruins in two builds, sixty pictures of one held moment, and lists the places where one picture jumps in the new build and not in the old. It takes eight to ten minutes a place in software. Look at what it finds (`--shots` keeps the pictures, `--from-disk` compares them again): a face that comes into view jumps too.

```
node tools/graphics-bench/pops.mjs http://localhost:4700 http://localhost:4800 men,beasts,siege,yard,ruins --shots pops
```

`bench.mjs --quick` paints nothing but shadows until everything has loaded. Counts and warm times stay the same, the cold ones do not.

`film.mjs` draws eight shots of the recorded battles picture by picture, always with the same moving cameras, so that two builds can be shown side by side:

```sh
node tools/graphics-bench/film.mjs http://localhost:4700 before army,giants      # before/army/0000.jpg and so on, 30 to the second
node tools/graphics-bench/film.mjs http://localhost:4700 before --stills 3 --width 480   # only a few, to try a camera
```

It goes on where it was stopped, leaving out the pictures that are there already. On a machine without a graphics card a picture takes several seconds. The film shows how a build looks, and says nothing about how smoothly it runs.
