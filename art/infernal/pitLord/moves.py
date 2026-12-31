"""What the Pit Lord does, as key poses. Lengths in his own units: he is drawn 1.75 times this size."""
from motion import *

HIT = .55
F = (0, 0, 1)
GUARD = dict(px=0, py=-.09, pz=0, prx=4, pry=14, prz=0, sx=6, sy=4, sz=0, cx=6, cy=6, cz=0, nx=-6, ny=-10, hx=-4, hy=-12,
    rx=-.25, rz=-.2, rh=0, ryaw=-24, rheel=0, lx=.2, lz=.2, lh=0, lyaw=6, lheel=0,
    ax=-.24, ay=.98, az=.36, slide=0, two=1, ls=-.44, fold=.34, wup=0, wback=0, office=0)
GA = ((-.42, .82, .24), F)
def g(**k): return {**GUARD, **k}

def slam():
    T = 94/60; h = T*HIT
    keys = {0: GUARD,
        .16: dict(py=-.15, prx=8, pry=4, cy=-4, cx=12, sx=10, fold=.4, wup=-4, hx=-8, ax=-.34, ay=.88, az=.3, slide=0),
        .30: dict(lh=0, lz=.2, lheel=18, rheel=0),
        .44: dict(px=-.05, py=-.03, pz=-.09, prx=-7, pry=-14, sx=-8, sy=-7, cx=-12, cy=-12, cz=-5, nx=3, ny=14, hx=2, hy=14, lh=.14, lz=.27, lheel=-8,
            ax=-.36, ay=1.56, az=.22, slide=.18, fold=.02, wup=9, wback=14, office=8),
        .60: dict(px=-.04, py=-.0, pz=-.05, prx=-9, pry=-15, sx=-10, sy=-8, cx=-16, cy=-13, cz=-6, nx=7, ny=14, hx=4, hy=14, lh=.16, lz=.4, lheel=-14,
            ax=-.38, ay=1.7, az=.24, slide=.24, fold=0, wup=13, wback=20, rheel=6),
        .74: dict(px=.0, py=-.09, pz=.12, prx=8, pry=0, sx=6, sy=0, cx=6, cy=0, cz=0, nx=0, ny=2, hx=-4, hy=2, lh=0, lz=.5, lheel=-4, rheel=20,
            ax=-0.22, ay=1.62, az=0.6, slide=0.0, fold=.06, wup=6, wback=2, ls=-0.44),
        .80: dict(ay=1.2, az=0.84, ax=-0.32, slide=-0.18),
        h: dict(px=.03, py=-.37, pz=0.01, prx=23, pry=2, sx=15, sy=0, cx=12.5, cy=-2, cz=2, nx=-12, ny=-3, hx=-14, hy=-4, lh=0, lz=.5, lheel=0, rheel=40,
            ax=-0.38, ay=0.39, az=0.84, slide=-0.34, ls=-0.7, fold=.4, wup=-3, wback=-4, office=-22),
        h+.09: dict(px=.03, py=-.395, pz=0.015, prx=23.5, sx=15.5, cx=13.5, nx=-14, hx=-15, ay=0.385, az=0.845, fold=.46, wup=-3, wback=0, office=6),
        h+.24: dict(px=.02, py=-.37, pz=0.01, prx=22.5, sx=15, cx=12.5, nx=-13, hx=-12, ay=0.395, az=0.84, rheel=38, lz=.5, lh=0, lheel=0, office=0, slide=-0.34, ls=-0.7),
        h+.45: dict(px=0, py=-.17, pz=0.07, prx=12.5, pry=12, sx=8.4, cx=8, cy=6, nx=-10, hx=-8, rheel=10, lh=.07, lz=.34, lheel=8, ax=-0.09, ay=1.0, az=0.76, slide=-0.03, fold=.42, wup=0, ls=-0.41),
        T: GUARD}
    ax = {0: GA, .16: ((-.5, .8, .3), (.1, 0, 1)), .30: ((-.42, .9, 0), F), .44: ((-.3, .86, -.42), (0, .5, .86)), .60: ((-.36, .3, -.88), (0, .95, .3)),
        .70: ((-.16, .97, .16), (0, -.16, .98)), .79: ((-.04, .55, .84), (0, -.84, .55)), h: ((0.2, -0.44, 0.95), (0, -.97, -.2)), h+.09: ((0.2, -0.45, 0.95), (0, -.97, -.21)),
        h+.24: ((0.2, -0.44, 0.95), (0, -.97, -.2)), h+.45: ((-0.35, 0.11, 0.95), (.1, -.99, .12)), T-.1: ((-.42, .72, .4), (0, -.35, .9)), T: GA}
    return Clip('Strike', T, keys, axe=ax, hit=h)

