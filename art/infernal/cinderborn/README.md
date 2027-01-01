# The Cinderborn's clips

`moves.mjs` says how he moves, `rig.mjs` puts his hands and feet where a move wants them, `clips.mjs` samples the moves, and `build.py` adds joints to the fitted mesh (fingers, cheeks, the match in three lengths, the leather round his hips) and writes both into `public/actors/cinderborn.glb`. When which clip plays is in `src/game/view/infernal/cinderborn.ts`.

The mesh without a skeleton comes from the commit before his clips (f318564a), since the finished GLB cannot be unpacked again:

    git show f318564a:public/actors/cinderborn.glb > public/actors/cinderborn.glb
    node art/infernal/unpack.mjs cinderborn          # once, into build/infernal
    python3 art/infernal/cinderborn/build.py         # numpy only, about a second
    node scripts/pack-models.mjs public/actors/cinderborn.glb
    node --experimental-strip-types art/conditions.mjs cinderborn

`skin.py` repaired the texture and only has to run again when the texture or the mesh changes (numpy, pillow, numba, opencv; half a minute). It finds the triangles that show the wrong piece of the texture, fills them from the skin around them, and leaves the new pieces below the old picture and their places in `skin.npz`. `SPOTS` in it names a few places that are told what to be made of.

The sculpt rests in the middle of a stride with its arms spread, each side in its own way. The moves are written for a plain figure with toes forward and arms hanging, and `rig.mjs` turns one into the other. A hand that a move wants by his side goes round the furnace.

A tick of the simulation is a sixtieth of a second, and these have to agree with it:

- **Fuse** is the 60 ticks of `ANIM.wall`. He stands and burns for the first half and is in the air for the second. The blast comes at the end, so the clip never lands.
- **Walk** and **Run** cover .638 m and 1.276 m a loop. Change the reach of a step in `moves.mjs` and the `stride` in the view must follow, or his feet slide.
- **Fall**, **Death**, **Struggle** and **Rise** share one lying pose, on the furnace with the boots in the air.
- **Hit** is added on top of whatever he is doing.

`gait.json` is the timing of the legs, hips and shoulders in two recordings from the Carnegie Mellon motion capture database (mocap.cs.cmu.edu, free to use, also commercially): run 143_01 and heavyset walk 17_08, reshaped to very short legs. The dive follows 128_10 by eye. The database was made with funding from NSF EIA-0196217.
