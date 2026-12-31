"""Every move of the Infernal Golem and its three riders."""
from core import *
from math import sin, cos, pi
from mesh import TUB, step
Pose.front = {}
ANK = {s: A(s * .313, .13, .005) for s in SIDES}
BASE = dict(px=0, py=0, pz=0, by=0, bp=0, br=0, sy=0, sp=0, sr=0, hy=0, hp=0, hr=0, jaw=2, Lc=0, Rc=0,
    Lf=(0, 0, 0), Rf=(0, 0, 0), Lfp=0, Rfp=0, Lfy=8, Rfy=-8, Ltoe=0, Rtoe=0, Lk=.12, Rk=.12,
    Lw=(.74, .8, .22), Rw=(-.74, .8, .22), Le=(1, -.1, -.7), Re=(-1, -.1, -.7), Ld=(.0, -.9, .4), Rd=(0, -.9, .4), Ln=(-1, 0, 0), Rn=(1, 0, 0), Lg=.45, Rg=.45, Lm=0, Rm=0)
def man(c, p=None):
    """Channels to a pose. Wrists are given on the chest (m = 0) or on the ground's own axes (m = 1)."""
    c = {**BASE, **c}; p = p or Pose()
    p.o['base'] = A(c['px'], c['py'], c['pz']); p.q['base'] = eu(c['bp'], c['by'], c['br'])
    p.q['spine'] = eu(c['sp'] * .45, c['sy'] * .45, c['sr'] * .45); p.q['chest'] = eu(c['sp'] * .55, c['sy'] * .55, c['sr'] * .55)
    p.q['neck'] = eu(c['hp'] * .4, c['hy'] * .4, c['hr'] * .4); p.q['head'] = eu(c['hp'] * .6, c['hy'] * .6, c['hr'] * .6); p.q['jaw'] = eu(c['jaw'])
    for s, k in ((1, 'L'), (-1, 'R')):
        t = str(s); p.q['clav' + t] = ax((0, 0, 1), s * c[k + 'c'])
        p.leg(s, ANK[s] + c[k + 'f'], c[k + 'fp'], c[k + 'fy'], 0, c[k + 'toe'], c[k + 'k'])
        m = c[k + 'm']; Q = p.turn('chest'); f = lambda v, pt=False: (1 - m) * (p.at('chest', v) if pt else qr(Q, np.asarray(v, float))) + m * np.asarray(v, float)
        p.arm(s, f(c[k + 'w'], True) + A(0, c.get(k + 'u', 0), 0), f(c[k + 'e']), f(c[k + 'd']), f(c[k + 'n'])); p.fist(s, c[k + 'g'])
    return p
# ---- riders. Places are given from the middle of their own tub's column, in the belfry's axes.
def limb(p, a, b, end, to, pole):
    P = p.at(a); l1 = np.linalg.norm(REST[b] - REST[a]); l2 = np.linalg.norm(end - REST[b]); v = to - P; d = np.linalg.norm(v); d = min(max(d, abs(l1 - l2) * 1.1), (l1 + l2) * .99); v = unit(v)
    n = pole - v * (pole @ v); n = unit(n if np.linalg.norm(n) > 1e-6 else A(0, 0, 1)); x = (l1*l1 - l2*l2 + d*d) / (2*d); B = P + v * x + n * max(l1*l1 - x*x, 0) ** .5; p.aim(a, between(REST[b] - REST[a], B - P)); p.aim(b, between(end - REST[b], P + v * d - B))
RIM = {s: A(s * .135, 2.075, .165) for s in SIDES}
def rider(p, i, up=0, at=(0, 0, 0), yaw=0, pitch=0, roll=0, hy=0, hp=0, hr=0, L=None, R=None, legs=None, tail=0):
    """One Imp in its tub: hands on the rim unless they are told to go elsewhere."""
    r = f'rider{i}'; x, z = TUB[i]; O = A(x, 0, z); p.o[r] = np.asarray(at, float) + A(0, up, 0); p.q[r] = eu(pitch, yaw, roll); p.q[r + 'head'] = eu(hp, hy, hr); p.q[r + 'tail'] = eu(0, tail)
    for s, to in ((1, L), (-1, R)):
        e = REST[f'{r}fore{s}'] + A(s * .03, -.09, .045); g = p.at('basket', O + (RIM[s] if to is None else to)); limb(p, f'{r}arm{s}', f'{r}fore{s}', e, g, qr(p.turn(r), A(s, -.6, -.3)))
        e = REST[f'{r}shin{s}'] + A(s * .004, -.095, -.012); g = p.at('basket', O + (A(s * .06, 1.775, 0) if legs is None else legs[s])); limb(p, f'{r}leg{s}', f'{r}shin{s}', e, g, qr(p.turn(r), A(s * .3, 0, 1)))
def wob(t, *w): return sum(a * sin(2 * pi * (n * t + f)) for a, n, f in w)
def crew(p, t, mode='idle', skip=()):
    for i in range(3):
        if i in skip: continue
        f = i * .37
        if mode == 'idle':
            look = [wob(t, (28, 1, f), (16, 2, .3)), wob(t, (34, 1, .55), (12, 3, 0)), wob(t, (30, 1, .2), (14, 2, .6))][i]
            b = max(0, sin(2 * pi * (2 * t + f))) ** 3; h = dict(up=.012 + .02 * b, pitch=6 + wob(t, (3, 1, f)), hy=look, hp=-6 + wob(t, (6, 2, f)), hr=wob(t, (7, 1, f + .2)), yaw=look * .25, tail=wob(t, (25, 3, f)))
            if i == 1: k = step(.1, .2, t) * (1 - step(.52, .62, t)); q = abs(sin(2 * pi * 5 * t)); h['L'] = RIM[1] * (1 - k) + k * A(.12, 2.1 + .1 * q, .19)  # drums on the rim
            if i == 2: k = step(.55, .65, t) * (1 - step(.86, .96, t)); h['R'] = RIM[-1] * (1 - k) + k * A(-.2, 2.33, .2); h['hy'] = h['hy'] * (1 - k) + 5 * k; h['up'] += .05 * k  # shades its eyes
        elif mode == 'walk':
            h = dict(up=-.02 + .018 * abs(sin(2 * pi * (t + .02 * i))), pitch=7 + wob(t, (4, 2, f)), roll=wob(t, (7, 1, .25 + .05 * i)), hr=wob(t, (9, 1, .72 + .05 * i)), hp=-8 + wob(t, (6, 2, .1 + f)), hy=[8, -14, 13][i] + wob(t, (8, 1, f)), tail=wob(t, (20, 2, f)))
        elif mode == 'cling':
            h = dict(up=-.09, pitch=14, hp=-22, hy=wob(t, (12, 4, f)), hr=wob(t, (10, 5, f)), tail=wob(t, (40, 5, f)))
        elif mode == 'fight':
            q = max(0, sin(2 * pi * (3 * t + f))); h = dict(up=.02 + .035 * q, pitch=8, hp=-4, hy=[0, -10, 10][i], hr=wob(t, (9, 3, f)), tail=wob(t, (30, 3, f)))
            if i != 0: s = 1 if i == 1 else -1; h['L' if s > 0 else 'R'] = A(s * .19, 2.24 + .1 * q, .1)
        rider(p, i, **h)
