"""Build campaign-specific indexed meshes from the private Objects of Edrun study."""
from pathlib import Path
import gzip
import shutil
import sys
import numpy as np

source = Path(sys.argv[1]) / 'maps'
out = Path(__file__).resolve().parents[2] / 'public/campaign/objects'
out.mkdir(exist_ok=True)
for key in ('bones', 'skull', 'cloak', 'spear', 'spade'):
    vertices = np.fromfile(source / (key + '.bin'), '<f4').reshape(-1, 8)
    assert len(vertices) % 3 == 0 and np.isfinite(vertices).all()
    points, indices = np.unique(vertices, axis=0, return_inverse=True)
    with gzip.GzipFile(str(out / (key + '.bin')), 'wb', mtime=0) as f:
        f.write(np.array([len(points), len(indices)], '<u4').tobytes())
        f.write(points.tobytes())
        f.write(indices.astype('<u4').tobytes())
    print(key,len(points),len(indices)//3)
for key in ('bones', 'skull', 'spade', 'rope', 'wool'):
    for layer in ('D', 'N'):
        shutil.copy(source / (key + layer + '.webp'), out)
shutil.copy(source / 'spearD.jpg', out)
