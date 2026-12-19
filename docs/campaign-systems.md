# The Last Bell · Campaign systems

Start here to extend Edrun from a fresh checkout. Run `git status -sb` and `git log -1 --oneline` first. The Act I baseline is `f811c10`. The overhead map upgrade arrived in `2c2bf22` on `codex/edrun-atlas`. Check which commits your checkout contains before assuming a feature is missing. A local commit does not tell you which version is deployed.

## What a player can do

The campaign has twelve defenses across three acts. Act I runs from the coronation feast through Greywater Ford. In Act II the column crosses the Thornwild and meets Ungar at the Troll Bridge. In Act III Teodor and Varen return to Kingsbell. After the spring epilogue, players can revisit any mission. The challenge list remains separate.

Hearth Abbey unlocks after Millford and grants construction credits at the fields and the ford. Shepherd’s Hold unlocks after Stair Village and adds the mangonel from Sodden Moor onward. The Bellfounder’s Forge unlocks after Ashen Village and strengthens Toll from Varen’s Camp onward. Both new stops have a story interaction and a reward, without a defense.

Use [[docs/campaign-story|the story bible]] for characters and sayings, [[docs/campaign-world|the route and rewards]] for geography, and the scripts for [[docs/campaign-act1-script|Act I]], [[docs/campaign-act2-script|Act II]] and [[docs/campaign-act3-script|Act III]]. [[docs/campaign-direction|The directing notes]] explain the cinematic choices. The game reads the runtime script, so editing a story document alone leaves the game unchanged.

## Where to make a change

| Player experience | Start here | Preserve |
|---|---|---|
| Enter the campaign, select a stop, replay a scene or return from battle | [[src/game/ui/Title.tsx\|Title]], [[src/game/Game.tsx\|Game]], [[src/game/campaign/Campaign.tsx\|Campaign]], [[src/game/campaign/navigation.ts\|navigation]] | A replay must never award progress again. The map list remains usable if the 3D world fails. |
| Author a defense | [[src/sim/campaign.ts\|Campaign scenarios and cart timing]], [[src/sim/scenarios.ts\|scenario registry]], [[src/sim/sim.ts\|win and loss checks]] | Each defense has a stable ID, seed, budget, terrain, waves and duration. Act I carts follow the clock on a protected road. A true escort with vulnerable carts needs new simulation rules. |
| Save, unlock and resume | [[src/game/campaign/journey.ts\|Journey rules]], [[src/game/store.ts\|game state]], [[src/game/storage.ts\|browser storage]], [[src/game/ui/Review.tsx\|results]] | Browser saves restore the story line and yard design. A defense restarts from its build. Abbey supplies add one archer’s cost to the last two Act I budgets. |
| Shape the world | [[src/game/campaign/land.js\|Heightfield and routes]], [[src/game/campaign/world.js\|settlements, water and light]], [[src/game/campaign/Map.tsx\|camera, travel and pins]] | THREE.Terrain supplies seeded wilderness. Hand-shaped terraces and riverbanks locate buildings and bridges. Use the shared height sampler to seat scenery. |
| Style the overhead map | [[src/game/campaign/atlas.ts\|Fields, trees and geese]], [[src/game/campaign/frontier.ts\|mist and borders]], [[src/game/campaign/haze.ts\|aerial perspective]], [[src/game/campaign/ribbon.ts\|caption placement]], [[src/app/campaign.css\|campaign styles]] | Keep the view transition, reduced motion, low quality and narrow layout working. Fields burn after the third win. Check the map and close-ups separately. |
| Light an outdoor scene | [[src/game/view/atmosphere.js\|Sky profiles and render budgets]], [[src/game/view/skylight.js\|Cloud projection and light scattering]], [[src/game/view/water.ts\|Planar reflection]] | Keep the director's sun and simulation clocks. Use the existing lens depth for dialogue. Mark interiors and night sets as unlit by the sky. |
| Dress vegetation and water | [[src/game/campaign/woodland.ts\|Trees]], [[src/game/campaign/meadow.ts\|grass]], [[src/game/campaign/foliage.ts\|plant beds]], [[src/game/campaign/verges.js\|story planting]], [[src/game/view/roadsides.ts\|yard planting]], [[src/game/view/water.ts\|water selection]], [[src/game/view/river.ts\|river material]] | The map, story and playable yards share renderers. Keep river, ocean and moat selection distinct. A shader change must leave crossings, collision and navigation intact. |
| Edit a line, subtitle or shot | [[src/game/campaign/script.ts\|Dialogue]], [[src/game/campaign/reel.ts\|cue IDs and voice keys]], [[src/game/campaign/playback.ts\|master clock]], [[src/game/campaign/director.js\|staging]], [[src/game/campaign/lens.js\|cinematic lens]] | The cue ID encodes stop, opening or ending, page and line. Reordering changes camera and animation triggers as well as save positions. Pause, rewind, skip, mute and reduced motion share the clock. |
| Reuse a character or stage a prop interaction | [[src/game/campaign/leads.js\|Rig validation]], [[src/game/campaign/detail.js\|optional close-up models]], [[src/game/campaign/company.js\|poses and grips]], [[src/game/campaign/face.js\|face]], [[src/game/campaign/speech.js\|lip timing]], [[src/game/campaign/props.js\|sets]] | Keep a stable cast through each set. Richer can load optional 2K models. Use [[src/game/campaign/horse.js\|Teodor handing the reins to Tam]] at `3e0-*` and [[src/game/campaign/table.js\|cup and pitcher contact]] as examples. |
| Move from film to the yard | [[src/game/campaign/Feast.tsx\|Feast playback]], [[src/game/campaign/hall.js\|live hall]], [[src/game/campaign/Arrival.tsx\|arrival lines]], [[src/game/view/column.ts\|convoy]], [[src/game/ui/Run.tsx\|battle HUD]] | Five feast shots use a silent MP4 with a live fallback. Game audio is separate. The arrival cue yields to player input. The cart count must agree during battle and replay. |

