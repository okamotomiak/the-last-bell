# The Imp's moves

`python3 art/infernal/imp/build.py && node scripts/pack-models.mjs public/actors/imp.glb` writes the model with its 24 clips (about 15 s, needs numpy and scipy).

- `mesh.npz`: the sculpt with its texture seams mended and a skin for 42 joints: a jaw that opens, fingers and thumbs, toes, one smooth tail of seven joints, his ear, the hair down his back, the pick and the three clappers on his belt.
- `skin.py`: shares the sculpt out among the joints and writes `mesh.npz`. Only needed for a new sculpt.
- `forge.py`: run after `skin.py`, with the sculpt's own texture (`git show f318564a:public/actors/infernal/imp.webp`). It makes his pick and paints the lower third of `public/actors/infernal/imp.webp` for it, and gives stray specks on his skin the colour beside them. `iron.webp`, `wood.webp` and `leather.webp` are plain surfaces made with an image model (Higgsfield Soul V2).
- `rig.py`: the joints, where they sit in the sculpt, and the rest the moves are keyed from (arms and legs hanging straight). `fk.py`: turning joints, reaching with arms and legs, and the way back to the sculpt's own rest. `tools.py`: keys, fists round the pick, feet that stay planted, and what hangs loose (tail, clappers, ear, hair), stepped with springs along each clip.
- `clips.py`: the moves, all keyed by hand. The timing of the run, the chop, the falls and the roll was compared with recordings of people from the CMU motion capture database. None of that data is in here.
- `build.py`: gives the clips the names the game asks for and saves thirty pictures a second.

Units are the model's own: he is 2.22 tall and drawn at .55. Blows land at 55 % of the clip. The pick's tip reaches 1.26 ahead of him then, which is where a post stands when he chops it. In `Ride` he sits on the floor of the tub or the palm, at height 0.

`src/game/view/infernal/imp.ts` picks the clip: both hands for timber, two one-handed blows for people, and a fall on his back or his face by the way the battle tips him.
