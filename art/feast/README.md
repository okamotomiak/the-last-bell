# Kingsbell • the coronation feast

The five Great Hall shots run for 568 frames at 24 fps. The approach to Kingsbell and the later conversation in the king’s chamber stay live. The exported film is silent. [[playback.ts]] owns the existing voices, music, cup sound, captions and progress. [[reel.ts]] maps the five original cues to frame ranges and picks a still from each shot for reduced motion. [[Feast.tsx]] falls back to the live scene while waiting for playback or if decoding fails.

## Rebuilding

Use a separate scratch folder. Start with the original unpacked Tripo GLBs from the project's 125-model archive and the campaign voice files in the checkout. No service calls or additional generations are needed. The camera, set, clothes, facial landmarks and grip all depend on these precise models. Keep intermediate mesh data and frames out of the game.

The production render used Blender 5.2.3 with Cycles on Metal, FFmpeg with libx264 and the local heavy queue. Install the game's dependencies first. Run these commands from the checkout root after setting RAW to the absolute path of the unpacked models.

```sh
GAME=$PWD
export BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
mkdir -p "$HOME/kingsbell-work"
cd "$HOME/kingsbell-work"
node "$GAME/art/feast/prepare.mjs" "$RAW"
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
- [[cast.py]] fits the wardrobe, gauntlet and arm motion. [[faces.py]] fits the eyes, brows, lips and jaw to the original meshes.
- [[performance.py]] combines the dialogue envelope with hand-timed mouth closures, glances, head movement and poses. [[render.py]] contains the camera moves.
- After changing a recording, update its key in [[prepare.mjs]] and [[reel.ts]], retime the acting and shots, then recheck the forced keyframes in [[encode.sh]]. Run the campaign film tests before exporting the game.
