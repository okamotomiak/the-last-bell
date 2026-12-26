"""The ten clips of the harpy, by key poses. Angles in degrees, metres, seconds; 30 pictures a second, in place.
pitch: how far her trunk is raised, 0 flat on the air, 90 upright. roll: over to her right. up, ahead: where the middle of her body is. chest: bent forward. gaze: where her face points, 0 ahead, below 0 down.
Legs hang along the trunk at 0 and stick straight out in front of it at 90: th thigh, sh shin, pd foot; sp apart. curl: how far the claws are closed.
Wings, joint by joint A shoulder to D tip: e up, s back, w the trailing edge up. tilt turns the way they beat against the trunk. An L or an R at the end is one side only.
What it was taken from: see README.md."""
import numpy as np
from math import sin, cos, pi, tau, exp
FPS = 30
def pchip(ts, ys, t):
    ts = np.array(ts, float); ys = np.array(ys, float); n = len(ts)
    if n == 1: return ys[0]
    h = np.diff(ts); d = np.diff(ys) / h; m = np.zeros(n)
    for i in range(1, n - 1):
        if d[i - 1] * d[i] > 0: a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    i = int(np.clip(np.searchsorted(ts, t, 'right') - 1, 0, n - 2)); u = np.clip((t - ts[i]) / h[i], 0, 1)
    return (2*u**3 - 3*u*u + 1) * ys[i] + (u**3 - 2*u*u + u) * h[i] * m[i] + (3*u*u - 2*u**3) * ys[i+1] + (u**3 - u*u) * h[i] * m[i+1]
seg = lambda x, a, b: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, (x - a) / (b - a))))

def beat(p, amp=1., mid=8., fold=1.):
    """One wingbeat, wings highest at 0. The way down takes a little over half of it. The shoulder leads, elbow, wrist and tip come after it; on the way up elbow and wrist close, the elbow first."""
    p %= 1; D = .54; q = .5 * p / D if p < D else .5 + .5 * (p - D) / (1 - D); c = lambda lag: cos(tau * (q - lag)); down = sin(tau * q)
    up = lambda lag: max(0, -sin(tau * (q - lag))) ** 1.25 * fold
    return dict(eA=mid + 44 * amp * c(0) + 6 * up(0), eB=mid - 4 + 44 * amp * c(.035) + 10 * up(.0) , eC=mid - 6 + 42 * amp * c(.085) - 30 * up(.05), eD=mid - 4 + 44 * amp * c(.15) - 34 * up(.09) + 4,
                sA=2 + 11 * amp * c(.0) + 18 * up(0), sB=-6 + 8 * amp * c(.04) - 26 * up(.0), sC=12 + 8 * amp * c(.08) + 50 * up(.05), sD=20 + 9 * amp * c(.12) + 62 * up(.09),
                wA=13 * amp * down, wB=17 * amp * down, wC=22 * amp * down, wD=25 * amp * down)
def merge(*ds):
    o = {}
    for d in ds: o.update(d)
    return o
def mix(a, b, w): return {k: a.get(k, 0) * (1 - w) + b.get(k, 0) * w for k in {*a, *b}}
legs = lambda th, sh, pd, sp=4, curl=25: dict(th=th, sh=sh, pd=pd, sp=sp, curl=curl)

# ---- in the air ----
def flap(p):
    w = tau * p
    return merge(beat(p), legs(15 + 7 * cos(w - 1.2), -8 + 10 * cos(w - 1.9), 4 + 14 * cos(w - 2.6), curl=38), dict(pitch=16 + 3.2 * sin(w - .5), chest=-6 - 3 * sin(w - .1), gaze=-7, up=-.075 * cos(w - .75), ahead=.02 * sin(w - .6), thR=-3, shR=2, skirt=7 * cos(w - 2.2)))
