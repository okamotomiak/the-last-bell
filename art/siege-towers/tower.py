# The stone siege tower, from the picture: a tower of siege stone in a frame of dark oak and iron on four plank wheels, a gallery for
# archers under a spiked iron roof, a ramp in front, and a grate at the back where the giant pushes. Metres, +y up, +z the way it rolls.
# STOREYS=3..6 in the environment says how high: every storey over the third goes in under the gallery, and the walls below it stand wider.
import os
from geo import *
from cart import smooth, between
STOREYS = int(os.environ.get('STOREYS', 3)); UP_ = 1.79; X_ = STOREYS - 3; D = X_*UP_; TWO = STOREYS >= 5   # storeys more than the first tower had, how much higher that makes it, and whether two giants push
U = .32 + D   # how much higher the roof is than in the first sketch, so that an orc can draw a bow under it
STONE, HIDE, CLOTH, COAL = 4, 5, 6, 7
IR, IRD, STEEL = (.105, .102, .105), (.066, .065, .069), (.19, .19, .20); BLACK = (.17, .125, .085); BEAM = (.255, .185, .122)
FLOOR, ROOF, TOP = 4.2 + D, 6.44 + D, 7.44 + D       # where the archers stand, the roof beams, the points of the palisade
WIDER = (.050*D, .038*D)   # how much wider and longer each half is at the foot
WHEEL = dict(x=1.60 + WIDER[0], z=.87 + WIDER[1], r=.64, w=.10); TWIN = .31
HINGE, RAMP, LEAN = (FLOOR + .03, 1.50), 2.45, 47 * pi/180   # where the ramp hangs (y, z), how long it is, how far out it leans when it is up
HALF = .68                                # half the width of the ramp
BAR = 2.42   # how far out the push beam goes
GRATE = (.84, 2.56, 3.94)                 # half the width of the hole at the back, and from where to where it goes
POSTS = [(x, z) for z in (1.02, .08, -.86) for x in (-.93, .93)]    # where the six archers stand
SLOPE = .13/5.4; JOIN = 4.13 + D   # above the join it is the first tower, set higher
def _h(a, more): return lambda y: a - SLOPE*(y - D - .8) if not D or y >= JOIN else a - SLOPE*(JOIN - D - .8) + (SLOPE + more/D)*(JOIN - y) - SLOPE*0
hx = _h(1.34, WIDER[0] - SLOPE*D); hz = _h(1.46, WIDER[1] - SLOPE*D)
def tilt(face, y): h = hz if face in 'FB' else hx; return np.arctan((h(y - .05) - h(y + .05))/.1)
I = [np.eye(4)]
def on(face, u, y, out=0.):
    """a frame on one of the four sides: x along the side, y up it, z away from the tower"""
    turn = dict(F=0, R=pi/2, B=pi, L=-pi/2)[face]; d = hz(y) if face in 'FB' else hx(y); M = T(ry=turn) @ T(u, y, d) @ T(rx=-tilt(face, y)); return M @ T(z=out)
def wide(face, y): return hx(y) if face in 'FB' else hz(y)
def at(M, *p): return (M @ np.array([*(p or (0, 0, 0)), 1.]))[:3]
def spike(hi, r=.03, h=.13, col=IR, n=None):
    """a forged point on a square foot, along +z"""
    if not hi: q = r*1.2; V = [(-q, -q, 0), (q, -q, 0), (q, q, 0), (-q, q, 0), (0, 0, h)]; return Geo(V, [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], np.array(V) + off(), np.tile((0, 0, 1.), (5, 1)), IRON, col)
    n = n or 6; R = ([(r*1.45, 0), (r*1.45, .012), (r, .016)] if hi else [(r, 0)]) + [(r*.55, h*.55), (.0025, h)]; rings = [np.c_[circle(q, n, pi/n), np.full(n, z)] for q, z in R]
    V = np.concatenate(rings); return loft(rings, V + off(), np.tile((0, 0, 1.), (len(V), 1)), IRON, col)
def plate(w, h, t, col=IR, bev=.008, k=1, top=0.):
    """a plate of iron or wood in the x, y plane, its back at z 0; `top` cuts its upper corners"""
    out = [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2 - top), (w/2 - top, h/2), (-w/2 + top, h/2), (-w/2, h/2 - top)] if top else [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)]
    out = np.array(out); s = out * [1 - 2*bev/w, 1 - 2*bev/h]; n = len(out); rings = [np.c_[out, np.zeros(n)], np.c_[out, np.full(n, t - bev)], np.c_[s, np.full(n, t)]]; V = np.concatenate(rings); return loft(rings, V[:, [0, 2, 1]] + off(), np.tile((0, 1., 0), (len(V), 1)), IRON, col)
def block(w, h, cell, hi):
    """one stone, its face towards +z and its back at z -.1; the grain is the place in its own picture"""
    d = .055; nx, ny = (9, 6) if hi else (1, 1); b = .020; V, G, F = [], [], []
    X = np.linspace(-w/2 + b, w/2 - b, nx + 1); Y = np.linspace(-h/2 + b, h/2 - b, ny + 1); r = np.random.default_rng(cell*7 + 3); bump = [(r.uniform(-w/3, w/3), r.uniform(-h/3, h/3), r.uniform(-.018, .024), r.uniform(.05, .12)) for _ in range(5)]
    f = lambda x, y: d + (sum(a*np.exp(-((x-p)**2 + (y-q)**2)/s**2) for p, q, a, s in bump) if hi else 0) + r.uniform(-.003, .003)
    for y in Y:
        for x in X: V.append((x, y, f(x, y)))
    m = nx + 1
    for j in range(ny):
        for i in range(nx): a = j*m + i; F.append([a, a+1, a+1+m, a+m])
    edge = [i for i in range(m)] + [j*m + nx for j in range(1, ny+1)] + [ny*m + i for i in range(nx-1, -1, -1)] + [j*m for j in range(ny-1, 0, -1)]; last = edge
    for z, g in ((d*.55, 0.), (-.09, 0.)):
        new = []
        for e in edge: x, y, _ = V[e]; new.append(len(V)); V.append((x + b*np.sign(x)*(abs(abs(x) - w/2 + b) < 1e-6), y + b*np.sign(y)*(abs(abs(y) - h/2 + b) < 1e-6), z))
        for i in range(len(edge)): j = (i+1) % len(edge); F.append([last[i], new[i], new[j], last[j]])
        last = new
    V = np.array(V); G = np.c_[np.clip(V[:, 0]/w + .5, .02, .98), np.clip(V[:, 1]/h + .5, .03, .97), np.full(len(V), cell)]; return Geo(V, F, G, np.tile((1., 0, 0), (len(V), 1)), STONE, (.5, .5, .5))
def sheet(P, kind, col, thick=.012):
    """a grid of points as a hide or a cloth with two sides"""
    P = np.asarray(P, float); m, n = P.shape[:2]; du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2, keepdims=True); L = np.linalg.norm; u = np.concatenate([np.zeros((m, 1)), np.cumsum(L(np.diff(P, axis=1), axis=2), 1)], 1); v = np.concatenate([np.zeros((1, n)), np.cumsum(L(np.diff(P, axis=0), axis=2), 0)], 0)
    V = np.concatenate([(P + N*thick/2).reshape(-1, 3), (P - N*thick/2).reshape(-1, 3)]); g = np.c_[u.ravel(), v.ravel(), np.zeros(m*n)] + off(); F = []; k = m*n
    for i in range(m-1):
        for j in range(n-1): a = i*n + j; F.append([a, a+1, a+1+n, a+n]); F.append([k+a, k+a+n, k+a+1+n, k+a+1])
    rim = [j for j in range(n)] + [i*n + n-1 for i in range(1, m)] + [(m-1)*n + j for j in range(n-2, -1, -1)] + [i*n for i in range(m-2, 0, -1)]
    for a, b in zip(rim, rim[1:] + rim[:1]): F.append([a, k+a, k+b, b])
    return Geo(V, F, np.r_[g, g], np.tile((0, 1., 0), (2*k, 1)), kind, col)
