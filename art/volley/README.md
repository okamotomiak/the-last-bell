# The volley cart

The cart is built by a script, not sculpted. Needs Python with `numpy`, `Pillow` and Blender's `bpy` (`pip install bpy`).

1. `tiles.py` cuts a sheet of texture samples into `tiles/`. The sheet is not in this repository. Any sheet with the same squares works: see the list in the script.
2. `python3 bake.py game 1024` builds the cart (`cart.py`, with the shapes of `geo.py`) and paints its colour, shade and bumps into `out/`. It takes about a minute.
3. `python3 pack.py ../../public/siege` writes `volley.glb`, in the form `src/game/view/siege.ts` reads: one mesh, with a number on every point for the part it moves with.

The bows, strings and bolts are not in that file. Each has a moment of its own, so `src/game/view/volley.ts` draws them. The measures in its `CART` table have to match `cart.py`.
`icon.py` takes the menu picture from an animated export, and `art/conditions.mjs volley` draws the damage picture.
