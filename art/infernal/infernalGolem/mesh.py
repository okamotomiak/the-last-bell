"""The Infernal Golem's body: the same shapes as before on a full skeleton.
Game coordinates in model units: +Z forward, +Y up, feet on Y=0, about two units tall."""
import json, math, sys
from math import pi, sin, cos
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
skin, wing, horn, fur, gold, bronze, silver, iron, stone, rock, oak, hide, velvet, cloth, fire, ice = range(16)
imp, seal, plate = 16, 27, 30
SIDES = (-1, 1)
rig = {}
def joint(key, p, parent): rig[key] = [parent, [float(round(c, 5)) for c in p]]
A = lambda *p: np.array(p, float)
unit = lambda v: v / np.linalg.norm(v)

# ---- skeleton
joint('base', (0, .87, 0), '')
joint('spine', (0, 1.0, -.02), 'base')
joint('chest', (0, 1.2, -.03), 'spine')
joint('neck', (0, 1.42, .16), 'chest')
joint('head', (0, 1.5, .3), 'neck')
joint('jaw', (0, 1.4, .42), 'head')
HAND = {}
for s in SIDES:
    t = str(s)
    joint('clav' + t, (s * .2, 1.4, 0), 'chest')
    joint('pad' + t, (s * .5005, 1.396, 0), 'clav' + t)
    joint('arm' + t, (s * .5005, 1.396, 0), 'clav' + t)
    joint('elbow' + t, (s * .6765, 1.063, .025), 'arm' + t)
    W = A(s * .69, .775, .2); D = unit(W - A(s * .6765, 1.063, .025)); N = A(-s, 0, 0); N = unit(N - D * (N @ D))
    F = np.cross(D, N) * (1 if np.cross(D, N)[2] > 0 else -1)
    HAND[s] = (W, D, N, F)
    joint('hand' + t, W, 'elbow' + t)
    for k in range(3):
        b = W + D * (.185 - .012 * abs(k - 1)) + F * (.098 * (k - 1))
        joint(f'f{k}a{t}', b, 'hand' + t); joint(f'f{k}b{t}', b + D * .125, f'f{k}a{t}')
    b = W + D * .055 + F * .125; d = unit(D * .62 + F * .72 + N * .3)
    joint('tha' + t, b, 'hand' + t); joint('thb' + t, b + d * .105, 'tha' + t)
for s in SIDES:
    t = str(s)
    joint('hip' + t, (s * .2695, .872, 0), 'base')
    joint('knee' + t, (s * .319, .478, .052), 'hip' + t)
    joint('foot' + t, (s * .313, .13, .005), 'knee' + t)
    joint('toe' + t, (s * .313, .045, .2), 'foot' + t)
joint('charm', (0, 1.02, .37), 'base')
joint('basket', (0, 1.56, -.274), 'chest')
TUB = [(0, -.14), (.433, -.249), (-.433, -.249)]
for i, (x, z) in enumerate(TUB): joint(f'tub{i}', (x, 1.7, z), 'basket')
for s in SIDES: joint(f'post{s}', (s * .371, 1.7, -.474), 'basket')
joint('roof', (0, 2.6, -.466), 'basket')
joint('toll', (0, 2.613, -.397), 'roof')
for s in SIDES:
    for k in range(3): joint(f'link{k}{s}', (s * .6, 1.99 - .37 * k, -.23 + .118 * k), 'basket' if not k else f'link{k-1}{s}')
for i, (x, z) in enumerate(TUB):
    r = f'rider{i}'
    joint(r, (x, 1.957, z), 'basket')
    joint(r + 'head', (x, 2.13, z + .02), r)
    for s in SIDES:
        joint(f'{r}arm{s}', (x + s * .082, 2.112, z), r); joint(f'{r}fore{s}', (x + s * .15, 2.03, z + .03), f'{r}arm{s}')
        joint(f'{r}leg{s}', (x + s * .05, 1.965, z), r); joint(f'{r}shin{s}', (x + s * .062, 1.86, z + .02), f'{r}leg{s}')
    joint(r + 'tail', (x, 1.965, z - .075), r)
ORDER = list(rig); INDEX = {k: i for i, k in enumerate(ORDER)}