def pelt(g, turn=False):
    """one skin out of the picture of skins, so that no seam of it is mirrored"""
    lo = g.G[:, :2].min(0); q = (g.G[:, :2] - lo)/np.ptp(g.G[:, :2], 0).max(); g.G = np.c_[.03 + (.98 - q if turn else q)*.89, g.G[:, 2]]; return g
def link(hi, L=.115, W=.072, r=.0115):
    n, m = (14, 6) if hi else (6, 3); R = W/2 - r; P = []
    if hi:
        for i in range(n): a = 2*pi*(i+.5)/n; P.append(np.array([R*cos(a), 0, R*sin(a) + (L/2 - r - R)*(1 if sin(a) > 0 else -1)]))
    else: P = [np.array(q) for q in ((R, 0, L/2-R*.8), (-R, 0, L/2-R*.8), (-R, 0, R*.8-L/2), (R, 0, R*.8-L/2))]; r = .0135
    V, F, G, A = [], [], [], []; n = len(P)
    for i in range(n):
        t = unit(P[(i+1) % n] - P[i-1]); s = np.array([0, 1., 0]); u = np.cross(t, s)
        for j in range(m): b = 2*pi*j/m; V.append(P[i] + r*(cos(b)*s + sin(b)*u)); G.append((cos(b)*r, sin(b)*r, i*.03)); A.append(t)
    for i in range(n):
        for j in range(m): q, e = (i+1) % n, (j+1) % m; F.append([i*m+j, i*m+e, q*m+e, q*m+j])
    return Geo(V, F, G, A, IRON, (.115, .108, .105))
PITCH_ = .092
def chain(a, b, sag):
    """places for the links of a chain that hangs from a to b"""
    a, b = np.asarray(a, float), np.asarray(b, float); P = [a + (b-a)*t - [0, sag*4*t*(1-t), 0] for t in np.linspace(0, 1, 60)]; s = np.r_[0, np.cumsum([np.linalg.norm(q-p) for p, q in zip(P, P[1:])])]; n = max(2, round(s[-1]/PITCH_)); q = [np.array([np.interp(s[-1]*i/n, s, [p[k] for p in P]) for k in range(3)]) for i in range(n+1)]
    return [between((p+r)/2, r) @ T(rz=(i % 2)*pi/2) for i, (p, r) in enumerate(zip(q, q[1:]))]
def head(hi):
    """the carved beast on the end of a beam: neck at z 0, jaws open towards +z"""
    o = []; k = 12 if hi else 6; sec = lambda w, h, dy: (lambda c: np.c_[c[:, 0]*w, c[:, 1]*h + dy])(circle(1, k, pi/k))
    S = [(-.05, .085, .095, 0), (.04, .10, .115, .012), (.11, .112, .125, .02), (.17, .100, .110, .03), (.215, .074, .074, .035), (.27, .060, .052, .030), (.33, .058, .050, .038), (.365, .048, .040, .040), (.385, .024, .022, .036)]
    if not hi: S = [S[i] for i in (0, 2, 4, 6, 8)]
    o.append(spine([(0, 0, z) for z, *_ in S], [sec(w, h, y) for _, w, h, y in S], (.075, .060, .046), IRON))   # skull and muzzle
    J = [(.08, .075, .05, -.085), (.16, .070, .040, -.105), (.24, .050, .026, -.115), (.31, .040, .020, -.108), (.34, .016, .012, -.100)]
    if not hi: J = J[::2]
    o.append(spine([(0, 0, z) for z, *_ in J], [sec(w, h, y) for _, w, h, y in J], (.075, .060, .046), IRON))   # lower jaw
    for s in (-1, 1):
        o.append(spine([(s*.075, .085, .10), (s*.10, .135, .045), (s*.115, .185, -.02), (s*.105, .20, -.07)][::1 if hi else 3], [circle(q, 5 if hi else 3)*[1, .5] for q in ((.040, .034, .02, .004) if hi else (.045, .006))], (.075, .060, .046), IRON))   # ears laid back
        o.append(spine([(s*.045, .10, .215), (s*.082, .112, .175), (s*.10, .09, .13)][::1 if hi else 2], [circle(q, 5 if hi else 3) for q in ((.012, .022, .010) if hi else (.018, .014))], (.075, .060, .046), IRON))   # brow
        o.append(stud((s*.082, .070, .190), (s*.8, .1, .55), .017, hi))   # eye
        for z, h in (((.345, .055), (.30, .035), (.262, .035), (.225, .030)) if hi else ((.335, .06),)): o.append(rod((s*.040, .008, z), (s*.037, .008-h, z+.004), .010, 5 if hi else 3, (.60, .54, .42), PALE, .003))
        for z, h in (((.318, .05), (.27, .030), (.23, .026)) if hi else ((.30, .05),)): o.append(rod((s*.034, -.095, z), (s*.036, -.095+h, z+.008), .009, 5 if hi else 3, (.60, .54, .42), PALE, .003))
        if hi: o.append(stud((s*.030, .062, .372), (s*.6, .4, .7), .012, True)); o += [spine([(s*.09, .02-.05*i, .04+.02*i), (s*.128, .0-.06*i, .01), (s*.125, -.02-.07*i, -.05)], [circle(q, 5)*[1, .5] for q in (.022, .018, .004)], (.075, .060, .046), IRON) for i in range(3)]   # nostrils, mane
    if hi: o += [spine([(0, .125-.02*i, .10-.06*i), (0, .165-.012*i, .06-.06*i), (0, .17-.01*i, .01-.06*i)], [circle(q, 5)*[.5, 1] for q in (.024, .018, .004)], (.075, .060, .046), IRON) for i in range(3)]; o.append(spine([(0, -.055, .10), (0, -.058, .22), (0, -.075, .31), (0, -.088, .335)], [circle(q, 6)*[1, .35] for q in (.035, .032, .024, .006)], (.20, .055, .045), CLOTH))
    return join(o)
def strap(M, w, h, t=.012, studs=(), hi=True): return join([plate(w, h, t, IR, .004).moved(M)] + [stud(at(M, x, y, t), M[:3, 2], .016, hi) for x, y in studs])
def shield(hi):
    """a heater shield, taller than an orc's chest, its boss towards +z"""
    W, H = .245, .47; n = 11 if hi else 5; ys = np.linspace(-1, 1, n); half = lambda y: W*(1 if y > .15 else max(.02, 1 - ((.15 - y)/1.15)**2.1)); o = []; m = 6 if hi else 2; P = [[(half(y)*u, H*y, .075*(1 - u*u) + .01) for u in np.linspace(-1, 1, m+1)] for y in ys]
    g = sheet(P, WOOD, tone((.26, .20, .14)), .022); g.G = g.G[:, [0, 2, 1]]; o.append(g); edge = [(half(y), H*y, .012) for y in ys][::-1] + [(-half(y), H*y, .012) for y in ys]; edge = edge + [edge[0]]
    o.append(tube(edge, .021, 6 if hi else 3, IR, flat=.8, up=(0, 0, 1))); o.append(tube([(0, H*y, .092) for y in ys], .024, 6 if hi else 3, IR, flat=.5, up=(0, 0, 1))); o.append(tube([(W*u, .16*H, .075*(1-u*u)+.024) for u in np.linspace(-1, 1, 7 if hi else 3)], .024, 6 if hi else 3, IR, flat=.5, up=(0, 0, 1)))
    if hi: o += [stud((half(y)*s*.97, H*y, .034), (s*.2, 0, 1), .013) for y in ys[1:-1:2] for s in (-1, 1)] + [stud((.0, H*y, .104), (0, 0, 1), .014) for y in (-.6, -.25, .55, .85)]
    o.append(lathe([(.085, .085), (.110, .080), (.145, .045), (.155, .006)], 12 if hi else 6, IR, IRON).moved(np.array([[0,0,1,0],[0,1,0,.16*H],[1,0,0,0],[0,0,0,1.]]))); return join(o)
