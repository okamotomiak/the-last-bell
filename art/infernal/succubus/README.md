# The Succubus

Body, skeleton and clips are made here, without Blender. About half a minute on four cores:

    python3 art/infernal/succubus/build.py            # needs numpy and scipy
    node scripts/pack-models.mjs public/actors/succubus.glb
    node --experimental-strip-types art/conditions.mjs succubus

| File | What it holds |
| --- | --- |
| `body.py` | skeleton (107 joints), mesh, and where each part lies on the Host's shared texture |
| `kin.py` | turning joints, reaching with hands and feet, folding and opening the wings |
| `clips.py` | every move, as places and times |
| `cloth.py` | gown, hair, ribbons and bell: simulated once here, then stored in the clip |
| `build.py` | bakes all clips and writes the GLB |

Lengths are in her own metres (she is about 2 tall). The game draws her at .95 of that, so the strides in
`src/game/view/infernal/succubus.ts` are the ones in `clips.py` times .95.

A blow lands at .66 s of 1.2 (55%). The call takes 1.25 s; `Hold` is worn over her legs while the spell lasts.
`Strike`, `Thrust`, `Cast`, `Hit`, `Fall` and `Death` start in the first picture of `Idle`; `Rise` starts where `Fall` and `Death` end.
Joints beginning with `prop` are loose gear (ribbons, bell), so wound pictures do not count them as her arm.
