# The volley cart, from the picture: two wheels, two shafts, a rack with ten crossbows in two rows, a windlass and a release lever.
from geo import *
IR = (.12, .115, .115); IRD = (.075, .072, .075); STEEL = (.19, .19, .20)
WHEEL = dict(x=.86, y=.56, z=.34); AXLE = (.885, -.86); PITCH = 0.  # level, because the bolts leave level
ROWS = [1.335, 1.80]  # top of each beam
XS = [-.84, -.42, 0, .42, .84]; LONGS = (0, 2, 4)
KINDS = {'long': dict(nose=.50, prod=.47, nut=.164), 'short': dict(nose=.22, prod=.19, nut=-.116)}
BUTT, SEAT, TALL, HALF, ROOT = -.47, .052, .100, .30, .03; WIDE = dict(long=1.24, short=1.06)
def bows():
    """row, column, kind and its frame: origin over the beam, +z along the stock"""
    return [(r, c, 'long' if c in LONGS else 'short', T(XS[c], ROWS[r] + SEAT, .28, rx=-PITCH)) for r in (1, 0) for c in range(5)]
# ---- the bow: steel limbs that bend, and a string that keeps its length ----
def limb(bend, n=13):
    """points of the right limb, seen from above: (x, z) back from its root"""
    L = .305; t = np.linspace(0, 1, n); a = .02 + bend * t ** .8 + .30*t - .34 * np.clip(t - .72, 0, 1) / .28; ds = L/(n-1); x = np.r_[0, np.cumsum(np.cos(a[:-1])*ds)]; z = -np.r_[0, np.cumsum(np.sin(a[:-1])*ds)]; return np.c_[ROOT + x, z]
def solve():
    rest = limb(.12); tip = rest[-1]; half = hypot(tip[0], .035); zr = tip[1] - .035; lo, hi = .12, 1.6; DRAW = .215
    for _ in range(50):
        b = (lo+hi)/2; q = limb(b)[-1]; reach = q[1] - np.sqrt(max(0, half**2 - q[0]**2)); lo, hi = (b, hi) if reach > zr - DRAW else (lo, b)
    return rest, limb(b), zr, zr - DRAW
REST, DRAWN, SR, SD = solve()
def bow(drawn, hi):
    """prod and string around the stock's top line, prod root at z 0"""
    P = DRAWN if drawn else REST; s = SD if drawn else SR; out = []; step = 1 if hi else 3; idx = list(range(0, 13, step)); n = len(idx)
    for side in (-1, 1):
        pts = [(side*P[i][0], 0, P[i][1]) for i in idx]; w = [1 - .5*i/12 for i in idx]; secs = [rrect(.041*k + .007, .012 + .005*k, .003, 2 if hi else 1) for k in w]
        g = spine(pts, [q[:, ::-1] for q in secs], STEEL, IRON); g.G = np.concatenate([np.c_[q[:, 0], q[:, 1], np.full(len(q), i*.025 + side)] for q, i in zip(secs, idx)]); out.append(g)
        x, z = side*P[12][0], P[12][1]; out.append(join([rope([(x - side*.002, .0, z - .012), (x + side*.007, 0, z), (x - side*.002, 0, z + .011)], .0085, 5 if hi else 4)])) if hi else None
        a, b = np.array([x, 0, z - .006]), np.array([side*.012, .030, s]); out.append(rope([a + (b-a)*t for t in (0, .5, 1)], .0052, 6 if hi else 4))
    out.append(rope([(-.013, .030, s), (.013, .030, s)], .0078, 6 if hi else 4)); return join(out)
