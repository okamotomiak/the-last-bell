"""The Gargoyle's clips, as poses over time. What the numbers of a pose mean is in solve.py. 30 pictures a second, in place, facing +Z.
Where the motion was learned from is in README.md; nothing is traced."""
import numpy as np
from math import sin, cos, pi, tau, exp
from pathlib import Path
import solve as S
from mesh import I
FPS = 30; TAKES = np.load(Path(__file__).resolve().parent / 'takes.npz')
def pchip(ts, ys, t):
    ts = np.array(ts, float); ys = np.array(ys, float); n = len(ts)
    if n == 1: return ys[0]
    h = np.diff(ts); d = np.diff(ys) / h; m = np.zeros(n)
    for i in range(1, n - 1):
        if d[i - 1] * d[i] > 0: a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    i = int(np.clip(np.searchsorted(ts, t, 'right') - 1, 0, n - 2)); u = np.clip((t - ts[i]) / h[i], 0, 1)
    return (2*u**3 - 3*u*u + 1) * ys[i] + (u**3 - 2*u*u + u) * h[i] * m[i] + (3*u*u - 2*u**3) * ys[i+1] + (u**3 - u*u) * h[i] * m[i+1]
seg = lambda x, a, b: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, (x - a) / (b - a))))
def merge(*ds):
    o = {}
    for d in ds: o.update(d)
    return o
def mix(a, b, w): return {k: a.get(k, DEF.get(k, 0)) * (1 - w) + b.get(k, DEF.get(k, 0)) * w for k in {*a, *b} if k != 'take'}
DEF = {'open': 1, 'pr': 120, 'jaw': S.STAND['jaw']}
def keyed(keys):
    """Runs every number through its own keys, which need not name all of them."""
    for k in ('pr', 'jaw', 'tail', 'tw', 'tail2', 'tw2', 'ear', 'earo', 'bellz', 'roll'):       # what only some of the keys name starts from its usual place
        if any(k in d for _, d in keys): keys = [(keys[0][0], {k: DEF.get(k, 0), **keys[0][1]}), *keys[1:]]
    names = {k for _, d in keys for k in d}
    tr = {k: ([a for a, d in keys if k in d], [d[k] for a, d in keys if k in d]) for k in names}
    return lambda t: {k: float(pchip(*tr[k], t)) for k in names}
wings = lambda eA, eB, eC, sA, sB, sC, open=1., cup=0., wA=0, wB=0, wC=0: dict(eA=eA, eB=eB, eC=eC, sA=sA, sB=sB, sC=sC, open=open, cup=cup, wA=wA, wB=wB, wC=wC)
arms = lambda af, ao, at, el, hb=0, claw=10, cs=0: dict(af=af, ao=ao, at=at, el=el, hb=hb, claw=claw, cs=cs)
legs = lambda th, kn, ft, sp=4, tt=6, toe=0: dict(th=th, kn=kn, ft=ft, sp=sp, tt=tt, toe=toe)

# ---- wings ----
FOLD = wings(40, 70, 62, -40, -52, 14, .04, 4)            # shut fans behind the shoulders, wrists above them
HALF = wings(34, 44, 34, -36, -52, -18, .5, 6)             # lifted off the back, ready
WIDE = wings(16, 10, 12, 2, -34, -14, 1, 22)               # held open against the air
SWEPT = wings(26, 22, 14, 40, 6, -12, .14, 4)              # drawn in for the dive: elbows out, hands along his sides
def beat(p, amp=1., mid=6., fold=1.):
    """One wingbeat, highest at 0. The shoulder leads; elbow, wrist and finger ends come after it, so the wing goes down as a sheet that is full of air and
    comes up as a loose hand: the elbow draws in, the wrist drops behind it and the fan half shuts."""
    p %= 1; Dn = .53; q = .5 * p / Dn if p < Dn else .5 + .5 * (p - Dn) / (1 - Dn); c = lambda lag: cos(tau * (q - lag)); dn = lambda lag: sin(tau * (q - lag)); up = lambda lag: max(0, -dn(lag)) ** 1.2 * fold
    return dict(eA=mid + 42 * amp * c(0) + 8 * up(0), eB=mid - 3 + 46 * amp * c(.035) + 16 * up(.01), eC=mid - 4 + 48 * amp * c(.085) - 38 * up(.05),
                sA=2 - 9 * amp * dn(0) + 24 * up(0), sB=-34 - 6 * amp * dn(.02) - 20 * up(.02), sC=-14 - 8 * amp * dn(.05) + 13 * up(.06),
                wA=10 * amp * dn(0), wB=15 * amp * dn(.02), wC=20 * amp * dn(.05) - 10 * up(.06), open=1 - .46 * up(.09), cup=4 + 26 * amp * max(0, dn(.07)) - 34 * up(.12),
                cup2=8 * amp * max(0, dn(.05)), cup0=-12 * amp * max(0, dn(.05)))

