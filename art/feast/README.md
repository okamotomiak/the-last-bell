# Kingsbell • the coronation feast

The five Great Hall shots run for 568 frames at 24 fps. The approach to Kingsbell and the later conversation in the king’s chamber stay live. The exported film is silent. [[playback.ts]] owns the existing voices, music, cup sound, captions and progress. [[reel.ts]] maps the five original cues to frame ranges and picks a still from each shot for reduced motion. [[Feast.tsx]] falls back to the live scene while waiting for playback or if decoding fails.

For local review, serve the static export with HTTP byte ranges enabled. A request for the first 512 bytes of the MP4 should return status 206. Check Back, Next and reduced motion as well as uninterrupted playback. A server that only returns the whole file can play the movie from the beginning while showing the live hall when a seek is needed.

## Current campaign films

The current masters use the live campaign director captured offline at 2560 × 1440 and downsampled to 1080p at 24 fps. The Feast has 568 frames and Wolf Road has 1,428. Keep the dialogue clock and cue boundaries in [[reel.ts]] unchanged. The Feast already includes moving moths. Add `?liveCloth=1` to the game URL to review the 3D fallback.

For a retake, use the private [[work/props-final/render.sh|capture script]] in the study workspace. Set C to the game checkout and T to the private Wolf Road ten-location directory. Check that the study's src symlink points to the current checkout's source. From the props-final directory, use a fresh master folder and run `heavy bash render.sh`. Confirm all five stone sources loaded, then inspect the two new MP4s before replacing the shipped films. Preserve one copy of the previous films for comparison.

## Earlier Blender rebuild procedure

Use a separate scratch folder. Set RAW to the unpacked 125-model archive for the cathedral bell and the background footman. Set ORIGINALS to the Originals directory from the Edrun cast archive for aldwyn, teodor, varen, ilse, brannoc and mardek. Keep the high-resolution GLBs, reference art and intermediate files outside the game. The supplied manifest identifies the exact source meshes. A rebuild uses the existing recordings and needs no service calls.

The changing shots at the high table use five of the six full meshes. Mardek speaks later in Act I. Richer detail uses the full-resolution campaign models. The six standard live versions keep roughly 31,000 triangles each. Both sets use the same measurements. [[landmarks.json]] contains measured joint centres and facial features in unit-height coordinates, with Y up and Z forward. [[principals.mjs]] fits the fourteen joints, blends sleeves into mantles, reconciles normals at UV seams, packs the live GLBs and converts the dense meshes into Blender coordinates.

The production render used Blender 5.2.3 with Cycles on Metal, FFmpeg with libx264 and the local heavy queue. Install the game's dependencies first. Run these commands from the checkout root with both source paths set to absolute paths.

```sh
GAME=$PWD
export BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
mkdir -p "$HOME/kingsbell-work"
cd "$HOME/kingsbell-work"
node "$GAME/art/feast/prepare.mjs" "$RAW"
node "$GAME/art/feast/principals.mjs" "$ORIGINALS" "$GAME/public/campaign/cast"
node "$GAME/art/feast/principals.mjs" "$ORIGINALS" "$GAME/public/campaign/detail" --cinematic
bash "$GAME/art/feast/render.sh"
```

For the four supporting roles, put the full-resolution footman, guard and two villagers in a staging directory. Use the original guard from the first archive. Name the female villager goodwife.glb and the farmer villager.glb. From the game root run `node art/actors.mjs "$EXTRAS" --cinematic`. This writes only the four supporting models under the campaign detail directory. The dialogue exports keep the source JPEG and all its triangles. The new index width is selected per mesh.

For a quick lighting or animation check, render a selection from the prepared directory. Frame ranges exclude their upper bound.

```sh
node "$GAME/art/feast/dress.mjs"
mkdir -p preview
DEST=preview SCALE=50 SPP=4 heavy "$BLENDER" -b -t 7 --factory-startup \
  --python-exit-code 1 -P "$GAME/art/feast/render.py" -- 106 264 382 475:483 510 541
```

Keep the intermediate frames until the face animation, blinks, gauntlet contact and all four cuts have passed review. Leave Cycles persistent data off for final frames. On this Mac, long cached runs sometimes rendered a black eye surface. After any partial rerenders use `bash "$GAME/art/feast/encode.sh"` from the working folder.

## Coronation decorations

