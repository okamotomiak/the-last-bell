# The Hellsmith

    python3 art/infernal/hellsmith/build.py                      # skeleton, weights, clips -> public/actors/hellsmith.glb
    node scripts/pack-models.mjs public/actors/hellsmith.glb
    node --experimental-strip-types art/conditions.mjs hellsmith

`build.py` reads the bare sculpt from `build/infernal/hellsmith.json`. To write that again, put the GLB of commit f318564a (still without a skin) in `public/actors` and run `node art/infernal/unpack.mjs hellsmith`.

- `seams.py` repairs triangles whose corners lie on different pieces of the texture.
- `skin.py` fills what still shows the wrong piece of the texture from the surface around it, on new pieces below the first texture. Needs numba and opencv. Run it before `build.py` whenever `model.py` or `seams.py` changes the mesh, because `skin.npz` counts triangles.
- `model.py` the 32 joints and the weights. The sculpt has pack, bell, hammer, apron and left glove grown together; they are cut apart here, and what that lays open (arm, thighs, knees, apron) is closed. `S` are the joints in the sculpt, `P` in the upright stance the clips are made in.
- `core.py` turns tracks (torso, feet, both hands, the hammer) into poses, and lets skirt, bell and bellows trail. `clips.py` holds the 23 clips.
- `take.py`, `motion.npz` recorded walks and runs (mocap.cs.cmu.edu, free for any use); `bvh.py` reads others.
- Which blow is used when, and how he takes his stand before a wall, is in `src/game/view/infernal/hellsmith.ts`. Its `MARK` table must follow the clips.
- The joint `grate` glows: keep its name.