# ---- on the ground ----
CROUCH = merge(FOLD, arms(20, 30, 4, 66, 8, 20), dict(stand=1, open=.04, up=-.115, ahead=-.03, pitch=16, waist=10, chest=14, gaze=8, fx=.045, fo=16, kn_out=10, bell=0))
def _take(name, x):
    n = len(TAKES[name + '.hips']); f = (x % 1) * n; i = int(f) % n; j = (i + 1) % n; w = f - int(f); out = {}
    for k in TAKES.files:
        a, b = k.split('.', 1)
        if a == name and b != 'speed': u, v = TAKES[k][i].astype(float), TAKES[k][j].astype(float); out[b] = S.slerp(u, v, w) if u.ndim == 2 else u * (1 - w) + v * w
    return out
LEG = S.THIGH + S.SHANK
def feet(m, stretch=1.25, wide=0.):
    """Where the take has his ankles, in his own size, the lowest of them on the ground."""
    d = {}
    for k, s, L in ('1', 1, 'L'), ('-1', -1, 'R'):
        a = (m['ankle' + k] + m['hips']) * LEG; d['fx' + L] = s * a[0] - S.REST[I['foot1']][0] + wide; d['fy' + L] = max(0, a[1] - .036); d['fz' + L] = a[2] * stretch
        f = m['foot' + k]; pitch = np.degrees(np.arctan2(-f[1, 2], np.hypot(f[0, 2], f[2, 2]))); down = 1 - seg(d['fy' + L], .06, .16); d['toe' + L] = -max(0, min(55, pitch - 4)) * down
    return d
def walk(p):
    m = _take('walk', p); w = tau * p; d = feet(m, 1.0, .19); t = {k: v for k, v in m.items() if v.ndim == 2 and not k.startswith(('hip', 'knee', 'neck'))}
    sway = cos(2 * w - .6)                                                # wings and bell ride a little behind the step
    return merge(FOLD, d, arms(24, 28, 4, 52, 6, 16), dict(take=t, stand=1, up=m['hips'][1] * LEG - S.REST[0][1] + .0, across=m['hips'][0] * .6, ahead=-.02, arms=.62, gaze=-14, pitch=2,
        eA=42 + 3.5 * sway, eB=72 + 5 * cos(2 * w - 1.1), eC=58 + 7 * cos(2 * w - 1.7), open=.07 + .03 * cos(2 * w - 2), cup=6 * cos(2 * w - 2.2), sAL=5 * sin(w), sAR=-5 * sin(w), eBL=5 * sin(w - .5), eBR=-5 * sin(w - .5),
        bell=9 * sin(2 * w - 1), bellz=10 * sin(w - .8), hb=8 + 8 * sin(2 * w - 1.2), claw=16 + 6 * sin(2 * w), tail=-4 + 7 * cos(2 * w - 1.2), tail2=8 * cos(2 * w - 2), tw=-11 * sin(w - .3), tw2=-9 * sin(w - 1.1), jaw=-11 + 3 * sin(2 * w - .8), ear=6 * sin(2 * w - 1.4)))
SQUARE = S.ry(-np.mean([np.arctan2(c[0, 2], c[2, 2]) for c in TAKES['idle.chest']]) * .85)
def idle(x):
    m = _take('idle', x); w = tau * x; br = sin(2 * w); t = {k: SQUARE @ m[k] for k in ('base', 'waist', 'chest', 'head', 'arm1', 'arm-1', 'elbow1', 'elbow-1')}
    stir = exp(-((x - .62) / .055) ** 2) + .6 * exp(-((x - .72) / .04) ** 2)       # once a round he shakes his wings straight
    return merge(CROUCH, dict(take=t, arms=.30, up=-.12 + .010 * br, ahead=-.01, across=m['hips'][0] * .5 - .02, pitch=7, waist=2, chest=3 - 1.5 * br, gaze=-10, fzL=.07, fzR=-.06, foL=14, foR=22, fxL=.03, fxR=.05,
        eA=43 + 2.5 * br + 9 * stir, eB=73 + 3 * sin(2 * w - .5) - 6 * stir, eC=59 + 4 * sin(2 * w - 1) - 14 * stir, open=.05 + .02 * br + .26 * stir, cup=4 - 12 * stir, sA=-44 - 2 * br, ao=31 + 2 * br, claw=22 + 9 * sin(w - 1), clawR=8 * sin(w), bell=4 * sin(2 * w - .6), jaw=-13 + 4 * br + 9 * stir, earL=14 * exp(-((x - .30) / .025) ** 2) - 8 * stir, earR=16 * exp(-((x - .36) / .02) ** 2) + 10 * exp(-((x - .42) / .02) ** 2) - 8 * stir,
        tail=3 * br, tw=9 * sin(w + .6), tw2=8 * sin(w - .3) + 5 * stir))