def wheel(hi):
    """four thick planks held by two bars and a tyre, on an oak hub; the outside is +x"""
    r, w = WHEEL['r'], WHEEL['w']; n = 40 if hi else 16; o = []; cuts = [-1.01, -.52, 0, .50, 1.01]
    for a, b in zip(cuts, cuts[1:]): # each plank is a slice of the disc
        y0, y1 = a*(r-.02) + .004, b*(r-.02) - .004; y0, y1 = max(y0, -(r-.02)*.999), min(y1, (r-.02)*.999); m = 9 if hi else 5; ys = np.linspace(y0, y1, m); R = r - .02; pts = [(y, np.sqrt(max(0, R*R - y*y))) for y in ys]; ring_ = [(y, z) for y, z in pts] + [(y, -z) for y, z in pts[::-1]]; ring_ = np.array(ring_); c = ring_.mean(0); s = c + (ring_ - c)*.985
        rings = [np.c_[np.full(len(ring_), x), q] for x, q in ((-w, s), (-w+.008, ring_), (w-.008, ring_), (w, s))]; V = np.concatenate(rings); o.append(loft(rings, V + off(), np.tile((0, 0, 1.), (len(V), 1)), WOOD, tone((.27, .20, .135), .2)))
    o.append(lathe([(-w-.006, r-.035), (-w-.006, r), (w+.006, r), (w+.006, r-.035)], n, IR, IRON, closed=True))
    for s in (-1, 1):
        for y in (-.33, .33): # bars across the planks, bolted
            L = np.sqrt((r-.05)**2 - .33**2) ; x = s*(w + .022); o.append(beam((x, y-L*.98, -.0) if 0 else (x, y, -L), (x, y, L), .11, .05, BEAM, up=(1, 0, 0), k=2 if hi else 1, bev=.010)); o.append(beam((x + s*.026, y, -L*.99), (x + s*.026, y, L*.99), .07, .012, IR, IRON, up=(1, 0, 0), bev=.003, k=1)) if s > 0 or hi else None
            for z in ((-.44, -.22, 0, .22, .44) if hi else (-.40, 0, .40)): o.append(stud((x + s*.032, y, z), (s, 0, 0), .020, hi)) if s > 0 or hi else None
    o.append(beam((w+.02, -.27, 0), (w+.02, .27, 0), .16, .045, BEAM, up=(1, 0, 0), k=2 if hi else 1)) # the cross bar under the hub
    o.append(lathe([(-.17, .10), (-.165, .125), (.12, .150), (.17, .135), (.19, .125), (.195, .06)], 18 if hi else 9, (.25, .18, .115), turned=True))
    for x, q in ((.125, .154), (.178, .134)): o.append(lathe([(x-.016, q-.012), (x-.016, q), (x+.016, q), (x+.016, q-.012)], 18 if hi else 9, IR, IRON, closed=True))
    o.append(lathe([(.18, .052), (.245, .050), (.255, .03), (.256, .001)], 12 if hi else 7, IR, IRON)); o.append(rod((.225, .085, 0), (.225, -.085, 0), .013, 6 if hi else 4))
    if hi:
        for i in range(20): a = 2*pi*i/20; o.append(stud((0, (r-.001)*cos(a), (r-.001)*sin(a)), (0, cos(a), sin(a)), .022))
        for i in range(24): a = 2*pi*(i+.5)/24; o.append(stud((w+.004, (r-.02)*cos(a), (r-.02)*sin(a)), (1, 0, 0), .011))
    return join(o)
def basket(hi):
    """the fire basket on a post, its foot at y 0"""
    o = [lathe([(0, .07), (.03, .085), (.045, .16), (.075, .185), (.075, .02)], 14 if hi else 8, IR, IRON).moved(np.array([[0,1,0,0],[1,0,0,0],[0,0,-1,0],[0,0,0,1.]]))]; n = 12 if hi else 8
    for i in range(n): a = 2*pi*i/n; c, s = cos(a), sin(a); o.append(tube([(.165*c, .05, .165*s), (.205*c, .16, .205*s), (.215*c, .29, .215*s), (.235*c, .37, .235*s)][::1 if hi else 3], .0125, 5 if hi else 3, IR, taper=(1, 1, 1, .25) if hi else (1.2, .4)))
    for y, q in ((.15, .208), (.28, .222)): o.append(lathe([(y-.018, q-.004), (y-.018, q+.010), (y+.018, q+.010), (y+.018, q-.004)], 18 if hi else 8, IR, IRON, closed=True).moved(np.array([[0,1,0,0],[1,0,0,0],[0,0,-1,0],[0,0,0,1.]])))
    r = np.random.default_rng(4)
    for i in range(16 if hi else 5): a = r.uniform(0, 2*pi); q = r.uniform(0, .13); d = r.uniform(.05, .075) if hi else .11; o.append(beam((q*cos(a)-d, .16+r.uniform(0, .10), q*sin(a)), (q*cos(a)+d, .17+r.uniform(0, .12), q*sin(a)+r.uniform(-.06, .06)), d*1.2, d*1.2, (.5, .5, .5), COAL, k=1, bev=.012))
    return join(o)
def rags(w, h, seed, hi):
    """a torn flag hanging in the wind: along +x from the mast at x 0"""
    r = np.random.default_rng(seed); m, n = (15, 19) if hi else (5, 7); P = np.zeros((m, n, 3)); tear = r.uniform(.72, 1., m); tear[::3] *= .72; tear = np.convolve(np.r_[tear[0], tear, tear[-1]], [.2, .6, .2], 'valid') if hi else tear
    for i in range(m):
        v = i/(m-1)
        for j in range(n): u = j/(n-1); P[i, j] = (w*u*tear[i], h*(.5 - v)*(1 - .35*u) - .10*u*u, .06*u*np.sin(5.5*u*1.3 + 1.2*v))
    return sheet(P, CLOTH, (.055, .035, .035), .006)
