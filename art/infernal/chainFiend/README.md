# Chain Fiend

Hook in his left hand, winch on his right forearm, a yoke with a cage on his back.

```bash
git show 3b19b89:public/actors/chainFiend.glb > build/infernal/chainFiend-before.glb   # the first mesh, of rigid parts
node --experimental-strip-types art/infernal/chainFiend/rig.mjs                          # its joints, build/infernal/chainFiend.json
python3 art/infernal/chainFiend/clips.py                                                 # poses, and the GLB (numpy, scipy)
node scripts/pack-models.mjs public/actors/chainFiend.glb
node --experimental-strip-types art/conditions.mjs chainFiend
```

| File | |
|---|---|
| `rig.mjs` | 52 joints: waist, wrists, ankles, shoulder plates, yoke, rings, cage, spurs, winch, hook on two links, 22 chain links. The sculpt is unchanged, only the greaves and boots moved back onto the shins |
| `core.py` | the skeleton, two-bone reach, keyed controls, and the weights that swing (yoke rings, cage, hook) |
| `clips.py` | walk and idle, how a clip is put together, writes the GLB |
| `acts.py` | all other clips |
| `bvh.py`, `mocap.npz` | walk (91_33) and run (35_17) from the CMU motion capture data, mocap.cs.cmu.edu, free for any use |

- Walk and Run cover 1.846 m a loop, Climb 1.248 m upwards, Crawl .858 m.
- Falling flat (90_16) and getting up from the belly (140_01) were compared with the same data, not copied from it.
- Two swings: `Strike` from above, `Gaff` from below. Which one depends on the tick the swing began.
- In `Hook` the hook is off his hand at .14 of the act and bites at a third. From .14 on `infernalEffects.ts` draws it.
- `sway` moves nothing. It holds how far the chain lags behind his hands. `src/game/view/infernal/chainFiend.ts` lays the chain link by link for every picture.
- `Crawl` is posed upright, forward is up: the simulation lays the body down. `Fall`, `Rise` and `Death` do the falling themselves.
