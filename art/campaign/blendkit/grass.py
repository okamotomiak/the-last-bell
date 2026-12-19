"""Bake nine posed clusters to cutouts. The game never ships the source plants."""

import json
from pathlib import Path

import numpy as np
from PIL import Image

base = Path("assets")
tiles = []
size = 320
maps = [np.asarray(Image.open(base / ("blade%d.png" % i)).convert("RGBA")) for i in [0, 1, 2]]
sheet = Image.new("RGBA", (size * 3, size * 3))
for n, model in enumerate(json.loads((base / "grass.json").read_text())):
    v = np.array(model["v"]).reshape(-1, 3)
    uv = np.array(model["uv"]).reshape(-1, 2)
    kind = model["var"]
    image = maps[(kind + 2) % 3]
    width = max(abs(v[:, 0])) * 2.04
    height = max(v[:, 1]) * 1.025
    # A tight, bottom-centred orthographic cutout for instancing in a cross.
    xy = (v[:, :2] / [width, -height] + [0.5, 0.997]) * size
    pixels = np.zeros((size, size, 4), "uint8")
    depth = np.full((size, size), -10.0)
    for j in range(0, len(xy), 3):
        a, b, c = xy[j : j + 3]
        x0, y0 = np.clip(np.floor(np.minimum(a, np.minimum(b, c))), 0, size).astype(int)
        x1, y1 = np.clip(np.ceil(np.maximum(a, np.maximum(b, c))), 0, size).astype(int)
        if x0 == x1 or y0 == y1:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        den = np.linalg.det([b - a, c - a])
        if abs(den) < 1e-6:
            continue
        dx = xx + 0.5 - a[0]
        dy = yy + 0.5 - a[1]
        u = (dx * (c - a)[1] - dy * (c - a)[0]) / den
        w = ((b - a)[0] * dy - (b - a)[1] * dx) / den
        weight = np.stack([1 - u - w, u, w], axis=-1)
        z = weight @ v[j : j + 3, 2]
        tex = weight @ uv[j : j + 3]
        u, vv = np.clip(
            (tex * [image.shape[1], -image.shape[0]] + [0, image.shape[0]]).astype(int),
            [0, 0],
            [image.shape[1] - 1, image.shape[0] - 1],
        ).transpose(2, 0, 1)
        colour = image[vv, u]
        mask = (weight.min(-1) >= 0) & (z > depth[yy, xx]) & (colour[:, :, 3] > 92)
        pixels[yy[mask], xx[mask]] = colour[mask]
        depth[yy[mask], xx[mask]] = z[mask]
    tiles.append([round(width, 4), round(height, 4), kind])
    sheet.paste(Image.fromarray(pixels), (n % 3 * size, n // 3 * size))
print(tiles)
sheet.save(Path(__file__).resolve().parents[3] / "public/campaign/cinema/verge.webp", quality=89)