[[render.sh]] runs [[dress.mjs]] before Blender. It unpacks the checked-in [[court.glb]] and [[flora.glb]] into temporary glTF files under the working folder’s data directory using Three’s meshopt decoder. If you render individual frames, run this step after changing either pack. [[court.py]] bakes each template’s scale and axes, instances the carved chairs, wheel lamps, sconces, hurdy-gurdy, scroll, foxgloves, daisies and ferns, and replaces the chandelier flame cards with animated flames at the original wicks. The flowers use their own random seed so their layout cannot change the candle timing.

The live fallback in [[props.js]] and [[hall.js]] uses the same models on a shorter table. The family seating and flowers leave the room with the feast. Check that Varen’s glove clears the scroll and that no flowers or chairs carry over into the wine service. The film includes the campaign credits in its metadata. [[PROPS-CREDITS.txt]] and [[TABLEWARE-CREDITS.txt]] contain the source links and author names.

## Kingsbell tableware

The film and live hall share [[tableware.glb]]. [[TABLEWARE-CREDITS.txt]] lists the four Sketchfab works, artists, licences and modifications. The pack includes the fitted gold chalice, the ewer with its matching frieze and foot, a plate, cutlery, bread, fruit and wax. [[regalia.js]] still supplies the crown, live candlesticks and the complete fallback for a missing pack. [[table.js]] drives both pours and uses the inner bowl profile stored on the cup. [[hall.py]] instances the same geometry in Cycles.

Normal builds use the checked-in pack offline. To change the meshes, place the original four downloaded GLBs in a directory named by the TABLEWARE variable, with each file named after its 32-character Sketchfab model ID plus the .glb extension. From the checkout root run `node art/feast/tableware.mjs "$TABLEWARE"`. The importer uses the original UVs, adjusts the grip and measures the wine surface at one-millimetre intervals. Keep the artist credits with any exports.

Run `node "$GAME/art/feast/table.mjs"` in the prepared render folder to refresh the crown. After changing the service, render again before encoding. Check Varen’s glove on the 250 mm cup, the release in frames 459–515, both pours and the moment the pitcher touches down. The spout and handle positions in [[regalia.js]] also drive the liquid and arm poses.

## Editing the scene

- [[workshop.py]] contains the mesh, material and light helpers. [[hall.py]] builds the hall, feast and lit props.
- [[cast.py]] fits the arm motion and articulated glove to the cup. [[faces.py]] fits the eyes, brows, lips and jaw to the original meshes.
- [[performance.py]] directs glances, head movement and poses. [[viseme.py]] applies the same speech tracks as [[speech.js]] to the four filmed lines. [[render.py]] contains the camera moves.
- After changing a recording, update its key in [[prepare.mjs]] and [[reel.ts]], retime the acting and shots, then recheck the forced keyframes in [[encode.sh]]. Run the campaign film tests before exporting the game.

For live scenes, [[leads.js]] checks the models before use. [[company.js]] poses each character, [[face.js]] lights the eyes and follows the dialogue, and [[director.js]] aims at the measured eye line. If one file fails, only its character uses the older costume. Run `node --experimental-strip-types --test tests/campaign-cast.test.ts tests/campaign-film.test.ts` in the checkout after rebuilding.


## Voice and lip timing

The 52 Act I story takes are local files. [[voices.json]] lists their ElevenLabs voice and generation IDs, PCM digests and reviewed word boundaries in seconds. The bake reuses these boundaries only if the prepared audio still matches the digest. A new recording uses local alignment. Keep the same text keys as [[reel.ts]]. The four banquet takes fit the existing cuts. Loudness was matched at −17 LUFS. Gameplay arrival files are separate and remain unchanged.

Acts II and III share 144 story takes across 145 spoken cues. [[voices-later.json]] lists those takes and 26 battle calls. Their story timings use ElevenLabs word boundaries shifted by the 260 ms dialogue lead. The number 100 is split into two spoken words. To rebuild these two acts, append `--later` to **both** the prepare and pack commands below. Run each batch in its own working directory. Packing updates only that batch.

The 79 takes for Rook Keep, The Eyrie, Harl's Ford and the calls that came with them are listed in [[voices-stops.json]]. Each was trimmed and set to the same peak level as the others. They have no baked lip track.

To recreate [[speech.json]], use a fresh directory and an isolated copy of Blender 4.5 LTS with CG Poly Lip Sync 2.3.2 enabled, a default cube, and the existing English Vosk small 0.15 model on disk. The production film uses Blender 5.2 separately and reads the exported weights without an add-on. No service, model download or synthesis is needed for either build. With GAME, BLENDER45 and VOSK_MODEL set to absolute paths, run the following on this Mac.