def crossbow(kind, hi):
    K = KINDS[kind]; nose, nut = K['nose'], K['nut']; o = []; top = TALL/2; k = 3 if hi else 1; W = .062
    zs = [BUTT, BUTT+.02, -.30, nut-.06, nut+.03, nose-.16, nose-.05, nose-.012, nose]; h = [.070, .074, .086, .108, .108, .094, .078, .052, .034]; w = [.060, .062, .068, .080, .080, .072, .060, .042, .024]
    secs = [];
    for q, a in zip(h, w): r = rrect(a, q, .008, k if hi else 2); r[:, 1] += top - q/2; secs.append(r)
    o.append(spine([(0, 0, z) for z in zs], secs, tone(RED, .16)))
    if hi: # the groove for the bolt, as two lips
        for s in (-1, 1): o.append(beam((s*.014, top+.003, nut+.02), (s*.014, top+.003, nose-.02), .012, .012, RED, bev=.003))
    o.append(beam((0, top-.033, BUTT-.012), (0, top-.033, BUTT+.032), .070, .082, IR, IRON, bev=.006, k=2 if hi else 1)) # cap on the butt
    for s in (-1, 1): # lock plates
        a = lambda z, y=0: (s*(.0415), top-.050+y, z)
        o.append(beam(a(nut-.075), a(nut+.055), .008, .036, IR, IRON, bev=.004, k=2 if hi else 1))
        for z in ([nut-.055, nut-.005, nut+.035] if hi else [nut-.045, nut+.03]): o.append(stud((s*.0455, top-.050, z), (s, 0, 0), .009, hi))
        if hi: o += [stud((s*x, top-.040, z), (s, 0, 0), .009, hi) for x, z in ((.0325, -.33), (.0345, BUTT+.0))]
    o.append(tube([(0, top+.002, nut-.05), (0, top+.02, nut-.035), (0, top+.03, nut-.07), (0, top+.018, nut-.12), (0, top+.002, nut-.16)][::1 if hi else 2], .014, 6 if hi else 4, IR, flat=.3, up=(0,1,0))) # spring that holds the bolt
    o.append(rod((-.02, top+.002, nut), (.02, top+.002, nut), .012, 8 if hi else 5, (.3,.27,.22))) # nut
    y = top - .105; c = [(0, y+.01, nut-.01), (0, y-.03, nut-.02), (0, y-.052, nut-.06), (0, y-.045, nut-.12), (0, y-.05, nut-.19), (0, y-.085, nut-.255)]
    o.append(tube(smooth(c, 13 if hi else 6), .0095, 6 if hi else 4, IRD, flat=.8)) # trigger
    # stirrup and the lashing of the prod
    p = K['prod']; st = smooth([(-.030, .0, p), (-.05, 0, p+.05), (-.038, 0, p+.10), (0, 0, p+.115), (.038, 0, p+.10), (.05, 0, p+.05), (.030, 0, p)], 17 if hi else 7); st = np.asarray(st) + [0, top-.024, 0]
    if kind == 'long': o.append(tube(st, .0085, 6 if hi else 4, IR, flat=.6))
    for s in (-1, 1):
        for d in ((-.012, .012) if hi else (0,)): o.append(rope([(s*.039, top-.012, p+.004), (s*.041, top-.04+d, p-.05), (s*.040, top-.055+d, p-.095)], .0055, 5 if hi else 3))
        if hi: o.append(stud((s*.038, top-.05, p-.10), (s, 0, 0), .011))
    # eye in the butt, and the sheave that hangs from it
    o.append(ring((0, top-.045, BUTT-.032), .020, .0055, hi, turn=pi/2)); return join(o)
def smooth(P, n):
    P = np.asarray(P, float); m = len(P); t = np.linspace(0, m-1, n); out = []
    for u in t:
        i = min(int(u), m-2); f = u - i; g = lambda j: P[min(max(j, 0), m-1)]; a, b, c, d = g(i-1), g(i), g(i+1), g(i+2); out.append(.5*((2*b) + (c-a)*f + (2*a-5*b+4*c-d)*f*f + (3*b-a-3*c+d)*f**3))
    return out
def ring(at, R, r, hi, turn=0., M=None, squash=1.):
    n, m = (14, 6) if hi else (7, 4); V, F, G, A = [], [], [], []
    for i in range(n):
        a = 2*pi*i/n
        for j in range(m): b = 2*pi*j/m; V.append(((R + r*cos(b))*cos(a), (R*squash + r*cos(b))*sin(a), r*sin(b))); G.append((r*cos(b), r*sin(b), a*R)); A.append((-sin(a), cos(a), 0))
    for i in range(n):
        for j in range(m): q, e = (i+1) % n, (j+1) % m; F.append([i*m+j, q*m+j, q*m+e, i*m+e])
    g = Geo(V, F, G, A, IRON, IR); return g.moved(T(*at, ry=turn) if M is None else M)
