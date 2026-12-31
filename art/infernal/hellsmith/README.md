# The Hellsmith

Work in progress: made for his first model, stopped before the last checks because a new model is on its way.

    node --experimental-strip-types art/infernal/forms.mjs      # writes build/infernal/troll.json; put back public/actors/infernal/host.webp afterwards
    python3 art/infernal/hellsmith/build.py                      # mesh, skeleton, clips -> public/actors/hellsmith.glb
    node scripts/pack-models.mjs public/actors/hellsmith.glb
    node --experimental-strip-types art/conditions.mjs hellsmith

- `mesh.py` the old mesh from `art/infernal/build.py`; `model.py` the 38 joints, weights, his shut right fist and the longer hammer. These two belong to the first model.
- `core.py` turns tracks (torso, feet, both hands, the hammer) into poses, and lets skirt, braids and bellows trail. `clips.py` holds the 23 clips. Both only need the joint places in `model.P`.
- `take.py`, `motion.npz` recorded walks and runs (mocap.cs.cmu.edu, free for any use); `bvh.py` reads others.
- Which blow is used when, and how he takes his stand before a wall, is in `src/game/view/infernal/hellsmith.ts`. Its `MARK` table must follow the clips.