# ---- shapes, each bound to one joint or to a function of the place
vs, uv, fs, ws = [], [], [], []
bind = 'base'
def use(b):
    global bind
    bind = b
def step(a, b, x): x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x)
def torso(p):
    a, b = step(.88, 1.08, p[1]), step(1.08, 1.3, p[1])
    return {'base': 1 - a, 'spine': a * (1 - b), 'chest': a * b}
def vert(m, p, u, v):
    vs.append([float(c) for c in p]); uv.append(((m % 4 + .045 + .91 * u) / 8, (m // 4 + .045 + .91 * v) / 8))
    ws.append(bind(p) if callable(bind) else {bind: 1.}); return len(vs) - 1
def poly(ids):
    for k in range(1, len(ids) - 1): fs.append((ids[0], ids[k], ids[k + 1]))
def sweep(m, path, n=8, flat=1, face=False, caps=True):
    pts = [A(*p[:3]) for p in path]; axis = A(1, 0, 0); first = len(vs)
    for j, (p, b) in enumerate(zip(pts, path)):
        y = unit(pts[min(len(pts) - 1, j + 1)] - pts[max(0, j - 1)])
        if abs(axis @ y) > .96: axis = A(0, 0, 1) if abs(y[2]) < .95 else A(0, 1, 0)
        z = unit(np.cross(axis, y)); axis = unit(np.cross(y, z))
        for i in range(n + 1):
            a = 2 * pi * (i / n - .5); u = max(0, min(1, .5 + .56 * sin(a))) if face else i / n
            k = vert(m, p + axis * (sin(a) * b[3]) + z * (cos(a) * (b[4] if len(b) > 4 else b[3] * flat)), u, 1 - j / (len(pts) - 1))
            if j and i: poly((k - n - 2, k - n - 1, k, k - 1))
    if not caps: return
    for ring, end in ((range(first + n - 1, first - 1, -1), path[0]), (range(len(vs) - n - 1, len(vs) - 1), path[-1])):
        if end[3] > .05: ring = [vert(m, vs[k], .5 + .42 * sin(2 * pi * j / n), .5 + .42 * cos(2 * pi * j / n)) for j, k in enumerate(ring)]  # a wide end shows the material flat, not drawn out into rings
        poly(list(ring))
def ball(m, x, y, z, w, h=None, d=None, n=9, face=False):
    h = h or w; d = d or w
    sweep(m, [(x, y + h * t, z, w * r, d * r) for t, r in [(-1, .07), (-.72, .72), (-.24, .97), (.3, .96), (.77, .65), (1, .07)]], n, face=face)
def pole(m, a, b, r, s=None, n=7, caps=True): sweep(m, [(*a, r), (*b, s if s is not None else r)], n, caps=caps)
def slab(m, c, ax, ay, az, bevel=.72, n=10):
    """A rounded rock along any three half axes."""
    c, ax, ay, az = map(np.asarray, (c, ax, ay, az)); first = len(vs); rows = [(-1, .5), (-.8, .86), (-.3, 1), (.35, .98), (.82, .83), (1, .46)]
    for j, (t, r) in enumerate(rows):
        for i in range(n + 1):
            a = 2 * pi * i / n; k = vert(m, c + ay * t + ax * (cos(a) * r) + az * (sin(a) * r), i / n, 1 - j / (len(rows) - 1))
            if j and i: poly((k - n - 2, k - n - 1, k, k - 1) if np.linalg.det([ax, ay, az]) < 0 else (k - 1, k, k - n - 1, k - n - 2))
    e = range(first, first + n); g = range(len(vs) - n - 1, len(vs) - 1)
    if np.linalg.det([ax, ay, az]) < 0: e, g = list(e)[::-1], g
    else: g = list(g)[::-1]
    poly(list(e)); poly(list(g))
def lathe(m, x, z, rows, n=12):
    # An open tub: up the outside, over the rim and down the inside, with sharp edges.
    for (y0, r0), (y1, r1) in zip(rows, rows[1:]):
        for i in range(n):
            a, b = 2 * pi * i / n, 2 * pi * (i + 1) / n
            poly([vert(m, (x + sin(t) * r, y, z + cos(t) * r), u, v) for t, r, y, u, v in [(a, r0, y0, i / n, 1), (b, r0, y0, (i + 1) / n, 1), (b, r1, y1, (i + 1) / n, 0), (a, r1, y1, i / n, 0)]])
def link(m, x, y, z, w, h, r, side=False):
    sweep(m, [(x + (0 if side else cos(i * pi / 5) * w), y + sin(i * pi / 5) * h, z + (cos(i * pi / 5) * w if side else 0), r) for i in range(11)], 5)
def disc(m, x, y, z, w, h, d=.01, n=12):
    for j in range(1, n + 1):
        a, b = (j - 1) * 2 * pi / n, j * 2 * pi / n
        poly([vert(m, p[:3], *p[3:]) for p in [(x, y, z + d, .5, .5)] + [(x + w * cos(t), y + h * sin(t), z, .5 + .5 * cos(t), .5 - .5 * sin(t)) for t in (a, b)]])
def quad(m, *c): poly([vert(m, p, u, v) for p, (u, v) in zip(c, [(0, 1), (1, 1), (1, 0), (0, 0)])])
def box(m, x, y, z, w, h, d):
    a, b, c, e, f, g = x - w, x + w, y - h, y + h, z - d, z + d
    for l, r, s, t in [(a, b, g, g), (b, a, f, f), (a, a, f, g), (b, b, g, f)]: quad(m, (l, c, s), (r, c, t), (r, e, t), (l, e, s))
    quad(m, (a, e, g), (b, e, g), (b, e, f), (a, e, f)); quad(m, (a, c, f), (b, c, f), (b, c, g), (a, c, g))
def bell(x, y, z, r):
    sweep(gold, [(x, y + t * r, z, k * r) for t, k in [(-.75, 1), (-.61, 1), (-.46, .8), (.55, .64), (.88, .42), (.89, .15)]], 10)
    ball(bronze, x, y - r * .87, z, .26 * r, n=6)

# ---- the flesh under the rock, from the game's troll
def body(w=.55, bulk=1.27, tile=4):
    d = json.loads((HERE.parents[2] / 'build/infernal/troll.json').read_text()); P = np.array(d['p']).reshape(-1, 3); T = np.array(d['uv']).reshape(-1, 2)
    B = np.array(d['bones']).reshape(-1, 4); W = np.array(d['blend'], float).reshape(-1, 4); W /= W.sum(1, keepdims=True)
    part = np.zeros((len(P), 14)); np.add.at(part, (np.arange(len(P))[:, None], B), W)
    names = {0: 'chest', 1: 'chest', 2: 'arm-1', 3: 'elbow-1', 4: 'hip-1', 5: 'knee-1', 6: 'arm1', 7: 'elbow1', 8: 'hip1', 9: 'knee1', 10: 'elbow-1', 11: 'elbow1', 12: 'elbow-1', 13: 'elbow1'}
    first = len(vs); hands = part[:, 10:14].sum(1)
    for i, (x, y, z) in enumerate(P):
        w4 = {}
        for k in range(14):
            if part[i, k] > .004: w4[names[k]] = w4.get(names[k], 0) + part[i, k]
        arm = sum(v for k, v in w4.items() if k[:3] in ('arm', 'elb'))
        k = min(1, max(0, (.75 - y) / .445)) * arm
        x = x * (w / .226) * (1 - k * .055); y = y * 1.81 + k * .189; z = z * 1.64 * bulk - .063 * k
        t = min(1, max(0, (y - 1.46) / .16)) * max(0, 1 - abs(x) * 2.52)
        x *= 1 - .81 * t; z *= 1 - .78 * t; y -= .23 * t; p = (x, y, z)
        c = w4.pop('chest', 0)
        if c:
            for n, v in torso(p).items():
                s = -1 if x < 0 else 1
                if n == 'chest':
                    q = step(.3, .5, abs(x)) * step(1.12, 1.34, y) * .75
                    w4[f'clav{s}'] = w4.get(f'clav{s}', 0) + c * v * q; v *= 1 - q
                w4[n] = w4.get(n, 0) + c * v
        if y > .24 and abs(x) < .15:  # the loincloth's hem goes with the thighs, not the shins
            q = w4.pop('knee1', 0) + w4.pop('knee-1', 0)
            for n, v in (('hip1', .35), ('hip-1', .35), ('base', .3)): w4[n] = w4.get(n, 0) + q * v if q else w4.get(n, 0)
        for s in SIDES:
            q = w4.pop(f'knee{s}', 0)
            if q: a = step(.2, .1, y) if False else 1 - step(.09, .2, y); w4[f'knee{s}'] = q * (1 - a); w4[f'foot{s}'] = q * a
        vs.append([x, y, z]); uv.append((.5 + (tile % 2 + T[i, 0]) * .25, (tile // 2 + T[i, 1]) * .25)); ws.append(w4)
    F = np.array(d['idx']).reshape(-1, 3)
    for f in F:
        if (hands[f] < .5).all(): fs.append(tuple(int(first + k) for k in f))
body()

# ---- rock plates
for s in SIDES:
    t, x, w = str(s), s * .313, .197
    def shin(p, t=t): a = 1 - step(.1, .17, p[1]); return {'knee' + t: 1 - a, 'foot' + t: a}
    use(shin)
    sweep(rock, [(x, .095, .013, w * .77, w * .82), (x, .26, .022, w * .92, w), (x, .47, .054, w * .99, w * .96), (x, .515, .052, w * .76, w * .89)], 9)
    use('knee' + t); pole(bronze, (x, .395, .043), (x, .436, .05), w * 1.09, n=10); ball(rock, x, .474, w * .92, w * .81, w * .78, w * .48)
    def sole(p, t=t): a = step(.17, .25, p[2]); return {'foot' + t: 1 - a, 'toe' + t: a}
    use(sole); slab(rock, (x, .098, .096), (w * 1.11, 0, 0), (0, .106, 0), (0, 0, w * 1.62), n=14)
    use('toe' + t)
    for k in (-1, 0, 1): ball(rock, x + k * .105, .062, .372 - .03 * abs(k), .06, .056, .075, n=6)
    use('pad' + t)
    ball(plate, s * .515, 1.443, 0, .17, .16, .204); pole(gold, (s * .515, 1.401, 0), (s * .515, 1.438, 0), .199, .21, 10)
    ball(rock, .536 * s, 1.46, .047, .249, .223, .314)
    for k in range(3): pole(rock, (s * (.4 + .121 * k), 1.578 - .042 * k, .082), (s * (.46 + .202 * k), 1.885 - .065 * k, .062), .103, .002, 5)
    use('elbow' + t)
    pole(rock, (s * .694, .78, .203), (s * .693, 1.147, .064), .178, .213, 8)
    for y in (.8, 1.029): pole(iron, (s * .691, y, .502 - .38 * y), (s * .69, y + .074, .482 - .38 * y), .213 if y < 1 else .219, .227, 9)
    # an open hand of rock: palm, three fingers and a thumb
    W, D, N, Fw = HAND[s]
    use('hand' + t)
    slab(rock, W + D * .105 - N * .012, N * .072, D * .125, Fw * .158, n=10)
    slab(rock, W + D * .09 - N * .06, N * .045, D * .085, Fw * .11, n=8)
    for k in range(3):
        b = A(*rig[f'f{k}a{t}'][1]); c = A(*rig[f'f{k}b{t}'][1]); r = .054 - .004 * abs(k - 1)
        use(f'f{k}a{t}'); slab(rock, (b + c) / 2, N * r, D * .078, Fw * r, n=7); slab(rock, b - N * .02, N * .062, D * .045, Fw * .053, n=6)
        use(f'f{k}b{t}'); slab(rock, c + D * .05, N * r * .88, D * .075, Fw * r * .9, n=7); slab(rock, c - N * .012, N * .05, D * .034, Fw * .046, n=6)
    b = A(*rig['tha' + t][1]); c = A(*rig['thb' + t][1]); d = unit(c - b); e = unit(N - d * (N @ d)); g = np.cross(d, e)
    use('tha' + t); slab(rock, (b + c) / 2, e * .056, d * .072, g * .056, n=7)
    use('thb' + t); slab(rock, c + d * .042, e * .048, d * .066, g * .048, n=7)
    use(torso)
    for k in range(3):
        ball(rock, s * (.152 + .036 * k), 1.14 + .137 * k, .262, .16 + .021 * k, .133, .172, n=8)
        ball(rock, s * (.102 + .014 * k), 1.08 + .134 * k, .177, .142 + .043 * k, .105, .114, n=6)
    sweep(hide, [(s * (.231 + .139 * k / 4), .86 + .63 * k / 4, .221 - .059 * k / 4 , .054) for k in range(5)], 7)
use('charm'); bell(0, .914, .39, .123); pole(iron, (0, 1.0, .385), (0, 1.05, .36), .022)
# ---- head, with a jaw that opens on the fire inside
use('head'); y, z, w, h = 1.51, .378, .243, .259
prof = [(-1, .25, .32), (-.87, .57, .69), (-.69, .71, .82), (-.49, .78, .87), (-.29, .9, .91), (-.09, .98, .96), (.08, .97, .92), (.26, .99, .93), (.44, .98, .93), (.66, .89, .86), (.85, .66, .67), (1, .13, .21)]
sweep(rock, [(0, y + h * t, z + (.035 if t < -.35 else 0), w * a * (.86 if t < -.4 else 1), w * b * (.72 if t < -.4 else 1)) for t, a, b in prof], 18, face=True)
for s in SIDES:
    pole(iron, (.09 * w * s, y, z + w * .95), (.77 * w * s, y + h * .23, z + .73 * w), w * .15, w * .085)
    ball(fire, w * .38 * s, y - h * .015, z + w * .88, w * .17, h * .058, w * .10, n=6)
    sweep(rock, [(s * .147, 1.588, .416, .106), (s * .297, 1.556, .435, .081), (s * .398, 1.764, .392, .048), (s * .364, 1.869, .372, .004)], 6)
ball(skin if False else rock, 0, y, z - .056, w * 1.02, h * 1.015, w * .95)
ball(fire, 0, 1.392, .5, .138, .05, .1, n=10)
for k in (-1.5, -.5, .5, 1.5): pole(stone, (k * .062, 1.425, .588 - .018 * k * k), (k * .06, 1.375, .592 - .018 * k * k), .022, .004, 5)
use('jaw')
sweep(rock, [(-.215, 1.42, .4, .05, .052), (-.18, 1.345, .5, .064, .066), (-.085, 1.312, .585, .072, .072), (0, 1.302, .61, .078, .078), (.085, 1.312, .585, .072, .072), (.18, 1.345, .5, .064, .066), (.215, 1.42, .4, .05, .052)], 8)
ball(rock, 0, 1.31, .5, .16, .05, .12, n=9)
for k in (-1, 0, 1): pole(stone, (k * .075, 1.36, .6 - .02 * abs(k)), (k * .078, 1.418, .612 - .02 * abs(k)), .024, .003, 5)
# ---- the belfry, in the pieces it breaks into
use('basket'); box(oak, 0, 1.63, -.327, .616, .093, .268)
for i, (x, z) in enumerate(TUB):
    use(f'tub{i}')
    lathe(oak, x, z, [(1.65, .01), (1.65, .18), (2.048, .221), (2.056, .2), (1.76, .165), (1.755, .01)])
    for y in (1.723, 2.021): pole(bronze, (x, y, z), (x, y + .037, z), .219 if y > 2 else .19, .22 if y > 2 else .196, 10, caps=False)
    disc(seal, x, 1.89, z + .21, .064, .078)
for s in SIDES:
    use(f'post{s}'); pole(oak, (s * .371, 1.608, -.474), (s * .371, 2.619, -.474), .041)
    for i in range(10): use(f'link{min(2, i * 3 // 10)}{s}'); link(iron, s * .61, 1.956 - i * .113, -.221 + .036 * i, .053, .081, .022, i % 2)
use('roof'); box(oak, 0, 2.621, -.466, .456, .034, .327); pole(plate, (0, 2.649, -.463), (0, 2.964, -.463), .599, .02, 4); ball(gold, 0, 2.964, -.463, .068)
use('toll'); bell(0, 2.47, -.397, .158); pole(iron, (0, 2.6, -.397), (0, 2.63, -.397), .02); pole(hide, (0, 2.36, -.36), (0, 2.17, -.35), .011, n=5); ball(hide, 0, 2.16, -.35, .02, .028, n=5)
# ---- three Imps, whole ones: they climb out
for i, (x, z) in enumerate(TUB):
    r = f'rider{i}'
    use(r); ball(skin, x, 2.05, z, .098, .118, .08); ball(hide, x, 1.975, z, .09, .05, .078)
    use(r + 'head'); ball(imp, x, 2.195, z + .048, .114, .116, .104, 10, True); ball(gold, x, 2.3, z + .034, .113, .066, .106)
    for s in SIDES:
        pole(horn, (x + s * .063, 2.291, z + .044), (x + s * .146, 2.392, z), .037, .002)
        pole(skin, (x + s * .1, 2.19, z + .03), (x + s * .2, 2.235, z - .02), .034, .003, 5)
    for s in SIDES:
        a, b = A(*rig[f'{r}arm{s}'][1]), A(*rig[f'{r}fore{s}'][1]); c = b + A(s * .03, -.09, .045)
        use(f'{r}arm{s}'); pole(skin, a, b, .036, .03)
        use(f'{r}fore{s}'); pole(skin, b, c, .031, .026); ball(skin, *c, .038, n=6)
        a, b = A(*rig[f'{r}leg{s}'][1]), A(*rig[f'{r}shin{s}'][1]); c = b + A(s * .004, -.095, -.012)
        use(f'{r}leg{s}'); pole(skin, a, b, .046, .035)
        use(f'{r}shin{s}'); pole(skin, b, c, .034, .026); ball(iron, c[0], c[1] - .012, c[2] + .028, .036, .026, .062, n=6)
    use(r + 'tail'); sweep(skin, [(x, 1.965, z - .06, .024), (x + .02, 1.94, z - .15, .018), (x + .05, 2.0, z - .22, .013), (x + .06, 2.07, z - .22, .008)], 5); pole(skin, (x + .06, 2.06, z - .22), (x + .065, 2.13, z - .215), .03, .002, 4)

def finish():
    P, U, F = np.array(vs, 'f4'), np.array(uv, 'f4'), np.array(fs, 'i4')
    used = np.unique(F); remap = -np.ones(len(P), int); remap[used] = np.arange(len(used)); P, U, F = P[used], U[used], remap[F]
    # the plates on the front of the foot go with the toes, or they are pushed into the ground when the heel lifts
    for i in used:
        for t in ('1', '-1'):
            a = step(.2, .28, vs[i][2]); k = ws[i].get('foot' + t, 0) * a
            if k > .002 and vs[i][1] < .2: ws[i]['foot' + t] -= k; ws[i]['toe' + t] = ws[i].get('toe' + t, 0) + k
    W4, J4 = np.zeros((len(P), 4), 'f4'), np.zeros((len(P), 4), 'u2')
    for n, i in enumerate(used):
        top = sorted(((v, INDEX[k]) for k, v in ws[i].items() if v > .002), reverse=True)[:4]; s = sum(v for v, _ in top)
        for k, (v, j) in enumerate(top): W4[n, k], J4[n, k] = v / s, j
    a, b, c = (P[F[:, k]] for k in range(3)); fn = np.cross(b - a, c - a); good = np.linalg.norm(fn, axis=1) > 1e-10; F, fn = F[good], fn[good]
    # seams share their normals where two corners stand on the same spot and face the same way
    N = np.zeros_like(P, dtype=float)
    for k in range(3): np.add.at(N, F[:, k], fn)
    _, inv = np.unique(np.c_[P.round(5), J4[:, 0]], axis=0, return_inverse=True); inv = inv.ravel(); S = np.zeros((inv.max() + 1, 3)); np.add.at(S, inv, N); S = S[inv]
    n0 = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); n1 = S / np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-12)
    ok = (n0 * n1).sum(1) > .55; N = np.where(ok[:, None], n1, n0)
    return P, N.astype('f4'), U, F, J4, W4
if __name__ == '__main__':
    P, N, U, F, J, W = finish(); print(len(P), 'corners', len(F), 'triangles', len(rig), 'joints', P.min(0), P.max(0))
