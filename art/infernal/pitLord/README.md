# Pit Lord

`python3 art/infernal/pitLord/build.py`, then `node scripts/pack-models.mjs public/actors/pitLord.glb` and `node --experimental-strip-types art/conditions.mjs pitLord`. It needs numpy and scipy.

| File | What |
|---|---|
| `sculpt.npz` | the fitted sculpt he is made from: mesh, texture places and its first weights. The finished GLB has replaced the fitted one |
| `sculpt.py` | made that file from the unpacked fitted GLB: mends the torn texture (`../seams.py`), then what leather and brass was left on the wings. Not needed again |
| `body.py` | his 59 joints and new weights. The axe (`propAxe`) comes loose from the glove and hangs below the right hand, the left hand can close, each wing has an arm and three jointed fingers, and the skirt, tabard, back cloth and bell hang in links |
| `moves.py` | every clip as a table of key poses, in model units (he is drawn 1.75 times as large) |
| `motion.py` | turns the tables into joints: feet and fists are placed, legs and arms follow, the left fist slides along the haft, wings and cloth swing after and stay above the ground |

- `Strike` and `Strike2` bring the seal down over the right and the left shoulder. `Chop` swings the edge into walls. All land at 55%.
- The slams end on the ground, so they reach someone lying there as they are. In `pitLord.ts` his spine and chest turn after a target that has stepped aside, and his feet stay.
- A blow that kills goes on to its end there too, with the clip it began with.
- In `Idle`, `Walk`, `Ring` and `Repair` the butt of the axe stands on the ground, .83 below the grip.
- `Roar` follows no event. `pitLord.ts` plays it now and then while he stands idle.
