"""Convert approved weave bakes. Run with the weave directory as the only argument."""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

source = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(source / "lib/bake_to_bones_lite/core"))
import ssdr

maps = source / "maps"
output = Path(__file__).resolve().parents[2] / "public/campaign/weave"
output.mkdir(exist_ok=True)


def read(key, n):
    return np.fromfile(maps / (key + ".bin"), "<f4").reshape(-1, n * 3)


# Preserve the sampled range of each individual coordinate. Use 16 bits
# on the free flag edge, where the sweep can exceed a metre.
for key, n in [("dry", 759), ("wet", 759), ("hall", 1716), ("flag", 693)]:
    data = read(key, n)[36:]
    if key in ("dry", "wet"):
        data = data - read(key + "-rest", n)
    lo = data.min(axis=0)
    levels = 65535 if key == "flag" else 255
    step = np.maximum((data.max(axis=0)-lo)/levels, 1e-10)
    coded = np.rint((data-lo)/step).astype("<u2" if levels > 255 else "u1")
    with (output / (key + ".bin")).open("wb") as f:
        lo.tofile(f)
        step.tofile(f)
        coded.tofile(f)

rest = read("flag-rest", 693).reshape(693, 3).astype(np.float64)
poses = read("flag", 693).reshape(-1, 693, 3)[::3].astype(np.float64)
result = ssdr.solve(rest, poses, 4, iterations=7)
with (output / "lite.bin").open("wb") as f:
    for values in (rest, result.dense_weights(), result.transforms[12:, :, :3, :]):
        values.astype("<f4").tofile(f)

for i, quality in enumerate((92, 85, 80)):
    texture = Image.open(maps / ("flag%d.jpg" % i)).convert("RGB")
    if i:
        texture = texture.resize((1024, 1024), Image.Resampling.LANCZOS)
    texture.save(output / ("silk%d.webp" % i), quality=quality, method=5)