## Skies of Edrun

The campaign and battlefield each own one atmosphere per renderer. Use the shared draw after camera, water and weather updates. The optional modes `clouds`, `reflections` and `shafts` isolate the effects for profiling. Normal play uses `all`. Pass a shot name for the ford, abbey, forest or spring. The second Hearth Abbey card uses the forest framing from Sky Lab. The sun and its shadow bounds are borrowed only during the draw. Keep the feast, night sky and dark interiors on their authored lights.

High uses 2048-wide panoramas and a reduced light buffer capped at 640 pixels across during play or 980 for film. Medium uses 1024-wide skies and 14 shadow samples. Low keeps moving skies and sky reflections without the extra lighting or planar passes. The existing quality selector sets a ceiling. Two slow 1.25-second windows step the effect down one level until the renderer is recreated. The overview fades out the planar mirror above the river to avoid rendering a second landscape from high altitude.

Use [[art/sky/bake.py|the sky baker]] with the original Sky Lab folder as its one argument to regenerate the four logarithmic JPEGs. Input files are storm.bin and gold.bin, each 3072 by 768 linear RGBA16F. Keep the scanlines in source order and disable texture flipping and sRGB conversion. See [[public/fx/sky-credits.txt|sky sources]] and [[tests/sky.test.ts|sky tests]]. The existing water normals, impact buffers and collision planes stay in place. To check a change, seek through the Greywater crossing, follow the second abbey card back to the atlas, and compare Lantern Hill at dawn and at night.

## Extending the campaign