# ---- standing and walking
def idle(t, full=True):
    b = wob(t, (1, 2, 0)); sh = wob(t, (1, 1, .1)); lk = keys([(0, dict(hy=0)), (.18, dict(hy=0)), (.3, dict(hy=17)), (.48, dict(hy=15)), (.62, dict(hy=-14)), (.82, dict(hy=-12)), (.95, dict(hy=0))], True)(t)['hy']
    c = dict(px=.028 * sh, py=-.035 - .006 * b, by=1.5 * sh, br=-1.6 * sh, bp=3, sp=(9 if full else 12) - 1.6 * b, sr=2.4 * sh, sy=-2 * sh + lk * .12, hp=-7 + 1.2 * wob(t, (1, 2, .1)), hy=lk, hr=-1.5 * sh, jaw=3 + 3 * max(0, -b), Lc=2.2 * b, Rc=2.2 * b,
        Lf=(.03, 0, .05), Rf=(-.03, 0, -.05), Lfy=14, Rfy=-16, Lw=(.76, .84 + .008 * b, .24), Rw=(-.77, .82 + .008 * b, .19), Lg=.5 + .08 * wob(t, (1, 1, .4)), Rg=.55 + .1 * wob(t, (1, 2, .7)), Ld=(.05, -.92, .38), Rd=(-.05, -.94, .3), Ln=(-.9, 0, -.3), Rn=(.9, 0, -.3))
    p = man(c); crew(p, t); return p
STRIDE = 1.09  # model units in one cycle of two steps
STANCE = .66
def foot(u, wide=0):
    """One foot over a cycle, 0 at heel strike: planted for STANCE of it, going back as fast as the body goes forward."""
    half = STRIDE * STANCE / 2
    if u < STANCE:
        z = half - STRIDE * u; k = u / STANCE; pitch = -13 * (1 - step(0, .16, k)) + 24 * step(.72, 1, k); toe = 24 * step(.72, 1, k)
        return z, 0, pitch, toe
    k = (u - STANCE) / (1 - STANCE); e = k * k * (3 - 2 * k); z0, z1 = half - STRIDE * STANCE, half; v = -STRIDE * (1 - STANCE)
    # leaves and lands at the ground's own speed
    h00 = 2*k**3 - 3*k*k + 1; h10 = k**3 - 2*k*k + k; h01 = -2*k**3 + 3*k*k; h11 = k**3 - k*k; z = h00 * z0 + h10 * v * .6 + h01 * z1 + h11 * v * .35
    pitch = 24 * (1 - step(0, .55, k)) - 13 * step(.5, .95, k); a = np.radians(pitch)
    lift = .115 * sin(pi * k) ** 1.3 * (1 - .25 * k); return z, lift, pitch, 24 * (1 - step(0, .3, k))
def walk(t, full=True):
    L, R = foot(t % 1), foot((t + .5) % 1); w = lambda n, f, a: a * sin(2 * pi * (n * t + f))
    # t = 0: left heel down. The weight is over the left foot at a third of the cycle, over the right at five sixths.
    side = sin(2 * pi * (t - .08)); drop = cos(4 * pi * (t - .055)); tw = cos(2 * pi * (t - .02)); jolt = lambda x: np.exp(-((x % 1) / .055)) * step(0, .02, x % 1)
    j = jolt(t - .02) + jolt(t - .52); lean = 1 if full else 1.25
    c = dict(px=.085 * side, py=-.062 - .02 * drop - .012 * j, pz=.012 * sin(4 * pi * (t - .1)), by=-7 * tw, br=2.8 * sin(2 * pi * (t - .11)), bp=6 + 1.2 * drop,
        sy=13 * cos(2 * pi * (t - .06)), sr=2.6 * sin(2 * pi * (t - .1)), sp=(9 if full else 15) + 1.6 * sin(4 * pi * (t - .14)) + 2.2 * j, hy=-6 * cos(2 * pi * (t - .09)), hr=-3.6 * sin(2 * pi * (t - .13)), hp=(-11 if full else -15) + 1.8 * sin(4 * pi * (t - .2)) - 2 * j, jaw=3 + 5 * j,
        Lf=(-.05, L[1], L[0]), Rf=(.05, R[1], R[0]), Lfp=L[2], Rfp=R[2], Ltoe=L[3], Rtoe=R[3], Lfy=9, Rfy=-9, Lk=.2, Rk=.2, Lc=1.5 + 2.5 * j, Rc=1.5 + 2.5 * j)
    a = cos(2 * pi * (t - .05)); q = .85 if full else 1.2  # the left arm is back when the left foot is out
    for k, s, v in (('L', 1, a), ('R', -1, -a)):
        c[k + 'w'] = (s * (.8 - .03 * v), .82 + .035 * abs(v) - (.02 * v), .24 - .21 * q * v); c[k + 'd'] = (s * -.04, -.92, .34 - .22 * v); c[k + 'n'] = (-s * .85, 0, -.42); c[k + 'g'] = .52 - .1 * v; c[k + 'e'] = (s, -.05, -.62)
    p = man(c); crew(p, t, 'walk'); return p
# ---- the throw: 90 ticks to the release, and what the body does after it
REL = A(-.8 / 2.35, 3.6 / 2.35, 1.1 / 2.35)
SEAT = .15
def held(p, i, w, curl=1, squash=0, side=-1):
    """Seats rider i in the open hand: feet on the palm, its back to the fingers."""
    r = f'rider{i}'; W, D, N, F = HAND[side]; Q = p.turn(f'hand{side}'); d, n, f = (qr(Q, v) for v in (D, N, F)); c = p.at(f'hand{side}', W + D * .12) + n * SEAT
    T = frame(A(0, 1, 0), A(0, 0, 1), n, -d); B = p.turn('basket'); q0, o0 = p.q[r], p.o[r]; rest = REST[r] + A(0, .023, 0)
    q1 = qm(inv(B), T); o1 = qr(inv(B), c - qr(T, A(0, .023, 0)) - p.at('basket')) + REST['basket'] - REST[r]
    p.q[r] = slerp(q0, q1, w); p.o[r] = o0 * (1 - w) + o1 * w; X = REST[r]; at = lambda v: p.at(r, X + v)
    for s in SIDES:
        e = REST[f'{r}shin{s}'] + A(s * .004, -.095, -.012); q = {k: p.q[k] for k in (f'{r}leg{s}', f'{r}shin{s}', f'{r}arm{s}', f'{r}fore{s}')}
        limb(p, f'{r}leg{s}', f'{r}shin{s}', e, at(A(s * .07, -.1, .05)), qr(p.turn(r), A(s * .5, .3, 1))); e = REST[f'{r}fore{s}'] + A(s * .03, -.09, .045)
        limb(p, f'{r}arm{s}', f'{r}fore{s}', e, at(A(s * .13, -.02, .1) * curl + (1 - curl) * A(s * .16, .34, .06)), qr(p.turn(r), A(s, -.3, -.3)))
        for k in q: p.q[k] = slerp(q[k], p.q[k], w)