def backslam():
    """The next blow comes round over the left shoulder, on the other foot."""
    T = 94/60; h = T*HIT
    keys = {0: GUARD,
        .15: dict(py=-.14, pry=20, cy=12, cx=12, sx=9, hx=-8, hy=-16, ax=-.12, ay=.92, az=.42, slide=0, fold=.4, wup=-4),
        .28: dict(rheel=22, rz=-.2, rh=0),
        .44: dict(px=.05, py=-.04, pz=-.06, prx=-5, pry=26, sx=-7, sy=9, cx=-10, cy=18, cz=6, nx=2, ny=-20, hx=2, hy=-20, rh=.13, rz=.02, rheel=10, ryaw=-14,
            ax=.26, ay=1.47, az=.42, slide=.2, ls=-.2, fold=.02, wup=9, wback=14, office=8, epx=-.2, epy=-1, epz=.3),
        .60: dict(px=.05, py=-.02, pz=-.0, prx=-7, pry=28, sx=-9, sy=10, cx=-13, cy=20, cz=7, nx=5, ny=-22, hx=3, hy=-22, rh=.16, rz=.32, rheel=-12,
            ax=.3, ay=1.52, az=.4, slide=.24, ls=-.2, fold=0, wup=13, wback=20, lheel=5),
        .74: dict(px=.0, py=-.1, pz=.16, prx=8, pry=6, sx=6, sy=2, cx=6, cy=4, cz=2, nx=0, ny=-8, hx=-4, hy=-4, rh=0, rz=.48, rheel=-4, lheel=20, lz=.12,
            ax=0.02, ay=1.5, az=0.62, slide=0.0, fold=.06, wup=6, wback=2, epx=-.9, epy=-.6, epz=-.15, ls=-0.4),
        .80: dict(ay=1.2, az=0.84, ax=-0.24, slide=-0.16),
        h: dict(px=-.03, py=-.37, pz=0.13, prx=20, pry=-9, sx=13.4, sy=-3, cx=18, cy=-4, cz=-3, nx=-12, ny=6, hx=-14, hy=8, rh=0, rz=.48, rheel=0, ryaw=-8, lheel=42, lz=.1,
            ax=-0.42, ay=0.5, az=0.81, slide=-0.31, ls=-0.71, fold=.4, wup=-3, wback=-4, office=-22),
        h+.09: dict(py=-.385, prx=20.5, sx=14, cx=18.5, nx=-14, hx=-15, ay=0.495, fold=.46, wup=-3, wback=0, office=6),
        h+.24: dict(px=-.03, py=-.36, pz=.12, prx=19.5, pry=-9, sx=13.4, cx=17.5, nx=-13, hx=-12, ay=0.505, az=0.805, rz=.48, rh=0, rheel=0, lheel=40, lz=.1, office=0, slide=-0.31, ls=-0.71),
        h+.45: dict(px=0, py=-.16, pz=0.07, prx=12.5, pry=4, sx=8.4, cx=8, nx=-10, hx=-8, rh=.09, rz=.16, rheel=10, lheel=8, lz=.18, ax=-0.09, ay=1.0, az=0.76, fold=.42, wup=0, slide=-0.03, ls=-0.41),
        T: GUARD}
    ax = {0: GA, .15: ((-.1, .92, .36), (0, -.36, .93)), .30: ((.24, .95, .1), F), .44: ((.36, .86, -.32), (.1, .35, .93)), .60: ((.34, .78, -.52), (.1, .5, .86)),
        .70: ((.24, .95, .16), (0, -.16, .98)), .79: ((.1, .55, .84), (0, -.84, .55)), h: ((0.27, -0.53, 0.95), (0, -.97, -.2)), h+.09: ((0.27, -0.54, 0.95), (0, -.97, -.21)),
        h+.24: ((0.27, -0.53, 0.95), (0, -.97, -.2)), h+.45: ((-0.35, 0.11, 0.95), (.1, -.99, .12)), T-.1: ((-.4, .72, .4), (0, -.35, .9)), T: GA}
    return Clip('Strike2', T, keys, axe=ax, hit=h)