1. **Preserve saves.** IndexedDB uses database `the-last-bell`, store `kv`, key `edrun:act1:v1`. One-based slots 1–4 hold the opening act. Slot 5 stays Hearth Abbey. Main story orders 5–12 occupy slots 6–13. Slots 14 and 15 hold the new optional visits. Convert with `slotOf`, `orderOf` and `actOf` from [[src/sim/campaign.ts|the campaign registry]]. Only a first victory changes the win count. The reports at four, eight and twelve wins are valid resume points.
2. **Check landmark and road indices.** The zero-based world landmarks follow the story first, then the three side sites. The separate road spline follows terrain bends. Keep the mapping in [[src/game/campaign/Map.tsx|the map view]] aligned with [[src/game/campaign/land.js|landmarks]]. Check the stain at four, eight and twelve wins.
3. **Test the player path.** Enter through the campaign button with a completed act, play or skip the opening, lose, retry, win, watch the aftermath and reload. Add a known defense to [[tests/campaign-designs.ts|the campaign layouts]]. Test the optional reward through [[src/game/siege.ts|design loading]] as well as the live toolbar. A blueprint cannot grant its own unlock.
4. **Extend the cast and cues together.** [[src/game/campaign/roadCompany.js|The later scenes]] use the same actors and lens as Act I. A set owns its geometry, lights and update callbacks, while props and actor sources remain shared. Check each action early and late, including after Back, Next and Pause. Check listener eyelines, worn props, hand contact, weather, the ends of camera moves and narrow screens. [[src/game/campaign/calls.ts|Battle dialogue]] and [[src/game/campaign/BattleCalls.tsx|battle playback]] follow recorded events and the replay cursor.
5. **Keep the audio manifest honest.** [[src/game/campaign/recordings.ts|The recording list]] contains only shipped MP3 stems. Use `voiceFile(speaker, words)` and place verified takes under `public/voice/edrun`. A missing voice uses caption timing with no network request. Act I retains 52 story recordings and five battle calls. Acts II and III use 144 story recordings for 145 spoken cues and 26 battle calls. See [[art/feast/voices-later.json|the later recording log]] and [[art/feast/README|the lip sync workflow]]. Compare the files and script keys in [[tests/campaign-film.test.ts|the film tests]] after adding takes.

### Later battles

[[src/sim/units.ts|The fixed-step simulation]] owns the terrace archers, bog, refugees, palisade, allied wargs, tower rush and upgraded toll. [[src/sim/sim.ts|The simulation]] creates both bell assemblies at the Two Gates. Each bell has its own hook, approach, coverage and capture progress. The HUD shows the most advanced attempt. [[src/game/view/column.ts|The column]] moves the decorative stair and carts from simulation time. The villagers in Ashen Village use real paths and bodies. At least four must make it through. Check both fields of the recording when adding a second objective to a new mission.

## What ships and what needs a separate rebuild

A normal game build uses the checked-in exports. It needs no Blender install, asset account or generation credits. Keep original source packs, credentials and intermediate renders outside the shipped files. Prior paid generation approvals applied to those batches only.

| Change | Reuse or rebuild |
|---|---|
| Map miniatures and props | After editing the field kit or referenced scenery, run `node art/campaign-map.mjs` from the root. It reads [[public/field-kit.glb\|the field kit]] and the scene code to make [[public/campaign/edrun.glb\|the compact map kit]]. For new set dressing see [[art/campaign/pack.mjs\|pack instructions]], [[art/campaign/sources.json\|source manifest]] and [[public/campaign/PROPS-CREDITS.txt\|attribution]]. |
| Cast, speech and film | Follow [[art/feast/README\|Kingsbell production guide]]. The live cast and cinematic meshes use [[art/feast/landmarks.json\|joint and face measurements]]. Act I has 63 story cues, 52 spoken lines and five separate yard arrivals. [[art/feast/voices.json\|Reviewed takes]] and [[src/game/campaign/speech.json\|24 Hz mouth tracks]] are different files. The offline path is [[art/feast/dialogue.mjs\|prepare audio]] → [[art/feast/bake.py\|Blender 4.5, CG Poly and Vosk]] → pack. The Blender 5.2 film uses the baked tracks. Check the live fallback and HTTP 206 seeking after an encode. |
| Trees, ivy, flowers and grass | [[art/campaign/vegetation/README\|Vegetation guide]] covers the free BagaPie and BD3D sources, atlas order, private inputs, contact sheets and turf bake. Keep [[public/campaign/VERGES-CREDITS.txt\|the credits]] with the exports. |
| Rivers and coast | Reuse [[public/fx/lake-river.png\|Lake River Water]] and [[public/fx/ocean-waves.png\|Ocean Water]]. See [[public/fx/lake-river-credits.txt\|river credits]] and [[public/fx/ocean-credits.txt\|ocean credits]]. The raw materials are excluded. A clean clone has the runtime textures, but does not contain a complete source-to-bake workflow for water. |

On the original Mac, the optional experiment folders under `~/Documents/Codex/2026-12-16/tak/work/` include `river-test`, `ocean-live`, `aldwyn-lips`, `actprops`, `act-garden`, `act-trees`, `act-grass` and `edrun-map`. Verify their contents before reuse. Old test scripts can name other checkouts and ports. The checked-in game and tests take precedence.

### Reusing existing assets

