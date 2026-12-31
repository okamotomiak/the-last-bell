# The Soul Reaper

It hangs in the air and glides, one boot trailing. Where a boot would go into the ground the knee folds (`kneel` in `motion.py`).

- `mesh.py`: the fitted sculpt with its torn texture mended, and 73 joints of its own. The fist is cut loose from the shaft, so that the scythe can slide through it, with new wood where the fist was.
- `clips.py`: the moves, as places for the hands, the scythe and the body at moments of each clip. Change a move here.
- `motion.py`: arm reach, and small steps of a real fall for the robe, the sleeves, the lantern and the bell. All of it is baked into the clips.
- `build.py`: writes `public/actors/soulReaper.glb`. numpy is all it needs, and it takes about 20 seconds.

`unpack.mjs` wants the sculpt as it was before it had these joints, so take that one from the commit `f318564a` first:

```bash
git show f318564a:public/actors/soulReaper.glb > public/actors/soulReaper.glb
node art/infernal/unpack.mjs soulReaper
python3 art/infernal/soulReaper/build.py
node scripts/pack-models.mjs public/actors/soulReaper.glb
node --experimental-strip-types art/conditions.mjs soulReaper
node --test --experimental-strip-types tests/infernal-soul-reaper.test.ts
```

Do not run `host.mjs` for it: that would write the old movement over all this.

There are three cuts. `Strike` is level, `Fell` comes down over the head and `Rake` rises from the ground. They take turns, by the tick the
cut began (`cut` in `src/game/view/infernal/soulReaper.ts`). `Soul` lifts the lantern. The lights and strips are lit there too.

`Ring` is for the bell: it tolls its lantern like a hand bell. `Cower` is for a rout with nowhere to go. A cut that kills ends for the
simulation as it lands, so `follow` in `soulReaper.ts` lets the clip run out over whatever comes next.