def chop():
    """Side on to the wall, the edge swung round into it like a woodcutter's."""
    T = 92/60; h = T*HIT
    S = g(pry=-8, sy=-2, cy=-2, ny=6, hy=6, rx=-.27, rz=-.16, ryaw=-46, lx=.22, lz=.2, lyaw=-4, ax=-.26, ay=.86, az=.42, slide=.1, ls=-.55, fold=.42)
    keys = {0: S,
        .16: dict(py=-.13, pry=-16, cy=-8, slide=.12, ax=-.38, ay=.8, az=.3),
        .50: dict(px=-.09, py=-.17, pz=-.09, prx=8, pry=-36, sx=8, sy=-16, cx=9, cy=-24, cz=-6, nx=-8, ny=34, hx=-6, hy=30, lheel=22, lh=0, lz=.2, rheel=0,
            ax=-.62, ay=1.02, az=.02, slide=.3, fold=.4, wup=4, wback=-8, office=6),
        .62: dict(px=-.09, py=-.18, pz=-.07, pry=-40, sy=-18, cy=-27, ny=38, hy=32, lheel=6, lh=.05, lz=.26, ax=-.62, ay=1.03, az=-.02, slide=.32, fold=.36, wback=-8, wup=6, two=1),
        .74: dict(px=-.01, py=-.17, pz=.05, prx=6, pry=-12, sx=7, sy=-6, cx=7, cy=-8, cz=0, ny=16, hy=12, lheel=0, rheel=16, lz=.36, lh=0, ax=-.42, ay=.94, az=.4, slide=.14, fold=.3, wback=-4, wup=0, two=0, gx=0.42, gy=0.95, gz=0.45),
        h: dict(px=.05, py=-.23, pz=0.04, prx=13, pry=20.5, sx=11, sy=9, cx=11, cy=12, cz=4, nx=-5, ny=-14, hx=-6, hy=-16, rheel=34, lz=.36, ax=-0.48, ay=0.73, az=0.5, slide=-0.16, ls=-.42, fold=.32, wup=-8, wback=-6, office=-12, two=0, gx=0.5, gy=0.92, gz=0.4),
        h+.07: dict(px=.05, py=-.24, pz=0.04, pry=21.5, cy=13, ax=-0.48, ay=0.725, az=0.505, fold=.38, wup=-6, office=5, slide=-0.16, two=0, gx=0.5, gy=0.88, gz=0.4),
        h+.22: dict(px=.05, py=-.24, pz=0.04, pry=20.5, cy=11, cx=10, hx=-8, ax=-0.48, ay=0.73, az=0.5, rheel=32, lz=.36, lh=0, office=0, slide=-0.16, two=0, gx=0.5, gy=0.92, gz=0.4),
        h+.36: dict(px=-.02, py=-.17, pz=-.02, prx=2, pry=7, sx=4, sy=2, cx=4, cy=2, ny=0, hy=0, rheel=8, lz=.26, lh=.04, ax=-0.38, ay=0.95, az=0.69, slide=-0.13, fold=.42, wup=0, ls=-0.38, two=1),
        T: S}
    # the haft's line, then where the seal looks: the edge is opposite to it
    ax = {0: ((-.34, .62, .7), (-.6, -.7, .35)), .2: ((-.75, .55, .36), (-.4, -.8, .2)), .50: ((-.76, .4, -.52), (.3, -.5, -.8)), .62: ((-.72, .36, -.6), (.4, -.4, -.8)),
        .70: ((-.95, .22, .1), (-.1, -.1, -1)), .78: ((-.75, .02, .66), (-.66, 0, -.75)), h: ((0.28, -0.08, 0.95), (-.93, .1, -.33)), h+.07: ((0.28, -0.08, 0.95), (-.93, .1, -.33)),
        h+.22: ((0.28, -0.08, 0.95), (-.93, .1, -.33)), h+.36: ((-0.32, 0.08, 0.95), (-.93, -.1, -.3)), T-.12: ((-.34, .5, .78), (-.8, -.5, .1)), T: ((-.34, .62, .7), (-.6, -.7, .35))}
    c = Clip('Chop', T, keys, axe=ax, hit=h, edge=True); return c

