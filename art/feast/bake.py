"""Run in Blender 4.5 LTS with CG Poly Lip Sync and an offline English Vosk model."""
import difflib
from functools import lru_cache
import hashlib
import json
import math
import os
from pathlib import Path
import re
import wave

import bpy
from bl_ext.user_default.iocgpoly_lip_sync.Operators.LIPSYNC2D_OT_AnalyzeAudio import LIPSYNC2D_OT_AnalyzeAudio as Op
from vosk import KaldiRecognizer, Model

SHAPES = "sil PP FF TH DD kk CH SS nn RR aa E ih oh ou UNK".split()
folder = Path(os.environ["VOSK_MODEL"]).resolve()
if not (folder / "am" / "final.mdl").is_file():
    raise ValueError("Set VOSK_MODEL to an unpacked, local Vosk model directory")
recordings = Path(__file__).with_name("voices.json")
timings = {take["voice"]: take
           for source in (recordings, recordings.with_name("voices-later.json"))
           for take in json.loads(source.read_text())}


@lru_cache(maxsize=1)
def offline_model():
    return Model(str(folder))


work = Path(os.getenv("DIALOGUE_DIR", ".")).resolve()


def align(path, model, cue, duration, digest):
    script = re.findall("[a-z]+(?:'[a-z]+)?", cue["words"].lower().replace("’", "'").replace("100", "one hundred"))
    # Word boundaries can drift by a Vosk analysis hop on a repeat pass.
    # Only reuse timing for the exact PCM from the reviewed performance.
    saved = timings.get(cue["voice"], {})
    bounds = saved.get("bounds", [])
    if saved.get("pcmSha256") == digest and len(bounds) == 2 * len(script):
        return {"result": [dict(word=w, start=a, end=b)
                           for w, a, b in zip(script, bounds[::2], bounds[1::2])]}
    # The add-on normally keeps only the final result. Long takes may
    # contain several phrases separated by a dramatic pause.
    segments = []
    with wave.open(path, "rb") as audio:
        rec = KaldiRecognizer(model(), audio.getframerate())
        rec.SetWords(True)
        while data := audio.readframes(4000):
            if rec.AcceptWaveform(data):
                segments.extend(json.loads(rec.Result()).get("result", []))
        segments.extend(json.loads(rec.FinalResult()).get("result", []))
    heard = [item["word"] for item in segments]
    out = []
    # Keep reliable word boundaries. Fit missing words and proper names
    # between them, using letter counts to apportion the available time.
    for tag, i, j, k, stop in difflib.SequenceMatcher(None, heard, script, autojunk=False).get_opcodes():
        if tag == "equal":
            out.extend(segments[i:j])
            continue
        if k == stop:
            continue
        a = segments[i]["start"] if i < j else (out[-1]["end"] if out else .26)
        b = segments[j - 1]["end"] if i < j else (segments[j]["start"] if j < len(segments) else duration - .12)
        words = script[k:stop]
        if b - a < .06 * len(words):
            if out:
                a = max(out[-1]["start"] + .055, a - .12)
                out[-1]["end"] = a
            if j < len(segments):
                b = min(segments[j]["end"] - .055, b + .12)
                segments[j]["start"] = b
        lengths = [len(word) + 1 for word in words]
        tick = .05 if b <= a else (b - a) / sum(lengths)
        for word, size in zip(words, lengths):
            out.append(dict(word=word, start=a, end=a + size * tick))
            a += size * tick
    (work / "take" / (cue["voice"] + ".words")).write_text(json.dumps([heard, out]))
    return {"result": out}


scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start = 1
editor = scene.sequence_editor_create()
actor = bpy.context.active_object
# Resolve a directory explicitly. Asking for a language can initiate a download.
Op.get_model = lambda self, path: offline_model


def bake(cue):
    key = cue["voice"]
    wav = str(work / "take" / (key + ".wav"))
    with wave.open(wav, "rb") as audio:
        duration = audio.getnframes() / audio.getframerate()
        # CG Poly hands the recognizer its own temporary resampled file.
        # Identify the take before the add-on makes that conversion.
        digest = hashlib.sha256(audio.readframes(audio.getnframes())).hexdigest()
    Op.vosk_recognize_voice = lambda self, path, model: align(path, model, cue, duration, digest)
    scene.frame_end = math.ceil((duration + .48) * 24)
    sound = editor.strips.new_sound(key, wav, 1, 1)
    # The default cube carries the curves only. Neither production mesh
    # nor game rig is edited or re-exported by the analysis pass.
    actor.shape_key_add(name="Basis")
    props = actor.lipsync2d_props
    props["lip_sync_2d_sprite_sheet_format"] = 0
    props["lip_sync_2d_sprite_sheet_columns"] = 4
    props.lip_sync_2d_lips_type = "SHAPEKEYS"
    props.lip_sync_2d_initialized = True
    for name in SHAPES:
        actor.shape_key_add(name=name, from_mix=False)
        setattr(props, "lip_sync_2d_viseme_shape_keys_" + name, name)
    props.lip_sync_2d_in_between_threshold = 0
    props.lip_sync_2d_sil_threshold = .14
    props.lip_sync_2d_close_motion_duration = .075
    if bpy.ops.sound.cgp_analyze_audio() != {"FINISHED"}:
        raise RuntimeError("Could not analyse " + key)
    keys = actor.data.shape_keys.key_blocks
    frames = []
    for frame in range(scene.frame_end):
        scene.frame_set(frame)
        frames.append({k: round(keys[k].value, 5) for k in SHAPES if keys[k].value > .00001})
    (work / "take" / (key + ".json")).write_text(json.dumps({"frames": frames}))
    editor.strips.remove(sound)
    actor.shape_key_clear()
    scene.frame_set(1)


for line in json.loads((work / "cuts.json").read_text()):
    if line["voice"]:
        bake(line)
