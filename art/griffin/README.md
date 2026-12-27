# The griffin and its knight

Clips at 30 frames a second, in place, facing +Z, built with the Blender module (`pip install bpy`) out of poses that follow our own animated models:

- wings: the eagle, timed from footage of eagles, played slower and heavier
- walk and run: the warg and the hunting dog, timed from footage of running dogs, with the footfall order of a big cat at a gallop
- the seat of the rider: the mounted knight, timed from film of a cavalry charge
- the two thrusts, the blow taken, the landing and the death are keyed by hand. The point lands at 55% of a thrust, when the battle counts it

`reference.py <eagle.glb> <warg.glb> <mounted-knight.glb>` reads those models into `reference.json`.

| Step | Griffin | Knight |
|---|---|---|
| poses | `clips.py` (`rig.py`) | `knight.py` |
| unpack the mesh | `node scripts/pack-griffin.mjs --unpack mesh.json hide.jpeg` | |
| build the GLB | `python3 build.py mesh.json hide.jpeg griffin-animated.glb` | `python3 build_knight.py knight-animated.glb griffin-knight-animated.glb` |
| pack for the game | `node scripts/pack-griffin.mjs griffin-animated.glb` | `node scripts/pack-griffin-knight.mjs griffin-knight-animated.glb` |
| play it | `src/game/view/griffinRig.ts` | `src/game/view/griffinKnight.ts`, `griffinSpear.ts` |

`art/griffin.mjs` writes `public/actors/griffin.glb` without clips: pack the clips again after running it.

Griffin: Idle, Walk, Run, TakeOff, Flap, Glide, Hover, Dive, Land, Death, Death_R (over to the other side), Fall (killed in the air). There is no Claw, because the battle never has it strike with a foot.
Knight: Ride, Ride_Idle (halted), Fly, Spear, Spear_Low, Hit.

Look at them: `/?gallery&scene=units&only=griffin-stay`, `griffin-go`, `griffin-dive`, `griffin-die`, `elf-go`, `elf-spear`, `elf-stab`, `elf-hit`.