# ---- in the air ----
AIRARMS = arms(44, 30, 4, 74, 8, 24)                                          # claws drawn up under his chest
def flap(p):
    w = tau * p
    return merge(beat(p), AIRARMS, legs(2 + 6 * cos(w - 1.3), 22 + 9 * cos(w - 2.0), 42 + 9 * cos(w - 2.7), 5), dict(pitch=60 - 5 * sin(w - .5), waist=-5 - 5 * sin(w - .1), chest=-9 - 5 * sin(w - .2), gaze=4, up=.13 - .062 * cos(w - .85), ahead=.02 * sin(w - .6),
        af=52 + 7 * sin(w - 1), el=78 + 7 * sin(w - 1.5), knR=6, thR=-5, ftL=-4, bell=26 + 14 * sin(w - 1.6), tilt=-4, claw=24 + 5 * sin(w - 1.8), tail=-14 + 13 * sin(w - 1.2), tail2=12 * sin(w - 2.2), ear=22 + 6 * sin(w - 1), jaw=-14))
def hover(p):
    w = tau * p
    return merge(beat(p, 1.08, 4), arms(34, 24, 28, 66, 6, 24), legs(26 + 8 * cos(w - 1.4), 52 + 12 * cos(w - 2.1), 30 + 12 * cos(w - 2.8), 8, 12), dict(pitch=22 - 6 * sin(w - .6), tilt=-38, waist=6 - 4 * sin(w), chest=6 - 5 * sin(w), gaze=24, up=.04 - .07 * cos(w - .85), ahead=.03 * cos(w - .8),
        af=34 + 9 * sin(w - 1), el=66 + 9 * sin(w - 1.6), thR=-14, knR=14, bell=16 * sin(w - 1.4), tail=12 + 14 * sin(w - 1.2), tail2=13 * sin(w - 2.2), ear=8 + 6 * sin(w - 1), jaw=-10))
def glide(x):
    a, b, c = sin(tau * x), sin(2 * tau * x + .7), sin(3 * tau * x + 2)
    d = merge(wings(21, 15, 2, 0, -32, -12, 1, 14), AIRARMS, legs(-2 + 2 * b, 18 + 4 * a, 46 + 3 * c, 4), dict(pitch=66 + 1.5 * b, waist=-6, chest=-10 + a, gaze=6, up=.13 + .014 * a, roll=3.5 * a + 1.2 * c, bell=34 + 4 * c, tilt=-4, tail=-16 + 4 * b, tw=7 * a, tw2=6 * sin(tau * x - .7), ear=26 + 3 * c, jaw=-15))
    for s, k in ('L', 1), ('R', -1): d['eA' + s] = -2 * k * a; d['eC' + s] = -4 * k * sin(tau * x - .5) + 2 * c; d['cup' + s] = -6 * k * sin(tau * x - .8) + 3 * sin(4 * tau * x + k); d['wC' + s] = 5 * k * sin(tau * x + .5); d['cup1' + s] = 4 * sin(5 * tau * x + 2 * k); d['cup2' + s] = 4 * sin(4 * tau * x - k)
    return d
FLY = merge(flap(0), dict(tw=0, tw2=0, roll=0, yaw=0, twist=0, side=0))
DIVE = merge(SWEPT, arms(6, 20, 0, 30, -16, 20), legs(-6, 9, 60, 2, 2), dict(tail=-26, tail2=-10, ear=38, jaw=-15, pitch=100, waist=-3, chest=-7, gaze=40, up=.13, ahead=0, tilt=0, roll=0, bell=100, yaw=0, twist=0, side=0))
dive = keyed([(0, FLY), (.10, merge(beat(.30), dict(pitch=56, gaze=22, chest=4, af=44, el=64, th=26, kn=52, ft=30, up=.17))),             # one hard stroke tips him over
    (.24, merge(mix(beat(.62), SWEPT, .45), dict(pitch=80, gaze=36, chest=10, waist=6, th=30, kn=50, ft=44, up=.17, af=26))), (.38, merge(mix(beat(.8), SWEPT, .85), dict(pitch=98, gaze=40, chest=0, th=4, kn=20, up=.14))), (.46, merge(SWEPT, dict(pitch=103, sA=46))), (.55, DIVE)])