def build(hi=True):
    """(what it is, the piece of the tower it goes with, geometry, places). Places after the first reuse its texture."""
    P = []; k = 3 if hi else 1; sg = 4 if hi else 1; r = np.random.default_rng(21)
    def put(name, part, g, at_=I): P.append((name, part, g, at_))
    def timber(part, a, b, w, h, col=BEAM, up=(0, 1, 0), name='timber', bev=.018): put(name, part, beam(a, b, w, h, col, up=up, k=k, seg=sg, bev=bev, rough=.004 if hi else .002))
    # ---- masonry: courses of stone on all four sides, with room left for windows and the grate ----
    H = .228; COURSES = [.85 + H*(i + .5) for i in range(14)] + [4.23 + UP_*k + H*(i + .5) for k in range(X_) if k % 2 for i in range(7)]; BANDS = [k for k in range(X_) if not k % 2]   # storeys of stone, and storeys clad in iron
    SZ = [.29, .38, .48]; shapes = {}; cells = {0: [1, 5, 13, 2, 0], 1: [3, 4, 9, 10, 15, 6], 2: [7, 8, 11, 12, 14]}; order = {q: [] for q in SZ}
    for q, s in enumerate(SZ):
        for c in cells[q]: shapes[s, c] = {f: [] for f in 'LRFB'}
    WIN = {'R': [(-.72, 3.20, .10, .15), (.88, 3.40, .10, .14), (.10, 2.74, .20, .17)], 'L': [(.72, 3.20, .10, .15), (-.88, 3.40, .10, .14), (-.10, 2.74, .20, .17)], 'F': [(-.45, 2.9, .07, .22), (.45, 2.9, .07, .22)], 'B': []}
    LOOPS = [5.10 + UP_*q for q in range(X_)]
    for y in LOOPS:
        for f, us in (('L', (-.62, .62)), ('R', (-.62, .62)), ('F', (-.50, .50)), ('B', (-.55, .55))): WIN[f] = WIN[f] + [(u, y, .075, .30) for u in us]
    for f in 'LRFB':
        put('wall', 'wall' + f, join([Geo(q := np.array([at(on(f, u, y, o_), 0, 0, 0) for o_ in (-.03, -.16) for u, y in ((a, c), (b, c), (b, d), (a, d))]), [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], np.c_[np.tile([(a, c), (b, c), (b, d), (a, d)], (2, 1)), np.zeros(8)], np.tile((1., 0, 0), (8, 1)), CLOTH, (.135, .118, .10))
             for a, b, c, d in ([(-1.22 - WIDER[0], 1.22 + WIDER[0], .8, 4.05)] if f != 'B' else [(-1.22 - WIDER[0], 1.22 + WIDER[0], .8, GRATE[1]), (-1.22 - WIDER[0], -GRATE[0], GRATE[1], 4.05), (GRATE[0], 1.22 + WIDER[0], GRATE[1], 4.05), (-GRATE[0], GRATE[0], GRATE[2], 4.05)]) + [(-1.22 - .6*WIDER[0], 1.22 + .6*WIDER[0], 4.05 + UP_*j, 4.05 + UP_*(j + 1)) for j in range(X_)]]))
        for y in COURSES:
            end = wide(f, y) - .10; u = -end - r.uniform(0, .3); last = None
            while u < end:
                s = SZ[r.choice(3, p=[.28, .42, .30])]; a, b = max(u, -end), min(u + s, end); u += s
                if b - a < .10: continue
                gaps = [(-GRATE[0], GRATE[0])] if f == 'B' and GRATE[1] - .02 < y < GRATE[2] + .02 else [(p - w, p + w) for p, q, w, h in WIN[f] if abs(q - y) < h + H*.42]
                spans = [(a, b)]
                for g0, g1 in gaps: spans = [t for p, q in spans for t in ([(p, min(q, g0))] if p < g0 else []) + ([(max(p, g1), q)] if q > g1 else [])]
                for p, q in spans:
                    if q - p < .07: continue
                    s = min(SZ, key=lambda z: abs(z - (q-p))); c = r.choice([c for c in cells[SZ.index(s)] if c != last]); last = c
                    shapes[s, c][f].append(on(f, (p+q)/2, y, r.uniform(-.012, .012)) @ T(rz=r.uniform(-.008, .008)) @ np.diag([(q-p-.014)/s, 1, 1, 1]))
    for (s, c), by in shapes.items(): # one stone, cut once and laid many times
        g = block(s, H - .014, int(c), hi); first = True
        for f, m in by.items():
            if m: P.append((f'stone{c}', 'wall' + f, g, m))
    for f in 'LR': # windows: a dark hole, a stone sill, bars in the larger one
        for u, y, w, h in WIN[f]:
            if h == .30: continue
            put('hole', 'wall' + f, beam((0, 0, -.02), (0, 0, .015), 2*w, 2*h, (.012, .011, .010), CLOTH, k=1, bev=.002).moved(on(f, u, y))); put('sill', 'wall' + f, beam((-w-.05, -h-.02, .05), (w+.05, -h-.02, .05), .10, .06, IR, IRON, k=1, bev=.01).moved(on(f, u, y))); put('sill', 'wall' + f, beam((-w-.05, h+.02, .045), (w+.05, h+.02, .045), .09, .05, IR, IRON, k=1, bev=.01).moved(on(f, u, y)))
            if w > .15 and h < .3: put('bars', 'wall' + f, join([rod((x, -h, .05), (x, h, .05), .012, 6 if hi else 3) for x in np.linspace(-w, w, 6)[1:-1]] + [rod((-w, q, .05), (w, q, .05), .012, 6 if hi else 3) for q in np.linspace(-h, h, 5)[1:-1]]).moved(on(f, u, y)))
    for f in 'F': 
        for u, y, w, h in [q for q in WIN[f] if q[3] < .3]: put('hole', 'wallF', beam((0, 0, -.02), (0, 0, .015), 2*w, 2*h, (.012, .011, .010), CLOTH, k=1, bev=.002).moved(on(f, u, y)))
    # ---- the storeys clad in iron, and the arrow loops of all the added ones ----
    def sheet_iron(g): # each plate is one piece out of the picture of iron, none of it mirrored
        q = g.G - g.G.min(0); g.G = np.c_[.015 + r.uniform(0, .05) + q[:, 0]*.33, q[:, 1]*.33, .015 + r.uniform(0, .05) + q[:, 2]*.36]; return g
    arm_ = lambda w, h: join([sheet_iron(plate(w - .012, h - .012, .026, (.125, .118, .116), .006, top=.02))] + [stud((x, y, .026), (0, 0, 1), .017, hi) for x in ((-w/2 + .05, 0, w/2 - .05) if hi else (-w/2 + .05, w/2 - .05)) for y in ((-h/2 + .05, 0, h/2 - .05) if hi else (-h/2 + .05, h/2 - .05))])
    for fl in BANDS:
        for f in 'LRFB':
            y0, y1 = 4.25 + UP_*fl, 5.84 + UP_*fl
            for row in range(3):
                y = y0 + (row + .5)*(y1 - y0)/3; e = wide(f, y) - .12; n = 4; w = 2*e/n
                for shift in range(n): u = -e + (shift + .5)*w; put('clad', 'wall' + f, arm_(w, (y1 - y0)/3), [on(f, u, y, .0 + .012*((row + shift) % 2)) @ T(rz=r.uniform(-.012, .012))])
    for f in 'LRFB':
        for u, y, w, h in WIN[f]:
            if h != .30: continue
            M = on(f, u, y); put('loop', 'wall' + f, join([beam((s*(w + .035), -h - .06, .045), (s*(w + .035), h + .06, .045), .075, .11, IR, IRON, up=(0, 0, 1), k=1, bev=.01) for s in (-1, 1)] + [beam((-w - .09, s*(h + .035), .05), (w + .09, s*(h + .035), .05), .13, .075, IR, IRON, k=1, bev=.01) for s in (-1, 1)] + [beam((0, 0, .02), (0, 0, .045), 2*w, 2*h, (.012, .011, .010), CLOTH, k=1, bev=.002)] + [spike(hi, .022, .10).moved(T(q, h + .035, .11)) for q in (-.09, .09)]).moved(M))
    # ---- corner posts in their iron ----
    tops = {(1, 1): 7.36 + U, (-1, 1): 7.20 + U, (1, -1): 7.22 + U, (-1, -1): 7.12 + U}; W = .29; sp = spike(hi, .032, .15); strapY = [.98, 1.42, 1.86, 3.00, 3.56] + [y + UP_*k for k in range(X_) for y in (4.62, 5.42)] + [4.70 + D, 5.32 + D, 5.90 + U, 6.62 + U]; spikes = {q: [] for q in ('base', 'post', 'mid', 'gallery', 'roof', 'pal')}
    for (sx, sz), top in tops.items():
        c = lambda y: np.array([sx*(hx(y) - .02), y, sz*(hz(y) - .02)]); ys = [.52, 2.35] + [4.14 + UP_*k for k in range(X_ + 1)] + [6.05 + U, top]
        for i, (a, b) in enumerate(zip(ys, ys[1:])): timber('post' if b < 6.5 + D else 'roof', c(a), c(b), W - .008*i, W - .008*i, tone(BEAM, .25), up=(0, 0, 1), bev=.028)
        cap = beam(c(top - .06), c(top + .03), W + .03, W + .03, IR, IRON, up=(0, 0, 1), k=1, bev=.02); put('cap', 'roof', cap)
        for y in strapY:
            p = c(y); w = W + .012; part = 'post' if y < 5.6 + D else 'roof'; put('band', part, join([beam(p - [0, .045, 0], p + [0, .045, 0], w, w, IR, IRON, up=(0, 0, 1), k=1, bev=.006)] + [stud(p + np.array(n)*w/2 + np.array([n[2], 0, n[0]])*q, n, .017, hi) for n in ((sx, 0, 0), (0, 0, sz)) for q in ((-.095, .095) if hi else ())]))
            if y in (1.42, 1.86, 3.00, *[5.42 + UP_*k for k in range(X_)], 5.32 + D, 5.90 + U, 6.62 + U): # pairs of points on both outer faces
                for n in ((sx, 0, 0), (0, 0, sz)):
                    for q in (-.06, .06): n_ = np.array(n, float); spikes['post' if y < 5.6 + D else 'roof'].append(between(p + n_*(w/2 - .004) + np.array([n[2], 0, n[0]])*q, p + n_))
    # ---- the four sides: X braces with iron at the crossing, beams with points, heads on their ends ----
    hd = head(hi); heads = {'gallery': [], 'mid': []}; plateX = plate(.21, .21, .014, IR, .004, top=.05); crossing = {}
    for f in 'LRFB':
        for lo, hi_ in ((.86, 2.27), (2.44, 4.05), *[(4.23 + UP_*k, 4.05 + UP_*(k + 1)) for k in range(X_)]):
            if lo > 4: # knees in the corners leave the loops free
                a, b = wide(f, lo) - .15, wide(f, hi_) - .15
                for s in (-1, 1):
                    for u, v, q in ((a, lo + .62, lo + .03), (b, hi_ - .62, hi_ - .03)): timber('wall' + f, at(on(f, s*u, v, .115)), at(on(f, s*(u - .50), q, .115)), .13, .085, up=on(f, 0, lo)[:3, 2], name='brace', bev=.014)
                continue
            a, b = wide(f, lo) - .17, wide(f, hi_) - .17
            if f == 'B' and lo > 2: # the hole they climb in through stays clear: short braces across its corners
                for s in (-1, 1):
                    for u, v, p, q in ((a, 3.12, .66, lo + .02), (b, 3.44, .66, hi_ + .02)):
                        timber('wallB', at(on(f, s*u, v, .115)), at(on(f, s*p, q, .115)), .145, .085, up=on(f, 0, lo)[:3, 2], name='brace', bev=.014); d = np.arctan2(q - v, s*(p - u)); m = .82
                        crossing.setdefault('shoeB', []).append(on(f, s*(u*m + p*(1 - m)), v*m + q*(1 - m), .160) @ T(rz=d))
                continue
            for s in (-1, 1): timber('wall' + f, at(on(f, -s*a, lo, .115 + .03*(s > 0))), at(on(f, s*b, hi_, .115 + .03*(s > 0))), .155, .085, up=on(f, 0, lo)[:3, 2], name='brace', bev=.014)
            y = (lo + hi_)/2 - .02; M = on(f, 0, y, .185) @ T(rz=pi/4); crossing.setdefault('wall' + f, []).append(M)
            for s in (-1, 1): # iron shoes where the braces meet the posts
                for (u, v) in ((a, lo + .16), (b, hi_ - .16)): d = np.arctan2(hi_ - lo, a + b)*(1 if (v < y) == (s < 0) else -1); q = on(f, s*(u - .17), v, .165) @ T(rz=d); crossing.setdefault('shoe' + f, []).append(q)
        for y, name, w, h, out, part, ext in ((2.355, 'mid', .17, .19, .13, 'wall' + f, .22), *[(4.13 + UP_*k, 'belt', .19, .20, .12, 'wall' + f, .24) for k in range(X_)], (4.13 + D, 'gallery', .22, .20, .11, 'floor', .30), (6.06 + U, 'roof', .20, .20, .10, 'roof', .36)):
            e = wide(f, y) + ext; timber(part, at(on(f, -e, y, out + (.0 if f in 'FB' else .0))), at(on(f, e, y, out)), w, h, up=(0, 1, 0), bev=.02)
            m = int(2*wide(f, y)/.30)
            for i in range(m): # a row of points along it
                u = (i + .5)/m*2 - 1; spikes['roof' if name == 'roof' else 'gallery' if name == 'gallery' else 'wall' + f] = spikes.get('roof' if name == 'roof' else 'gallery' if name == 'gallery' else 'wall' + f, []); q = on(f, u*(wide(f, y) - .16), y - .01, out + w/2 - .006); clear = f == 'B' and (name == 'mid' and abs(q[0, 3]) < .44 or (name == 'gallery' and not D or name == 'belt' and y < 4.2) and abs(abs(q[0, 3]) - .42) < .09); clear or (spikes['roof' if name == 'roof' else 'gallery' if name == 'gallery' else 'wall' + f]).append(q @ T(rx=.12))
            for s in (-1, 1): # beams end in heads, those of the roof in iron points
                M = on(f, s*(e - .05), y, out) @ T(ry=s*pi/2)
                if name == 'gallery': heads['gallery'].append(M @ T(z=.03, k=1.15))
                elif name == 'mid' and f in 'LR' and (s > 0) == (f == 'L'): heads['mid'].append(M @ T(z=.03, k=1.05))
                else: spikes['roof'].append(M @ T(z=.03) @ np.diag([2.2, 2.2, 1.7, 1])) if name == 'roof' else spikes['wall' + f].append(M @ T(z=.03) @ np.diag([1.9, 1.9, 1.3, 1]))
    put('head', 'floor', hd, heads['gallery']); put('head', 'post', hd, heads['mid']); cross_ = join([plateX] + [stud((x, y, .014), (0, 0, 1), .02, hi) for x in (-.06, .06) for y in (-.06, .06)]); shoe = join([plate(.30, .17, .014, IR, .004)] + [stud((x, 0, .014), (0, 0, 1), .018, hi) for x in (-.09, .09)])
    for q, m in crossing.items(): put('cross' if q[:4] == 'wall' else 'shoe', q if q[:4] == 'wall' else 'wall' + q[-1], cross_ if q[:4] == 'wall' else shoe, m)
    # ---- undercarriage ----
    gx, gz = WIDER
    for sx in (-1, 1): timber('base', (sx*(1.28 + gx), .69, -1.68 - gz), (sx*(1.28 + gx), .69, 1.68 + gz), .22, .24)
    for sz in (-1, 1):
        timber('base', (-1.50 - gx, .66, sz*(1.50 + gz)), (1.50 + gx, .66, sz*(1.50 + gz)), .22, .22); timber('base', (-1.46 - gx, WHEEL['r'], sz*WHEEL['z']), (1.46 + gx, WHEEL['r'], sz*WHEEL['z']), .20, .18)
        put('axle', 'base', rod((-1.80 - gx - TWIN*TWO, WHEEL['r'], sz*WHEEL['z']), (1.80 + gx + TWIN*TWO, WHEEL['r'], sz*WHEEL['z']), .05, 10 if hi else 6, IR))
        for sx in (-1, 1): spikes['base'].append(between((sx*(1.5 + gx), .66, sz*(1.50 + gz)), (sx*4, .66, sz*(1.50 + gz))) @ np.diag([2., 2., 1.6, 1])); put('cap', 'base', beam((sx*(1.42 + gx), .66, sz*(1.50 + gz)), (sx*(1.50 + gx), .66, sz*(1.50 + gz)), .235, .235, IR, IRON, k=1, bev=.01))
        for u in (-1.12, -.84, -.42, 0, .42, .84, 1.12): sz < 0 and abs(u) < .5 or spikes['base'].append(between((u, .655, sz*(1.61 + gz)), (u, .655, sz*4)) @ np.diag([1.5, 1.5, 1.35, 1]))
    under = [beam((x, .80, -1.4 - gz), (x, .80, 1.4 + gz), .30, .05, tone(BLACK), k=1) for x in np.linspace(-1.05 - gx, 1.05 + gx, 7)]; put('boards', 'base', join(under[:1])); [put('boards', 'base', g) for g in under[1:]]
    put('wheel', 'wheel', wheel(hi), [T(s*(WHEEL['x'] + o_), WHEEL['r'], z*WHEEL['z'], ry=0 if s > 0 else pi) for o_ in ((0, TWIN) if TWO else (0,)) for s in (-1, 1) for z in (1, -1)])
    if TWO: # the beam two giants push: a baulk on either side of the ladder, bolted to the corner post and stayed below
        for s in (-1, 1):
            y, z = 2.62, -hz(2.62) - .24; a, b = s*.46, s*(BAR + .18); timber('post', (a, y, z), (b, y, z), .24, .26, tone(BEAM, .2), bev=.022); q = s*(hx(1.7) - .02)
            timber('post', (q, 1.62, -hz(1.62) - .10), (s*(BAR - .25), y - .10, z), .13, .13, name='brace', bev=.014)
            for x in (a + s*.05, s*(hx(2.62) - .02), b - s*.05): put('band', 'post', join([beam((x - .05, y, z), (x + .05, y, z), .262, .282, IR, IRON, k=1, bev=.006), stud((x, y, z - .14), (0, 0, -1), .022, hi)]))
            spikes['post'] = spikes.get('post', []) + [between((b, y, z), (s*9, y, z)) @ np.diag([2.4, 2.4, 1.8, 1])]
    # ---- the gallery: a floor with a hatch, parapets of spiked iron at the sides and front, shields at the back ----
    for i, x in enumerate(np.linspace(-1.06, 1.06, 9)):
        for a, b in (((-1.32, -1.12), (-.42, 1.40)) if abs(x) < .4 else ((-1.32, 1.40),)): timber('floor', (x, FLOOR - .035, a), (x, FLOOR - .035, b), .255, .06, tone(BLACK, .3), name='board', bev=.008)
    pw, ph = .33, .74; psp = [(x, y) for y in (-.27, -.09, .09, .27) for x in (-.09, .09)]
    big = join([plate(pw, ph, .022, IRD, .006, top=.03)] + [spike(hi, .021 if hi else .03, .085, IR, 5 if hi else 3).moved(T(x, y, .020)) for x, y in (psp if hi else psp)] + ([stud((x, y, .022), (0, 0, 1), .013) for x in (-.14, .14) for y in (-.33, 0, .33)] if hi else []))
    sh = shield(hi); G0 = FLOOR + .03
    for f in 'LRFB':
        w = wide(f, 4.6 + D) - .14; back = {'F': 'parF', 'B': 'parB', 'L': 'parL', 'R': 'parR'}[f]; us = np.linspace(-w + .06, w - .06, 9 if f in 'LR' else 8)
        for i, u in enumerate(us): # boards behind the iron
            if f == 'F' and abs(u) < HALF + .06: continue
            if f == 'B' and 0: continue
            q = r.uniform(-.05, .06); timber(back, at(on(f, u, G0 + .0, .02)), at(on(f, u, 5.10 + D + q, .02)), .20, .05, tone(BLACK, .3), up=on(f, 0, 5 + D)[:3, 2], name='board', bev=.008)
        for a, b in (((-w, -HALF - .06), (HALF + .06, w)) if f == 'F' else ((-w, w),)):
            timber(back, at(on(f, a, 4.98 + D, -.055)), at(on(f, b, 4.98 + D, -.055)), .09, .11, bev=.012); timber(back, at(on(f, a, 4.42 + D, -.055)), at(on(f, b, 4.42 + D, -.055)), .09, .10, bev=.012)
        if f in 'LR': put('plate', back, big, [on(f, u, 4.70 + D + r.uniform(-.015, .015), .055) @ T(rz=r.uniform(-.02, .02), rx=.03) for u in np.linspace(-w + .17, w - .17, 6)])
        elif f == 'F': put('plate', back, big, [on(f, s*(HALF + .27), 4.70 + D, .055) for s in (-1, 1)])
        else: put('shield', back, sh, [on(f, u, 4.62 + D + r.uniform(-.02, .02), .06) @ T(rz=r.uniform(-.05, .05), rx=.05) for u in (-.74, -.02, .70)])
    # ---- roof: knee braces, deck, palisade of spiked iron with points over it ----
    for (sx, sz) in tops:
        for dx, dz in ((1, 0), (0, 1)):
            y0, y1 = 5.38 + U, 5.97 + U; a = np.array([sx*(hx(y0) - .02), y0, sz*(hz(y0) - .02)]); b = np.array([sx*(hx(y1) - .02 - dx*.62), y1, sz*(hz(y1) - .02 - dz*.62)]); timber('roof', a, b, .13, .12, name='brace', bev=.014)
    for i, x in enumerate(np.linspace(-1.05, 1.05, 8)): timber('roof', (x, 6.19 + U, -1.36), (x, 6.19 + U, 1.36), .285, .06, tone(BLACK, .3), name='board', bev=.008)
    for z in (-.7, 0, .7): timber('roof', (-1.2, 6.08 + U, z), (1.2, 6.08 + U, z), .14, .16)
    tall = join([plate(.36, .84, .024, IRD, .006, top=.05)] + [spike(hi, .022 if hi else .032, .09, IR, 5 if hi else 3).moved(T(x, y, .022)) for x, y in [(x, y) for y in (-.31, -.10, .11, .31) for x in (-.10, .10)]] + ([stud((x, y, .024), (0, 0, 1), .013) for x in (-.155, .155) for y in (-.38, -.13, .13, .36)] if hi else [])); pt = spike(hi, .030, .30)
    for f in 'LRFB':
        w = wide(f, 6.6 + U) - .10; n = 5 if f in 'LR' else 4; e = 'pal' + f; us = np.linspace(-w + .22, w - .22, n); put('tallplate', e, tall, [on(f, u, 6.60 + U + r.uniform(-.02, .03), .075) @ T(rz=r.uniform(-.025, .025), rx=.05 + r.uniform(-.02, .02)) for u in us])
        for y in (6.38 + U, 6.82 + U): timber(e, at(on(f, -w, y, .015)), at(on(f, w, y, .015)), .075, .10, bev=.010)
        st = [(a + b)/2 for a, b in zip(us, us[1:])] + [us[0] - .235, us[-1] + .235]
        for u in st: q = r.uniform(-.04, .05); a = on(f, u, 6.16 + U, .055); timber(e, at(a), at(on(f, u, 6.98 + U + q, .055)), .10, .06, tone(BEAM, .3), up=a[:3, 2], name='stake', bev=.010); spikes.setdefault(e, []).append(on(f, u, 6.97 + U + q, .055) @ T(rx=-pi/2) @ np.diag([1, 1, 1.6, 1]))
        for u in us:
            for d in (-.09, .09): spikes.setdefault(e, []).append(on(f, u + d, 7.02 + U, .085) @ T(rx=-pi/2) @ np.diag([.8, .8, 1.15, 1]))
    # ---- fire baskets and torn banners on the posts ----
    bk = basket(hi); c = lambda sx, sz, y: np.array([sx*(hx(y) - .02), y, sz*(hz(y) - .02)]); put('basket', 'roof', bk, [T(*c(1, -1, tops[1, -1] + .02)), T(*c(-1, -1, tops[-1, -1] + .02), k=.9)])
    for n, (sx, sz, seed) in enumerate(((1, 1, 3), (-1, -1, 9))):
        a = c(sx, sz, tops[sx, sz]) + ([0, 0, 0] if n == 0 else [-.10, 0, .17]); b = a + [0, .92, 0]; put('mast', 'roof', join([rod(a - [0, .1, 0], b, .020, 8 if hi else 5, IR), spike(hi, .03, .16).moved(T(*b, rx=-pi/2))])); put('flag', 'flag%d' % n, rags(.78, .46, seed, hi), [T(*(b - [0, .26, 0]), ry=pi/2)])
    # ---- chains and ropes ----
    lk = link(hi); CH = {'roof': [], 'wall': []}
    for f in 'LRB':
        w = wide(f, 5.95 + U) - .12; y = 5.98 + U; a, m, b = (at(on(f, u, y, .16)) for u in (-w, .06, w)); CH['roof'] += chain(a, m, .30) + chain(m, b, .36) + chain(m, m - [0, .55, 0], 0) + chain(b - [0, .02, 0], b - [0, .42, 0], 0)
    for f, u, y0, y1 in (('L', -.30, 2.25, 1.35), ('R', .30, 2.25, 1.35), ('L', .55, 4.0, 3.45), ('R', -.55, 4.0, 3.45)): CH['wall'] += chain(at(on(f, u, y0, .24)), at(on(f, u, y1, .22)), 0)
    put('link', 'roof', lk, CH['roof']); put('link', 'post', lk, CH['wall']); RP = lambda pts, rad=.017, part='post': put('rope', part, rope(smooth(pts, 17 if hi else 6), rad, 8 if hi else 4))
    for f, s in (('L', 1), ('R', -1)): # ropes let down over the side, one of them drawn across to the middle beam
        RP([at(on(f, s*-.52, 4.22 + D, .24)), at(on(f, s*-.55, 3.2, .23)), at(on(f, s*-.50, 2.2, .26)), at(on(f, s*-.58, 1.3, .22)), at(on(f, s*-.55, .92, .20))]); RP([at(on(f, s*-1.05, 4.75 + D, .12)), at(on(f, s*-.70, 3.95 + D, .24)), at(on(f, s*-.22, 3.35, .25)), at(on(f, s*-.10, 2.45, .26)), at(on(f, s*-.12, 1.5, .24))]); RP([at(on(f, s*-.30, 3.0, .24)), at(on(f, s*-.27, 2.4, .25)), at(on(f, s*-.33, 1.75, .22))], .014)
    RP([(-.9, .56, -1.62), (-.4, .50, -1.63), (.1, .55, -1.62), (.6, .49, -1.63), (.95, .56, -1.62)], .018)
    def lash(M, w, h, n, part, rad=.016): # turns of rope round a timber that runs along x of M
        m = (12 if hi else 5)*n; put('lash', part, rope([at(M, (t/(2*pi*n) - .5)*n*2.05*rad + (.01*np.sin(3*t)), *(np.array([cos(t), sin(t)])*[h/2 + rad, w/2 + rad]/max(abs(cos(t)), abs(sin(t)))**.55)) for t in np.linspace(0, 2*pi*n, m + 1)], rad, 7 if hi else 3))
    for f, s in (('L', 1), ('R', -1), ('B', 1), ('F', 1)):
        for u in ((-.62, .75) if f != 'F' else (.7,)): lash(on(f, s*u, 2.355, .13), .18, .20, 5 if hi else 3, 'wall' + f)
        lash(on(f, s*.33, 1.27, .13) @ T(rz=s*.55), .13, .20, 4 if hi else 2, 'wall' + f)
    for u in (-.55, .62): lash(T(u, .66, -1.50), .24, .24, 4 if hi else 2, 'base', .018)
    # ---- the grate, and what can be seen behind it ----
    gw, g0, g1 = GRATE; bars = [beam((x, g0 - .04, 0), (x, g1 + .04, 0), .048, .020, IR, IRON, up=(0, 0, 1), k=1, bev=.004) for x in np.linspace(-gw + .05, gw - .05, 10)] + [beam((-gw - .03, y, .018), (gw + .03, y, .018), .046, .020, IR, IRON, up=(0, 1, 0), k=1, bev=.004) if 0 else beam((-gw - .03, y, .018), (gw + .03, y, .018), .020, .046, IR, IRON, up=(0, 1, 0), k=1, bev=.004) for y in np.linspace(g0 + .09, g1 - .09, 7)]
    if hi: bars += [stud((x, y, .029), (0, 0, 1), .014) for x in np.linspace(-gw + .05, gw - .05, 10) for y in np.linspace(g0 + .09, g1 - .09, 7)]
    bars += [spike(hi, .024, .10).moved(T(x, g1 + .03, 0, rx=-pi/2)) for x in np.linspace(-gw + .05, gw - .05, 10)]; put('grate', 'grate', join(bars), [T(0, 0, -hz(3.25) - .03, ry=pi)])
    for s in (-1, 1): put('frame', 'wallB', beam(at(on('B', s*(gw + .015), g0 - .02, .015)), at(on('B', s*(gw + .015), g1 + .02, .015)), .075, .10, IR, IRON, up=(0, 0, 1), k=1, bev=.01))
    put('frame', 'wallB', beam(at(on('B', -gw - .05, g0 - .01, .03)), at(on('B', gw + .05, g0 - .01, .03)), .13, .07, IR, IRON, k=1, bev=.01))
    # ---- the way in: a ladder on the back up to the hole, with two poles to hold on to beside the hole, a landing behind it and a ladder on to the gallery.
    # Heights as in LADDER and LOFT of src/sim/bastion-plan.ts, which count from the ground: the wheels lift all of this by `up_` ----
    up_ = WHEEL['r']*.16; BACK_ = max(hz(y) - (1.46 - SLOPE*(y - .8)) for y in np.linspace(.6, 4.2, 9)) if D else 0.; lz = lambda y: -1.865 - BACK_ + .055*y; OLD = (.44, .32, .20)
    for s in (-1, 1): put('ladder', 'wallB', beam((s*.27, .13 - up_, lz(.13)), (s*.27, 2.78 - up_, lz(2.78)), .062, .072, tone(OLD), up=(0, 0, 1), k=k, seg=sg, bev=.012, rough=.003 if hi else 0))
    for i in range(1, 10): y = .27*i; put('rung', 'wallB', rod((-.335 - r.uniform(0, .03), y - up_, lz(y)), (.335 + r.uniform(0, .03), y - up_, lz(y)), .026, 9 if hi else 5, tone((.52, .39, .25)), WOOD))
    def bind(p, q, rad=.013): # rope round a stile of the ladder where a rung crosses it
        n = 2; m = 24 if hi else 5; put('lash', 'wallB', rope([np.array([p + cos(t)*(.031 + rad*1.3)*1.12, q - up_ + (t/(4*pi) - .5)*.075 + .022*np.sin(t), lz(q) + sin(t)*(.036 + rad*1.3)*1.12]) for t in np.linspace(0, 2*pi*n, m + 1)], rad, 6 if hi else 3))
    for s in (-1, 1):
        for i in range(1, 10) if hi else range(1, 10, 2): bind(s*.27, .27*i)
        put('pole', 'wallB', beam((s*.335, 2.20 - up_, lz(2.2) + .004), (s*.42, 4.30 - up_, lz(4.30) - .0235), .056, .060, tone(OLD), up=(0, 0, 1), k=k, seg=sg, bev=.012, rough=.003 if hi else 0))
        for y in (2.29, 2.66): put('lash', 'wallB', rope([np.array([s*.305 + cos(t)*.088, y - up_ + (t/(6*pi) - .5)*.10, lz(y) + sin(t)*.056]) for t in np.linspace(0, 6*pi, 49 if hi else 12)], .014, 6 if hi else 3))
        for y, z in ((.66, -1.58 - WIDER[1]), (2.355, -hz(2.355) - .177))[:2 if hi else 1]: put('bracket', 'wallB', join([beam((s*.27, y, z), (s*.27, y, lz(y) - .045), .05, .016, IR, IRON, k=1, bev=.004), beam((s*.27 - .05, y, lz(y + up_) - .045), (s*.27 + .05, y, lz(y + up_) - .045), .05, .014, IR, IRON, k=1, bev=.004)]))
        put('strap', 'wallB', beam((s*.42 - .05, 4.13, lz(4.30) - .0615), (s*.42 + .05, 4.13, lz(4.30) - .0615), .05, .014, IR, IRON, k=1, bev=.004))
    for x in np.linspace(-.62, .62, 6): put('board', 'floor', beam((x, 2.70 - up_ - .03, -1.36), (x, 2.70 - up_ - .03, -.52), .235, .055, tone(BLACK, .3), k=1, bev=.008))
    for s in (-1, 1): put('ladder', 'floor', beam((s*.34, 2.62 - up_, -.48), (s*.34, FLOOR + .86, -.48), .062, .062, tone(OLD), up=(0, 0, 1), k=1, bev=.010))
    put('ladder', 'floor', join([rod((-.36, 2.7 + i*(1.6 + D)/STEPS - up_, -.48), (.36, 2.7 + i*(1.6 + D)/STEPS - up_, -.48), .024, 8 if hi else 5, (.36, .27, .18), WOOD) for i in range(1, STEPS)]))
    # ---- the ramp, drawn about its hinge as it lies when it is down: +z away from the tower, hides below ----
    # floors inside the added storeys, with the hole for the ladder
    for fl in range(X_):
        for i, x in enumerate(np.linspace(-1.1, 1.1, 7)):
            for a, b in (((-1.34, -1.12), (-.42, 1.38)) if abs(x) < .45 else ((-1.34, 1.38),)): put('board', 'wallL' if x < 0 else 'wallR', beam((x, 4.13 + UP_*fl, a), (x, 4.13 + UP_*fl, b), .35, .06, tone(BLACK, .3), k=1, bev=.008))
    n = 7; pl = []
    for i in range(n): x = -HALF + (i + .5)*2*HALF/n; put('board', 'bridge', beam((x, .0, .02), (x, .0, RAMP + r.uniform(-.05, .03)), 2*HALF/n - .010, .062, tone(BLACK, .35), k=k, seg=sg, bev=.010, rough=.004))
    for s in (-1, 1): put('timber', 'bridge', beam((s*(HALF + .045), .0, -.02), (s*(HALF + .045), .0, RAMP + .02), .11, .15, BEAM, k=k, seg=sg, bev=.016))
    for z in (.35, 1.15, 1.95): put('batten', 'bridge', beam((-HALF - .05, .048, z), (HALF + .05, .048, z), .09, .035, BEAM, k=1, bev=.008)); put('batten', 'bridge', join([beam((-HALF - .11, -.055, z), (HALF + .11, -.055, z), .10, .05, IR, IRON, k=1, bev=.008)] + [stud((x, -.080, z), (0, -1, 0), .022, hi) for x in np.linspace(-.6, .6, 5)]))
    teeth = [T(s*(HALF + .10), -.02, z, ry=s*pi/2) @ np.diag([1.9, 1.9, 1.25, 1]) for s in (-1, 1) for z in np.linspace(.22, RAMP - .1, 10)] + [T(x, -.0, RAMP + .015) @ np.diag([1.9, 1.9, 1.5, 1]) for x in np.linspace(-HALF, HALF, 7)]; put('spike', 'bridge', sp, teeth); put('batten', 'bridge', beam((-HALF - .10, 0, RAMP + .0), (HALF + .10, 0, RAMP + .0), .05, .17, IR, IRON, k=1, bev=.01))
    m, n = (19, 13) if hi else (6, 4); h = np.random.default_rng(8)
    for j, (z0, z1) in enumerate(((.10, 1.30), (1.18, 2.36))): # two hides nailed over its outer side, sagging between the irons
        w = np.array([[((u*2 - 1)*(HALF + .02 + .05*np.sin(7*v + j)), -.048 - .012*j - .03*np.sin(pi*u)*np.sin(pi*v*2)**2 - .012*np.sin(9*u + 5*v), z0 + (z1 - z0)*v + .04*np.sin(6*u + j*2)) for u in np.linspace(0, 1, n)] for v in np.linspace(0, 1, m)]); put('hide', 'bridge', pelt(sheet(w, HIDE, (.5, .5, .5), .014), j))
    for f, s in (('L', 1), ('R', -1)): # a hide over the front end of either parapet, and one below the gallery in front
        w = np.array([[at(on(f, s*(.93 + .42*u), 5.14 + D - .82*v - .05*np.sin(4*u + 1)*v, .10 + .10*np.sin(pi*v)*(.4 + .3*np.sin(6*u)))) for u in np.linspace(0, 1, 9 if hi else 3)] for v in np.linspace(0, 1, 13 if hi else 4)]); 
    w = np.array([[at(on('F', (u*2 - 1)*1.05, 4.06 + D - .95*v - .10*np.sin(5*u + 1)*v, .25 + .05*np.sin(pi*2*u*1.5)*v)) for u in np.linspace(0, 1, 21 if hi else 7)] for v in np.linspace(0, 1, 11 if hi else 4)]); put('hide', 'wallF', pelt(sheet(w, HIDE, (.5, .5, .5), .014)))
    for q, m in spikes.items():
        if m: put('spike', q, sp, m)
    return P
STEPS = 6 + round(D/.267)
ANCHOR = [(s*(hx(6.4 + D) - .02), 6.42 + U, hz(6.4 + D) - .0) for s in (-1, 1)]; EYE = [(s*(HALF + .09), .06, RAMP - .22) for s in (-1, 1)]  # where the two chains of the ramp are held, and where they hold it
