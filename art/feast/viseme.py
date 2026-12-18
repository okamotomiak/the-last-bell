"""The live player and the film use the same 24 Hz CG Poly performance."""
import json
from pathlib import Path

takes = ("aldwyn-1mekys9", "aldwyn-1mc4d81", "teodor-1291wrn", None, "aldwyn-im13d1")
tracks = json.loads((Path(__file__).resolve().parents[2] / "src/game/campaign/speech.json").read_text())

def controls(cut, elapsed):
    frames = tracks[takes[cut]]
    index = round(elapsed * 24)
    if index >= len(frames):
        return (0, 0, 0, 0, 0)
    return tuple(v / 100 for v in frames[index])
