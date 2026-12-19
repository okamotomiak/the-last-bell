"""Run inside the offline kit after sprites.py. Only export baked channels, never source libraries."""

import json
from pathlib import Path

import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[3] / "public/campaign/cinema"
out.mkdir(parents=True, exist_ok=True)
source = Path("assets")
# Store heat and density in RGB. Keeping A out of the transport prevents
# WebGL premultiplication from destroying dark, nearly transparent smoke.
for effect, width, height in [("fire", 192, 240), ("smoke", 324, 108)]:
    strip = Image.new("RGB", (12 * width, 8 * height))
    for n in range(96):
        image = Image.open(source / f"{effect}-{n:03d}.png")
        red, green, _, alpha = image.split()
        tile = Image.merge("RGB", (red, green if effect == "fire" else red, alpha))
        strip.paste(tile.resize((width, height), Image.Resampling.LANCZOS), (n % 12 * width, n // 12 * height))
    strip.save(out / (effect + ".webp"), quality=93, method=5)


def channel(key, size, idx):
    return (
        Image.open(source / key).convert("RGB").resize((size, size), Image.Resampling.LANCZOS).getchannel(idx)
    )


# The cloth only needs diffuse thread brightness and a tangent slope.
weave = channel("Woven_Wool_Base_Color.jpg", 512, 1)
slope = channel("Woven_Wool_Normal.jpg", 512, 1)
Image.merge("RGB", (weave, weave, slope)).save(out / "wool.webp", quality=94)
Image.open(source / "mud.png").convert("RGB").resize((512, 512)).save(out / "ruts.webp", quality=87)

# Take the approved, topology-specific curves in the original order.
# Store offsets and weights as float32 instead of loading half a MB of JS.
data = json.loads(Path("cart-v2/hairs.json").read_text())
neck = json.loads(Path("cart-v2/neck.json").read_text())["bone"]
assert [row[0] for row in data] == [0] * 82 + [1] * 88
for mode, *_, samples in data:
    assert len(samples) == 23
    if not mode:
        assert all("neck_" in neck[k] for k in samples[0][:3])
a = np.asarray([row[:6] + np.ravel(row[6]).tolist() for row in data], dtype="<f4")
assert np.isfinite(a).all()
a.tofile(out / "locks.bin")