# The claws go in at 0.27: until then he throws his wings open and swings upright behind his feet, right hand drawn back over his shoulder.
# The recording keeps him over the other's head, so for the blow he drops from there to where claws and talons reach the chest, and climbs away again.
STRUCK = .27
strike = keyed([(0, DIVE),
    (.08, merge(wings(46, 40, 26, 6, -16, 6, .85, 14), dict(pitch=90, gaze=52, chest=-12, waist=-8, af=40, ao=34, el=60, afR=36, th=20, kn=44, ft=40, up=.08, twist=-14))),
    (.17, merge(wings(50, 48, 46, -4, -30, -12, 1, 34, -10, -14, -18), dict(pitch=56, gaze=46, chest=-16, waist=-12, af=84, ao=46, el=74, claw=-18, hb=-20, afR=66, aoR=6, elR=26, afL=10, th=62, kn=74, ft=10, toe=-26, up=-.06, twist=-34, side=-8, bell=60, jaw=2, tail=30, tail2=20, ear=30))),
    (.225, merge(wings(38, 40, 44, -9, -34, -14, 1, 38, -10, -14, -18), dict(pitch=42, gaze=44, chest=-4, waist=-4, af=96, ao=34, el=50, claw=-22, hb=-26, afR=16, aoR=0, elR=20, afL=8, th=88, kn=70, ft=-12, toe=-34, up=-.34, twist=-18, jaw=8))),
    (STRUCK, merge(wings(18, 24, 34, -14, -36, -16, 1, 40, -12, -16, -18), dict(pitch=42, gaze=46, chest=16, waist=8, af=84, ao=18, el=20, claw=10, hb=0, afR=0, aoR=0, elR=0, afL=0, th=86, kn=40, thR=-10, knR=16, ft=-8, toe=-20, up=-.62, twist=22, side=6, jaw=9, tail=38, tail2=-10))),
    (.34, merge(wings(-12, -6, 6, -12, -34, -12, 1, 30, 4, 6, 8), dict(pitch=52, gaze=44, chest=26, waist=16, af=40, ao=0, el=24, claw=58, hb=26, afR=-34, aoR=-10, elR=0, afL=28, elL=14, clawL=-60, th=60, kn=52, ft=26, toe=48, up=-.70, twist=46, side=10, bell=20, jaw=4, tail=10, tail2=-26))),       # the right hand is dragged down through him
    (.43, merge(wings(-38, -36, -26, -6, -36, -14, 1, 18, 8, 10, 12), dict(pitch=54, gaze=36, chest=16, waist=8, af=22, ao=8, el=40, claw=62, hb=20, afR=-26, aoR=-4, afL=-6, elL=0, clawL=-20, th=26, kn=62, ft=40, toe=30, up=-.52, twist=30, side=4, jaw=-12, tail=-20, tail2=-14))),                             # one deep stroke lifts him off
    (.56, merge(beat(.74, 1.1), dict(pitch=48, gaze=20, chest=-4, waist=-4, af=36, ao=18, el=66, claw=40, hb=14, afR=-8, aoR=0, afL=0, clawL=0, th=10, kn=48, ft=44, toe=0, up=-.24, twist=8, side=0, bell=34))),
    (.70, merge(beat(1., 1.1), dict(pitch=54, twist=0, up=-.02))), (.83, merge(beat(1.26, 1.08), dict(pitch=57, up=.15, kn=30))), (.96, merge(beat(1.55, 1.04), dict(pitch=62, up=.18))), (1.2, merge(FLY, {k: 0 for k in ('thR', 'knR', 'afR', 'aoR', 'elR', 'afL', 'elL', 'clawL')}, dict(thR=-5, knR=6, ftL=-4)))])
def flare(p):
    """Coming down: nearly upright, wings beating forward against the fall, feet reaching for the ground."""
    w = tau * p; b = beat(p, .92, 14, .8)
    return merge(b, arms(30, 34, 20, 50, 0, 8), legs(34 + 6 * cos(w - 1.4), 34 + 9 * cos(w - 2.1), 6 + 8 * cos(w - 2.8), 9, 12, -12), dict(pitch=6 - 6 * sin(w - .6), tilt=-46, waist=4, chest=6 - 5 * sin(w), gaze=30, up=.27 - .06 * cos(w - .85), af=30 + 9 * sin(w - 1), thR=-9, knR=8, bell=14 * sin(w - 1.4), tail=22 + 10 * sin(w - 1.2), tail2=9 * sin(w - 2.2), ear=6, jaw=-8))
STANDS = merge(CROUCH, dict(fzL=.07, fzR=-.06, foL=-2, foR=6, fxL=-.015, fxR=.005))
touch = keyed([(0, merge(flare(.35), dict(stand=0, across=0, fzL=.10, fzR=-.06, foL=-2, foR=6, fxL=.03, fxR=.05, fx=.045, fo=16, kn_out=16, ahead=0, tilt=-40, fp=0))),
    (.07, dict(stand=1, up=-.10, pitch=16, waist=8, chest=10, gaze=20, eA=0, eB=2, eC=10, cup=34)),
    (.17, merge(wings(-10, -18, -20, -18, -34, 8, .95, 26), dict(up=-.33, ahead=-.10, pitch=40, waist=16, chest=14, gaze=12, af=46, ao=30, el=22, claw=-6, hb=-24, tilt=-24, bell=-18, fxL=.045, fxR=.065, tail=-24, tail2=-18, jaw=3, ear=16))),    # deep into his knees, claws nearly on the ground
    (.32, merge(wings(8, 0, -8, -26, -42, 8, .85, 12), dict(up=-.29, ahead=-.09, pitch=36, af=36, el=40, gaze=2, tilt=-10, bell=10, tail=16, tail2=14, jaw=0))),
    (.52, merge(HALF, dict(up=-.16, ahead=-.04, pitch=22, waist=12, chest=14, tilt=0, af=24, ao=24, el=66, hb=4, claw=16, bell=-5, tail=-6, tail2=-6, jaw=-12, ear=0))), (.72, merge(FOLD, dict(eA=50, eB=66, open=.14, up=-.105, pitch=14, claw=24))), (.95, merge(STANDS, dict(tilt=0, tail=0, tail2=0, jaw=-13)))])
