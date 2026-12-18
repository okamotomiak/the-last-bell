# Kingsbell • the coronation feast

The five Great Hall shots run for 568 frames at 24 fps. The approach to Kingsbell and the later conversation in the king’s chamber stay live. The exported film is silent. [[playback.ts]] owns the existing voices, music, cup sound, captions and progress. [[reel.ts]] maps the five original cues to frame ranges and picks a still from each shot for reduced motion. [[Feast.tsx]] falls back to the live scene while waiting for playback or if decoding fails.

## Rebuilding

Use a separate scratch folder. Set RAW to the unpacked 125-model archive for the cathedral bell and the background footman. Set ORIGINALS to the Originals directory from the Edrun cast archive for aldwyn, teodor, varen, ilse, brannoc and mardek. Keep the high-resolution GLBs, reference art and intermediate files outside the game. The supplied manifest identifies the exact source meshes. A rebuild uses the existing recordings and needs no service calls.

The changing shots at the high table use five of the six full meshes. Mardek speaks later in Act I. The six live versions use the same faces and costumes with roughly 31,000 triangles each. [[landmarks.json]] contains measured joint centres and facial features in unit-height coordinates, with Y up and Z forward. [[principals.mjs]] fits the fourteen joints, blends sleeves into mantles, reconciles normals at UV seams, packs the live GLBs and converts the dense meshes into Blender coordinates.

The production render used Blender 5.2.3 with Cycles on Metal, FFmpeg with libx264 and the local heavy queue. Install the game's dependencies first. Run these commands from the checkout root with both source paths set to absolute paths.

```sh
GAME=$PWD
export BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
mkdir -p "$HOME/kingsbell-work"
cd "$HOME/kingsbell-work"
node "$GAME/art/feast/prepare.mjs" "$RAW"
node "$GAME/art/feast/principals.mjs" "$ORIGINALS" "$GAME/public/campaign/cast"
bash "$GAME/art/feast/render.sh"
```

For a quick lighting or animation check, render a selection from the prepared directory. Frame ranges exclude their upper bound.

```sh
mkdir -p preview
DEST=preview SCALE=50 SPP=4 heavy "$BLENDER" -b -t 7 --factory-startup \
  --python-exit-code 1 -P "$GAME/art/feast/render.py" -- 106 264 382 475:483 510 541
```

Keep the intermediate frames until the face animation, blinks, gauntlet contact and all four cuts have passed review. Leave Cycles persistent data off for final frames. On this Mac, long cached runs sometimes rendered a black eye surface. After any partial rerenders use `bash "$GAME/art/feast/encode.sh"` from the working folder.

## Editing the scene

- [[workshop.py]] contains the mesh, material and light helpers. [[hall.py]] builds the hall, feast and lit props.
- [[cast.py]] fits the arm motion and articulated glove to the cup. [[faces.py]] fits the eyes, brows, lips and jaw to the original meshes.
- [[performance.py]] combines the dialogue envelope with hand-timed mouth closures, glances, head movement and poses. [[render.py]] contains the camera moves.
- After changing a recording, update its key in [[prepare.mjs]] and [[reel.ts]], retime the acting and shots, then recheck the forced keyframes in [[encode.sh]]. Run the campaign film tests before exporting the game.

For live scenes, [[leads.js]] checks the models before use. [[company.js]] poses each character, [[face.js]] lights the eyes and follows the dialogue, and [[director.js]] aims at the measured eye line. If one file fails, only its character uses the older costume. Run `node --experimental-strip-types --test tests/campaign-cast.test.ts tests/campaign-film.test.ts` in the checkout after rebuilding.