```sh
export VOSK_MODEL DIALOGUE_DIR="$PWD"
heavy node --experimental-strip-types "$GAME/art/feast/dialogue.mjs" prepare
heavy /usr/bin/sandbox-exec -p '(version 1)(allow default)(deny network*)' "$BLENDER45" -b --python-exit-code 1 -P "$GAME/art/feast/bake.py"
node --experimental-strip-types "$GAME/art/feast/dialogue.mjs" pack
```

[[bake.py]] aligns the local recognizer to the script and samples the add-on's viseme curves. [[dialogue.mjs]] packs jaw opening, rounding, width, teeth and tongue in hundredths, including the 260 ms lead used for on-camera dialogue. The guard’s city warning and Aldwyn’s four sayings play off camera. Check the hand-corrected name in the short “Teodor…” cue if changing the audio. Review blinks and closures, then rebuild the film. The player always takes its time from [[playback.ts]].

[[detail.js]] starts up to two optional requests on entering an unlocked destination. Data Saver, slow connections, constrained devices and Faster detail keep the standard cast. [[director.js]] takes a snapshot when a set opens, so late models cannot interrupt a conversation. Changing the destination releases unneeded textures and geometries. Neither the map actors nor the playable yards use these models.

## Blendkit edition

The checked-in silent movie and [[public/campaign/BLENDKIT-CREDITS.txt|source credits]] accompany the live scenes. For the higher-detail render set `BLENDKIT_DIR` to the absolute offline `work/bk-cuts` folder before running the render command above. Keep the approved libraries, iris and welded Aldwyn binding there. Use 90% scale and 9 samples with the fixed seed and still key in [[art/feast/blendkit/shader.py|the portrait shader]]. Do not bake dialogue into the movie. The approved close-up occupies frames 156 through 333 inclusive.

To rebuild the outdoor exports, start from the prepared offline kit with its volume caches, texture maps, grass clusters, neck and cast data. From that working directory run the repository's [[art/campaign/blendkit/sprites.py|sprite baker]] and [[art/campaign/blendkit/bind.py|guide fitter]] with Blender in background mode. Keep the approved cart-v2 bindings when the meshes have not changed. Use Python with NumPy, Pillow and SciPy for [[art/campaign/blendkit/pack.py|packing]], [[art/campaign/blendkit/grass.py|verge cutouts]] and [[art/campaign/blendkit/cast.py|the other grooms]]. Rebuild the bindings whenever topology changes. Ship only the baked results in public/campaign/cinema. The optional detail path rejects incompatible vertex counts and retains the original model on missing data.

Check the scene clock with pause, skip, replay and reduced motion. Compare the same camera on both versions. Include the live fallback, the moment Tam takes the lead, both hind feet on the walk, the three planted rows at dusk and the return to unlit farmland.

## Acts II and III

The seven road characters use the same rig and recorded performances as the live cast. [[road-marks.json]] defines their individual landmarks in unit-height mesh space. Use the decoded Tripo meshes from the cast review archive, with lowercase filenames in a separate source directory. Set ROAD to that directory and run these commands at the game root.

```sh
node art/feast/principals.mjs "$ROAD" public/campaign/cast mary fenn wenna ungar kael osk lene
node art/feast/principals.mjs "$ROAD" public/campaign/detail --cinematic mary fenn wenna ungar kael osk lene
```

When adding a speaker or a silent return, list that character at the relevant stop in [[leads.js]]. Both detail levels use that list. [[company.js]] pins the selected model while an actor is on set. Check [[campaign-detail.test.ts]] after rebuilding, then check the bridge release, the forge and the spring reunion in motion. The reins and resting jaw are fitted separately in [[horse.js]].

## Wolf Road opening study

The first conversation on the Wolf Road reuses the silent film player in [[Feast.tsx]]. It spans 1,428 frames at 24 fps. [[reel.ts]] keys the twelve shots to the recorded lines and silent beats. The original live staging remains available for a missing movie, a changed cue or a decoder failure. The battle and the return to the road use their existing sets.

The private working folder on the original Mac is `~/Documents/Codex/2026-12-16/tak/work/wolf-stones`. Keep the Blendkit downloads, intermediate GLBs and capture browser outside the static export. [[WOLF-ROAD-CREDITS.txt]] identifies the sources. The film uses only the finished movie and credits. Live Edrun scenery uses the separate projection pass below.

The capture copy is based on commit `69ff344`. [[convert.py]] prepares the five models. [[arrange.js]] fits the runestones to the existing moving groups and applies snow in local space. [[final.cjs]] draws the twelve cues in [[takes.json]] through the live director at 1600 × 900. The capture process supplies models via local Playwright routes. Use the heavy queue for rendering and encoding. [[compact.py]] scales the silent master to 1440 × 810 with keyframes at the shot boundaries. Verify the timing against [[campaign-film.test.ts]] and review Mary's question and Teodor's hand placement after a recut.

