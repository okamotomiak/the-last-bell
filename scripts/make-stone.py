# Makes public/stone, the maps of the cut stone, from the owner's sheet of tiles in art/stone/sheet.webp and, for the finest grain, the rock photograph in public/stonewatch.glb.
# A tile of the sheet is only 230 pixels wide. Two layouts of it are set into each other, whichever lies higher shows, so that plates overlap as they do in split rock and the repeat is hard to see.
# From the root of the game, with numpy and Pillow: python3 scripts/make-stone.py
import io, json, os, struct
import numpy as np
from PIL import Image

N = 1024
METRES = (2.5, 2.0)  # what the maps cover, across and up. TILE in src/game/view/cutStone.ts has to agree
rng = np.random.default_rng(7)
fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.rfftfreq(N)[None, :] * N
sheet = Image.open('art/stone/sheet.webp').convert('RGB')
glb = open('public/stonewatch.glb', 'rb').read()
size = struct.unpack_from('<I', glb, 12)[0]
doc = json.loads(glb[20:20 + size])


def photograph(name):
    view = doc['bufferViews'][next(i['bufferView'] for i in doc['images'] if i['name'] == name)]
    at = 28 + size + view.get('byteOffset', 0)
    return np.asarray(Image.open(io.BytesIO(glb[at:at + view['byteLength']])).convert('RGB'), np.float32) / 255


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def soft(a, r):
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * r * np.hypot(fx, fy) / N) ** 2), s=(N, N))


def noise(lo, hi, p=1.0):
    f = np.hypot(fx, fy)
    a = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N, N))) * np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** p, 0), s=(N, N))
    return (a - a.mean()) / a.std()


def tile(x, y, w=226, h=176, edge=9):
    """One picture of the sheet, its last pixels faded into its first so that it joins, twice across and twice up."""
    a = np.asarray(sheet.crop((x + 2, y + 2, x + 2 + w, y + 2 + h)), np.float32) / 255
    for _ in range(2):
        k = np.linspace(0, 1, edge)[:, None, None]
        a = np.concatenate([a[-edge:] * (1 - k) + a[:edge] * k, a[edge:-edge]]).swapaxes(0, 1)
    big = Image.fromarray((np.tile(a, (3, 3, 1)) * 255 + .5).astype(np.uint8)).resize((N * 3 // 2, N * 3 // 2), Image.LANCZOS)
    return np.asarray(big, np.float32)[N // 4:N // 4 + N, N // 4:N // 4 + N] / 255


X, Y = (26, 274, 521, 768), (103, 338, 574)
base, normal, _, height = (tile(x, Y[0]) for x in X)
shade = tile(X[0], Y[1])
moss, lichen = tile(X[0], Y[2]), tile(X[3], Y[2])
height = height.mean(2)
lum = base.mean(2)
growth = np.stack([
    smooth(.02, .13, soft(lichen.mean(2) - lum, 2.5)) * smooth(.26, .14, np.ptp(lichen, axis=2)),  # pale lichen
    smooth(.2, .36, lichen[..., 0] - lichen[..., 2]),  # orange
    smooth(.1, .3, moss[..., 1] - moss[..., 2]) * smooth(-.05, .03, moss[..., 1] - moss[..., 0]) * (.55 + .9 * moss[..., 1]),  # moss, with its light and dark tufts
], 2)
stack = np.concatenate([base, normal * 2 - 1, height[..., None], shade[..., :1], growth], 2)
other = np.roll(stack[:, ::-1], (int(N * .29), int(N * .17)), (0, 1)).copy()
other[..., 3] *= -1  # mirrored, so its slopes are too
lead = stack[..., 6] - other[..., 6] + .55 * np.clip(noise(1, 4), -1, 1)
pick = smooth(-.02, .02, soft(lead, 1.2))[..., None]
stack = other * (1 - pick) + stack * pick
colour, slope, height, shade, growth = stack[..., :3], stack[..., 3:5], stack[..., 6], stack[..., 7], stack[..., 8:]
seam = np.exp(-(lead / .035) ** 2)  # the foot of a plate where the two layouts meet

# grain that the small pictures cannot hold: the photograph without its own clouds, and a few pits
rock = np.tile(photograph('rock_boulder_dry_Diffuse'), (2, 2, 1)).mean(2)
grain = rock / soft(rock, 7)
relief = np.tile(photograph('rock_boulder_dry_nor_gl'), (2, 2, 1))[..., :2] * 2 - 1
relief = relief - np.stack([soft(relief[..., i], 7) for i in (0, 1)], 2)
pit = smooth(2.3, 3.2, noise(30, 150, .8))
colour = colour * (.35 + .65 * grain[..., None]) * (1 - .4 * pit - .3 * seam)[..., None]
broad = soft(colour.mean(2), 60)  # no whole stone much darker than the next
colour *= ((broad.mean() + .4 * (broad - broad.mean())) / broad)[..., None]

step = soft(height, 1.5)
gx, gy = (np.roll(step, -1, 1) - np.roll(step, 1, 1)) / 2, (np.roll(step, -1, 0) - np.roll(step, 1, 0)) / 2
dip = soft(pit, 1)
gx, gy = gx * 9 + (np.roll(dip, 1, 1) - np.roll(dip, -1, 1)) * .5, gy * 9 + (np.roll(dip, 1, 0) - np.roll(dip, -1, 0)) * .5
nx, ny = slope[..., 0] * 1.05 + relief[..., 0] * .7 - gx, slope[..., 1] * 1.05 + relief[..., 1] * .7 + gy
print('the sheet has green pointing up:', np.corrcoef(slope[..., 1].ravel(), gy.ravel())[0, 1] > 0, ' red to the right:', np.corrcoef(slope[..., 0].ravel(), gx.ravel())[0, 1] < 0)
long = np.sqrt(nx * nx + ny * ny + 1)
out = np.clip(.25 + .75 * smooth(.35, 1, shade) + .25 * (height - soft(height, 30)) - .45 * seam - .4 * pit, 0, 1)  # 0 in the cracks, 1 on the faces

grey = colour.mean(2, keepdims=True)
colour = grey + (colour - grey) * .85  # the tint of each stone decides the rest


def linear(c):
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


for _ in range(8):
    colour *= (.336 / linear(colour.clip(0, 1)).mean()) ** .45  # the mean that the tints were chosen for
print('mean', linear(colour.clip(0, 1)).mean((0, 1)).round(3))


def picture(a):
    return Image.fromarray((a.clip(0, 1) * 255 + .5).astype(np.uint8))


os.makedirs('public/stone', exist_ok=True)
picture(colour).save('public/stone/cut.webp', quality=86, method=6)
picture(np.stack([nx / long * .5 + .5, ny / long * .5 + .5, out], 2)).save('public/stone/cut-relief.webp', quality=88, method=6)
picture(growth).resize((512, 512), Image.LANCZOS).save('public/stone/cut-growth.webp', quality=84, method=6)
