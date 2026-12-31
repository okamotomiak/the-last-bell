# The Cinderborn's clips

`moves.mjs` says how he moves, `rig.mjs` puts his hands and feet where a move wants them, `clips.mjs` samples the moves, and `build.py` makes the body and writes both into `public/actors/cinderborn.glb`. When which clip plays is in `src/game/view/infernal/cinderborn.ts`.

    node art/infernal/forms.mjs                      # once, the shared shapes
    pip install bpy numpy                            # once, no Blender program needed
    python3 art/infernal/cinderborn/build.py         # body and clips, about 2 seconds
    node scripts/pack-models.mjs public/actors/cinderborn.glb
    node --experimental-strip-types art/conditions.mjs cinderborn

A tick of the simulation is a sixtieth of a second, and these have to agree with it:

- **Fuse** is the 60 ticks of `ANIM.wall`. He stands and burns for the first half and is in the air for the second. The blast comes at the end, so the clip never lands.
- **Walk** and **Run** cover .638 m and 1.276 m a loop. Change the reach of a step in `moves.mjs` and the `stride` in the view must follow, or his feet slide.
- **Fall**, **Death**, **Struggle** and **Rise** share one lying pose, on the kettle with the boots in the air.
- **Hit** is added on top of whatever he is doing.

`gait.json` is the timing of the legs, hips and shoulders in two recordings from the Carnegie Mellon motion capture database (mocap.cs.cmu.edu, free to use, also commercially): run 143_01 and heavyset walk 17_08, reshaped to very short legs. The dive follows 128_10 by eye. The database was made with funding from NSF EIA-0196217.