The contact pass lives in the private capture folder under `seat`. With the capture server running on port 48865, run [[dump.cjs]] there to separate the placed rocks from the moving slab. Run [[bake.py]] in Blender and [[fields.py]] in Python to build the two contact maps. The bake samples 32 ambient rays per exposed point on a 1 cm grid. [[ground.js]] uses the slab’s current position to displace the snow, shade the stone bases and bend the grass. The swept path depends only on shot time, so a seek gives the same impression in the snow as uninterrupted playback.

From that same directory run `/usr/bin/python3 compose.py`, then `SET=1 heavy node cap.cjs master` and `heavy /usr/bin/python3 ../compact.py`. Leave STUDY and BASE unset for the game. The low camera in the detail comparison is for review only. The live fallback requires none of these files.


## Edrun rocks and snow

The latest private capture pass is in the `thaw` subfolder of the Wolf Road study. Keep the original `seat` frames for comparisons. In `thaw` run [[dump.cjs]] from the parent seat folder with the local [[dump.js]] and use the same Blender bake and field generation described above. Run `/usr/bin/python3 film.py` to assemble the revised renderer, followed by the same master and compact commands. The close shot in cue 6b1-8 uses frames 63–124. Sample the posed boots again with [[feet.cjs]] after a rig or step change. [[powder.js]] and the footprint shader depend on shot progress and need no playback history.

For live views, [[unpack.py]] reads the private scans, [[survey.py]] samples six faces in Blender and [[atlas2.py]] packs the projections and reduced depths into [[outcrop.webp]] and [[outcrop.json]]. Keep only those two outputs in the game, under public/campaign and src/game/campaign respectively. The six rows are the two moss stones, boulder, shelf, ridge and rune. [[outcrops.ts]] builds the surfaces, aligns the seams and bakes ground contacts at scene creation. The battle shelf keeps its top level, and missing texture data falls back to the previous rocks. Never change scenario boxes to fit a scan. Run [[campaign-outcrops.test.ts]] and verify the Wolf Road, Stair Village, Troll Bridge and a battle through the campaign menu after a rebake.

## Cinematic stonework across Edrun

[[stonePlaces.js]] places the mill race and abbey on the shared campaign landscape, then dresses the later sets in metres. [[stoneKit.js]] fits the same placements to either the baked live surfaces or the private source meshes. Keep the three cuts in the order plain thorn, split tip, double cut. The common thorn is already painted into the live atlas. The first stone and its contact shadow travel together on Wolf Road. The spring marker group leaves on the cut to Lene’s door.

For a master capture on the original workstation, set `EDRUN_STONES` to `~/Documents/Codex/2026-12-16/tak/work/wolf-stones/ten/private` using the expanded home path. The five GLBs are local Blender exports at source mesh and texture resolution. Keep the downloads and GLBs outside the repository, exports and web roots. See [[public/campaign/WOLF-ROAD-CREDITS.txt|the asset credits]]. Use the normal static build on loopback and install [[stone-masters.cjs]] in the Playwright capture browser before navigation.

```js
await require('./art/feast/stone-masters.cjs')(page);
await page.goto('http://127.0.0.1:48744/?stoneMaster=1');
```

The helper handles only five exact filenames in that browser. Navigate through Campaign, select high quality and wait for the set and cast to finish loading. A missing master must fail the capture. Omit the query parameter for the live fallback. Wolf Road plays the current film by default. For retakes, use the 3D director as in the private Wolf Road study. The ten-location review harness in the private `ten` directory uses [[capture.cjs]] with `FULL=1` and the same route helper. Its detail views are review angles only. Always compare at matching cue, time, camera and weather. Check [[campaign-stone-places.test.ts]] for the cart clearance, rewind and fallback tests.

## Private playtest export

The two full-quality films and original cast stay in the repository. For the 256 MiB static site, run `npm run build`, then `node art/feast/pack-cast.mjs` from the game root. [[pack-cast.mjs]] writes only to the export and checks that each compressed mesh decodes byte-for-byte before saving. The regular and high-detail cast loaders accept both formats.

In the export only, use two-pass H.264 at 4,820 kbps for the Feast and 3,160 kbps for Wolf Road. Keep 1080p, 24 fps, silent tracks and fast start. Force keyframes on the original cue boundaries in [[reel.ts]]. Confirm the frame counts, then test both movies and the live fallback. Check the sum of file sizes before packaging. This build has less than 4 MiB of headroom.
