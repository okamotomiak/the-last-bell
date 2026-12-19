import os

import numpy as np
from PIL import Image, ImageFilter


def bake(i, src):
    name = "assets/%s%03d.png" % (src, i)
    if not os.path.exists(name):
        return
    im = Image.open(name).convert("RGBA")
    if src == "smoke":
        # Denoise the transmittance of the rendered VDB separately from its lighting.
        im = im.convert("RGBa").filter(ImageFilter.GaussianBlur(1.15)).convert("RGBA")
        color = np.asarray(im, dtype="f") / 255
        v = color[:, :, 0]
        m = color[:, :, 3]
        out = np.stack([v, v, v, m], 2)
    else:
        a = np.array(im, dtype="f")[:, :, :3] / 255
        v = np.clip(0.625 * a[:, :, 0] + 0.295 * a[:, :, 1] + 0.08 * a[:, :, 2], 0, 1)
        core = 0.54 * a[:, :, 1] + 0.1 * a[:, :, 2] + 0.36 * a[:, :, 0]
        hot = np.maximum((v - 0.42) * 1.72, 0) ** 1.65
        out = np.stack([v, core, hot, v], 2)
    tex = Image.fromarray(np.uint8(np.clip(out * 255, 0, 255)))
    tex.save("assets/%s-%03d.png" % (src, i))


for i in range(96):
    for src in ["fire", "smoke"]:
        bake(i, src)