def throw(i):
    left = i == 1; mid = i == 0
    grab = {2: (-.6, 2.12, .02), 0: (-.3, 2.13, .1), 1: (-.36, 1.8, .62)}[i]; gd = {2: (.45, .1, -.85), 0: (.75, .05, -.65), 1: (.95, .05, .1)}[i]; gn = {2: (0, 1, .1), 0: (0, 1, .1), 1: (0, 1, .0)}[i]
    K = keys([
        (0, dict(px=0, py=-.04, pz=0, by=0, bp=3, br=0, sy=0, sp=9, sr=0, hy=0, hp=-8, hr=0, jaw=3, Rc=0, Lc=0, Rf=(-.03, 0, -.05), Lf=(.03, 0, .05), Rfp=0, Lfp=0, Rfy=-14, Lfy=12, Rtoe=0, Rm=0, Rw=(-.77, .82, .19), Re=(-1, -.1, -.7), Rd=(0, -.94, .3), Rn=(1, 0, -.2), Rg=.5, Lw=(.76, .84, .24), Le=(1, -.1, -.7), Ld=(0, -.92, .38), Ln=(-1, 0, -.3), Lg=.5)),
        (.14, dict(py=-.05, sp=4, hp=-20, hy=-8 if not left else 12, Rw=(-.86, 1.12, .34), Rd=(-.1, -.1, 1), Rn=(.3, .9, -.2), Rg=.2, Re=(-1, -.5, -.4), jaw=9)),
        *([(.25, dict(Rd=(-1, .35, .1), Rn=(.3, .95, 0)))] if not left else []),
        (.36, dict(px=.02, py=-.03, pz=-.02, by=-4, sy=-9 if not left else 4, sp=-2 if not left else 6, sr=-7 if mid else -3 if not left else 5, hp=-16, hy=-22 if not left else -20, hr=6, Rc=10, Rw=grab, Rd=gd, Rn=gn, Rg=.14, Re=(-1, -.1, -.2) if not left else (-1, -.5, -.1), Lw=(.72, .95, .4), Lg=.3)),
        (.45, dict(px=.02, py=-.05, pz=-.02, by=-4, sy=-8 if not left else 0, sp=0, sr=-4, hy=-24, hp=-10, Rc=9, Rw=grab, Rd=gd, Rn=gn, Rg=.5, Re=(-1, -.1, -.2) if not left else (-1, -.5, -.1), Rf=(-.03, 0, -.05))),
        (.51, dict(Rd=(.2, 0, 1) if left else (-.95, 0, -.3), Rn=(0, 1, .05))), (.53, dict(Rf=(-.1, .07, -.26), Rfp=8)),
        (.57, dict(px=-.05, by=-16, bp=0, sy=-18, sp=3, sr=5, hy=16, Rw=(-1.0, 1.3, .2), Rd=(-.75, -.2, .55), Rn=(.1, .97, .2), Rg=.55, Re=(-.6, -.8, -.5), Lw=(.62, 1.12, .6), Ld=(.1, .1, 1), Ln=(-.4, -.9, 0), Lg=.25)),
        (.62, dict(Rf=(-.16, 0, -.4), Rfp=0, Rfy=-34)),
        (.745, dict(px=-.11, py=-.16, pz=-.27, by=-27, bp=-2, br=-3, sy=-31, sp=14, sr=7, hy=48, hp=-6, hr=0, jaw=6, Rc=-2, Rw=(-.93, .82, -.44), Rd=(-.25, -.72, -.62), Rn=(-.1, -.62, .75), Rg=.62, Re=(-.6, .2, -1), Lw=(.45, 1.3, .66), Le=(1, -.5, 0), Ld=(-.1, .35, 1), Ln=(-.3, -.9, .3), Lg=.12)),
        (.79, dict(px=-.11, py=-.17, pz=-.26, by=-25, bp=-1, sy=-33, sp=15, hy=48, Rw=(-.93, .81, -.45), Rd=(-.25, -.72, -.62), Rn=(-.1, -.62, .75), Rm=0, Lw=(.47, 1.3, .66), Rf=(-.16, 0, -.4), Rfp=0, Rtoe=0)),
        (.89, dict(px=-.02, py=-.15, pz=-.2, by=0, bp=3, sy=-14, sp=13, sr=-2, hy=12, jaw=16, Rm=1, Rw=(-.78, .74, .1), Rd=(-.05, -.93, .35), Rn=(.05, .3, .95), Rg=.62, Re=(-.7, .1, -1), Lw=(.72, 1.05, .4), Rfp=8, Rtoe=8)),
        (.945, dict(Rw=(-.52, 1.0, .33), Rd=(0, -.25, .97), Rn=(.05, .96, .25), Rm=1, Rg=.5)),
        (1, dict(px=.04, py=-.06, pz=-.16, by=17, bp=5, br=2, sy=14, sp=2, sr=-7, hy=-22, hp=-14, hr=4, jaw=24, Rc=12, Rm=1, Rw=(REL[0], REL[1] - SEAT, REL[2] - .12), Rd=(0, .02, 1), Rn=(0, 1, 0), Rg=.18, Re=(-.6, -.8, 0), Lw=(.86, .86, .02), Le=(1, -.1, -.7), Ld=(.1, -.9, .2), Ln=(-1, 0, 0), Lg=.6, Rf=(-.16, .05, -.38), Rfp=22, Rfy=-24, Rtoe=22, Lf=(.03, 0, .05)))])
    def f(t):
        p = man(K(t)); ring = step(.02, .06, t) * (1 - step(.34, .5, t)); bell = 38 * ring * sin(2 * pi * 4.2 * (t - .03)); p.q['toll'] = eu(bell)
        for k in range(3):
            if k > i: rider(p, k); continue  # already gone, hidden in the game
            if k == 0 and (i != 0 or t < .3):  # the one in the middle rings the bell
                h = step(.0, .05, t) * (1 - step(.3, .4, t)) if i else step(0, .05, t) * (1 - step(.2, .27, t)); y = 2.27 + .05 * sin(2 * pi * 4.2 * (t - .1)); r = A(-.03, y, -.19); q = RIM[-1] * (1 - h) + h * r; ch = step(.86, 1, t) if i else 0
                rider(p, 0, up=.05 * h + .03 * ch + .02 * h * sin(2 * pi * 8.4 * t), yaw=-75 * h, hy=-20 * h + 25 * (1 - h) * (-1 if i == 2 else 1) * (1 - ch), hp=-12 - 14 * h, pitch=6 - 6 * h, R=q * (1 - ch) + ch * A(-.18, 2.33, .1), L=RIM[1] * (1 - ch) + ch * A(.18, 2.33, .1), tail=25 * sin(20 * t))
            elif k != i: ch = step(.86, 1, t); b = max(0, sin(2 * pi * 4 * t)); rider(p, k, up=.02 + .03 * b, hy=-40 * (1 - ch), hp=-8, L=RIM[1] * (1 - ch) + ch * A(.17, 2.33, .08), R=RIM[-1], pitch=7, tail=25 * sin(17 * t))
        s = -1 if i == 2 else 1
        if i == 2 or i == 0:
            if i == 2 or t >= .3:
                a, b = (.1, .33) if i == 2 else (.27, .4); u = step(a, b, t); hop = sin(pi * min(1, max(0, (t - a) / (b - a)))) ; to = A(-.02, .3, .16) if i == 2 else A(-.1, .3, .16)
                e = step(b - .02, .46, t); y = u * (1 - e); rider(p, i, at=to * u + A(0, .05 * hop, 0), yaw=-20 * u, pitch=16 * hop, hy=-18 * (1 - u) + 10 * u, hp=-10, L=RIM[1] * (1 - u) + u * (to + A(.2, 2.2, .1)), R=RIM[-1] * (1 - u) + u * (to + A(-.22, 2.2, .1)), legs={q: A(q * .06, 1.775, 0) * (1 - u) + u * A(q * .08, 2.07, .2) for q in SIDES}, tail=30 * sin(25 * t))
                held(p, i, e)
        else:  # from the far tub: onto the rim, onto the golem's head, into the hand
            u, v, e = step(.06, .15, t), step(.16, .29, t), step(.33, .46, t); g = lambda a, b: sin(pi * min(1, max(0, (t - a) / (b - a)))); to = A(-.12, .3, .16); top = p.at('head', (0, 1.99, .36)); B = p.turn('basket'); hd = qr(inv(B), top - p.at('basket')) + REST['basket'] - REST['rider1']
            at = (to * u) * (1 - v) + hd * v + A(0, .06 * g(.06, .15) + .24 * g(.16, .29), 0); x = lambda w: at + w; air = g(.16, .29)
            rider(p, 1, at=at, yaw=-35 * u, pitch=14 * u + 16 * air, hy=-25 * (1 - v), hp=-8, L=RIM[1] * (1 - u) + u * x(A(.22, 2.14 + .16 * air, .06)), R=RIM[-1] * (1 - u) + u * x(A(-.22, 2.14 + .16 * air, .06)), legs={q: A(q * .06, 1.775, 0) * (1 - u) + u * x(A(q * .075, 1.79 + .05 * air, .02)) for q in SIDES}, tail=30 * sin(25 * t))
            held(p, 1, e); hop = g(.33, .46); p.o['rider1'] = p.o['rider1'] + A(0, .16 * hop, .02)
        # exactly where the battle lets go of it, and upright
        e = step(.93, 1, t)
        if e > 0:
            r = f'rider{i}'; B = p.turn('basket'); q1 = inv(B); c = REL; o1 = qr(inv(B), c - A(0, .023, 0) - p.at('basket')) + REST['basket'] - REST[r]; p.q[r] = slerp(p.q[r], q1, e); p.o[r] = p.o[r] * (1 - e) + o1 * e
        p.s['free'] = {f'rider{i}': max(step(.33, .46, t), step(.16, .29, t) if i == 1 else 0)}; return p
    return f, K
