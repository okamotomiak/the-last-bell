# The Soul Reaper

It hangs in the air and glides. There are no legs under the robe.

- `mesh.py`: the mesh and its 86 joints. The body comes from the necromancer's sculpt, the rest from the shapes in `../build.py`.
- `clips.py`: the moves, as places for the hands, the scythe and the body at moments of each clip. Change a move here.
- `motion.py`: arm reach, and small steps of a real fall for the robe, the lantern and the strips. All of it is baked into the clips.
- `build.py`: writes `public/actors/soulReaper.glb`. numpy is all it needs, and it takes about 15 seconds.

```bash
node art/infernal/forms.mjs
python3 art/infernal/soulReaper/build.py
node scripts/pack-models.mjs public/actors/soulReaper.glb
node --experimental-strip-types art/conditions.mjs soulReaper
node --test tests/infernal-soul-reaper.test.ts
```

`Strike` is the level cut and `Fell` the one over the head, for people and walls alike. Which one comes is worked out from
the tick the cut began, in `src/game/view/infernal/soulReaper.ts`. `Soul` lifts the lantern. The lights and strips are lit there too.

`Ring` is for the bell: it tolls its lantern like a hand bell. `Cower` is for a rout with nowhere to go. A cut that kills ends for the
simulation as it lands, so `follow` in `soulReaper.ts` lets the clip run out over whatever comes next.
