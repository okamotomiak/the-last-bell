# Wood, ground and paving

Made by `scripts/make-surfaces.py` from the owner's four sheets in `art/surfaces`. Each file holds four squares of 1024 pixels, one below the other, that repeat both ways.

- `wood.webp`: a rough-hewn log (0.6 m round it, 1.7 m along), six sawn boards side by side (2 m long), weathered timber, the end of a log. Read by `src/game/view/timberSkin.ts`
- `charred.webp`: the same four burnt, line for line, in squares of 512 pixels
- `ground.webp`: short grass, trodden earth, mud, gravel, all with the same mean colour. Read by `src/game/view/field.ts`
- `paving.webp`: white marble, cream stone, black marble and green stone, 2.2 m each way. Read by `src/game/view/field.ts`
- `*-relief.webp`: normals in red and green (green up), and in blue how open a spot lies

The same script makes `grass`, `mud` and `gravel` in `public/campaign/places`.

## Pots and braziers

`public/workshop/clay.webp`, `iron.webp` and `coals.webp` repeat both ways, and `public/ui/icons/shop-smokePot.webp`, `shop-brazier.webp` and `shop-powderKeg.webp` are their buttons. Painted for this game with an image generator. The models themselves are made in `src/game/view/vessels.ts`.
