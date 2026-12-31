# The Hellhound

It is hooded and hunts by scent, so the nose leads everything it does. The body is the game's warg, stood square on a skeleton of its own; the hood, collar, horn ears and leash are drawn by the helpers in `../build.py`.

    pip install numpy scipy bpy
    node art/infernal/forms.mjs                          # the warg as numbers. It also redraws host.webp: git checkout public/actors/infernal/host.webp
    python3 art/infernal/hellhound/hmesh.py              # skin and weights, to build/infernal/hellhound.npz
    python3 art/infernal/hellhound/hcheck.py [clip ...]  # parts under the ground in cm, sudden turns, loops that do not close
    python3 art/infernal/hellhound/hexport.py            # every clip, to public/actors/hellhound.glb
    node scripts/pack-models.mjs public/actors/hellhound.glb
    node --experimental-strip-types art/conditions.mjs hellhound

| File | What is in it |
|---|---|
| `hclips.py` | The clips, one function each, and the leash, a hanging chain worked out for every clip |
| `core.py` | Reaching with the legs, gaits, spine, neck, tail, jaw |
| `rig.py`, `hmesh.py` | Joints, and the skin on them |
| `src/game/view/infernal/hellhound.ts` | Which clip plays when |

Clips in the GLB: Idle, Scent, Walk, Trot, Canter, Gallop, Crouch (it sits), Leap, Land, Strike, Maul (the other bite), Ring (it howls), Fall, Struggle, Rise, Death, Hit.

The joint `leash` carries no skin. It rides on the last link, set so that the drag mark in `infernalEffects.ts` lies where the chain ends.