STAFF = ((.0, 1, .02), F)
STAND = dict(px=.02, py=-.045, pz=-.0, prx=1, pry=-4, sx=3, cx=4, cy=2, nx=-2, hx=-2, rx=-.23, rz=-.03, ryaw=-20, lx=.24, lz=.07, lyaw=16,
    ax=-.6, ay=.84, az=.3, slide=.3, two=0, ls=-.5, gx=.54, gy=.75, gz=.12, ghz=0, fold=.5)
def stand():
    """Leans on the planted axe, breathing slowly, and looks over the field."""
    T = 6.4; keys = {0: STAND}
    for i, t in enumerate((0, T/2)):
        keys.setdefault(t+1.1, {}).update(cx=1, sx=1, py=-.034, fold=.44, wup=2, gy=.765, gx=.555, nx=-1)
        if t: keys.setdefault(t, {}).update(cx=4, sx=3, py=-.047, fold=.5, wup=0, gy=.75, gx=.54, nx=-2)
    for t, y, x in ((0, 0, -2), (.9, 0, -2), (1.7, 24, -3), (2.9, 26, -1), (3.9, -22, -4), (5.3, -24, -1), (5.9, -3, -2)): keys.setdefault(t, {}).update(hy=y*.65, ny=y*.4, hx=x)
    for t, x, r in ((0, .02, 0), (1.6, .035, 1.2), (3.2, .0, -.6), (4.6, -.035, -1.6)): keys.setdefault(t, {}).update(px=x, prz=r, cz=-r*1.3, pry=-4+r)
    return Clip('Idle', T, keys, loop=True, axe={0: STAFF}, sharp=False)

STRIDE = 1.3  # two steps, in his units
def walk():
    """A slow march: the axe goes down like a crosier with every left foot."""
    T = 1.6; n = 16; duty = .62; keys = {}
    def track(name, f, m=n):
        for i in range(m): keys.setdefault(round(i*T/m, 4), {})[name] = f(i/m)
    def step(ph):  # 0: the heel lands; returns z, lift, heel
        ph %= 1; half = STRIDE*duty/2
        if ph < duty:
            z = half-ph*STRIDE; k = ph/duty
            heel = -16*max(0, 1-k/.14) if k < .14 else 34*max(0, (k-.68)/.32)**1.4
            return z, 0, heel
        k = (ph-duty)/(1-duty); e = k*k*(3-2*k)
        z = -half+(2*half)*e+0; lift = .13*sin(pi*min(1, k*1.05))**1.0*(1-.25*k); heel = 34*(1-k)**1.5*1.0+(-16)*k**2
        return z, lift, heel
    from math import sin, pi, cos
    m = 48
    for tag, off in (('l', 0.), ('r', .5)):
        for q, name in enumerate(('z', 'h', 'heel')): track(tag+name, lambda p: step(p-off)[q], m)
    w = 2*pi
    track('py', lambda p: -.085-.026*cos(2*w*(p-.06)), 24); track('px', lambda p: .05*sin(w*(p-.06)), 24)
    track('pry', lambda p: -9*cos(w*p)); track('prz', lambda p: -3.4*sin(w*(p-.02))); track('prx', lambda p: 5+1.5*cos(2*w*(p-.1)))
    track('sy', lambda p: 5*cos(w*p)); track('cy', lambda p: 9*cos(w*(p-.03))); track('cz', lambda p: 3.6*sin(w*(p-.05))); track('cx', lambda p: 4+2*cos(2*w*(p-.16)))
    track('ny', lambda p: -3*cos(w*p)); track('hy', lambda p: -3*cos(w*(p-.03))); track('hx', lambda p: -5-2*cos(2*w*(p-.2))); track('hz', lambda p: -1.5*sin(w*p))
    # The free arm swings from the shoulder against its own leg.
    track('gz', lambda p: .1-.27*cos(w*(p-.03))); track('gy', lambda p: .765+.05*abs(cos(w*(p-.03)))+.03*max(0, -cos(w*p))); track('gx', lambda p: .535+.03*sin(w*p))
    track('fold', lambda p: .52-.045*cos(2*w*(p-.12))); track('wup', lambda p: 3*cos(2*w*(p-.2)))
    # The butt stands still on the ground from .02 to .6 of the stride, then swings forward.
    a, b = .0, .58; axe = {}
    zb = lambda p: (.62-(p-a)*STRIDE) if p <= b else (.62-(b-a)*STRIDE)+((b-a)*STRIDE)*(lambda k: k*k*(3-2*k))((p-b)/(1-b))
    L = .83
    for i in range(m):
        p = i/m; hz = .33-.13*(p/b) if p <= b else .2+.13*(lambda k: k*k*(3-2*k))((p-b)/(1-b))
        lift = 0 if p <= b else .13*sin(pi*(p-b)/(1-b))
        z = zb(p); dy = (L*L-(hz-z)**2-.0004)**.5; t = round(p*T, 4)
        keys.setdefault(t, {}).update(ax=-.6, ay=lift+dy+.012, az=hz, slide=.27); axe[t] = ((-.02, dy, hz-z), F)
    return Clip('Walk', T, keys, loop=True, axe=axe, base={**STAND, 'rx': -.19, 'lx': .19, 'ryaw': -9, 'lyaw': 9, 'px': 0, 'pz': .03, 'epy': -.3}, stride=STRIDE)

