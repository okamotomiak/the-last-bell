# Fits the painted pictures in art/scenery into the maps of the game: public/surfaces/crags.webp (cliff, granite, snow, sand, ice) and
# public/campaign/cliff.webp and snow.webp, for the ledges and scenes of the campaign, and the tiles of public/field-colors.jpg and field-detail.jpg that they replace. art/surfaces.cjs made the other tiles.
# From the root of the game, with numpy and Pillow: python3 scripts/make-scenery.py
import importlib.util
import os
import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location('surfaces', 'scripts/make-surfaces.py')
S = importlib.util.module_from_spec(spec)
spec.loader.exec_module(S)
N = S.N


def paint(name):
    return np.asarray(Image.open(f'art/scenery/{name}.webp').convert('RGB'), np.float32) / 255


def tile(name, size, lap=230, broad=150, share=.8):
    """Closed into a ring both ways, without the broad patches that would show in every repeat."""
    a = S.even(paint(name)[6:-6, 6:-6], (broad, broad), share)
    return S.fit(S.ring([S.across([a], lap)], lap), size, size)


# how deep the relief is, for each
CRAGS = {'cliff': 3.4, 'granite': 3.4, 'snow': 3, 'sand': 1.7, 'ice': 1.8}
# which tile of the field sheet, how deep, how strong the light and dark of its colour are, and how rough it is
FIELD = {'iron': (2, 2.4, 1.6, .5), 'hide': (3, 2.2, 1.5, .62), 'linen': (4, 2, 1.5, .8), 'furrow': (5, 2.6, 1.7, .95), 'thatch': (8, 2.6, 1.35, .85), 'plaster': (9, 2, 1.6, .85), 'bark': (10, 3, 1.35, .85), 'wool': (11, 2, 1.5, .85)}

if __name__ == '__main__':
    maps = [tile(n, N) for n in CRAGS]
    for name, parts, q in (('crags', [S.level(m) for m in maps], 82), ('crags-relief', [S.relief(m, d) for m, d in zip(maps, CRAGS.values())], 80)):
        S.picture(np.concatenate(parts)).save(f'public/surfaces/{name}.webp', quality=q, method=6)
        print(name, os.path.getsize(f'public/surfaces/{name}.webp') // 1024, 'KB')
    for name in ('cliff', 'snow'):
        S.picture(S.level(maps[list(CRAGS).index(name)])).save(f'public/campaign/{name}.webp', quality=80, method=6)
    sheets = [np.asarray(Image.open(f'public/field-{k}.jpg').convert('RGB'), np.float32).copy() / 255 for k in ('colors', 'detail')]
    for name, (at, deep, strong, rough) in FIELD.items():
        a = tile(name, 512, 200, 110, .9)
        mean, rows = a.mean(2, keepdims=True), slice(at * 512, at * 512 + 512)
        sheets[0][rows] = (.502 + (mean - mean.mean()) * strong + (a - mean - (a - mean).mean((0, 1))) * .5).clip(.03, .97)
        r = S.relief(a, deep)
        r[..., 2] = (rough + .3 * (1 - r[..., 2])).clip(0, 1)
        sheets[1][rows] = r
    for k, s in zip(('colors', 'detail'), sheets):
        S.picture(s).save(f'public/field-{k}.jpg', quality=89, subsampling=0)
        print('field', k, os.path.getsize(f'public/field-{k}.jpg') // 1024, 'KB')
