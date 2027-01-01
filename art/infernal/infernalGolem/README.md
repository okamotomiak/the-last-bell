# The Infernal Golem

The basalt sculpt on a full skeleton, with its belfry and room for three Imps. 55 joints, 24 clips, all made by code. No Blender.

| File | What it holds |
| --- | --- |
| `mesh.py` | The joints and what each corner hangs on. The sculpt's own shape and picture stay. The belfry is cut free of the shoulders in seven pieces so it can come apart, small holes under it are closed, and the black soles get stone. |
| `core.py` | Rotations, legs and arms that reach for a place, smooth keys, and springs for the belfry, bells and leather. Writes the GLB. |
| `clips.py` | Every move. |
| `check.py` | Prints how deep anything goes into the ground and how fast the joints turn, for each clip. Reads the GLB before it is packed. |

```
git show f318564a:public/actors/infernalGolem.glb > public/actors/infernalGolem.glb   # the sculpt without a skeleton
node art/infernal/unpack.mjs infernalGolem             # once, for build/infernal/infernalGolem.json
python3 art/infernal/infernalGolem/clips.py            # needs numpy, scipy and pillow, half a minute. Add Strike,Hook to build only those
python3 art/infernal/infernalGolem/check.py
node scripts/pack-models.mjs public/actors/infernalGolem.glb
node --experimental-strip-types art/conditions.mjs infernalGolem
```

- **Two different arms.** The right hand has three fingers and a claw of a thumb above them, the left is longer and hangs lower. `fit` in `clips.py` turns one set of wrist places into both.
- **The Imps** are drawn by the game at `rider0` to `rider2`, feet on the joint. The clips only move and turn those joints: a hop on the rim, a leap, the ride in the hand.
- **Throw.** One clip for each seat, nearest tub first. The Imp from the far tub crosses by the middle one, empty by then. At the last picture its feet are exactly where `throwImp` puts the real one (`REL`), and `Throw_After` carries on from there. What is in the hand is freed from the belfry's sway (`free`), or it is 13 cm off.
- **Blows** land at .55. `Strike` and `Hook` by turns, `Smash` too once the belfry is gone, `Punch_Right` and `Punch_Left` at a wall, `Bell` on the bell rope. A blow that kills is carried through to its end.
- **Falls** are written on the ground's axes. The battle slides the body while it tips; `SLIP` and `RISE` are that slide, measured, and the clip takes it out again. If the fall changes in the battle, measure again.
- **The belfry's pieces** fly in `src/game/view/infernal/infernalGolem.ts`, in the world, so they stay where they land.
- The walk, the throw and getting up were checked against recordings of people from the CMU motion capture set (17_08, 17_09, 113_24, 140_01).