def roar():
    """Gathers himself, throws the axe up and the wings wide, then drives the butt into the ground."""
    T = 3.4; up = dict(px=0, py=-.02, pz=.02, prx=-5, pry=6, sx=-7, sy=4, cx=-11, cy=6, nx=-3, ny=-6, hx=-7, hy=-6, rz=-.06, lz=.12, ax=-.62, ay=1.86, az=.12, slide=0,
        gx=.86, gy=1.3, gz=.12, ghx=0, elx=.3, ely=-1, elz=-.5, epx=-.8, epy=-.3, epz=-.5, fold=-.02, wup=16, wback=4, office=10)
    keys = {0: STAND, .28: dict(py=-.08, prx=5, sx=8, cx=8),
        .62: dict(px=0, py=-.19, pz=-.02, prx=12, pry=-6, sx=16, cx=16, cy=-2, nx=6, ny=0, hx=10, hy=0, ax=-.54, ay=1.02, az=.36, slide=.06, gx=.42, gy=.95, gz=.4, elx=.9, ely=-.2, elz=-.4, fold=.72, wup=-6, wback=0, rz=-.06, lz=.12, office=-14),
        1.02: up, 1.2: dict(cx=-13, hx=-10, sx=-8, fold=-.08, wup=19, ay=1.88), 1.4: dict(cx=-12, hx=-6, hz=2.5, fold=0, wup=15, prz=.6), 1.6: dict(cx=-13, hx=-10, hz=-2.5, fold=-.06, wup=18, prz=-.6),
        1.8: dict(cx=-12, hx=-6, hz=2.5, fold=-.01, wup=15, prz=.5), 2.0: {**up, 'cx': -12, 'hz': 0, 'prz': 0},
        2.34: dict(px=.02, py=-.12, pz=.0, prx=6, pry=-4, sx=9, cx=9, cy=0, nx=-4, ny=0, hx=-8, hy=0, ax=-.6, ay=.84, az=.34, slide=.12, gx=.6, gy=.86, gz=.24, elx=.9, ely=-.6, elz=-.15, epx=-.9, epy=-.6, epz=-.15, fold=.24, wup=-10, wback=6, office=-8),
        2.6: dict(py=-.1, prx=5, sx=7, cx=8, fold=.34, wup=-4, ay=.84), T: STAND}
    return Clip('Roar', T, keys, axe={0: STAFF, .62: ((.12, .97, .2), F), 1.02: ((-.18, .97, -.12), F), 2.0: ((-.18, .97, -.12), F), 2.3: STAFF, T: STAFF})

def flinch():
    """Only what differs from its first picture is used, on top of whatever he does."""
    T = .7; keys = {0: STAND, .09: dict(prx=-5, pry=8, sx=-7, sy=5, cx=-11, cy=9, cz=4, nx=6, hx=13, hy=-8, hz=5, py=-.05, fold=.3, wup=7), .2: dict(prx=-3, sx=-3, cx=-3, cy=7, hx=9, fold=.36, wup=4),
        .38: dict(prx=3, pry=-2, sx=6, sy=0, cx=8, cy=3, cz=1, nx=0, hx=2, hy=0, hz=0, py=-.07, fold=.56, wup=-2), T: STAND}
    return Clip('Hit', T, keys, axe={0: STAFF})

PRONE = dict(px=0, py=-.6, pz=.84, prx=88, pry=0, prz=3, sx=-3, sy=2, sz=3, cx=-4, cy=4, cz=3, nx=-10, ny=10, hx=-12, hy=34, hz=0, kd=1, wl=0,
    rx=-.27, rz=-.2, rh=0, ryaw=-24, rheel=104, lx=.33, lz=-.1, lh=0, lyaw=30, lheel=100,
    ax=-.62, ay=.13, az=1.42, slide=.05, two=0, gx=.6, gy=.12, gz=1.72, epx=-1, epy=.25, epz=0, elx=1, ely=.25, elz=0, fold=.16, wback=-36, wup=-12, office=8)