def after(K):
    """The follow-through: the arm flies up, the weight comes over the front foot and the back foot catches up."""
    k1 = K(1); f = keys([(0, k1), (.14, dict(px=.07, py=-.02, pz=-.06, by=24, bp=9, sy=22, sp=2, sr=-11, hy=-32, hp=-20, jaw=28, Rc=20, Rm=1, Rw=(-.42, 1.93, .42), Rd=(.12, .75, .62), Rn=(.05, .6, -.75), Rg=.08, Re=(-1, .1, .2), Lw=(.9, .82, -.12), Rf=(-.12, .1, -.3), Rfp=30, Rtoe=20)),
        (.3, dict(px=.09, py=-.05, pz=.0, by=20, bp=9, sy=20, sp=9, sr=-8, hy=-26, hp=-14, jaw=20, Rc=14, Rm=.6, Rw=(-.4, 1.85, .5), Rd=(.25, .55, .75), Rn=(.1, .4, -.85), Rg=.2, Rf=(-.06, .12, -.05), Rfp=10, Rtoe=0)),
        (.52, dict(px=.02, py=-.09, pz=.03, by=6, bp=6, sy=8, sp=15, sr=0, hy=-10, hp=-12, jaw=8, Rc=4, Rm=0, Rw=(-.62, 1.2, .52), Rd=(.1, -.4, .9), Rn=(.7, -.3, -.4), Rg=.4, Re=(-1, -.3, -.5), Lw=(.8, .85, .14), Rf=(-.03, 0, .0), Rfp=0)),
        (1, dict(px=0, py=-.04, pz=0, by=0, bp=3, br=0, sy=0, sp=9, sr=0, hy=0, hp=-8, hr=0, jaw=3, Rc=0, Rm=0, Rw=(-.77, .82, .19), Re=(-1, -.1, -.7), Rd=(0, -.94, .3), Rn=(1, 0, -.2), Rg=.5, Lw=(.76, .84, .24), Le=(1, -.1, -.7), Ld=(0, -.92, .38), Ln=(-1, 0, -.3), Lg=.5, Rf=(-.03, 0, -.05), Rfy=-14))])
    def g(t):
        p = man(f(t)); e = 1 - step(.6, .95, t)
        for i in range(3): b = max(0, sin(2 * pi * (3 * t + .3 * i))) * e; rider(p, i, up=.03 + .06 * b, hp=-14 * e, pitch=5, hr=10 * e * sin(14 * t + i), L=RIM[1] * (1 - e) + e * A(.17, 2.3 + .06 * b, .08), R=RIM[-1] * (1 - e) + e * A(-.17, 2.3 + .06 * b, .08) if i else RIM[-1], tail=30 * sin(20 * t))
        return p
    return g
# ---- blows. 102 ticks each, and it lands at .55
READY = dict(px=0, py=-.1, pz=0, by=0, bp=7, br=0, sy=0, sp=15, sr=0, hy=0, hp=-15, hr=0, jaw=6, Rc=3, Lc=3, Rm=0, Lm=0, Rf=(-.05, 0, -.16), Lf=(.05, 0, .16), Rfp=0, Lfp=0, Rfy=-20, Lfy=10, Rtoe=0, Ltoe=0, Rw=(-.68, 1.02, .5), Lw=(.66, 1.06, .54), Re=(-1, -.3, -.6), Le=(1, -.3, -.6), Rd=(.25, -.25, .95), Ld=(-.25, -.25, .95), Rn=(.8, -.3, -.3), Ln=(-.8, -.3, -.3), Rg=.85, Lg=.85)
def blow(rows, mode='fight'):
    K = keys([(0, READY)] + rows + [(1, READY)])
    def f(t): p = man(K(t)); crew(p, t, mode); return p
    return f
# overhand: up beside the belfry, down on whoever stands there
slam = blow([(.2, dict(px=-.06, py=-.1, pz=-.08, by=-14, sy=-18, sp=6, sr=5, hy=20, hp=-10, Rw=(-.95, 1.2, .1), Rd=(-.2, .3, .9), Rn=(.7, .3, .1), Re=(-1, -.5, -.3), Rg=.95, Lw=(.58, 1.12, .62))),
    (.4, dict(px=-.05, py=.0, pz=-.1, by=-16, bp=0, sy=-22, sp=-8, sr=10, hy=26, hp=-2, jaw=18, Rc=24, Rw=(-.74, 1.98, .24), Rd=(.1, .85, -.35), Rn=(.35, .3, .9), Re=(-1, .2, .1), Rg=1, Lw=(.5, 1.2, .66), Lf=(.05, .05, .2), Lfp=-6)),
    (.455, dict(py=-.02, pz=-.05, by=-10, sy=-14, sp=-4, Rm=0, Rw=(-.66, 2.0, .36), Rd=(.1, .7, .5), Rn=(.3, -.5, .8), Rg=1)),
    (.55, dict(px=.05, py=-.24, pz=.1, by=14, bp=15, sy=16, sp=36, sr=-4, hy=-22, hp=-38, jaw=26, Rc=8, Rm=1, Rw=(-.16, .62, .86), Rd=(.1, -.55, .8), Rn=(.35, -.75, -.5), Re=(-1, .3, -.2), Rg=1, Lw=(.92, .92, -.05), Ld=(.2, -.7, .4), Lf=(.05, 0, .26), Lfp=0, Rfp=16, Rtoe=16, Rf=(-.05, .035, -.14))),
    (.6, dict(py=-.265, sp=39, hp=-38, Rw=(-.14, .56, .85), jaw=22)), (.68, dict(px=.05, py=-.25, pz=.1, by=13, bp=15, sy=15, sp=36, hp=-36, Rm=1, Rw=(-.16, .58, .84), Rd=(.1, -.55, .8), Lw=(.9, .95, .0), Lf=(.05, 0, .26), Rf=(-.05, .035, -.14), Rfp=16, Rtoe=16, jaw=12)),
    (.86, dict(py=-.13, by=3, sp=19, hp=-18, Rm=0, Rw=(-.6, .98, .52), Rd=(.2, -.35, .9), Rfp=4, Rtoe=4, Lf=(.05, .03, .2)))])
