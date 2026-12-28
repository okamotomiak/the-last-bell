# The harpy's clips

Ten clips on the harpy's own joints, 30 pictures a second, in place, facing +Z. `clips.py` holds the key poses as plain numbers (degrees, metres, seconds), `solve.py` turns them into joint turns, `blend.py` builds her in Blender and writes `harpy-animated.glb`, which is what the game's file is packed from.

| Clip | Seconds | Goes round | Notes |
| --- | --- | --- | --- |
| Flap, Hover | 0.43 | yes | elbow, then wrist, then tip fold on the way up |
| Glide | 2 | yes | |
| Dive | 0.6 | | ends in the pose she holds |
| Grab | 0.8 | | from the held dive; claws at full reach at the end |
| Carry | 0.57 | yes | |
| Rake | 0.7 | | the claws go in at 55% |
| Robbed | 1 | | one whole roll to her right; the shove sideways is in `wings.ts` |
| Death_Fall | 1 | yes | |
| Death_Land | 1.2 | | comes down on her right side; `harpyRig.ts` makes the left-hand ones |

She keeps her first 16 joints, their names and rest places, because her fight with the eagle (`skyDuel.ts`) uses them. Seven more were added after them: wing tips (`wingDL`, `wingDR`), toes (`toe1`, `toe3`, each side) and `skirt`.

## Making them again

    git show c3167dd:public/actors/harpy.glb > /tmp/harpy-old.glb     # her model before these clips
    node art/harpy/decode.mjs /tmp/harpy-old.glb art/harpy/src
    pip install bpy numpy && python art/harpy/blend.py /tmp           # Blender 5
    cp /tmp/harpy-animated.glb art/harpy/ && node scripts/pack-clips.mjs harpy art/harpy/harpy-animated.glb

To look at them: `/?gallery&scene=units&only=harpy-stay`, `-go`, `-dive`, `-die`, `-grab`, `-carry`, `-rake`, `-robbed`.

## What they were taken from

Written accounts and measurements only. No motion data and no footage was copied.

- Osprey hunting, stage by stage, from slow motion: All About Birds (Cornell Lab), and the RSPB's "Power move: how do ospreys hunt?". Feet thrown forward past the head just before the strike, wings held up and back, then heavy, nearly level strokes to lift the fish.
- Wingbeat: Baier, Gatesy and Dial 2013, X-ray study of flying chukars, PLoS ONE 8(5) e63982 (PMC3655074, CC BY). The elbow closes first and the wrist after it, about 90 degrees each; both lead the tip.