PA = ((-.18, .05, .98), (-.98, .1, -.18))
KNEEL = dict(px=.0, py=-.44, pz=.06, prx=14, pry=-6, prz=-3, sx=12, sy=-3, cx=12, cy=-4, cz=-4, nx=4, ny=0, hx=14, hy=6, kd=.35, wl=.6,
    rx=-.25, rz=-.52, rh=0, ryaw=-14, rheel=74, lx=.25, lz=.26, lh=0, lyaw=12, lheel=0, ax=-.56, ay=.84, az=.44, slide=.17, gx=.4, gy=.62, gz=.5, fold=.6, wup=-6, wback=0)
def topple(keys, axe, a, b):
    """From his knees at `a` to flat on his face at `b`."""
    d = b-a
    keys[a+.5*d] = dict(py=-.45, pz=.34, prx=46, sx=8, cx=6, nx=-6, hx=-10, kd=.7, lz=.16, lheel=28, rz=-.42, rheel=84, ax=-.62, ay=.52, az=.98, gx=.52, gy=.42, gz=1.12, fold=.3, wup=10, wl=.5, epx=-1, epy=-.2, elx=1, ely=-.2, epz=0, elz=0)
    keys[b] = {**PRONE, 'fold': .02, 'wup': 6, 'wback': -14, 'py': -.62}
    keys[b+.1] = dict(py=-.585, sx=-6, cx=-7, hx=-16, wback=-30, wup=-4, prx=87)
    keys[b+.24] = dict(py=-.6, sx=-3, cx=-4, hx=-12, prx=88)
    keys[b+.42] = PRONE
    axe[a+.5*d] = ((-.12, .62, .76), (-.4, -.6, .6)); axe[b-.02] = PA; axe[b+.42] = PA
    return Clip
def fall():
    keys = {0: STAND, .1: dict(prx=-6, sx=-8, cx=-12, cz=4, nx=4, hx=10, py=-.07, fold=.2, wup=8, gx=.72, gy=1.0, gz=.1), .36: KNEEL}
    axe = {0: STAFF, .36: ((-.06, .98, .16), F)}; topple(keys, axe, .36, .74)
    return Clip('Fall', 1.2, keys, axe=axe)
def death():
    """Down on one knee, held up by the axe for a breath, then over it."""
    keys = {0: STAND, .13: dict(prx=-8, sx=-11, cx=-16, cy=8, cz=5, nx=2, hx=8, py=-.06, fold=.05, wup=13, gx=.82, gy=1.12, gz=.05), .34: dict(rz=-.2, rh=.05, rheel=30),
        .58: KNEEL, .74: dict(cx=17, sx=15, hx=20, py=-.46), .98: dict(cx=9, sx=9, hx=-8, hy=0, nx=-6, fold=.5, wup=0), 1.2: dict(cx=15, sx=14, hx=20, nx=6, py=-.46, fold=.64, wup=-8)}
    axe = {0: STAFF, .58: ((-.06, .98, .16), F), 1.2: ((-.06, .98, .18), F)}; topple(keys, axe, 1.24, 1.74); keys[1.24] = {k: v for k, v in KNEEL.items() if k not in ('cx', 'sx', 'hx', 'nx', 'fold', 'wup')}
    return Clip('Death', 2.2, keys, axe=axe)
def rise():
    T = 1.; keys = {0: PRONE, .28: dict(py=-.5, pz=.5, prx=56, sx=0, cx=-6, nx=-12, hx=-18, hy=0, kd=.8, lz=.2, lx=.27, lh=.05, lheel=40, lyaw=14, rz=-.36, rheel=88, gx=.5, gy=.13, gz=1.22, ax=-.6, ay=.36, az=1.1, fold=.4, wback=-8, wl=.5, wup=4, epy=-.1, ely=-.1),
        .56: {**KNEEL, 'hx': -6, 'nx': -6, 'lz': .24}, .8: dict(py=-.2, pz=.04, prx=10, sx=8, cx=8, kd=0, rz=-.26, rh=.03, rheel=30, lz=.16), T: STAND}
    return Clip('Rise', T, keys, axe={0: PA, .28: ((-.1, .5, .86), (-.5, -.6, .4)), .56: ((-.06, .98, .16), F), T: STAFF})