def hover(p):
    w = tau * p; b = beat(p, 1.12, 4)
    return merge(b, legs(28 + 7 * cos(w - 1.4), 8 + 11 * cos(w - 2.1), 20 + 14 * cos(w - 2.8), curl=22), dict(pitch=70 + 4 * sin(w - .6), tilt=30, chest=4 - 4 * sin(w), gaze=-28, up=-.065 * cos(w - .75), ahead=.02 * cos(w - .8), thR=-5 + 5 * sin(w), shR=-2 + 8 * sin(w - .6), pdR=8 * sin(w - 1.2), skirt=9 * cos(w - 2.3)))
def glide(t):
    a, b, c = sin(pi * t), sin(tau * t + .7), sin(3 * pi * t + 2)      # two seconds round
    d = dict(eA=17, eB=12, eC=-4, eD=4, sA=-4, sB=-14, sC=14, sD=24, wA=-3, wB=-2, wC=0, wD=3, pitch=14 + 1.2 * b, chest=-5 + .6 * a, gaze=-10, up=.018 * a, roll=5 * a + 1.6 * c, skirt=6 * b)
    d.update(legs(8 + 3 * b, -9 + 5 * c, -2 + 7 * a, curl=40))
    for s, k in ('L', 1), ('R', -1): d['eA' + s] = -2.2 * k * a + .8 * b; d['eC' + s] = -4 * k * sin(pi * t - .5) + 2.5 * c; d['eD' + s] = -7 * k * sin(pi * t - .8) + 5 * sin(3 * pi * t + 1.2); d['wC' + s] = 5 * k * sin(pi * t + .5); d['wD' + s] = 6 * k * sin(pi * t + .3); d['sC' + s] = 2.5 * k * b
    return d
def carry(p):
    w = tau * p; b = beat(p, 1.36, 10, 1.1)
    return merge(b, legs(56 + 6 * cos(w - 1.7), 55 + 5 * cos(w - 2.0), 62 + 4 * cos(w - 2.3), 3, 88), dict(pitch=37 + 9 * sin(w - .55), chest=-2 - 12 * sin(w - .1), gaze=-4 + 9 * sin(w - 1), up=-.02 - .13 * cos(w - .8), ahead=.12 + .045 * sin(w - .5), skirt=13 * cos(w - 2.2)))
FOLDED = dict(eA=15, eB=6, eC=4, eD=2, sA=62, sB=22, sC=80, sD=86, wA=0, wB=0, wC=4, wD=5)          # drawn in: elbow out, hand back along her side
DIVING = merge(FOLDED, legs(4, -3, -5, 0, 60), dict(pitch=-50, chest=-7, gaze=-40, up=0, ahead=0, tilt=0, skirt=0, roll=0, thR=-3, shR=2))
SPREAD = dict(eA=20, eB=14, eC=14, eD=24, sA=-12, sB=-16, sC=4, sD=10, wA=-20, wB=-22, wC=-24, wD=-20)   # held open against the air
FLY = merge(flap(0), dict(tilt=0, roll=0))
def keyed(keys):
    """Runs every number through its own keys."""
    names = {k for _, d in keys for k in d}
    def at(t): return {k: float(pchip([a for a, d in keys if k in d], [d[k] for a, d in keys if k in d], t)) for k in names}
    return at
dive = keyed([(0, FLY),
    (.13, merge(beat(.30), dict(pitch=14, gaze=-18, up=.03, chest=6, th=30, sh=4, pd=10))),              # one hard stroke tips her over
    (.25, merge(mix(beat(.6), FOLDED, .3), dict(pitch=-12, gaze=-26, chest=8, th=26, sh=-4, pd=-6, up=.05))),
    (.40, merge(mix(beat(.8, fold=.6), FOLDED, .8), dict(pitch=-48, gaze=-38, chest=-4, th=9, sh=-8, pd=-10, up=.02))),
    (.5, merge(FOLDED, dict(sA=66, pitch=-54, gaze=-42, chest=-9))), (.6, DIVING)])