# the other fist comes round the side and carries through
hook = blow([(.22, dict(px=.07, pz=-.06, by=17, sy=20, sp=11, sr=-5, hy=-26, Lw=(1.02, 1.14, .16), Ld=(.5, .1, .85), Ln=(-.7, -.2, .5), Le=(.7, -.6, -.6), Lg=1, Rw=(-.55, 1.12, .6))),
    (.42, dict(px=.08, py=-.12, pz=-.07, by=25, sy=31, sp=9, sr=-9, hy=-44, hp=-8, jaw=16, Lc=8, Lw=(1.1, 1.18, -.12), Ld=(.85, .15, .35), Ln=(-.3, -.2, .9), Le=(.4, -.4, -1), Rw=(-.5, 1.15, .62))),
    (.47, dict(px=.06, by=20, sy=26, Lw=(1.12, 1.12, .02))),
    (.55, dict(px=-.05, py=-.19, pz=.07, by=-15, bp=10, sy=-20, sp=27, sr=6, hy=26, hp=-28, jaw=26, Lc=2, Lm=1, Lw=(.2, .68, .92), Ld=(-.5, -.25, .85), Ln=(-.8, 0, -.5), Le=(1, .5, 0), Lg=1, Rw=(-.86, .95, .1), Rf=(-.05, 0, -.16), Lfp=0)),
    (.64, dict(px=-.09, by=-27, sy=-35, sp=26, hy=40, Lm=1, Lw=(-.36, .74, .74), Ld=(-.85, -.2, .45), Ln=(-.45, 0, -.9), Le=(1, .3, .3), Rw=(-.95, .95, .0), Lf=(.05, .02, .16), Lfp=12, Ltoe=12)),
    (.72, dict(px=-.09, by=-26, sy=-34, sp=23, hy=38, jaw=12, Lm=.8, Lw=(-.36, .8, .7))), (.88, dict(py=-.12, by=-7, sy=-9, sp=17, hy=9, Lm=0, Lw=(.5, 1.0, .6), Ld=(-.4, -.25, .9), Rw=(-.72, 1.0, .42), Lfp=2, Ltoe=0))])
# both fists together, once the belfry no longer weighs on it
smash = blow([(.18, dict(py=-.16, sp=26, hp=-24, Rw=(-.24, .92, .62), Lw=(.24, .92, .62), Rn=(.9, 0, -.3), Ln=(-.9, 0, -.3), Rd=(.1, -.5, .85), Ld=(-.1, -.5, .85), Rg=1, Lg=1)),
    (.42, dict(py=.03, pz=-.1, bp=-3, sp=-16, hp=4, jaw=22, Rc=24, Lc=24, Rw=(-.27, 1.98, .5), Lw=(.27, 1.98, .5), Rd=(.3, .8, -.1), Ld=(-.3, .8, -.1), Rn=(.6, .2, .8), Ln=(-.6, .2, .8), Re=(-1, .1, .3), Le=(1, .1, .3), Rfp=6, Lfp=6, Rf=(-.05, .02, -.16), Lf=(.05, .02, .16))),
    (.46, dict(sp=-12, Rm=0, Lm=0, Rw=(-.25, 1.99, .56), Lw=(.25, 1.99, .56))),
    (.55, dict(py=-.29, pz=.08, bp=18, sp=44, hp=-46, jaw=30, Rc=4, Lc=4, Rm=1, Lm=1, Rw=(-.17, .5, .86), Lw=(.17, .5, .86), Rd=(.12, -.55, .8), Ld=(-.12, -.55, .8), Rn=(.6, -.65, -.4), Ln=(-.6, -.65, -.4), Re=(-1, .3, -.2), Le=(1, .3, -.2), Rfp=0, Lfp=0, Rf=(-.05, 0, -.16), Lf=(.05, 0, .16))),
    (.6, dict(py=-.31, sp=46, Rw=(-.17, .45, .85), Lw=(.17, .45, .85))), (.7, dict(py=-.29, bp=17, sp=43, hp=-44, Rm=1, Lm=1, Rw=(-.18, .48, .84), Lw=(.18, .48, .84), jaw=14)), (.87, dict(py=-.15, sp=22, hp=-20, Rm=0, Lm=0, Rw=(-.56, .98, .54), Lw=(.56, 1.0, .56)))])
def punch(s):
    """At a wall: the whole shoulder goes in behind the fist."""
    a, b = ('R', 'L') if s < 0 else ('L', 'R'); m = -s; v = lambda x, y, z: (x * s, y, z)
    return blow([(.36, {'px': .08 * s, 'py': -.13, 'pz': -.13, 'by': 21 * s, 'sy': 29 * s, 'sp': 8, 'hy': -38 * s, 'hp': -10, 'jaw': 12, a + 'w': v(.98, 1.16, -.22), a + 'd': v(-.05, .1, 1), a + 'n': v(-1, -.2, 0), a + 'e': v(.7, -.3, -1), a + 'g': 1, b + 'w': v(-.5, 1.2, .66), b + 'g': .4, a + 'c': 6}),
        (.44, {'by': 20 * s, 'sy': 28 * s, 'pz': -.12, a + 'm': 0, a + 'w': v(.98, 1.14, -.2)}),
        (.55, {'px': -.03 * s, 'py': -.15, 'pz': .13, 'by': -20 * s, 'bp': 11, 'sy': -26 * s, 'sp': 21, 'hy': 32 * s, 'hp': -26, 'jaw': 24, a + 'm': 1, a + 'w': v(.1, 1.02, .83), a + 'd': v(-.05, .05, 1), a + 'n': v(-.5, -.85, 0), a + 'e': v(1, -.2, -.3), a + 'c': 2, b + 'w': v(-.9, 1.0, .05), a + 'fp': 20, a + 'toe': 20, a + 'f': v(.05, .045, -.12 if s < 0 else .18)}),
        (.6, {'pz': .11, 'sp': 17, 'py': -.13, a + 'w': v(.1, 1.03, .8), 'hp': -20}), (.68, {'by': -17 * s, 'sy': -22 * s, 'sp': 18, 'hy': 27 * s, a + 'm': 1, a + 'w': v(.12, 1.02, .78), 'jaw': 10}),
        (.86, {'by': -4 * s, 'sy': -5 * s, 'hy': 6 * s, a + 'm': 0, a + 'w': v(.62, 1.02, .52), a + 'fp': 3, a + 'toe': 3})])
def toll(t):
    """Hauls on the bell's rope, hand over hand with its whole weight."""
    K = keys([(0, dict(py=-.02, pz=0, bp=1, sp=-3, hp=-20, Rc=16, Lc=16, Rm=1, Lm=1, Rw=(-.09, 1.72, .7), Lw=(.09, 1.88, .7))), (.12, dict(py=-.02, sp=-4, hp=-22, Rw=(-.09, 1.74, .7), Lw=(.09, 1.9, .7))),
        (.42, dict(py=-.25, pz=-.12, bp=12, sp=24, hp=-22, Rc=2, Lc=2, Rw=(-.09, .92, .69), Lw=(.09, 1.08, .69))), (.52, dict(py=-.26, pz=-.12, bp=12, sp=25, hp=-20, Rc=2, Lc=2, Rw=(-.09, .9, .69), Lw=(.09, 1.06, .69)))], True)(t)
    p = man({**READY, **dict(Rd=(.75, .35, .5), Ld=(-.75, .35, .5), Rn=(.3, -.3, .9), Ln=(-.3, -.3, .9), Rg=.95, Lg=.95, Re=(-1, -.5, .1), Le=(1, -.5, .1), jaw=8), **K}); crew(p, t, 'fight'); return p
