# Chain Fiend

Hook in his left hand, winch on his right forearm, a yoke with a cage on his back.

```bash
git show 0654c61b:public/actors/chainFiend.glb > public/actors/chainFiend.glb    # the sculpt, before it had clips
node art/infernal/unpack.mjs chainFiend                                          # build/infernal/chainFiend.json
python3 art/infernal/chainFiend/clips.py                                                 # body, poses, and the GLB (numpy, scipy, Pillow)
node scripts/pack-models.mjs public/actors/chainFiend.glb
node --experimental-strip-types art/conditions.mjs chainFiend
```

| File | |
|---|---|
| `rig.py` | the body: 53 joints. Keeps the sculpt and its weights, adds waist, yoke rings, spurs and two flaps of the kilt, cuts the chain away and sews up the skin under it, makes 26 loose links, gives the hook hand its fingers back |
| `core.py` | the skeleton, two-bone reach, keyed controls, and all that swings (yoke rings, cage, hook, bell, kilt) |
| `clips.py` | walk and idle, how a clip is put together, what keeps hands, hooves, spurs and hook out of the ground, writes the GLB |
| `acts.py` | all other clips |
| `bvh.py`, `mocap.npz` | walk (91_33) and run (35_17) from the CMU motion capture data, mocap.cs.cmu.edu, free for any use |

- The sculpt stands half turned in a wide stance. `B` in `core.py` sets hips, back and feet straight, and the poses start from there, in lengths 1.2 times smaller than the model.
- Walk covers 2.215 m a loop, Run 2.73 m, Climb 1.498 m upwards, Crawl 1.03 m.
- Falling flat (90_16) and getting up from the belly (140_01) were compared with the same data, not copied from it.
- Two swings: `Strike` from above, `Gaff` from below. Which one depends on the tick the swing began.
- In `Hook` the hook is off his hand at .14 of the act and bites at a third. From .14 on `aim()` in `infernalEffects.ts` carries it, point first, and `chain()` draws the chain behind it.
- `sway` moves nothing. It holds how far the chain lags behind his hands. `src/game/view/infernal/chainFiend.ts` lays the chain link by link for every picture.
- `Crawl` is posed upright, forward is up: the simulation lays the body down. `Fall`, `Rise` and `Death` do the falling themselves.