grab = keyed([(0, DIVING),
    (.12, dict(pitch=-32, gaze=-36, chest=2, th=34, sh=-6, pd=-4, curl=30, eA=36, eB=24, eC=18, eD=10, sA=26, sB=-8, sC=46, sD=58, skirt=4)),
    (.27, merge(SPREAD, dict(eA=52, eB=48, eC=42, eD=44, sA=10, sB=-6, sC=18, sD=24, pitch=14, gaze=-36, chest=8, th=70, sh=24, pd=26, curl=8, sp=7, up=.03, skirt=-14))),   # knees up, wings thrown open
    (.42, merge(SPREAD, dict(eA=22, eB=22, eC=26, eD=38, sA=-14, sB=-16, sC=0, sD=4, pitch=50, gaze=-42, chest=14, th=98, sh=70, pd=74, curl=0, sp=9, up=.07, skirt=-26))),   # the first braking stroke, legs swing through
    (.54, merge(SPREAD, dict(eA=-8, eB=-10, eC=-4, eD=10, sA=-24, sB=-22, sC=-2, sD=2, pitch=66, gaze=-48, th=98, sh=88, pd=96, curl=-14, sp=10, up=.09))),
    (.66, dict(eA=34, eB=22, eC=4, eD=-6, sA=6, sB=-28, sC=36, sD=48, wA=0, wB=0, wC=-6, wD=-8, pitch=67, gaze=-55, chest=18, th=96, sh=91, pd=102, curl=-20, up=.04, skirt=-30)),   # wings back up for the next
    (.74, dict(eA=50, eB=46, eC=36, eD=24, sA=8, sB=-12, sC=18, sD=26, pitch=65, gaze=-60, sp=6, th=91, sh=88, pd=96, curl=-8)),
    (.8, dict(eA=52, eB=50, eC=46, eD=42, sA=8, sB=-4, sC=16, sD=22, wA=-4, wB=-4, wC=-4, wD=-4, pitch=59, gaze=-60, chest=16, sp=2, th=84, sh=82, pd=84, curl=84, up=-.02, roll=0, tilt=8, skirt=-22))])
rake = keyed([(0, FLY),
    (.10, merge(SPREAD, dict(eA=44, eB=40, eC=36, eD=36, sA=18, sB=2, sC=26, sD=34, pitch=14, gaze=-30, chest=6, th=58, sh=-12, pd=-10, curl=15, up=0))),    # knees drawn up
    (.23, merge(SPREAD, dict(eA=46, eB=46, eC=44, eD=46, sA=12, sB=-4, sC=14, sD=20, pitch=24, gaze=-44, chest=12, th=92, sh=24, pd=16, curl=-14, sp=6, up=.05, thR=-5, shR=-8, pdR=-8, skirt=-16))),
    (.33, dict(eA=24, eB=30, eC=38, eD=50, pitch=46, gaze=-52, chest=18, th=106, sh=98, pd=100, curl=-24, thR=-8, shR=-16, pdR=-18)),
    (.385, merge(SPREAD, dict(eA=4, eB=10, eC=20, eD=36, sA=-6, sB=-12, sC=6, sD=12, pitch=50, gaze=-60, chest=20, th=90, sh=85, pd=82, curl=6, sp=6, up=-.08, thR=-6, shR=-10, pdR=-12, skirt=-26))),   # the claws go in
    (.46, dict(eA=-22, eB=-22, eC=-14, eD=4, sA=-10, sB=-12, sC=6, sD=12, wA=4, wB=6, wC=8, wD=10, pitch=42, gaze=-56, chest=20, th=66, sh=36, pd=20, curl=72, thR=6, shR=8, pdR=10, up=-.05, roll=5)),    # and are dragged through
    (.55, merge(mix(beat(.5), beat(.6), .5), dict(pitch=24, gaze=-34, chest=-4, th=24, sh=-20, pd=-34, curl=74, thR=8, shR=10, pdR=8, up=.03, roll=6, skirt=12))),
    (.63, merge(beat(.78), dict(pitch=18, gaze=-12, chest=-8, th=10, sh=-20, pd=-14, curl=50, thR=0, shR=4, pdR=0, sp=4, up=-.02, roll=2))),
    (.7, merge(FLY, dict(thR=-3, shR=2, pdR=0)))])