# ---- down and up again. Written on the ground's own axes: z counts from where it stood when it was struck.
# The battle's body slides while it tips over (measured, in ticks and metres), and the clip takes that out again.
SLIP = ([0, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 111], [.02, .05, .08, .11, .15, .19, .24, .29, .36, .44, .54, .66, .81, 1.0, 1.18])
RISE = ([0, 9, 17, 25, 33, 41, 43], [1.18, 1.19, 1.36, 1.85, 2.45, 2.79, 2.81]); STOOD = 2.81 / 2.35
TRUNK = Skin(lambda k: k in ('base', 'spine', 'chest', 'pad1', 'pad-1', 'clav1', 'clav-1', 'hip1', 'hip-1', 'knee1', 'knee-1')); HEAD = Skin(lambda k: k in ('head', 'jaw', 'neck')); FISTS = {k: Skin(lambda j: j[-len(s):] == s and (j[0] == 'f' and j[1] in '012' or j[:4] in ('hand', 'tha' + s, 'thb' + s)) and (s != '1' or j[-2] != '-')) for k, s in (('L', '1'), ('R', '-1'))}
def ground(f, slip, way, mode, full=True, late=None):
    def g(t):  # seconds
        c = {**BASE, **f(t)}; d = way * np.interp(t * 60, *slip) / 2.35; c['pz'] -= d
        for k in 'LR': c[k + 'f'] = np.asarray(c[k + 'f'], float) - (0, 0, d); c[k + 'w'] = np.asarray(c[k + 'w'], float) - (0, 0, d * c[k + 'm'])
        for _ in range(6):
            p = man(c); a = TRUNK.low(p); c['py'] += max(0, .0 - a); p = man(c) if a < 0 else p; b = HEAD.low(p); c['hp'] -= max(0, .01 - b) * 110
            es = []
            for k in 'LR': e = FISTS[k].low(p); es.append(e); c[k + 'u'] = c.get(k + 'u', 0) + max(0, -e)
            if min(a, b, *es) > -.01: break
        p = man(c); crew(p, t / 1.8 if late is None or t < late else t / 2.5, mode if late is None or t < late else 'walk'); return p
    return g
STOOD0 = dict(px=0, py=-.05, pz=0, by=0, bp=3, br=0, sy=0, sp=10, sr=0, hy=0, hp=-8, hr=0, jaw=6, Rc=0, Lc=0, Rm=0, Lm=0, Rf=(-.03, 0, -.05), Lf=(.03, 0, .05), Rfp=0, Lfp=0, Rfy=-14, Lfy=12, Rtoe=0, Ltoe=0,
    Rw=(-.77, .85, .22), Lw=(.76, .87, .26), Re=(-1, -.1, -.7), Le=(1, -.1, -.7), Rd=(0, -.9, .4), Ld=(0, -.9, .4), Rn=(.9, 0, -.3), Ln=(-.9, 0, -.3), Rg=.5, Lg=.5)
def forward(dead):
    """Knees first, a moment upright on them, and then the whole height of it."""
    hands = (1.36, dict(Rm=1, Lm=1, Rw=(-.62, .36, 1.5), Lw=(.6, .4, 1.48), Rd=(.1, .5, .85), Ld=(-.1, .5, .85), Rn=(0, -.85, .5), Ln=(0, -.85, .5), Rg=.12, Lg=.12)) if not dead else (1.36, dict(Rm=.7, Lm=.7, Rw=(-.95, .5, 1.2), Lw=(.98, .55, 1.15), Rd=(-.3, -.3, .5), Ld=(.3, -.3, .5), Rn=(0, -1, .1), Ln=(0, -1, .1), Rg=.35, Lg=.3))
    end = dict(Rm=1, Lm=1, Rw=(-.86, .13, 1.46), Lw=(.9, .13, 1.2), Rd=(.12, -.02, 1), Ld=(-.05, -.02, 1), Rn=(0, -1, 0), Ln=(0, -1, 0), Re=(-1, .35, -.2), Le=(1, .35, -.3), Rg=.22, Lg=.3) if not dead else dict(Rm=1, Lm=1, Rw=(-.98, .13, 1.2), Lw=(.94, .13, .82), Rd=(-.15, -.02, 1), Ld=(.12, -.03, -1), Rn=(0, -1, 0), Ln=(-1, -.3, -.1), Re=(-1, .35, -.2), Le=(1, .4, .2), Rg=.3, Lg=.5)
    K = keys([(0, STOOD0), (.2, dict(py=-.07, pz=.04, sp=-7, sy=12, hp=20, hy=14, jaw=26, Rc=10, Lc=6, Rw=(-.98, 1.05, .1), Lw=(.95, 1.1, .3), Rg=.1, Lg=.1)),
        (.36, dict(Rf=(-.04, .1, .16), Rfp=10)),
        (.52, dict(px=-.05, py=-.17, pz=.2, bp=12, sp=16, sy=-7, sr=5, hp=-8, hy=-8, jaw=18, Rf=(-.03, 0, .42), Rfp=0, Lfp=24, Ltoe=24, Lf=(.03, .06, .05), Rw=(-.9, 1.02, .42), Lw=(1.0, 1.0, .12), Rc=2, Lc=2, Rg=.3, Lg=.3)),
        (.8, dict(px=.04, py=-.42, pz=.34, bp=6, sp=22, sy=5, sr=-5, hp=2, Lf=(.03, .05, .0), Lfp=72, Ltoe=50, Rf=(-.03, .0, .42), Rfp=8, Rtoe=0)),
        (.86, dict(py=-.435, sp=26, hp=8)),
        (1.0, dict(px=0, py=-.43, pz=.4, bp=8, sp=12, sy=0, sr=2, hp=14, hy=5, jaw=14, Rf=(-.03, .05, .04), Rfp=74, Rtoe=50, Rw=(-.82, .78, .2), Lw=(.84, .76, .16))),
        (1.12, dict(py=-.43, pz=.43, bp=17, sp=10, hp=6 if dead else -14, jaw=16)), (1.3, dict(py=-.45, pz=.55, bp=44, sp=6, hp=10 if dead else -30, jaw=26)), hands,
        (1.47, dict(px=0, py=-.565, pz=.76, bp=83, sp=-5, sr=-2, hp=-10 if dead else -34, hy=0, jaw=22, Rf=(-.05, .02, .06), Lf=(.05, .02, .02), Rfp=94, Lfp=94, Rtoe=20, Ltoe=20)), *([(1.44, dict(Ld=(.95, -.25, .0), Ln=(-.2, -1, .2)))] if dead else []), (1.56 if dead else 1.5, end),
        (1.57, dict(py=-.535, pz=.78, bp=80, sp=1, hp=-26 if not dead else -2, jaw=12)), (1.68, dict(py=-.565, pz=.79, bp=84, sp=-5, hp=-24 if not dead else -16, hy=14 if dead else 0, jaw=16)), (1.85, dict(py=-.567, pz=.79, bp=84, sp=-5, hy=30 if dead else 10, hp=-14 if dead else -26, hr=14 if dead else 0, jaw=20 if dead else 8, Rfp=100, Lfp=98))])
    return K