leave = keyed([(0, merge(HALF, dict(eA=52, eB=54, eC=46, sA=-24, open=.85, cup=-4), arms(26, 34, 4, 84, 6, 14), dict(stand=1, fp=0, up=-.17, ahead=-.02, pitch=34, waist=12, chest=10, gaze=-14, tilt=-30, th=52, kn=78, ft=8, sp=7, tt=10, toe=-22, across=0, fzL=.07, fzR=-.06, fo=16, fx=.045, bell=0, tail=-22, tail2=-10, ear=10))),
    (.05, dict(stand=1, up=.06, fp=26, fy=.09, toe=-26)),
    (.09, merge(wings(26, 34, 40, -8, -34, -14, 1, 36, 8, 12, 16), dict(stand=0, up=.42, pitch=26, chest=-4, waist=-2, gaze=-18, af=-12, el=22, th=4, kn=12, ft=56, toe=34, bell=-16, tail=26, tail2=18, jaw=2, ear=24))),        # legs thrown straight, first stroke
    (.20, merge(wings(-34, -30, -16, -4, -32, -12, 1, 28, 10, 14, 18), dict(up=.36, pitch=28, chest=-10, waist=-6, gaze=-12, af=-22, ao=20, el=26, th=-10, kn=10, ft=62, toe=20, tail=18, tail2=-12))),
    (.36, merge(beat(.8, 1.1), dict(up=.17, pitch=38, tilt=-18, af=24, el=58, th=16, kn=44, ft=44, toe=0, gaze=-6))), (.55, merge(FLY, dict(tilt=-4)))])
# ---- blows and work ----
SW = 1.0        # a blow on the ground; it lands at .55
swipe = keyed([(0, STANDS),
    (.16, dict(up=-.16, ahead=-.07, twist=-16, afR=6, aoR=20, elR=18, open=.10)),
    (.36, merge(wings(38, 50, 44, -40, -54, -18, .42, 4), dict(up=-.17, ahead=-.12, pitch=6, twist=-52, side=-8, chest=6, waist=2, gaze=4, afR=136, aoR=-10, atR=-69, elR=-54, hbR=-34, clawR=-34, afL=20, aoL=-4, elL=6, fzR=-.10, bell=8, tw=-22, tw2=-12, jaw=-6, ear=18))),       # weight back, claws up behind his head, wings half open
    (.46, dict(up=-.15, ahead=-.04, pitch=14, twist=-34, afR=160, aoR=-28, atR=-34, elR=-60, hbR=-40)),
    (.55, merge(wings(20, 30, 28, -32, -50, -20, .62, 14), dict(up=-.19, ahead=.07, pitch=30, twist=14, side=6, chest=20, waist=14, gaze=10, afR=126, aoR=-16, atR=8, elR=-48, hbR=-10, clawR=-8, afL=-16, aoL=10, fzR=.02, fyR=.02, fpR=20, toeR=-18, bell=-22, jaw=9, tw=6, tw2=-16))),
    (.66, dict(up=-.22, ahead=.10, pitch=36, twist=48, side=12, chest=22, waist=16, gaze=10, afR=62, aoR=-48, atR=14, elR=-10, hbR=26, clawR=36, afL=-28, aoL=16, fyR=0, fpR=30, toeR=-28, fzR=.0, tw=26, tw2=14, jaw=5)),     # carried through across his body
    (.80, merge(HALF, dict(up=-.17, ahead=.03, pitch=24, twist=28, side=4, afR=2, aoR=-12, elR=-4, hbR=8, clawR=20, afL=-8, aoL=4, fpR=12, toeR=-10, fzR=-.04, bell=8))), (SW, merge(STANDS, {k + s: 0 for k in ('af', 'ao', 'at', 'el', 'hb', 'claw') for s in 'LR'}, dict(twist=0, side=0, fpR=0, fyR=0, toeR=0, tw=0, tw2=0, jaw=-13, ear=0)))])