def bolt(hi):
    L = .43; o = [rod((0, 0, .01), (0, 0, L-.05), .0075, 7 if hi else 4, (.42,.30,.17), WOOD)]
    for a in range(3 if hi else 2): # feathers
        q = a*2*pi/3 + pi/2 if hi else a*pi; c, s = cos(q), sin(q); V = np.array([(0,0,.015),(c*.026,s*.026,.02),(c*.024,s*.024,.10),(0,0,.13)]); n = np.array([-s, c, 0])*.0012; o.append(Geo(np.r_[V+n, V-n], [[0,1,2,3],[7,6,5,4],[0,4,5,1],[1,5,6,2],[2,6,7,3]], np.r_[V, V], np.tile((c, s, 0), (8,1)), PALE, (.62,.58,.50)))
    H = [(0, L-.075, .008), (0, L-.055, .0095), (0, L-.05, .022), (0, L, .001)]; r = 6 if hi else 4
    o.append(spine([(0, 0, z) for _, z, _ in H], [circle(w, r) * [1, .55 if w > .02 else 1] for _, _, w in H], STEEL, IRON)); return join(o)
def claw(hi): # the hook that hauls a string back, with its eye at z 0
    o = [ring((0, .004, -.012), .011, .004, hi, turn=0., M=T(0, .004, -.012, rx=pi/2))]
    for s in (-1, 1): o.append(tube([(s*.004, .004, 0), (s*.011, .008, .018), (s*.011, .008, .036), (s*.011, -.002, .044), (s*.011, -.010, .036)], .0038, 5 if hi else 3))
    return join(o)
def wheel(hi):
    n = 48 if hi else 24; o = []; R = WHEEL['y']; w = .048
    o.append(lathe([(-w, R-.100), (-w, R-.016), (w, R-.016), (w, R-.100)], n, OAK, closed=True)); f = .004
    o.append(lathe([(-w-f, R-.018), (-w-f, R), (w+f, R), (w+f, R-.018)], n, IR, IRON, closed=True))
    o.append(lathe([(-.135, .060), (-.13, .076), (-.05, .120), (.05, .120), (.13, .076), (.135, .060)], 20 if hi else 10, OAK, turned=True))
    for x, r in ((-.115, .089), (-.055, .124), (.055, .124), (.115, .089)): o.append(lathe([(x-.012, r-.01), (x-.012, r), (x+.012, r), (x+.012, r-.01)], 20 if hi else 10, IR, IRON, closed=True))
    o.append(rod((.12, 0, 0), (.20, 0, 0), .034, 10 if hi else 7, OAK, WOOD)); o.append(rod((.165, .062, 0), (.165, -.055, 0), .008, 6 if hi else 4))
    for i in range(12):
        a = i*pi/6; d = np.array([0, cos(a), sin(a)]); o.append(beam(d*.085, d*(R-.085), .046, .060, OAK, up=(1, 0, 0), k=2 if hi else 1, taper=.84, bev=.01, seg=3 if hi else 1))
        b = a + pi/12; d = np.array([0, cos(b), sin(b)]); t = np.array([0, -sin(b), cos(b)])
        for s in (-1, 1): # iron clips on the joints of the rim
            c = np.array([s*(w+.002), 0, 0]); o.append(beam(c + d*(R-.104), c + d*(R-.012), .042, .007, IR, IRON, up=(1, 0, 0), bev=.002, k=1)) if hi or s > 0 else None
            if hi: o.append(stud(np.array([s*(w+.0055), 0, 0]) + d*(R-.055), (s, 0, 0), .008))
        if hi: o.append(stud(d*(R-.001), d, .012, True)); o.append(stud(d*(R-.103), -d, .008, True))
    return join(o)
