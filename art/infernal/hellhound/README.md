# The Hellhound

It is blindfolded and hunts by scent, so the nose leads everything it does. The body is the fitted sculpt, stood square on a skeleton of its own with 40 joints.

    pip install numpy scipy
    git show a462a6f0:public/actors/hellhound.glb > public/actors/hellhound.glb   # the sculpt before it had a skeleton: unpack.mjs refuses one that has
    node art/infernal/unpack.mjs hellhound               # the sculpt as numbers, to build/infernal/hellhound.json
    python3 art/infernal/hellhound/hmesh.py              # mended texture, skin and weights, to build/infernal/hellhound.npz
    python3 art/infernal/hellhound/hcheck.py [clip ...]  # parts under the ground in cm, sudden turns, loops that do not close
    python3 art/infernal/hellhound/hexport.py            # every clip, to public/actors/hellhound.glb
    node scripts/pack-models.mjs public/actors/hellhound.glb
    node --experimental-strip-types art/conditions.mjs hellhound

| File | What is in it |
|---|---|
| `hclips.py` | The clips, one function each, and the bell, a pendulum worked out for every clip |
| `core.py` | Reaching with the legs, gaits, spine, neck, tail, jaw |
| `rig.py`, `hmesh.py` | Joints, and the skin on them |
| `src/game/view/infernal/hellhound.ts` | Which clip plays when |

Clips in the GLB: Idle, Scent, Walk, Trot, Canter, Gallop, Crouch (it sits), Leap, Land, Strike, Maul (the other bite), Ring (it howls), Fall, Struggle, Rise, Death, Hit.

The joint `leash` is the bell on its ring. `tailEnd` carries no skin: the drag mark in `infernalEffects.ts` is drawn from it.