def ring(x):
    """At the bell: he hangs his weight on the rope, hand over hand, and it draws him up again."""
    w = tau * x; pull = .5 - .5 * cos(w - .5); late = .5 - .5 * cos(w - 1.1)
    return merge(FOLD, dict(stand=1, up=-.03 - .17 * pull, ahead=-.05 - .05 * pull, pitch=2 + 14 * pull, waist=2 + 12 * pull, chest=-10 + 24 * late, gaze=-34 + 40 * late, twist=10 * sin(w), side=4 * sin(w + .6), af=150 - 74 * pull, ao=15, at=5, el=24 + 64 * pull, hb=-8 + 12 * pull, claw=62, afL=14 * sin(w - .6), afR=-14 * sin(w - .6), elL=-10 * sin(w), elR=10 * sin(w),
        fzL=.10, fzR=-.08, fx=.05, fo=18, kn_out=14, fpL=0, eA=42 + 12 * late, eB=70 - 14 * late, eC=58 - 12 * late, open=.06 + .32 * late, cup=10 * sin(w - 1.4), bell=16 * sin(w - 1.2), jaw=-13 + 14 * pull, tail=-14 + 26 * late, tail2=10 * sin(w - 1.8), tw=8 * sin(w - .5)))
def climb(x):
    w = tau * x; a, b = sin(w), cos(w); d = merge(FOLD, dict(pitch=8, waist=4, chest=4, gaze=-24, up=.02 + .03 * sin(2 * w), side=8 * a, twist=-8 * a, ao=20, at=-4, sp=12, tt=24, eA=48, eB=78, bell=6 * a, tail=10, tw=-14 * a, tw2=-8 * sin(w - .8)))
    for s, k in ('L', 1), ('R', -1): d.update({'af' + s: 128 + 34 * k * a, 'el' + s: 42 - 30 * k * a, 'claw' + s: 46 - 26 * max(0, k * b), 'th' + s: 52 - 32 * k * a, 'kn' + s: 72 - 40 * k * a, 'ft' + s: 0 + 12 * k * a, 'eA' + s: 5 * k * a, 'open' + s: .05 * k * b})
    return d
def crawl(x):
    w = tau * x; a, b = sin(w), cos(w); d = merge(FOLD, dict(pitch=78, waist=6, chest=-10, gaze=-4, up=-.24 + .015 * cos(2 * w), side=7 * a, twist=6 * a, tilt=0, eA=34, eB=52, eC=46, ao=26, at=10, sp=20, tt=30, bell=60, tail=-20, tw=-12 * a, tw2=-9 * sin(w - .8)))
    for s, k in ('L', 1), ('R', -1): d.update({'af' + s: 98 + 24 * k * a, 'el' + s: 42 - 22 * k * a, 'hb' + s: -30 + 10 * k * a, 'th' + s: 68 - 26 * k * a, 'kn' + s: 98 - 20 * k * a, 'ft' + s: 26 + 10 * k * a, 'claw' + s: 10 + 12 * k * b})
    return d
# ---- dead ----
def falling(x):
    """Killed in the air he goes to stone from the hands inward: the limbs hardly move, only the glass still flutters, and he turns over slowly as he drops."""
    w = tau * x; a, b, c = sin(w), sin(2 * w + .8), sin(3 * w + 2)
    d = merge(wings(46, 58, 66, -4, -34, -4, .62, 26), arms(76, 38, 10, 62, -10, 44), legs(48, 74, 14, 9, 10, 20), dict(pitch=78 + 9 * a, roll=16 * sin(w - .9), waist=14, chest=10, gaze=64, up=.12, twist=-10, afR=-22, elR=18, thR=-26, knR=-18, bell=70 + 12 * b, tilt=0, jaw=3, tail=-10 + 8 * b, tw=8 * a, ear=20 + 8 * c))
    for s, k in ('L', 1), ('R', -1): d['eB' + s] = 5 * k * a; d['eC' + s] = 8 * k * sin(w - .7) + 7 * c; d['open' + s] = .10 * sin(2 * w + k); d['cup' + s] = 14 * sin(3 * w + 1.5 * k)
    return d
# fitted to the ground: brisket, chin, both hands, a knee and the feet bear on it
LIES = merge(dict(tail=-18, tail2=0, tw=14, tw2=8, ear=16, jaw=-6, pitch=89, roll=3, waist=-7, chest=-13, gaze=64, look=56, tip=20, up=-.345, ahead=0, twist=4, side=0, tilt=0, bell=183, bellz=28, toe=0),
    dict(af=23, ao=86, at=70, el=29, hb=-7, claw=28, pr=19, th=28, kn=26, sp=17, ft=75, tt=29),
    dict(afL=18, afR=-18, aoL=24, aoR=-24, atL=44, atR=-44, elL=14, elR=-14, hbL=8, hbR=-8, clawL=11, clawR=-10, prL=12, prR=-11, thL=-3, thR=2, knL=-18, knR=18, spL=-7, spR=8, ftL=8, ftR=-8, ttL=-28, ttR=27),
    wings(6, -8, -4, 12, -26, 4, .66, -6), dict(eAL=0, eBL=0, eCL=0, openL=.1, sAL=8, sBL=0, sCL=0, eAR=8, eBR=6, eCR=-6, openR=-.34, sAR=-14, sBR=8, sCR=22, cupL=0, cupR=0))