def link(hi, L=.034): # one link of chain, long way along z
    n, m, r, R = (12, 5, .0042, .0105) if hi else (8, 3, .0048, .0105); P = []
    for i in range(n): a = 2*pi*i/n; P.append(np.array([R*cos(a), 0, R*sin(a) + (L-2*R)/2*(1 if sin(a) >= 0 else -1)]))
    V, F, G, A = [], [], [], []
    for i in range(n):
        t = unit(P[(i+1) % n] - P[i-1]); s = np.array([0, 1., 0]); u = np.cross(t, s)
        for j in range(m): b = 2*pi*j/m; V.append(P[i] + r*(cos(b)*s + sin(b)*u)); G.append((cos(b)*r, sin(b)*r, i*.01)); A.append(t)
    for i in range(n):
        for j in range(m): q, e = (i+1) % n, (j+1) % m; F.append([i*m+j, i*m+e, q*m+e, q*m+j])
    return Geo(V, F, G, A, IRON, (.14,.135,.135))
def sheave(hi): # axle along x
    n = 14 if hi else 8; r = .033; return join([lathe([(-.013, .006), (-.013, r), (-.006, r-.008), (.006, r-.008), (.013, r), (.013, .006)], n, IRD, IRON), rod((-.02, 0, 0), (.02, 0, 0), .009, 6 if hi else 4, STEEL)])
def between(a, b): # frame whose z runs from a to b, starting at a
    s, u, d = frame(np.asarray(b, float) - a); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = s, u, d, a; return M
def gear(hi):
    n = 20 if hi else 12; R = .083; V = []; o = [lathe([(-.013, .02), (-.013, R-.012), (.013, R-.012), (.013, .02)], n, IRD, IRON)]
    for i in range(n): a = 2*pi*i/n; d = np.array([0, cos(a), sin(a)]); o.append(beam(d*(R-.014), d*(R+.012), .024, .013, IR, IRON, up=(1, 0, 0), bev=.003, k=1, taper=.6))
    o.append(lathe([(-.05, .02), (-.05, .046), (.05, .046), (.05, .02)], 14 if hi else 8, IR, IRON)); return join(o)
def sheet(f, nu, nv, col, thick=.012, kind=HIDE):
    """a hide or a cloth: f(u, v) is a point, v runs down; closed, with a back of its own"""
    A = np.array([[f(i/nu, j/nv) for i in range(nu+1)] for j in range(nv+1)], float); du, dv = np.gradient(A, axis=1), np.gradient(A, axis=0); n = np.cross(dv, du); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    Q = np.concatenate([(A + n*thick/2).reshape(-1, 3), (A - n*thick/2).reshape(-1, 3)]); w, m = nu + 1, (nu+1)*(nv+1); F = []
    for j in range(nv):
        for i in range(nu): a = j*w + i; F += [[a, a+w, a+w+1, a+1], [m+a, m+a+1, m+a+w+1, m+a+w]]
    rim = [i for i in range(w)] + [j*w + nu for j in range(1, nv+1)] + [nv*w + i for i in range(nu-1, -1, -1)] + [j*w for j in range(nv-1, 0, -1)]
    F += [[a, b, b+m, a+m] for a, b in zip(rim, rim[1:] + rim[:1])]; return Geo(Q, F, Q, np.tile((0, 1., 0), (len(Q), 1)), kind, col)
