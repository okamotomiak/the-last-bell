# The Imp's moves

`python3 art/infernal/imp/build.py && node scripts/pack-models.mjs public/actors/imp.glb` writes the model with its 23 clips (about 15 s, needs numpy and scipy).

- `mesh.npz`: the shapes, with a skin for 39 joints: a jaw that opens, fingers, toes, one smooth tail of seven joints, his ear, the pick and the five bell clappers on his belt.
- `rig.py`: the joints and where they sit. `fk.py`: turning joints, reaching with arms and legs. `tools.py`: keys, a grip on the pick for one hand or two, feet that stay planted, and what hangs loose (tail, clappers, ear), stepped with springs along each clip.
- `clips.py`: the moves, all keyed by hand. The timing of the run, the chop, the falls and the roll was compared with recordings of people from the CMU motion capture database. None of that data is in here.
- `build.py`: gives the clips the names the game asks for and saves thirty pictures a second.

Units are the model's own: he is 2.25 tall and drawn at .55. Blows land at 55 % of the clip. The pick's tip reaches 1.28 ahead of him then, which is where a post stands when he chops it.

`src/game/view/infernal/imp.ts` picks the clip: both hands for timber, two one-handed blows for people, and a fall on his back or his face by the way the battle tips him.