CARRYING = merge(carry(.1), dict(tilt=0, roll=0))
def robbed(t):
    d = _robbed(t); k = seg(t, .04, .16) * (1 - seg(t, .55, .85))         # wings and legs go every way, each to a time of its own
    for s, o, f in ('L', 0, 2.7), ('R', 2.1, 2.2):
        a = tau * f * t + o; d['eB' + s] = d.get('eB' + s, 0) + 22 * k * sin(a); d['eC' + s] = d.get('eC' + s, 0) + 34 * k * sin(a - .8); d['eD' + s] = d.get('eD' + s, 0) + 38 * k * sin(a - 1.5); d['sC' + s] = d.get('sC' + s, 0) + 20 * k * cos(a - .5)
        d['th' + s] = d.get('th' + s, 0) + 26 * k * sin(a * .8 + 1); d['sh' + s] = d.get('sh' + s, 0) + 34 * k * sin(a * .8 + .2); d['pd' + s] = d.get('pd' + s, 0) + 30 * k * sin(a * .8 - .6)
    return d
Z = {k + s: 0 for k in ('eA', 'eB', 'eC', 'eD', 'sA', 'sB', 'sC', 'sD') for s in 'LR'}
_robbed = keyed([(0, merge(CARRYING, Z, dict(yaw=0, roll=0))),
    (.07, dict(pitch=8, chest=34, gaze=-62, up=-.12, roll=30, yaw=6, th=62, sh=58, pd=64, curl=30, eAL=16, eAR=-26, sAL=8, sAR=22, eA=32, eB=30, eC=30, eD=34, sC=20, sD=24, skirt=10)),       # struck from above on her right side; the catch tears out of her claws
    (.20, dict(pitch=-8, chest=26, gaze=-34, up=-.12, roll=92, yaw=16, th=66, sh=6, pd=20, curl=-10, eAL=30, eAR=-34, eA=34, eB=28, eC=16, eD=8, sA=26, sB=4, sC=44, sD=52, wA=0, wB=0, wC=0, wD=0, sp=14, skirt=-24)),
    (.36, dict(pitch=-14, chest=16, gaze=-20, up=-.16, roll=190, yaw=10, th=58, sh=-10, pd=0, curl=0, eAL=10, eAR=-8, eA=44, eB=36, eC=18, eD=8, sA=30, sB=0, sC=50, sD=60, sp=16, skirt=-10)),   # on her back
    (.52, dict(pitch=2, chest=-6, gaze=-14, up=-.15, roll=286, yaw=0, th=40, sh=0, pd=6, eAL=-10, eAR=26, eA=36, eB=26, eC=16, eD=14, sA=12, sB=-10, sC=28, sD=36, sp=12)),       # the upper wing reaches over first and catches the air
    (.66, merge(SPREAD, dict(eA=34, eB=34, eC=34, eD=44, sA=-6, sB=-10, sC=8, sD=12, pitch=26, chest=-10, gaze=-16, up=-.10, roll=350, yaw=-4, th=34, sh=20, pd=26, curl=0, eAL=0, eAR=6, sAL=0, sAR=0, skirt=16))),
    (.80, dict(eA=-36, eB=-36, eC=-26, eD=-6, sA=-14, sB=-16, sC=0, sD=4, wA=8, wB=10, wC=10, wD=8, pitch=36, chest=4, gaze=-18, up=-.07, roll=370, yaw=-2, th=22, sh=-4, pd=8, curl=20, sp=8, eAL=14, eAR=-8, skirt=-6)),   # one deep stroke holds her
    (.90, merge(beat(.76, 1.15), dict(pitch=32, chest=-2, gaze=-10, up=-.02, eAL=-8, eAR=8, roll=356, th=16, sh=-12, pd=0, curl=32))),
    (1., merge(FLY, Z, dict(roll=360, yaw=0)))])