def mantlet(hi):
    """what the raiders nail to the front: pointed boards, two hides over the top, a red rag and iron spikes"""
    o = []; rnd = np.random.default_rng(5); k = 3 if hi else 2; Z = lambda y: 1.005 - .075*(y - .2); xs = np.linspace(-.93, .93, 10); BLACK = (.150, .115, .085)
    for i, x in enumerate(xs):
        top, low, lean = 1.17 + .10*rnd.random(), .20 + .05*rnd.random(), .012*(rnd.random() - .5); w = .188 + .012*rnd.random(); th = .040; a, b = np.array([x, low, Z(low) + lean]), np.array([x + .02*(rnd.random()-.5), top, Z(top) + lean])
        d = b - a; pts = [a, a + d*.5, a + d*.86, b]; ws = [w, w*.99, w*.97, .05]; o.append(spine(pts, [rrect(q, th, .007, k)[:, ::1] for q in ws], tone(BLACK, .22), up=(0, 0, 1)))
    for y in (.40, .98):
        o.append(beam((-1.0, y, Z(y) - .052), (1.0, y, Z(y) - .052), .055, .095, DARK, k=k, seg=3 if hi else 1))
        o += [stud((x, y + .012*(-1)**i, Z(y) + .022), (0, 0, 1), .013, hi) for i, x in enumerate(xs)]
    for s in (-1, 1): # arms that hold it off the rails
        o.append(beam((s*.60, .70, .74), (s*.60, .70, .93), .10, .10, DARK, k=k)); o.append(beam((s*.60, .74, .70), (s*.60, .955, .905), .055, .06, DARK, k=k))
    for i, x in enumerate((-.80, -.40, 0, .40, .80)): # spikes
        y = .36 + .05*(i % 2); p = np.array([x, y, Z(y) + .01]); o.append(rod(p, p + [.03*(x/.8), .075, .31], .020, 8 if hi else 5, (.15, .145, .15), r1=.002)); o.append(rod(p, p + [0, .004, .026], .036, 10 if hi else 6, IR))
    nu, nv = (14, 22) if hi else (5, 8)
    def pelt(x0, x1, back, down, seed, ragged):
        r = np.random.default_rng(seed); ph = r.random(6)*6.3; L = back + down; top = 1.262
        def f(u, v):
            x = x0 + (x1-x0)*u; e = 1 - ragged*(.5 + .5*sin(u*9 + ph[0]))*(.6 + .4*sin(u*23 + ph[1])); q = v*L*e - back; edge = .028*sin(v*7 + ph[2])*(1 if u > .5 else -1)*abs(2*u-1); fold = .012*sin(u*11 + ph[3] + v*2)*min(1, max(0, q*4))
            if q < -.035: return (x + edge, top + (q + .035), Z(1.2) - .055 - .02*0)
            if q < .035: a = (q + .035)/.07*pi; return (x + edge, top + .030*sin(a), Z(1.2) - .012 - .043*cos(a))
            y = top - (q - .035); return (x + edge, y, Z(y) + .034 + fold + .012)
        return f
    o.append(sheet(pelt(-.90, -.30, .16, .56, 1, .28), nu, nv, (.21, .135, .075))); o.append(sheet(pelt(.24, .92, .14, .46, 2, .30), nu, nv, (.13, .088, .058)))
    o.append(sheet(pelt(-.21, .16, .12, .66, 3, .22), nu, nv, (.33, .032, .020), .006, CLOTH)); return join(o)