def climb():
    """Hauls himself up broken stone: the axe bites above him, the free hand pulls."""
    T = 1.6; b = dict(elx=1, ely=-.35, elz=-.1, py=-.1, pz=.04, prx=14, sx=9, cx=9, nx=-14, hx=-14, fold=.6, rx=-.24, lx=.24, ryaw=-14, lyaw=14, two=0)
    lo, hi = dict(z=-.12, h=0), dict(z=.26, h=.34)
    keys = {0: {**b, **dict(lz=.26, lh=.34, lheel=0, rz=-.12, rh=0, rheel=30, px=.05, prz=5, pry=8, cy=-10, ax=-.44, ay=1.28, az=.5, gx=.42, gy=.92, gz=.44)},
        .4: dict(lz=.08, lh=.17, lheel=0, rz=.06, rh=.3, rheel=16, py=-.06, px=.05, prz=2, ax=-.45, ay=1.06, az=.49, gx=.4, gy=1.24, gz=.62, fold=.52),
        .8: dict(lz=-.12, lh=0, lheel=30, rz=.26, rh=.34, rheel=0, py=-.1, px=-.05, prz=-5, pry=-8, cy=10, ax=-.44, ay=.86, az=.46, gx=.36, gy=1.42, gz=.66, fold=.6),
        1.2: dict(lz=.06, lh=.3, lheel=16, rz=.08, rh=.17, rheel=0, py=-.06, px=-.05, prz=-2, ax=-.46, ay=1.18, az=.38, gx=.4, gy=1.16, gz=.56, fold=.52)}
    return Clip('Climb', T, keys, loop=True, sharp=False, axe={0: ((.05, .8, .6), (0, -.6, .8)), .4: ((.03, .8, .6), (0, -.6, .8)), .8: ((0, .85, .53), (0, -.53, .85)), 1.2: ((0, .95, .3), (0, -.3, .95))})

def bell():
    """Reaches up for the rope, and brings his weight down on it."""
    T = 2.; keys = {0: {**STAND, **dict(gx=.12, gy=1.86, gz=.46, elx=.9, ely=-.2, elz=.1, cx=-8, sx=-5, cz=4, hx=-24, nx=-10, cy=-12, py=-.02, fold=.34, wup=6)},
        .3: dict(gy=1.88, cx=-9), .58: dict(gx=.17, gy=1.46, gz=.6), .85: dict(gx=.14, gy=.98, gz=.46, cx=16, sx=14, prx=8, hx=-6, nx=-4, cy=-4, cz=0, py=-.2, fold=.6, wup=-6), 1.0: dict(gy=.95, cx=17, py=-.21), 1.6: dict(gx=.12, gy=1.6, gz=.48, cx=0, sx=2, prx=1, py=-.06, hx=-18, fold=.42, wup=2)}
    return Clip('Ring', T, keys, loop=True, axe={0: STAFF})

def grab():
    """Stoops, takes hold with the free hand and heaves it up against his chest."""
    T = 130/60; keys = {0: STAND, .5: dict(py=-.36, pz=-.06, prx=26, sx=20, cx=20, cy=-10, nx=-6, hx=-6, gx=.2, gy=.34, gz=.6, lz=.2, rz=-.14, rheel=20, ax=-.62, ay=.84, az=.36, slide=.2, fold=.62, elx=1, ely=.1, elz=0),
        .8: dict(py=-.38, gy=.27, gz=.6, cx=22, cy=-14, slide=.18), 1.1: dict(py=-.36, gy=.29, cx=21, cy=-13, slide=.18), 1.55: dict(py=-.1, pz=0, prx=0, sx=0, cx=-2, cy=2, hx=8, nx=6, gx=.16, gy=1.06, gz=.42, elx=.9, ely=-.4, elz=0, rheel=0, fold=.4, ax=-.6, ay=.84, az=.3, slide=.3),
        1.8: dict(gx=.16, gy=1.04, gz=.4, cx=0, hx=6), T: STAND}
    return Clip('Repair', T, keys, axe={0: STAFF, .6: ((-.05, .98, -.1), F), 1.1: ((-.05, .98, -.1), F), 1.55: STAFF})
ALL = [stand, walk, slam, backslam, chop, roar, flinch, fall, rise, death, climb, bell, grab]