# ---- dead ----
def falling(t):
    w = tau * t; d = dict(pitch=-14 + 13 * sin(w + .4), roll=20 * sin(w), yaw=8 * sin(w - 1), chest=16 + 8 * sin(w - 1), gaze=-52 + 13 * sin(w - 1.4), headroll=16 + 20 * sin(w - 1.2), up=0, ahead=0, skirt=-38 + 14 * sin(2 * w), tilt=0, sp=8)
    d.update(th=0, sh=0, pd=0, curl=35, thL=26 + 12 * sin(w - .7), shL=-52 + 18 * sin(w - 1.5), pdL=-22 + 22 * sin(w - 2.3), thR=-4 + 12 * sin(w + 1.3), shR=-34 + 16 * sin(w + .5), pdR=-74 + 20 * sin(w - .3))
    for s, o in ('L', 0.), ('R', 2.0):
        f = lambda lag, n: sin(n * w + o - lag)
        d['eA' + s] = 42 + 9 * f(0, 1) + (5 if s == 'L' else -6); d['eB' + s] = 62 + 12 * f(.7, 1); d['eC' + s] = 76 + 13 * f(1.3, 1) + 11 * f(0, 3); d['eD' + s] = 84 + 13 * f(1.9, 1) + 20 * f(.9, 3)
        d['sA' + s] = 26; d['sB' + s] = 4 + 10 * f(.4, 1); d['sC' + s] = 48 + 14 * f(1, 1); d['sD' + s] = 62 + 16 * f(1.7, 2)
        for j, a in zip('ABCD', (3, 8, 14, 20)): d['w' + j + s] = a * f(.5, 2)
    return d
LYING = dict(pitch=4, roll=74, chest=10, gaze=-28, headroll=0, skirt=6, th=34, sh=-34, pd=-20, curl=48, sp=2, spL=-30, thL=0, shL=0, pdL=0, thR=-26, shR=26, pdR=10)
def land(t):
    """She comes down on her right side: chest first, then hips, legs and the head; the wing under her is spread flat, the upper one stands a moment and crumples over her back."""
    a = falling(0); base = keyed([(0, {**a, 'spL': 0}),
        (.07, dict(pitch=-3, roll=34, chest=2, gaze=-20, headroll=20, th=6, sh=-30, pd=-40, spL=0, skirt=-20)),
        (.16, dict(pitch=6, roll=62, chest=22, gaze=-62, headroll=30, th=44, sh=-6, pd=6, spL=6, thL=6, shL=0, pdL=0, thR=-20, shR=16, pdR=6, skirt=26)),
        (.27, dict(pitch=5, roll=80, chest=16, gaze=-44, headroll=18, th=48, sh=-12, pd=-6, spL=-34, skirt=14)),
        (.40, dict(pitch=4, roll=70, chest=9, gaze=-24, headroll=4, th=36, sh=-30, pd=-22, skirt=4)),
        (.58, dict(pitch=4, roll=75, chest=11, gaze=-30, headroll=0, th=33, sh=-35, pd=-21, skirt=6)),
        (.8, LYING), (1.2, LYING)])
    return base(t)
CLIPS = {  # name: seconds, whether it goes round, what
    'Flap': (13 / 30, True, lambda t: flap(t * 30 / 13)), 'Hover': (13 / 30, True, lambda t: hover(t * 30 / 13)), 'Glide': (2., True, glide), 'Dive': (.6, False, dive), 'Grab': (.8, False, grab),
    'Carry': (17 / 30, True, lambda t: carry(t * 30 / 17)), 'Rake': (.7, False, rake), 'Robbed': (1., False, robbed), 'Death_Fall': (1., True, falling), 'Death_Land': (1.2, False, land)}
