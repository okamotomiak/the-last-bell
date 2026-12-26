# The stone siege tower

The tower is built by a script, not sculpted. Needs Python with `numpy`, `Pillow` and Blender's `bpy` (`pip install bpy`).

1. `python3 tiles.py sheet.png` cuts a sheet of texture samples into `tiles/`. The sheet is not in this repository. Any sheet with the same squares works: see the list in the script.
2. `python3 bake.py game` builds the tower (`tower.py`, with the shapes of `geo.py`) and paints its colour, shade and bumps into `out/`.
3. `python3 grade.py out/game_color.png` makes the wood darker and greyer.
4. `python3 pack.py ../../public/siege` writes `bastion.glb`, in the form `src/game/view/siege.ts` reads: one mesh, with a number on every point for the part it moves with, and how much of the sky each point sees.

The two chains of the ramp are not in that file: `src/game/view/engines.ts` draws them. The measures in `FORT` (`src/game/view/bastion.ts`) have to match what `pack.py` prints.
`art/conditions.mjs bastion` draws the damage picture and `scripts/guide-pictures.mjs` the one of the field guide.
