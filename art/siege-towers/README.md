# Siege towers by height

Wooden ones of 2 to 4 storeys (`wood.py`, with the wheels of `cart.py`) and stone ones of 3 to 6 (`tower.py`), built by scripts like the first stone tower in `../bastion`. Needs Python with `numpy`, `Pillow` and Blender's `bpy`.

1. `python3 tiles.py sheet.png` cuts a sheet of texture samples into `tiles/`, as in `../bastion`. The sheet is not in this repository.
2. `MODEL=wood STOREYS=3 OUT=out/w3 python3 bake.py game` builds and paints one, 4 to 11 minutes. `MODEL=tower` makes a stone one, which then takes `python3 grade.py out/w3/game_color.png` with its own folder.
3. `python3 pack.py wood 3 out/w3 packed.glb` (or `iron 5 …`) puts it in the form `src/game/view/siege.ts` reads.
4. `node art/siege-towers/lighten.mjs packed.glb light.glb 32000` from the root of the game takes triangles away until the limit is met and packs it. The stone ones have 35000.
5. `node --experimental-strip-types art/siege-towers/finish.mjs light.glb public/siege/tower-3.glb` bakes the colour, normal and combined roughness/metalness maps. Use the matching model filename below for each height. For the first bastion use its original single-colour pack directly as input.

Files: `tower.glb`, `tower-3.glb`, `tower-4.glb`, `bastion.glb` (still the one of `../bastion`), `bastion-4.glb` to `bastion-6.glb`. The measures in `src/game/view/towers.ts` and `src/sim/belfry.ts` have to match the models. `node --experimental-strip-types art/conditions.mjs tower` draws the damage picture.
