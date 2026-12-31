# Gargoyle clips

- `node art/infernal/unpack.mjs gargoyle` first: `mesh.py` starts from the body, UVs and weights it writes, mends the texture seams, and shares the weights out again over 51 joints. New are a waist, a neck, a jaw, ears, a second tail link, three fingers and a thumb, toes, and wings that close like a fan: shoulder, elbow, wrist (the stone knob) and three ribs of two bones.
- `solve.py` turns a pose written as angles into joints. The body is modelled crouching with its arms out; `FIX` there takes each limb to hanging straight, and every angle counts from that.
- `clips.py` has the 20 clips. `LIES` is fitted so that brisket, chin, hands, a knee and the feet bear on the ground; Fall, Crash and Death end in it.
- `takes.npz` holds the walk and the wait, taken by `takes.py` from the CMU motion capture data (137_12 and 137_11, free to use).
- `python art/infernal/gargoyle/build.py`, then `node scripts/pack-models.mjs public/actors/gargoyle.glb`, then `node --experimental-strip-types art/conditions.mjs gargoyle`. Needs numpy. unpack.mjs wants the `gargoyle.glb` without a skeleton, from the branch infernal-host.
- `src/game/view/infernal/gargoyle.ts` chooses the clips: flight, dive, rake and landing are read from where he went.

A blow on the ground lands at .55 of Strike, the rake at .27 s. The recording holds him over his victim's head as he rakes, so the clip itself drops him .5 m to reach it.
