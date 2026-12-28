# Makes public/surfaces, the maps of wood and ground, from the owner's four sheets of four pictures each in art/surfaces.
# The pictures do not join at their edges and have marks that would show every time they repeat. So the ground is sewn together
# from many overlapping patches of its picture, cut along the line where neighbours differ least, and closed into a ring both ways.
# From the root of the game, with numpy and Pillow: python3 scripts/make-surfaces.py
import os
import numpy as np
from PIL import Image

N = 1024


def quarter(sheet, i, j):
    a = np.asarray(Image.open(f'art/surfaces/{sheet}.webp').convert('RGB'), np.float32) / 255
    return a[j * N:(j + 1) * N, i * N:(i + 1) * N]


def twice(i, j):
    """A picture of wood, and in three more channels the same wood burnt. The second sheet shows it line for line, at half the size."""
    im = Image.open('art/surfaces/charred.webp').convert('RGB').resize((2 * N, 2 * N), Image.LANCZOS)
    return np.concatenate([quarter('wood', i, j), (np.asarray(im, np.float32) / 255)[j * N:(j + 1) * N, i * N:(i + 1) * N]], 2)


def linear(c):
    return np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4)


def encoded(c):
    c = c.clip(0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def soft(a, sy, sx=None):
    """Blurred, round the edges."""
    h, w = a.shape[:2]
    k = np.exp(-2 * np.pi ** 2 * ((np.fft.fftfreq(h)[:, None] * sy) ** 2 + (np.fft.rfftfreq(w)[None] * (sx or sy)) ** 2))
    return np.fft.irfft2(np.fft.rfft2(a, axes=(0, 1)) * (k if a.ndim == 2 else k[..., None]), s=(h, w), axes=(0, 1))


def seam(cost):
    """The cheapest way down, one column for each row."""
    d = cost.copy()
    for y in range(1, len(d)):
        up = np.pad(d[y - 1], 1, constant_values=np.inf)
        d[y] += np.minimum(np.minimum(up[:-2], up[1:-1]), up[2:])
    path = [int(d[-1].argmin())]
    for y in range(len(d) - 2, -1, -1):
        lo = max(0, path[-1] - 1)
        path.append(lo + int(d[y, lo:path[-1] + 2].argmin()))
    return np.array(path[::-1])


def sew(src, high, wide, patch, lap, bad=None, seed=1, tries=260):
    """A map of high by wide from patches of src. `bad`: 1 where the picture must not be used."""
    rng = np.random.default_rng(seed)
    ph, pw = patch
    lh, lw = lap
    rows, cols = max(1, round(high / (ph - lh))), max(1, round(wide / (pw - lw)))
    sh, sw = high // rows, wide // cols
    ph, pw = sh + lh, sw + lw
    out = np.zeros((high, wide, 3), np.float32)
    done = np.zeros((high, wide), bool)
    use = np.zeros(src.shape[:2], np.float32)
    for r in range(rows):
        for c in range(cols):
            yy, xx = (np.arange(ph) + r * sh) % high, (np.arange(pw) + c * sw) % wide
            old, has = out[np.ix_(yy, xx)], done[np.ix_(yy, xx)]
            best = (np.inf, None)
            for _ in range(tries):
                y, x = rng.integers(0, src.shape[0] - ph + 1), rng.integers(0, src.shape[1] - pw + 1)
                if bad is not None and bad[y:y + ph:4, x:x + pw:4].mean() > .002:
                    continue
                p = src[y:y + ph, x:x + pw]
                m = has[::4, ::4]
                e = (((p[::4, ::4] - old[::4, ::4]) ** 2).sum(2) * m).sum() / max(1, m.sum()) + .012 * use[y:y + ph:8, x:x + pw:8].mean()
                if e < best[0]:
                    best = (e, (y, x))
            y, x = best[1]
            use[y:y + ph, x:x + pw] += 1
            p = src[y:y + ph, x:x + pw]
            diff = ((p - old) ** 2).sum(2) + 1e-5
            keep = np.ones((ph, pw), np.float32)  # how much of the new patch shows
            along, down = np.arange(pw), np.arange(ph)[:, None]
            if lw and has[lh:sh, :lw].all():
                keep = np.minimum(keep, along > seam(diff[:, :lw])[:, None])
            if lw and has[lh:sh, sw:].all():
                keep = np.minimum(keep, along < sw + seam(diff[:, sw:])[:, None])
            if has[:lh, lw:sw].all():
                keep = np.minimum(keep, down > seam(diff[:lh].T)[None])
            if has[sh:, lw:sw].all():
                keep = np.minimum(keep, down < sh + seam(diff[sh:].T)[None])
            keep = np.where(has, keep, 1)
            f = np.pad(keep, 2, mode='edge')  # the cut itself, two pixels soft
            f = sum(f[2 + i:ph + 2 + i, 2 + j:pw + 2 + j] for i in range(-2, 3) for j in range(-2, 3)) / 25
            f = np.where(has, f, 1)[..., None]
            out[np.ix_(yy, xx)] = old * (1 - f) + p * f
            done[np.ix_(yy, xx)] = True
    return out


def even(a, size, share):
    """Takes away the broad patches of light and dark that the eye would find again in every repeat."""
    if a.shape[2] > 3:
        return np.concatenate([even(a[..., :3], size, share), even(a[..., 3:], size, share)], 2)
    lum = a.mean(2)
    broad = soft(lum, *size)
    return a * ((1 - share) + share * broad.mean() / broad)[..., None]


def picture(a):
    return Image.fromarray((a.clip(0, 1) * 255 + .5).astype(np.uint8))


def fit(a, h, w):
    if a.shape[2] > 3:
        return np.concatenate([fit(a[..., :3], h, w), fit(a[..., 3:], h, w)], 2)
    return np.asarray(picture(a).resize((w, h), Image.LANCZOS), np.float32) / 255


def relief(a, strength, fine=1.2, broad=9, metres=(1, 1)):
    """Slopes in red and green, green up, and in blue how open a spot lies: 0 at the bottom of a crack."""
    lum = a.mean(2)
    lum = lum / np.maximum(soft(lum, 40), .02)
    h = .55 * soft(lum, fine) + .45 * soft(lum, broad * .4)
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength * metres[0], (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * strength * metres[1]
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([-dx / l * .5 + .5, -dy / l * .5 + .5, smooth(.35, 1.0, soft(lum, fine))], 2)



def ring(parts, lap):
    """Pictures one below the other, each cut into the next along the best line, and the last into the first."""
    parts = [p.copy() for p in parts]
    out = []
    for k, p in enumerate(parts):
        n = parts[(k + 1) % len(parts)]
        foot, head = p[-lap:], n[:lap]
        cut = seam(((foot - head)[..., :3] ** 2).sum(2).T + 1e-4)
        t = smooth(-3, 3, np.arange(lap)[:, None] - cut[None])[..., None]
        out += [p[lap:-lap], foot * (1 - t) + head * t]
    return np.concatenate(out)


def across(parts, lap):
    return ring([p.swapaxes(0, 1) for p in parts], lap).swapaxes(0, 1)


# Wood keeps whole lengths of its picture: a cut across the grain shows, one along it does not.
def log():
    a = across([twice(0, 0)[:, 105:925]], 110)
    m = ring([a, np.roll(a[:, ::-1], 90, 1)], 170)
    return fit(even(m, (260, 200), .5), N, N)


def grey():
    a = across([twice(0, 1)], 200)
    m = np.concatenate([a, a[::-1]])  # mirrored, so the grain runs on
    return fit(even(m, (300, 200), .7), N, N)


def boards():
    a, out = twice(1, 0), []
    edge = [0, 169, 341, 512, 684, 857, N]
    for k in range(6):
        b = a[125:905, edge[k] + 8:edge[k + 1] - 8]  # without the gaps and the nails
        m = even(np.concatenate([b, b[::-1]]), (400, 60), .5)
        out.append(fit(np.roll(m, 257 * k, 0), N, N // 6 + (k < N % 6)))
    return np.concatenate(out, 1)


def end():
    a = twice(1, 1)
    cx, cy, r = 516, 513, 478
    return fit(a[cy - r:cy + r, cx - r:cx + r], N, N)


def slab(i, j, lap=190):
    """Polished or worn stone, closed into a ring both ways."""
    a = ring([across([even(quarter('paving', i, j)[6:-6, 6:-6], (150, 150), .9)], lap)], lap)
    return fit(a, N, N)


def green():
    """One big slab of the stone that the sixteen tiles are cut from, without their joints. The game lays its own slabs."""
    a = quarter('paving', 1, 1)
    y, x = (np.arange(N) + 1) % 256, (np.arange(N) - 2) % 256
    joint = np.maximum.outer((y < 20) | (y > 234), (x < 20) | (x > 234))
    return even(sew(a, N, N, (178, 178), (50, 50), joint, 3, 900), (90, 90), .5)


def ground(i, j, patch, lap, seed, bad=None, share=.8):
    return even(sew(quarter('ground', i, j), N, N, (patch, patch), (lap, lap), bad, seed, 420), (70, 70), share)


def level(a, mean=.214):
    """Every channel with the same mean, as the map of each place brings the colour."""
    c = linear(a)
    for _ in range(4):
        c = np.minimum(c * (mean / c.mean((0, 1))), 1)
    return encoded(c)


if __name__ == '__main__':
    os.makedirs('public/surfaces', exist_ok=True)
    both = [log(), boards(), grey(), end()]
    wood, burnt = [w[..., :3] for w in both], [fit(w[..., 3:], N // 2, N // 2) for w in both]
    # half as fine along the grain as across it
    deep = [relief(wood[0], 3.2, metres=(1, .5)), relief(wood[1], 2.2, metres=(1, .5)), relief(wood[2], 3, metres=(1, .5)), relief(wood[3], 2.2)]
    mark = np.zeros((N, N), bool)
    mark[881:, 901:] = True  # a sign in the corner of the picture
    soil = [ground(0, 0, 400, 130, 2), ground(1, 0, 400, 130, 4), ground(0, 1, 420, 140, 6), ground(1, 1, 380, 120, 8, mark)]
    rough = [relief(soil[0], 2.2), relief(soil[1], 2.6), relief(soil[2], 4.2), relief(soil[3], 3)]
    paving = [slab(0, 0), slab(1, 0), slab(0, 1), green()]
    flat = [relief(paving[0], .5), relief(paving[1], 2), relief(paving[2], .3), relief(paving[3], 1.8)]
    for name, maps, q in (('wood', wood, 84), ('charred', burnt, 84), ('wood-relief', deep, 82), ('ground', [level(s) for s in soil], 82), ('ground-relief', rough, 80), ('paving', paving, 84), ('paving-relief', flat, 80)):
        im = picture(np.concatenate(maps))
        im.save(f'public/surfaces/{name}.webp', quality=q, method=6)
        print(name, im.size, os.path.getsize(f'public/surfaces/{name}.webp') // 1024, 'KB')
    # the campaign places mix the same soils in their own way, and their colours were chosen for these means
    for name, k, mean in (('grass', 0, (.254, .229, .174)), ('mud', 2, (.285, .227, .178)), ('gravel', 3, (.27, .245, .219))):
        picture(level(soil[k], np.array(mean))).save(f'public/campaign/places/{name}.webp', quality=80, method=6)
    print('means of the paving', [linear(w).mean((0, 1)).round(3).tolist() for w in paving])
    print('means of the woods', [linear(w).mean((0, 1)).round(3).tolist() for w in wood])