- **Ground cover.** [[src/game/campaign/pasture.js|Pasture placement]] keeps grass off paths, crops and burned land. [[src/game/campaign/wildflowers.js|Wildflower placement]] uses seeded clusters. When moving a road, check both masks before adding more plants.
- **Feast props.** [[src/game/campaign/regalia.js|Tableware profiles]] are shared with the Blender exporter. Work in metres with Y up and +Z toward the camera. Check the grip in the live scene before rendering the film.
- **Battle units.** With original GLBs available, [[art/actors.mjs|pack the selected skins]] and use [[art/stride.mjs|the stride baker]] only when the motion sources change. Run `node --experimental-strip-types art/conditions.mjs` after changing anatomy to rebuild the injury image and its region mask together. Check left and right limb selection in the inspector.
- **Moving and destructible models.** [[art/field-kit.mjs|Field kit exporter]] and [[art/expansion.mjs|fitting rules]] isolate parts from static models. [[art/siege.mjs|The engine exporter]] expects segmented originals. Keep wheels, arms, gates and breakable stones separate so they follow their own pivots or physics bodies. Rebuild map miniatures after changing their source pieces.

## Shared battle systems

- [[src/sim/worker.ts|Simulation worker]], [[src/sim/model.ts|state types]], [[src/sim/tune.ts|balance]] and [[src/game/recording.ts|recording and replay]] separate battle outcomes from rendering. Check [[DESIGN|the game rules]] before changing shared mechanics.
- [[src/sim/nav.ts|Navigation]], [[src/sim/ladders.ts|crossings]], [[src/sim/horde.ts|hordes]], [[src/sim/fantasy.ts|fantasy units]], [[src/sim/engines.ts|siege engines]], [[src/sim/shots.ts|projectiles]] and [[src/sim/masonry.ts|masonry]] are existing mechanics to evaluate for later missions.
- [[src/sim/wounds.ts|Injuries]] and [[src/sim/morale.ts|morale]] drive simulation state. Inspect [[src/game/moodlets.ts|moodlets]], [[src/game/condition.ts|injury diagrams]], [[src/game/view/people.ts|battlefield poses]], [[src/game/view/actors.ts|battle rigs]] and [[src/game/view/cast.ts|appearance selection]] for their presentation. Battlefield rigs and cinematic rigs have different consumers.
- [[src/sim/layout.ts|Yard layouts]] place supports first. [[src/sim/fortifications.ts|Wall assemblies]] use ordinary pieces with local X along the wall and +Z facing out. Reuse these for scripted fortifications so damage, repair and collapse work consistently.
- [[src/game/view/footfalls.ts|Stride distance]], [[src/game/view/contact.ts|ground contact]], [[src/game/view/duels.ts|duel poses]], [[src/game/view/ladder-grips.ts|ladder grips]] and [[src/game/view/work.ts|station tools]] follow recorded movement. Check animation at the same tick during normal play, slow motion and rewind.
- [[src/game/view/axles.ts|Wheel rotation]] and [[src/game/view/launch.ts|throwing strokes]] interpolate recorded action. [[src/game/view/wreck.ts|Cosmetic debris]] uses a separate physics world. Keep gameplay damage and collisions in the simulation. [[src/game/view/cinema.ts|Collapse highlights]] read the recording.
- [[src/game/music.ts|Music]], [[src/game/sound.ts|effects and mixing]] and [[src/game/voice.ts|battle callouts]] handle battlefield audio. Use the campaign reel for story dialogue. Check that pausing, skipping or replaying a scene leaves no previous voice playing.

## Verify a handoff

From the game root, use the installed dependencies or run `npm ci` in a fresh checkout. Use `npm run dev` for interactive review.

```sh
node --experimental-strip-types --no-warnings --test --test-concurrency=3 tests/campaign*.test.ts tests/ocean.test.ts
npm run build
```

Run `npm test` for shared gameplay changes. Verify the static export over HTTP with byte ranges for the feast. In a separate browser profile, check **Campaign → Begin the story → Skip to build → Start siege**, a resumed save, the optional abbey, replay and the act report. Compare **West Road**, **All Edrun** and **Look closer** at desktop and phone widths. Exercise low detail, reduced motion and missing optional assets. Keep this guide current when adding an act, changing a save format or moving a rebuild step.
