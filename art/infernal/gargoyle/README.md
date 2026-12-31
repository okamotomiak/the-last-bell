# Gargoyle clips

Work in progress, paused until a newer model arrives. The poses are numbers in `clips.py`, so they can be put on another body by changing `mesh.py` and the joint places.

- `mesh.py` rebuilds the body from `../build.py` on 48 joints, with wings that have fingers. It needs `build/infernal/orc.json`, made by `node art/infernal/forms.mjs`.
- `solve.py` turns a pose written as angles into joints. `clips.py` has the 20 clips.
- `takes.npz` holds the walk and the wait, taken by `takes.py` from the CMU motion capture data (137_12 and 137_11, free to use).
- `python art/infernal/gargoyle/build.py`, then `node scripts/pack-models.mjs public/actors/gargoyle.glb`. Needs numpy.
- `src/game/view/infernal/gargoyle.ts` chooses the clips: flight, dive, rake and landing are read from where he went.

Known: as he starts to get up, one foot goes about 6 cm into the ground.
Also left: `public/condition/gargoyle.webp` still shows the old model. Remade with the raised wings of this pose it fails `tests/condition-art.test.ts` on the injury masks.
