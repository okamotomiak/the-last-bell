# The Infernal Golem

A walking bell tower of cooling rock with three Imps on its back. 88 joints, 24 clips, all made by code. No Blender.

| File | What it holds |
| --- | --- |
| `mesh.py` | The body, its joints and what each corner hangs on. The stone and wood come from the Host's shared picture. |
| `core.py` | Rotations, legs and arms that reach for a place, smooth keys, and springs for the belfry, bells, chains and riders. Writes the GLB. |
| `clips.py` | Every move. |
| `check.py` | Prints how deep anything goes into the ground and how fast the joints turn, for each clip. |

```
node art/infernal/forms.mjs          # once, for build/infernal/troll.json. Put public/actors/infernal/host.webp back afterwards
python3 art/infernal/infernalGolem/clips.py            # needs numpy and scipy, half a minute. Add Strike,Hook to build only those
python3 art/infernal/infernalGolem/check.py
node scripts/pack-models.mjs public/actors/infernalGolem.glb
```

- **Throw.** One clip for each seat: the right tub first, then the left, then the middle. At the last picture the Imp's middle is exactly where `throwImp` puts the real one (`REL`), and `Throw_After` carries on from there.
- **Blows** land at .55. `Strike` and `Hook` by turns, `Smash` too once the belfry is gone, `Punch_Right` and `Punch_Left` at a wall, `Bell` on the bell rope.
- **Falls** are written on the ground's axes. The battle slides the body while it tips; `SLIP` and `RISE` are that slide, measured, and the clip takes it out again. If the fall changes in the battle, measure again.
- **The belfry's pieces** fly in `src/game/view/infernal/infernalGolem.ts`, in the world, so they stay where they land.
- The walk, the throw and getting up were checked against recordings of people from the CMU motion capture set (17_08, 17_09, 113_24, 140_01).
