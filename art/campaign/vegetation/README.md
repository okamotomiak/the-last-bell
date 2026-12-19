# Act I vegetation

The static export needs only the baked atlas and [[VERGES-CREDITS.txt|credits]]. Each square is a lit arrangement of plants. The map keeps the existing full 3D flowers in close shots. [[foliage.ts]] bends the new growth around towers and over the ground. [[verges.js]] places it in story scenes and [[roadsides.ts]] keeps the five defense yards clear.

## Rebuilding the atlas

Work in an empty private directory outside the repository. The source libraries, loose renders and intermediate files stay there. The game does not require an add-on at runtime.

- From the free [BagaPie extension](https://extensions.blender.org/add-ons/bagapie/) 11.0.12, put the Ivy Generator blend file at `bagapie/BagaPie_IvyGenerator.blend`.
- From [BD3D’s Plant Library](https://bd3d.gumroad.com/l/plant-library), place `geoscatter_plantlibrary.blend` beside the bagapie directory. Use only the plant models. The separate biome presets are unnecessary.
- Use Blender 5.2 with automatic script execution disabled. The project dependency tree provides Three.js and sharp. Set GAME to the absolute path to the checkout and BLENDER to the executable. Run these commands from the private directory.

```sh
SRC="$GAME/art/campaign/vegetation"
node "$GAME/art/feast/dress.mjs"
RES=648 SPP=12 heavy "$BLENDER" -b --factory-startup --disable-autoexec --python-exit-code 1 -t 6 -P "$SRC/ivy.py"
RES=576 SPP=8 heavy "$BLENDER" -b --factory-startup --disable-autoexec --python-exit-code 1 -t 6 -P "$SRC/garden.py"
RES=600 SPP=9 heavy "$BLENDER" -b --factory-startup --disable-autoexec --python-exit-code 1 -t 6 -P "$SRC/borders.py"
CHECK=1 node "$SRC/cards.cjs"
```

Inspect the contact sheet for clipped foliage or missing materials. Run `node "$SRC/cards.cjs"` without CHECK to replace the WebP. Review the gate, cart route, cloister, field before and after the fire, and crossing from the story and defense cameras. Run [[campaign-vegetation.test.ts]] for the deterministic placement checks.

## Tile order

| Range | Contents |
| --- | --- |
| 0–3 | Climbing, trailing, upright and split ivy |
| 4–7 | Foxgloves, thistles with daisies, ferns and cattails from the existing Sketchfab pack |
| 8–11 | Deciduous shrubs, poppies, rosemary with paperwhites, dry grass |
| 12–15 | Forest ferns, wildflowers, saplings, bankside grasses |
