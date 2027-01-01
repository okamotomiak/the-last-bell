# The Last Bell · Rendering

How a battle gets onto the screen, what each graphics setting changes, and what to run after a model changes. Start here before touching anything in `src/game/view` that decides how much is drawn. Details of single parts are in [[docs/campaign-systems|the campaign systems guide]], and how to measure is in [the benchmark's README](../tools/graphics-bench/README.md).

## Three rules

1. **Pictures only.** Nothing here may change `src/sim`, a save or what a replay shows happening.
2. **The same tick from the same camera is the same picture.** Whatever is chosen, by distance, by size or by light, follows from the camera and the recording, never from what was drawn before. That is why levels cross-fade over a range of sizes and have no hysteresis. Two things are let off: a detailed model that has just been fetched is mixed in over twelve pictures, and below the highest reflections a small patch of water may keep its mirror for one more picture while the game runs. The waves have a clock of their own, as they always had.
3. **Measure counts exactly and times honestly.** Draw calls, triangles and bytes are exact anywhere. Times from a machine without a graphics card are SwiftShader's and have to be called software-rendered.

## One picture, in order

| Step | Where | What it saves or adds |
|---|---|---|
| Is anything different? | [[src/game/view/rest.ts\|rest]] | A paused picture with a still camera is painted again only one time in six. Anything new the picture depends on has to go into the list in `stage.tsx`. |
| Take aim | `aim` in [[src/game/view/lod.ts\|lod]] | Notes where the camera, the sun and the water's mirror look, so that everybody can be judged by it. |
| Paint | [[src/game/view/painter.ts\|painter]], [[src/game/view/people.ts\|people]] | Stamps every person, weapon, stone and timber into instanced batches. |
| Share out the levels | `Crowd` and `Kin` in [[src/game/view/lod.ts\|lod]] | Everybody gets the lightest triangles that lie less than about a pixel off the whole model. Whoever is out of sight is left out. |
| Send what changed | [[src/game/view/sent.ts\|sent]], [[src/game/view/batch.ts\|batch]] | Only the part of a buffer that differs goes to the graphics card. A buffer that did not change keeps its version. |
| Leave out what is out of view | [[src/game/view/cull.ts\|cull]] | Every batch of the yard has a true sphere, and what lies scattered over the ground is split into squares. The camera, the sun and the mirror each leave out their own. |
| Lighter scenery | [[src/game/view/yardLod.ts\|yardLod]] | Shapes of the yard get shorter lists of triangles, worked out when the model arrives. |
| The sun's shadows | [[src/game/view/shadowCache.ts\|shadowCache]] | What has stood still for a while is in a shadow map of its own. Each picture starts from a copy and adds only what moves. |
| The water's mirror | [[src/game/view/mirror.ts\|mirror]] | Draws only the part of the view that has water in it, with everybody's light model and without grass. |
| Surfaces | [[src/game/view/material.ts\|material]], [[src/game/view/surface.ts\|surface]] | Relief, roughness, rust, mud, wet and light through skin, all in the shared programs. |
| Air and glow | [[src/game/view/airPass.js\|airPass]], [[src/game/view/airGlow.ts\|airGlow]], [[src/game/view/murk.ts\|murk]] | One half-size picture holds contact shading, cloud shade and sunlit air. Glow is drawn only around what shines, and not at all where nothing does. |

There are two systems of levels, and a batch uses one of them. `Crowd` is for whatever comes in numbers and moves: people, what they carry, and beasts. It picks for each one separately. `yardLod` is for the yard: it picks for a whole batch at a time. A batch with a `crowd` must keep the index of its model as it is, so `Batch` does not make the shorter lists for it. Give it its crowd before `install`, as `fitKit` does.

Layers: `DRAWN` (1) is seen by the camera only. Layer 2, called `CAST` in `lod.ts` and `REFLECTED` in `mirror.ts`, holds the light models that shadows and the mirror see.

## Settings

[[src/game/graphics.ts|graphics.ts]] is the only place that says what a setting asks for. Each of the eight settings has four steps, and a preset sets all of them to the same step. Whatever draws reads `graphics.now` at the moment it needs it and keeps no copy.

- What the player changes by hand is in the store's `fine` and goes before the preset. It is kept between visits, and also when the game itself gives up a preset. Choosing a preset clears it.
- **Adjust automatically** is [[src/game/governor.ts|the governor]]. It first lowers `graphics.ease`, which makes everybody change to lighter models a little nearer, and gives that back once there is time to spare. If that is not enough it gives up a preset, and at the lowest preset some sharpness. Those stay down for the visit, because building the yard again to try a richer one would itself stall the game. It never overwrites what the player chose.
- Detailed models are fetched one at a time, the largest on the screen first, within `MODEL_BUDGET`. The one longest out of use goes first.

## Loading

[[src/game/arrivals.ts|arrivals]] counts what a yard still waits for. The cover stays until it is complete: six seconds at most for the files, and twelve for what follows. Under it [[src/game/view/prepare.ts|prepare]] takes what stands in the yard through the graphics card a few things at a time, drawn into a tiny hidden picture, so that the first real picture does not halt the page. Whatever the first picture needs has to be fetched through `arrivals.hold`, and whatever can wait goes into `arrivals.later`, which works while the page is idle. Equipment is fetched in packs (`public/kit`) by whoever draws it first. [[src/game/view/warm.ts|warm]] makes the shader programs of a battle ahead of time, for fighters who are still to come.

While somebody looks at the title, a yard is got ready behind it in the same way (`behind` in the store, `roomy` in arrivals). It is never drawn there. It takes about 230 MB more of textures, so machines with less than 8 GB, touch screens and people who save data get only the files.

## After a model changes

Do these in this order. Each step reads what the one before it wrote.

1. **Pack it** with its own script in `scripts/`, or `node scripts/pack-models.mjs file.glb`. Use `--exact` for siege engines, as the way they fall apart depends on every vertex.
2. **Order its triangles:** `node scripts/order-triangles.mjs file.glb`. Compare with the old file: `node tools/graphics-bench/models.mjs old.glb new.glb`.
3. **Soften its bends** if it is a detailed person or beast (`public/campaign/detail/`) made with `art/actors.mjs`: `node scripts/soften-detail.mjs [name]`. A finer model bends over a narrower strip, and straps and cloaks smear out of it when an arm moves. Does nothing twice. The dwarves have joints of their own and are left alone.
4. **Split the equipment** if `field-kit.glb`, `retinue.glb` or `stonewatch.glb` changed: `node --experimental-strip-types --no-warnings scripts/pack-kit.mjs`.
5. **Make its levels again** for a person, a beast or a piece of equipment: `npm i --no-save meshoptimizer && node --experimental-strip-types --no-warnings scripts/make-lods.ts [name]`, with `kit` for the equipment. A list that no longer fits is left alone and the model is drawn whole, which looks right but costs more, so nobody notices without looking.
   Siege machines (`public/siege/`) have a script of their own: `scripts/make-siege-lods.ts [name]`.
6. **Check:** `tests/lod.test.ts`, `tests/siege-lod.test.ts`, `tests/field-kit.test.ts` and `tests/kit-parts.test.ts`, then `scripts/check-lods.ts` for the outlines.

**Names of shader programs.** Three.js uses one program for all materials with the same `customProgramCacheKey`, whichever was compiled first. Whoever patches a shader adds to the key that is there already and never replaces it, and [[src/game/view/warm.ts|warm]] has to patch its stand-ins exactly as the yard patches the real ones. When it did not, people came out stretched in some battles and not in others, depending on what had loaded first. `tests/warm.test.ts` compares them.

A new shape that shines has to tell `airGlow.ts`, or its glow is cut off. A new material goes through `modelMaterial`, `cutMaterial` or `woodMaterial`, so that it shares a program with the others.

## Measuring

Record the battles once with `tools/graphics-bench/battles.ts`, serve a build with `serve.mjs`, and compare:

| Question | Tool |
|---|---|
| How much is drawn, and how long does it take? | `bench.mjs` |
| Who are all those triangles? | `who.mjs` for people, `who-yard.mjs` for the yard and the shadows |
| Where does the script's time go? | `profile.mjs`, `paces.mjs` |
| Do two builds draw exactly the same? | `same.mjs` |
| How long until a player can start? | `load.mjs` |
| Is anything kept that should be let go? | `walk.mjs` |
| How do two builds look side by side? | `film.mjs` |

`tools/graphics-bench/results` holds the numbers of the game before this work, at `32cc7f2f`.