def backward(full):
    """A step back to save itself, down on its seat, and over. The belfry props it up."""
    L = -60 if full else -84
    return keys([(0, STOOD0), (.2, dict(py=-.07, pz=-.05, bp=-2, sp=-9, sy=-10, hp=18, hy=-10, jaw=26, Rc=12, Lc=12, Rw=(-1.02, 1.2, .35), Lw=(1.0, 1.3, .3), Rd=(-.6, .3, .7), Ld=(.6, .3, .7), Rn=(.3, -.5, .8), Ln=(-.3, -.5, .8), Rg=.05, Lg=.05)), (.33, dict(Rf=(-.06, .1, -.24), Rfp=-6)),
        (.48, dict(px=-.04, py=-.14, pz=-.22, bp=-7, sp=4, hp=2, Rf=(-.08, 0, -.46), Rfp=0, Lf=(.04, .04, .04), Lfp=-16, Rw=(-1.05, 1.45, .3), Lw=(1.06, 1.12, .42))),
        (.74, dict(px=0, py=-.36, pz=-.46, bp=-12, sp=22, sy=6, hp=-14, Rf=(-.08, 0, -.44), Lf=(.05, .1, .08), Lfp=-26, Rw=(-1.0, 1.15, .45), Lw=(1.03, 1.4, .4))),
        (.98, dict(py=-.565, pz=-.66, bp=-17, sp=30, sy=0, hp=-20, jaw=30, Rf=(-.08, .06, -.22), Rfp=-14, Lf=(.06, .16, .0), Lfp=-30, Rm=.5, Lm=.5, Rw=(-.92, .7, -.55), Lw=(.95, .72, -.5))),
        (1.03, dict(py=-.545, sp=33)), (1.3, dict(py=-.57, pz=-.68, bp=L * .82, sp=14, hp=16, jaw=24, Rf=(-.1, .5, -.06), Lf=(.1, .58, .06), Rfp=-40, Lfp=-44, Rm=0, Lm=0, Rw=(-1.02, 1.45, .5), Lw=(1.02, 1.4, .55))),
        (1.42, dict(py=-.6, bp=L - 3, sp=2, hp=22, Rw=(-1.12, 1.25, .1), Lw=(1.12, 1.22, .15))), (1.52, dict(py=-.57, bp=L + 4, sp=8, hp=6, Rf=(-.12, .6, .02), Lf=(.12, .5, .0))),
        (1.85, dict(py=-.595, pz=-.69, bp=L, sp=4 if full else -2, hp=-4, hy=16, jaw=14, Rf=(-.16, .02 if not full else .2, .0), Lf=(.12, .04 if not full else .26, -.12), Rfp=-34, Lfp=-24, Rw=(-1.1, 1.18, -.02 if not full else .1), Lw=(1.12, 1.1, -.02 if not full else .16), Rd=(-.7, -.4, .1), Ld=(.7, -.3, .1), Rn=(0, .0, 1), Ln=(0, 0, 1), Re=(-.6, -.6, -.6), Le=(.6, -.6, -.6), Rg=.35, Lg=.4))])
FRONT, BACK = forward(False), backward(True)
def still(K, way): return lambda t: ground(lambda _: K(9), ([0, 1], [1.18, 1.18]), way, 'cling')
def prone(t):
    b = sin(2 * pi * t); c = dict(FRONT(9)); c.update(sp=c['sp'] - 2 - 2.5 * b, hp=c['hp'] - 3 - 4 * b, hy=10 + 16 * sin(2 * pi * t + .7), jaw=9 + 5 * b, Rg=.25 + .2 * b, Lg=.3 + .15 * cos(2 * pi * t)); p = ground(lambda _: c, ([0, 1], [1.18, 1.18]), 1, 'cling')(0); crew(p, t, 'cling'); return p
def beetle(t):
    c = dict(BACK(9)); w = lambda f, a: a * sin(2 * pi * (t + f)); q = lambda v, *d: np.asarray(v, float) + d
    c.update(Rf=q(c['Rf'], 0, .2 + w(0, .17), w(.2, .14)), Lf=q(c['Lf'], 0, .14 + w(.5, .17), .1 + w(.7, .14)), Rfp=-34 + w(.2, 16), Lfp=-32 + w(.7, 16), Rw=q(c['Rw'], 0, .1 + w(.3, .14), .2 + w(.05, .18)), Lw=q(c['Lw'], 0, .12 + w(.8, .14), .2 + w(.55, .18)), sy=w(.1, 7), sr=w(.35, 4), br=w(.3, 3), hp=2 + w(.2, 8), hy=16 + w(.6, 14), jaw=13 + w(.3, 8), Rg=.3 + w(0, .2), Lg=.35 + w(.5, .2))
    p = ground(lambda _: c, ([0, 1], [1.18, 1.18]), -1, 'cling')(0); crew(p, t, 'cling'); return p
UP = lambda z: {**STOOD0, 'pz': z, 'Rf': (-.03, 0, z - .05), 'Lf': (.03, 0, z + .05), 'py': -.04, 'sp': 9, 'jaw': 3}
def rise(front):
    """.7 s while the battle stands the body up, and then it straightens under its load."""
    S = STOOD
    if front: rows = [(0, FRONT(9)), (.24, dict(py=-.5, pz=.82, bp=66, sp=-8, hp=-34, hy=0, jaw=14, Rm=1, Lm=1, Rw=(-.62, .16, 1.42), Lw=(.62, .16, 1.36), Rd=(.1, -.1, 1), Ld=(-.1, -.1, 1), Rg=.1, Lg=.1, Rf=(-.05, .02, .12), Lf=(.05, .05, .1), Rfp=84, Lfp=84, Rtoe=40, Ltoe=40)),
        (.46, dict(py=-.36, pz=.9, bp=60, sp=6, hp=-36, jaw=20, Rf=(-.05, .03, .42), Rfp=62, Rtoe=50, Lf=(.08, .14, .95), Lfp=20, Rw=(-.6, .16, 1.5), Lw=(.6, .18, 1.46))),
        (.62, dict(py=-.36, pz=1.02, bp=44, sp=22, hp=-36, Lf=(.08, 0, 1.36), Lfp=0, Ltoe=0, Lfy=10, Rf=(-.05, .04, .62), Rfp=58, Rtoe=50, Rm=1, Rw=(-.6, .22, 1.54), Rd=(.1, -.45, .85), Rn=(.1, -.9, -.35), Rg=.8, Lm=.35, Lw=(.62, .74, .75), Ld=(-.05, -.45, .85), Ln=(-.35, -.85, .1), Lg=.5)),
        (.78, dict(py=-.34, pz=1.1, bp=36, sp=26, hp=-32, jaw=26, Rw=(-.58, .22, 1.58), Lm=0, Lw=(.62, .82, .52), Ld=(0, -.6, .7), Ln=(-.6, -.6, 0))), (.92, dict(Rf=(-.05, .1, .84), Rfp=26, Rtoe=10)),
        (1.12, dict(py=-.17, pz=1.18, bp=16, sp=20, hp=-22, jaw=12, Rm=0, Rw=(-.74, .86, .42), Rd=(0, -.6, .7), Rn=(.8, -.3, -.2), Rf=(-.03, 0, S - .05), Rfp=0, Rtoe=0, Lf=(.03, 0, S + .1))), (1.6, UP(S))]
    else: rows = [(0, BACK(9)), (.24, dict(py=-.56, pz=-.72, bp=-26, sp=26, hp=-20, hy=0, jaw=22, Rm=1, Lm=1, Rw=(-.84, .2, -1.06), Lw=(.84, .2, -1.04), Rd=(-.3, -.5, .3), Ld=(.3, -.5, .3), Rn=(0, -.6, -.7), Ln=(0, -.6, -.7), Re=(-.7, .4, -.8), Le=(.7, .4, -.8), Rg=.1, Lg=.1, Rf=(-.1, .05, -.4), Lf=(.1, .07, -.36), Rfp=-10, Lfp=-10)),
        (.46, dict(py=-.46, pz=-.94, bp=12, sp=34, hp=-34, Rf=(-.1, 0, -.84), Lf=(.08, 0, -.74), Rfp=0, Lfp=0, Rm=.6, Lm=.6, Rw=(-.86, .5, -.7), Lw=(.86, .5, -.62), Rd=(0, -.5, .8), Ld=(0, -.5, .8))),
        (.66, dict(py=-.38, pz=-1.12, bp=32, sp=30, hp=-36, jaw=26, Rm=1, Lm=1, Rw=(-.52, .22, -.62), Lw=(.54, .24, -.58), Rd=(.1, -.6, .75), Ld=(-.1, -.6, .75), Rn=(.2, -.8, -.6), Ln=(-.2, -.8, -.6), Re=(-1, .2, -.2), Le=(1, .2, -.2), Rg=.95, Lg=.95, Rf=(-.1, 0, -1.18), Lf=(.08, 0, -1.08))),
        (.8, dict(py=-.35, bp=31, sp=28, Rw=(-.52, .24, -.62), Lw=(.54, .26, -.58))), (1.12, dict(py=-.17, pz=-1.19, bp=15, sp=20, hp=-22, jaw=12, Rm=0, Lm=0, Rw=(-.76, .86, .42), Lw=(.75, .88, .44), Rd=(0, -.6, .7), Ld=(0, -.6, .7), Rn=(.8, -.3, -.2), Ln=(-.8, -.3, -.2), Rg=.6, Lg=.6)), (1.6, UP(-S))]
    return ground(keys(rows), RISE, 1 if front else -1, 'cling', late=.9)