FLAT = {k: v for k, v in LIES.items() if k.rstrip('LR') in ('af', 'ao', 'at', 'el', 'hb', 'claw', 'pr')}       # his arms as he lies: out along the ground, not under him
land = keyed([(0, merge(falling(0), {k + s: 0 for k in ('sA', 'sB', 'sC', 'eA', 'af', 'el', 'th', 'kn', 'ao', 'sp', 'ft', 'at', 'hb', 'claw', 'pr', 'tt') for s in 'LR'}, dict(toe=20, look=0, tip=0, side=0, bellz=0, afR=-22, elR=18, thR=-26, knR=-18))),
    (.05, dict(pitch=80, up=-.24, gaze=50, waist=8, chest=6)), (.12, dict(FLAT, pitch=93, up=-.335, waist=-10, chest=-12, gaze=30, look=26, tip=10, th=-4, kn=52, ft=40, eA=34, eB=40, eC=44, open=.8, cup=-16, bell=80)),     # chest first; the legs whip over
    (.22, dict(pitch=80, up=-.29, waist=6, chest=4, gaze=52, look=40, th=2, kn=8, ft=56, eA=20, eB=16, eC=18, open=.9, cup=18, roll=9)), (.34, dict(FLAT, pitch=90, up=-.34, waist=-4, chest=-4, gaze=38, look=52, tip=14, kn=20, eA=4, eB=-6, eC=-2, cup=-10, open=.7, roll=3)),
    (.46, dict(pitch=87, up=-.33, eA=9, eB=-3, eC=3, cup=4, roll=5)), (.62, LIES), (1.2, LIES)])
felled = keyed([(0, merge(STANDS, {k + s: 0 for k in ('af', 'el', 'th', 'kn', 'ao', 'sp', 'ft', 'at', 'hb', 'claw', 'eA', 'eB', 'eC', 'sA', 'sB', 'sC', 'open', 'cup', 'pr', 'tt') for s in 'LR'}, dict(look=0, tip=0, bellz=0, th=30, kn=60, ft=30, sp=6, tt=8, fp=0, side=0, twist=0, tilt=0, roll=0))),
    (.10, merge(HALF, dict(up=-.10, ahead=-.08, pitch=-6, chest=-14, waist=-8, gaze=-26, tip=10, twist=18, af=40, ao=50, el=60, claw=-20, hb=-20, open=.72, bell=-20, jaw=9, ear=34, tail=26))),       # struck back
    (.30, merge(HALF, dict(up=-.20, ahead=-.06, pitch=10, chest=8, waist=8, gaze=22, twist=6, af=58, ao=26, el=92, claw=50, hb=20, open=.42, fp=10, bell=12, jaw=4, tail=-6))),                 # his hands come up and lock there
    (.52, dict(up=-.29, ahead=.10, pitch=24, chest=14, waist=12, gaze=40, fp=44, toe=-34, eA=30, eB=36, eC=30, open=.5, cup=10, stand=1)),                                   # his knees go
    (.64, dict(up=-.29, ahead=.16, pitch=34, gaze=36, look=10, stand=.75, th=20, kn=88, ft=50, toe=-10, eA=40, eB=44, eC=40)),
    (.86, merge(LIES, dict(up=-.27, ahead=.10, pitch=76, gaze=38, look=36, stand=0, th=8, kn=40, eA=34, eB=34, eC=40, open=.8, cup=-14, waist=4, chest=2, toe=0))),
    (.94, dict(pitch=91, up=-.345, waist=-5, chest=-6, look=50, kn=26, eA=24, eB=18, eC=24, cup=16)), (1.04, dict(pitch=85, up=-.325, kn=10, eA=8, eB=-4, eC=2, cup=-8)), (1.18, dict(pitch=89, eA=9, eB=-5, eC=0)), (1.34, LIES), (1.7, LIES)])
DOWN = {k + s: 0 for k in ('af', 'el', 'th', 'kn', 'ao', 'sp', 'ft', 'at', 'hb', 'claw', 'eA', 'eB', 'eC', 'sA', 'sB', 'sC', 'open', 'cup', 'pr', 'tt') for s in 'LR'}
fall = keyed([(0, merge(STANDS, DOWN, dict(look=0, tip=0, bellz=0, th=30, kn=60, ft=30, sp=6, tt=8, fp=0, side=0, twist=0, tilt=0, roll=0))),
    (.13, merge(wings(36, 40, 24, -20, -44, -16, .9, 10), dict(up=-.12, ahead=.10, pitch=34, waist=-6, chest=-10, gaze=-6, twist=-16, side=-10, af=64, ao=62, el=30, claw=-24, hb=-26, fp=26, toe=-20, fyR=.05, fpR=20, bell=-24, stand=1, jaw=8, ear=30, tail=-26))),      # shoved from behind: hands and wings fly out
    (.30, merge(wings(20, 26, 26, -8, -38, -12, 1, 26), dict(up=-.24, ahead=.22, pitch=62, waist=4, chest=-6, gaze=6, twist=4, side=0, af=112, ao=46, el=18, claw=-20, hb=-40, stand=.35, th=20, kn=62, ft=46, bell=30))),
    (.42, dict(up=-.27, ahead=.10, pitch=84, waist=4, chest=-4, gaze=26, look=20, tip=6, af=112, ao=70, el=62, stand=0, th=2, kn=54, ft=54, eA=22, eB=20, eC=26, cup=8)),
    (.52, dict(FLAT, up=-.345, ahead=.04, pitch=93, waist=-7, chest=-8, gaze=30, look=36, kn=46, eA=14, eB=4, eC=8, cup=-10)), (.62, dict(up=-.325, pitch=84, waist=3, chest=2, gaze=46, look=48, kn=4, eA=9, eB=0, eC=2, cup=8)), (.76, dict(pitch=90, up=-.345, kn=18)), (.9, merge(LIES, dict(stand=0)))])
