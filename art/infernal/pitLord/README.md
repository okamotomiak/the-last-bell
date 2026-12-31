# Pit Lord

`python3 art/infernal/pitLord/build.py`, then `node scripts/pack-models.mjs public/actors/pitLord.glb` and `node --experimental-strip-types art/conditions.mjs pitLord`. It needs `build/infernal/*.json` (`node art/infernal/forms.mjs`), numpy and scipy.

| File | What |
|---|---|
| `body.py` | the mesh and its 54 joints. The axe (`propAxe`) hangs below the right hand, the `office` above his head and the tabard swing on their own, each wing has an arm and five fingers |
| `moves.py` | every clip as a table of key poses, in model units (he is drawn 1.75 times as large) |
| `motion.py` | turns the tables into joints: feet and fists are placed, legs and arms follow, the left fist slides along the haft, wings and tabard swing after |

- `Strike` and `Strike2` bring the seal down over the right and the left shoulder. `Chop` swings the edge into walls. All land at 55%.
- In `Idle`, `Walk`, `Ring` and `Repair` the butt of the axe stands on the ground, .718 below the grip.
- `Roar` follows no event. `pitLord.ts` plays it now and then while he stands idle.