# ---- struck, and the moment the belfry goes. Turns to lay over whatever it is doing.
def hit(t):
    p = Pose(); e = step(0, .14, t) * (1 - step(.2, 1, t)); w = e * cos(5 * t); p.q['spine'] = eu(-5 * w, 5 * w, 2 * w); p.q['chest'] = eu(-8 * w, 9 * w, 4 * w); p.q['neck'] = eu(5 * w, -8 * w); p.q['head'] = eu(9 * w, -14 * w, -6 * w); p.q['jaw'] = eu(18 * e); p.q['clav1'] = ax((0, 0, 1), 9 * w); p.q['clav-1'] = ax((0, 0, 1), -5 * w); p.q['arm1'] = eu(-10 * w, 0, 12 * w); p.q['arm-1'] = eu(-6 * w, 0, -7 * w); return p
def broke(t):
    p = Pose(); K = keys([(0, dict(s=0, h=0, y=0, j=0, a=0)), (.12, dict(s=16, h=-6, y=0, j=16, a=-10)), (.32, dict(s=-15, h=-12, y=10, j=30, a=16)), (.55, dict(s=-9, h=-4, y=34, j=24, a=12)), (.75, dict(s=2, h=0, y=26, j=8, a=4)), (1, dict(s=0, h=0, y=0, j=0, a=0))])(t)
    p.q['spine'] = eu(K['s'] * .4, K['y'] * .1); p.q['chest'] = eu(K['s'] * .6, K['y'] * .25); p.q['neck'] = eu(K['h'] * .4, K['y'] * .4); p.q['head'] = eu(K['h'] * .6, K['y'] * .6); p.q['jaw'] = eu(K['j'])
    for s in SIDES: p.q[f'clav{s}'] = ax((0, 0, 1), s * K['a']); p.q[f'arm{s}'] = ax((0, 0, 1), s * K['a'] * 1.6)
    return p
CLIPS = {}
JOBS = {}
def add(name, f, sec, loop=False, sway=True): JOBS[name] = (f, sec, loop, sway)
def calm(ps, most=20):
    """Where an arm passes straight overhead or under its own shoulder the elbow has no side to choose, and would whip round in one frame."""
    for k in [a + s for a in ('arm', 'elbow', 'hand') for s in ('1', '-1')]:
        q = np.array([p.q[k] for p in ps])
        for i in range(1, len(q)):
            if q[i] @ q[i - 1] < 0: q[i] = -q[i]
        for _ in range(30):
            a = np.degrees(2 * np.arccos(np.clip(np.abs((q[1:] * q[:-1]).sum(1)), 0, 1))); hot = np.where(a > most)[0]
            if not len(hot): break
            w = np.zeros(len(q)); [w.__setitem__(slice(max(1, i - 2), i + 4), 1) for i in hot]; w[[0, -1]] = 0; m = q.copy(); m[1:-1] = q[:-2] * .25 + q[1:-1] * .5 + q[2:] * .25; q = q + (m - q) * w[:, None]; q /= np.linalg.norm(q, axis=1, keepdims=True)
        for p, v in zip(ps, q): p.q[k] = v
    return ps
def make(name): f, sec, loop, sway = JOBS[name]; ps = bake(f, sec, loop); ps = calm(ps) if name[:4] in ('Fall', 'Deat', 'Rise') else ps; return name, (swing(ps, loop) if sway else ps, loop)

def build():
    add('Idle', idle, 6, True); add('Idle_Empty', lambda t: idle(t, False), 6, True); add('Walk', walk, 2.5, True); add('Walk_Empty', lambda t: walk(t, False), 2.5, True)
    for i, n in ((2, 'Throw_Right'), (1, 'Throw_Left'), (0, 'Throw_Middle')): f, K = throw(i); add(n, f, 1.5)
    add('Throw_After', after(K), 1.3); add('Strike', slam, 1.7); add('Hook', hook, 1.7); add('Smash', smash, 1.7); add('Punch_Right', punch(-1), 1.7); add('Punch_Left', punch(1), 1.7); add('Bell', toll, 2, True)
    T = 1.9; F = lambda K, way, m='cling': (lambda g: (lambda x: g(x * T)))(ground(K, SLIP, way, m))
    add('Fall', F(FRONT, 1), T); add('Fall_Back', F(BACK, -1), T); add('Death', F(forward(True), 1), T); add('Death_Back', F(backward(False), -1), T)
    add('Prone', prone, 2.4, True); add('Beetle', beetle, 1.6, True); add('Rise', lambda x: rise(True)(x * 1.6), 1.6); add('Rise_Back', lambda x: rise(False)(x * 1.6), 1.6)
    add('Hit', hit, .55, sway=False); add('Belfry_Breaks', broke, 1.2, sway=False)
    import multiprocessing as mp, sys
    only = [k for k in JOBS if len(sys.argv) < 2 or k in sys.argv[1].split(',')]
    with mp.get_context('fork').Pool(4) as pool: CLIPS.update(sorted(pool.imap_unordered(make, only, 1), key=lambda x: only.index(x[0])))
    return CLIPS
if __name__ == '__main__':
    build(); root = mesh.HERE.parents[2]; write(root / 'public/actors/infernalGolem.glb', CLIPS); print(len(CLIPS), 'clips')
