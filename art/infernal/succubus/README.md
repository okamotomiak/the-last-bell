# The Succubus

Skeleton, weights and clips for the sculpt of `infernal-host`, made here without Blender. About a minute on four cores:

    python3 art/infernal/succubus/build.py            # needs numpy and scipy
    node scripts/pack-models.mjs public/actors/succubus.glb
    node --experimental-strip-types art/conditions.mjs succubus

| File | What it holds |
| --- | --- |
| `sculpt.npz` | the sculpt itself, with the torn pieces of its texture put right |
| `mend.py` | how `sculpt.npz` was made from the first GLB (run once, not part of the build; do not also run `Model.mend()`) |
| `body.py` | skeleton (143 joints), and which joints move which corner of the sculpt |
| `kin.py` | turning joints, reaching with hands and feet, folding and opening the wings |
| `clips.py` | every move, as places and times |
| `cloth.py` | gown, front panel, hair and ribbons: simulated once here, then stored in the clip |
| `build.py` | bakes all clips and writes the GLB |

The gown hangs on eleven lines of five joints, open at the front so that her knees never have to go through it, with a
panel of three joints in the opening. Legs, arms and the ground push the cloth away. In a fall it goes limp and settles.

Lengths are in her own metres. The game draws her at .95 of that, so the strides in
`src/game/view/infernal/succubus.ts` are the ones in `clips.py` times .95.

A blow lands at .66 s of 1.2 (55%). `Strike` is a rake over the shoulder, `Thrust` a stab for the throat; the game picks
between them. The call takes 1.25 s; `Hold` is worn over her legs while the spell lasts.
`Strike`, `Thrust`, `Cast`, `Hit`, `Fall` and `Death` start in the first picture of `Idle`; `Rise` starts where `Fall`
ends, and picks the goblet up again. The goblet stays level in every move until she is struck down.
Joints beginning with `prop` are loose gear (ribbons, goblet), so wound pictures do not count them as her arm.