rise = keyed([(0, merge(LIES, DOWN, {k: LIES.get(k, 0) for k in LIES if k[-1] in 'LR'}, dict(stand=0, fx=.045, fxL=0, fxR=0, fzL=.02, fzR=-.42, fp=70, toe=-40, fo=10, fyR=.0, fyL=0, kn_out=16))),
    (.16, merge(wings(26, 30, 24, -14, -40, -14, .8, 14), dict(up=-.27, ahead=-.06, pitch=66, waist=2, chest=-14, gaze=4, look=10, tip=0, af=72, ao=24, el=34, afR=0, elR=0, aoR=0, atL=0, atR=0, hbR=0, clawR=0, bellz=0, pr=120, hb=-46, claw=-8, th=36, kn=88, ft=30, thR=0, knR=0, ftR=0, spR=0, fyL=.10, bell=70))),        # hands under him, wings beat him up off the ground
    (.32, merge(wings(-6, -4, 6, -14, -40, -18, .9, 26), {k + s: 0 for k in ('eA', 'eB', 'eC', 'sA', 'sB', 'sC', 'open') for s in 'LR'}, dict(stand=1, up=-.30, ahead=-.12, pitch=52, waist=16, chest=8, gaze=2, look=0, af=54, el=26, fzL=.08, fzR=-.30, fpL=-60, fpR=0, fp=60, fyL=0, toeL=32, toe=-34))),      # one foot under him
    (.50, merge(HALF, dict(up=-.22, ahead=-.04, pitch=32, waist=14, chest=14, gaze=4, af=34, el=56, hb=-6, claw=14, fp=30, fpL=-30, toe=-20, toeL=20, fzR=-.16))), (.72, merge(STANDS, dict(jaw=-13, ear=0, tail=0, tail2=0, tw=0, tw2=0, fp=0, fpL=0, toe=0, toeL=0, twist=0, look=0, roll=0)))])
hit = keyed([(0, STANDS), (.07, dict(chest=-12, waist=-10, twist=20, side=-10, gaze=-8, look=-18, tip=12, af=36, ao=34, el=88, claw=44, up=-.15, ahead=-.06, eA=56, eB=60, open=.30, cup=-10, bell=26, jaw=9, ear=34, tail=20, tw=-14)), (.18, dict(chest=22, waist=14, twist=6, gaze=18, look=-6, el=84, eA=46, open=.18, up=-.17, bell=-16, jaw=-4, tail=-10, tw=6)), (.42, merge(STANDS, dict(jaw=-13, ear=0, tail=0, tw=0, twist=0, side=0, look=0, tip=0)))])
CLIPS = {   # name: seconds, whether it goes round, what, pictures a second. A blow lands at .55 of Strike and at .27 s of Rake.
    'Idle': (3.2, True, lambda t: idle(t / 3.2), 15), 'Walk': (40 / 30, True, lambda t: walk(t * 30 / 40), 30), 'TakeOff': (.55, False, leave, 30), 'Flap': (17 / 30, True, lambda t: flap(t * 30 / 17), 30), 'Hover': (17 / 30, True, lambda t: hover(t * 30 / 17), 30), 'Flare': (17 / 30, True, lambda t: flare(t * 30 / 17), 30), 'Glide': (3., True, lambda t: glide(t / 3), 15),
    'Dive': (.55, False, dive, 30), 'Rake': (1.2, False, strike, 30), 'Touch': (.95, False, touch, 30), 'Strike': (SW, False, swipe, 30), 'Ring': (43 / 30, True, lambda t: ring(t * 30 / 43), 30), 'Climb': (1., True, climb, 20), 'Crawl': (1.2, True, lambda t: crawl(t / 1.2), 20),
    'Hit': (.42, False, hit, 30), 'Fall': (.9, False, fall, 30), 'Rise': (.72, False, rise, 30), 'Drop': (1.2, True, lambda t: falling(t / 1.2), 20), 'Crash': (1.2, False, land, 30), 'Death': (1.7, False, felled, 30)}
