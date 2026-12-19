"""Bake the two 3072x768 linear RGBA16F sky-lab hemispheres. No EXRs at runtime."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(sys.argv[1])
out = Path(__file__).resolve().parents[2] / 'public/fx'
for name in ('storm', 'gold'):
    pixels = np.fromfile(root / (name + '.bin'), dtype='<f2').reshape((768, 3072, 4))
    # Six stops of highlight headroom with fine steps around the median sky.
    data = np.log2(1 + pixels[:, :, :3].astype('f') * 4) * (255 / 8)
    src = Image.fromarray(np.rint(data).clip(0, 255).astype('uint8'))
    for width in (2048, 1024):
        img = src.resize((width, width // 4), Image.Resampling.LANCZOS)
        img.save(out / f'sky-{name}-{width}.jpg', quality=96, subsampling=0, optimize=True)