def build(hi=True):
    """list of (name of the part that moves, geometry, places it stands). Places after the first reuse its texture."""
    P = []; I = [np.eye(4)]; k = 3 if hi else 2; sg = 5 if hi else 1
    def put(g, part='frame', at=I): P.append((part, g, at))
    def mir(g, part='frame'): put(g, part + ('' if part == 'frame' else 'L'));
    Y = .70; X = .60
    for s in (-1, 1): # rails that run out into shafts
        zs = [.80, .788, .4, 0, -.4, -.8, -1.14, -1.18, -1.24, -1.32, -1.42, -1.55, -1.66, -1.80, -1.825]; secs, pts = [], []
        for z in zs:
            t = np.clip((-1.16 - z)/.24, 0, 1); t = t*t*(3-2*t); e = .8 if z in (zs[0],) else 1; w, h = .13*(1-t)+.076*t, .16*(1-t)+.076*t; r = .012*(1-t)+.037*t
            if z == zs[-1]: w *= .8; h *= .8; r *= .8
            q = rrect(w*e, h*e, r*e, 4 if hi else 2) + .0018*(rng.random((4*(4 if hi else 2), 2)) - .5); secs.append(q); pts.append((s*X, Y + .012*t, z))
        put(spine(pts, secs, tone(OAK)), 'rail' + 'LR'[s > 0])
        for z in (-.36, -1.11): # straps
            put(join([beam((s*X, Y, z-.034), (s*X, Y, z+.034), .144, .174, IR, IRON, bev=.006, k=1)] + [stud((s*(X+.0715), Y+y, z), (s, 0, 0), .011, hi) for y in (.035, -.035)] + [stud((s*X, Y+.0865, z), (0, 1, 0), .011, hi)]), 'rail' + 'LR'[s > 0])
        lx = s*X; leg = [beam((lx, .64, -1.0), (lx - s*.0, 0, -1.03), .115, .125, OAK, up=(0, 0, 1), k=k, seg=sg, taper=.95, bev=.014)] # legs
        leg += [beam((lx + s*.05, .245, -1.018), (lx + s*.105, .245, -1.018), .05, .075, END, k=2), beam((lx + s*.082, .285, -1.018), (lx + s*.082, .33, -1.018), .02, .03, OAK, k=1), beam((lx + s*.082, .205, -1.018), (lx + s*.082, .165, -1.018), .017, .026, OAK, k=1)]
        leg += [rod((lx - s*.03, .30, -.955), (lx - s*.03, .635, -.52), .0095, 6 if hi else 4, IRD), rod((lx+s*.03, .30, -.955), (lx+s*.03, .635, -.52), .0095, 6 if hi else 4, IRD), beam((lx, .622, -.56), (lx, .622, -.46), .09, .012, IR, IRON, bev=.003, k=1)]
        put(join(leg), 'legs')
        # upright of the rack, with a brace behind and in front
        put(join([beam((s*.44, .66, .28), (s*.44, 1.215, .28), .12, .12, OAK, up=(0, 0, 1), k=k, seg=sg), beam((s*.47, 1.13, .22), (s*X, .765, -.24), .085, .10, OAK, k=k, seg=sg), beam((s*.47, 1.10, .33), (s*X, .765, .68), .07, .075, OAK, k=k, seg=2 if hi else 1)]
             + [beam((s*X, .782, -.33), (s*X, .782, -.17), .10, .012, IR, IRON, bev=.003, k=1), stud((s*X, .788, -.30), (0, 1, 0), .012, hi), beam((s*(X-.012), .792, -.215), (s*(X-.045), .90, -.075), .09, .010, IR, IRON, bev=.003, k=1), stud((s*(X-.028), .858, -.142), (0, .8, -.6), .012, hi)]), 'stand')
        # end post of the rack, in halves of iron
        px = s*.975; put(join([beam((px, 1.12, .28), (px, 2.0, .28), .150, .19, OAK, up=(0, 0, 1), k=k, seg=sg, bev=.018, taper=.93),
             beam((px, 1.10, .177), (px, 1.32, .179), .11, .012, IR, IRON, up=(0, 0, 1), bev=.003, k=1), beam((px + s*.080, 1.11, .225), (px + s*.078, 1.31, .225), .012, .07, IR, IRON, up=(0, 0, 1), bev=.003, k=1), beam((px + s*.076, 1.60, .215), (px + s*.074, 1.78, .215), .012, .05, IR, IRON, up=(0, 0, 1), bev=.003, k=1)]
             + [stud((px + s*.086, y, .225), (s, 0, 0), .013, hi) for y in (1.15, 1.27)] + [stud((px + s*.081, 1.70, .215), (s, 0, 0), .013, hi), stud((px, 1.21, .170), (0, 0, -1), .013, hi)]), 'post' + 'LR'[s > 0])
        # bearing of the windlass, a sheave on the rail for the outer lines
        ay, az = AXLE; pro = [(-.125, Y+.076), (-.125, Y+.094), (-.080, Y+.104), (-.068, ay+.018), (-.046, ay+.058), (0, ay+.076), (.046, ay+.058), (.068, ay+.018), (.080, Y+.104), (.125, Y+.094), (.125, Y+.076)]
        V = [(s*X + d, y, az + z) for d in (-.038, .038) for z, y in pro]; n = len(pro); F = [list(range(n)), [2*n-1-i for i in range(n)]] + [[i, i+n, (i+1) % n + n, (i+1) % n] for i in range(n)]
        F = [f[::-1] for f in F]; b = Geo(V, F, V, np.tile((0, 0, 1.), (2*n, 1)), IRON, IR); put(join([b, lathe([(s*X+s*.072, .0), (s*X+s*.070, .019), (s*X+s*.052, .022), (s*X+s*.050, .044), (s*X+s*.036, .050)], 12 if hi else 7, IR, IRON).moved(T(0, ay, az))] + [stud((s*X, Y+.092, az+z), (0, 1, 0), .013, hi) for z in (-.103, .103)]), 'rail' + 'LR'[s > 0])
        put(join([beam((s*.668, Y-.012, -1.02), (s*.668, Y-.012, -.76), .012, .055, IR, IRON, bev=.003, k=1)] + [stud((s*.675, Y-.012, z), (s, 0, 0), .011, hi) for z in (-1.0, -.78)] + [sheave(hi).moved(T(s*.695, Y-.02, -.92, k=1.35))]), 'rail' + 'LR'[s > 0])
    for z, h, y in ((.72, .11, Y), (.28, .12, Y-.005), (-.52, .10, Y+.005), (-1.07, .10, Y+.01)): put(beam((-.555, y, z), (.555, y, z), .10, h, OAK, k=k, seg=sg), 'cross')
    put(beam((-.70, .245, -1.018), (.70, .245, -1.018), .05, .075, OAK, k=k, seg=sg), 'legs')
    put(join([beam((-.75, .575, WHEEL['z']), (.75, .575, WHEEL['z']), .11, .10, DARK, k=k), rod((-.93, .56, WHEEL['z']), (.93, .56, WHEEL['z']), .030, 8 if hi else 6, IR)]), 'cross')
    for i, y in enumerate(ROWS): put(beam((-1.16, y-.075, .28), (1.16, y-.075, .28), .15, .15, OAK, k=k, seg=8 if hi else 2, bev=.013), 'beam%d' % i)
    put(mantlet(hi), 'raid')
    # wheels
    W = WHEEL; put(wheel(hi), 'wheel', [T(W['x'], W['y'], W['z']), T(-W['x'], W['y'], W['z'], ry=pi)])
    # windlass, drawn about its own axle
    axle = [rod((-.63, 0, 0), (.63, 0, 0), .021, 10 if hi else 6, IR), rod((-.52, 0, 0), (.52, 0, 0), .031, 10 if hi else 7, OAK, WOOD)]
    for s in (-1, 1): axle.append(rod((s*.62, 0, 0), (s*.655, 0, 0), .018, 6))
    put(join(axle), 'drum'); put(gear(hi), 'drum', [T(-.43), T(.43)]); spikes = []
    for s in (-1, 1):
        for a in (.5, .5 + pi/2): d = np.array([0, cos(a), sin(a)]); spikes.append(rod(np.array([s*(.36), 0, 0]) - d*.235, np.array([s*.36, 0, 0]) + d*.235, .0135, 8 if hi else 5, (.115,.095,.086)))
    put(join(spikes), 'drum'); ends = [-.26, -.17, -.05, .05, .17, .26]
    coil = lambda x, r=.0095, n=3: rope([(x + (t/(2*pi*n) - .5)*n*2.05*r, (.031+r)*cos(t), (.031+r)*sin(t)) for t in np.linspace(0, 2*pi*n, (12 if hi else 6)*n + 1)], r, 6 if hi else 4)
    c = coil(0); put(c, 'drum', [T(x) for x in ends])
    # release: a bracket on the middle bar, a lever, and a rod that ties the lower row together
    put(join([beam((.0, .75, -.52), (.0, 1.09, -.55), .05, .014, IR, IRON, up=(0, 0, 1), bev=.003, k=1), beam((.055, .75, -.52), (.055, 1.09, -.55), .05, .014, IR, IRON, up=(0, 0, 1), bev=.003, k=1), beam((-.05, .765, -.52), (.105, .765, -.52), .07, .014, IR, IRON, bev=.003, k=1), stud((-.03, .772, -.52), (0, 1, 0), .01, hi), stud((.085, .772, -.52), (0, 1, 0), .01, hi)]), 'cross')
    put(join([beam((0, -.012, .10), (0, .20, -.64), .013, .040, IR, IRON, bev=.003, k=1), rod((0, .160, -.50), (0, .238, -.77), .0165, 8 if hi else 5, (.17,.13,.115)), rod((-.045, 0, 0), (.045, 0, 0), .012, 8 if hi else 5, STEEL)]), 'lever')
    # lines: butt eye to windlass or to the sheave on the rail. The upper row has ropes, the lower one chains that end in rope
    eye = lambda M: M @ np.array([0, TALL/2-.045, BUTT-.052, 1]); lk = link(hi); links = []; sh = sheave(hi); sheaves = []; hooks = []
    order = {(1,1): 0, (0,1): 1, (0,2): 2, (1,2): 3, (0,3): 4, (1,3): 5}
    for r, col, kind, M in bows():
        a = eye(M)[:3]; side = np.sign(XS[col])
        if col in (0, 4): b = np.array([side*(.695 if r else .70), Y - .02 + (.03 if r else .045), -.92 - (.045 if r else -.012)])
        else: b = np.array([ends[order[(r, col)]] + (0 if r else 0), AXLE[0] + .035, AXLE[1] + .02])
        d = unit(b - a); q = a + d*.045; sheaves.append(between(a + d*.03, b) @ T(k=.8)); q2 = a + d*.075; hooks.append(between(q2, b))
        if r: # rope, with a whipped eye at the top
            pts = [q2 + (b-q2)*t + np.array([0, -.022*4*t*(1-t), 0]) for t in np.linspace(0, 1, 9 if hi else 4)]; g = [rope(pts, .0095, 7 if hi else 4)]
            for t in ((.0, .13),): g.append(rope([q2 + d*.02 + d*.045*t for t in (0, .5, 1)], .0165, 7 if hi else 5))
            if col not in (0, 4): # a block in an eye of rope, bound above and below
                Q = between(b - d*.21, b); sheaves.append(Q @ T(k=.8)); eye_ = [(Q @ np.array([0, .034*sin(u)*(1 if abs(cos(u)) < .9 else .8), -.052*cos(u), 1]))[:3] for u in np.linspace(0, 2*pi, 13 if hi else 7)]; g.append(rope(eye_, .0085, 6 if hi else 4)); g.append(rope([b - d*(.30 - .035*t) for t in (0, .5, 1)], .0165, 7 if hi else 5))
            if col not in (0, 4): g.append(rope([b - d*(.16 - .04*t) for t in (0, .5, 1)], .0165, 7 if hi else 5))
            put(join(g), 'lines')
        else:
            L = np.linalg.norm(b - q2); n = int((L - .12)/.0262) if hi else int((L - .12)/.029); step = .0262 if hi else .029
            for i in range(n): t = (i*step)/L; p = q2 + d*(i*step + .012) + np.array([0, -.018*4*t*(1-t), 0]); links.append(between(p, p + d) @ T(rz=(i % 2)*pi/2 + pi/4))
            e = q2 + d*(n*step + .005); put(rope([e, (e+b)/2, b], .0095, 7 if hi else 4), 'lines')
    # a spare end of chain hangs from the strap behind the right leg
    put(lk, 'legs', [T(-.672, .60 - .0262*i, -1.115 + .004*i, rx=pi/2) @ T(rz=(i % 2)*pi/2) for i in range(9)])
    put(lk, 'lines', links); put(sh, 'lines', sheaves); put(ring((0, 0, 0), .014, .0045, hi), 'lines', [m @ T(0, 0, -.008, ry=pi/2) for m in hooks])
    lows = [eye(M)[:3] for r, c, kd, M in bows() if r == 0 and c in (1, 2, 3)]; bar = [np.array([x, lows[1][1] - .045, lows[1][2] - .055]) for x in (-.42, 0, .42)]
    put(join([rod(bar[0] - [.05, 0, 0], bar[2] + [.05, 0, 0], .008, 6 if hi else 4, IR)] + [ring(b + [0, .018, 0], .017, .004, hi, turn=pi/2) for b in bar] + [rope([bar[1] + [.03, 0, 0], (bar[1] + [.0275, 1.085, -.45])/2 - [0, .01 + bar[1][1]*0, 0] if 0 else np.array([.03, (bar[1][1]+1.085)/2 - .012, (bar[1][2]-.45)/2]), np.array([.0275, 1.08, -.45])], .006, 6 if hi else 4)]), 'lines')
    at = {k: [M for r, c, kd, M in bows() if kd == k] for k in KINDS}
    for kd in KINDS: put(crossbow(kd, hi), 'bow:' + kd, at[kd])
    return P
