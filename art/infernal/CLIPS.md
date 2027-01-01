# Clips for the Infernal Host

Each of the ten has a skeleton and named clips inside its own GLB. A shared player picks and blends them.

| File | Whose |
|---|---|
| `public/actors/<kind>.glb` | the unit: one skinned mesh and its clips |
| `src/game/view/infernal/<kind>.ts` | the unit: which clip when, gaits, a last step in code |
| `art/infernal/<kind>/` | the unit: whatever builds its GLB, with a short README |
| `public/condition/<kind>.webp` | the unit: made again with `art/conditions.mjs <kind>` |
| `src/game/view/infernalPlay.ts`, `infernal.ts`, `infernal/units.ts`, `art/infernal/kit.py`, `gallery.tsx` | shared |

A GLB without a skin still moves by code: `poseHost` in `infernal.ts` with `hostMotion.ts`, `hostBlows.ts`, `hostFall.ts` and `hostRest.ts`. The moment a GLB has a skin and clips, none of that is used for it any more. `host.mjs` and `imp.mjs` fitted those meshes and would overwrite a finished GLB, so do not run them for one.

The fitted meshes already have good weights, four a corner, and these joints: base, chest, head, hip, knee and ankle, arm, elbow and wrist, with 1 for its left and -1 for its right, and its own gear. Keep mesh and UVs, but for one repair: on all ten, 6 to 33% of the triangles have corners on different pieces of the texture and show stripes and specks. `Model.mend()`, called first, gives each the piece its neighbours have and moves no point. Add joints where a move needs them (spine, neck, shoulders, toes, fingers, jaw, cloth, tail links) and share out the weights again there.

## The GLB

- One skinned mesh, up to four weights a corner, any number of joints with any names (letters, digits, `_` and `-`, no dots or spaces). Clips are linear, not cubic. Several meshes are not read: join them.
- Same place and size as before: feet at Y=0, facing +Z, about 2 units from sole to crown. The game draws it `look.size` times as large (half the unit's height in metres). The colours come from its own `public/actors/infernal/<kind>.webp`.
- Clips stay in place. The simulation moves the body.
- Names that something else reads: hip or thigh, arm, upperarm, shoulder or scapula, and head begin the names of limbs, ending in `1` or `L` for its left and `-1` or `R` for its right. The wound pictures go by that. Joints of loose gear begin with `prop`, `basket`, `rider`, `light` or `chapel`, or hang below no limb. `infernalEffects.ts` reads `tailEnd` (Hellhound), `wick` (Cinderborn), `chapel` (Reaper), and `grip` and `tooth` (Chain Fiend, whose `tooth` it carries out to the one it hooks). The Golem's `rider0` to `rider2` each carry a whole Imp, drawn from the Imp's own GLB and playing its `Ride` clip if it has one, else `Idle`. What hangs on `belly`, `fuse` or `grate` glows like embers, and `light0` and so on shine. Keep these names. The owner of a unit may change its own lines there.

With numpy alone:

```bash
node art/infernal/unpack.mjs imp                      # the present mesh as numbers, build/infernal/imp.json
python3 art/infernal/imp/build.py                     # yours, on art/infernal/kit.py
node scripts/pack-models.mjs public/actors/imp.glb
node --experimental-strip-types art/conditions.mjs imp
```

## Clips

| Clip | Length and use |
|---|---|
| `Idle` | loop |
| `Walk`, or the ones named in `gaits` | loop, driven by the metres walked. Give `stride`, metres a loop, in the game's metres |
| `Ride` | loop, Imp only: sitting in the Golem's basket or hand |
| `Strike`, `Sweep`, `Repair`, `Work`, `Cast`, `Hook`, `Throw`, `Leap`, `Crouch`, `Roll`, `Fuse` | once over the act, whatever its length. **A blow lands at 55%**. Starts and ends in the guard, so blows can follow each other. The Golem's `Throw` lets go at the very end, when the Imp leaves the hand |
| `Ring`, `Climb`, `Crawl`, `Push`, `Carry` | loop on time |
| `Hit` | about .4 s, added on top of anything as the difference from its first picture |
| `Fall` | knocked down, from standing to lying, then held. The simulation leaves it there for 1.3 s or more |
| `Rise` | from the end of `Fall` to standing, stretched over .7 s |
| `Death` | from standing to lying, then held. Ends in the same place as `Fall`, since one killed on the ground is shown at the last picture |

`Idle`, `Strike`, `Hit`, `Fall`, `Rise`, `Death` and a gait are needed (`tests/infernal-art.test.ts` checks each finished unit). Falls go forward, over the feet: that is the way the body falls in the simulation, give or take. `ACTS` in `infernalPlay.ts` lists which act uses which clip.

## The unit's file

```ts
export default {
  gaits: [{ clip: 'Walk', stride: 1.1, upTo: 1.6 }, { clip: 'Run', stride: 2.2 }],
  acts: { [ANIM.pull]: 'Reel', [ANIM.throw]: { clip: 'Lob', only: j => !/^hip|^knee/.test(j) } },
  blend: .12,
  move(rig, look) { if (look.code === ANIM.roof) rig.play('Dive', look.previous() ? (look.tick - look.previous()!.at) / HZ : 0); else usual(rig, look, unit); },
  finish(rig, look) { for (let i = 0; i < 6; i++) rig.joints['light' + i].s.setScalar(i < look.souls ? 1 : .001); },
} satisfies Unit as Unit;
```

- All three parts are optional. `move` replaces the ordinary choice, `usual` is that choice.
- `rig.play(clip, seconds, weight, loop, only)` lays a clip over the pose, `rig.phase` does it by 0 to 1, `rig.add` adds a difference. Mix as many as needed.
- `finish` runs with `world` and `matrix` worked out. Set any joint's `p`, `q` or `s`, or `rig.place(joint, point)` in model coordinates. The rig is solved again afterwards. Call `rig.solve()` in between if one change depends on another.
- `look` has the recording, slot, tick, act and phase, `speed` over .4 s, metres `walked`, `state` and the tick it began, `ago('hurt')`, `last('throw')`, `previous()` for the act before, `then(tick)` for the raw pose at any tick, `climbing()`, `turning()`, `foot`, `seats`, `souls` and `broken`. In a placement ghost or the guide `rec` can be null.
- `look.standing = true` draws it upright on its feet, facing as it did before the fall, so the clip does the falling. Without it the whole figure tips with the capsule. Something killed in the air sinks with `look.foot`.
- The player blends for you when the act changes and when a unit goes down, dies or stands up again (`blend`, .12 s). No need to do that in `move`. `usual` also carries a killing blow through to its end, since the simulation stops the act as it lands. A unit that picks its own blows in `move` sets `follow: false` and does that itself.
- **Remember nothing between pictures.** Work everything out from `look`, or a rewind shows another pose.

## Look at it

`?gallery&scene=infernal&only=imp&move=strike&t=1.88&cam=2.4,1.2,2.4,0,.5,0`. `move` is `idle`, `walk`, `hit`, `fall`, `rise`, `death` or an act of `ANIM`, begins at t=1 and faces +Z. `v` is the speed for `walk`, and for an act its seconds. Without `t` it plays. Then look at it in a real fight: the Field Guide's demonstration, or Sandbox, Location, Infernal Host.
