# The wooden siege tower at two, three and four storeys (STOREYS in the environment): an oak frame on spoked wheels, floors one over the
# other, hides on its front, a ladder up the back and a ramp on its own hinge. After the first tower of the game. Metres, +y up, +z ahead.
import os
from geo import *
import cart
from cart import smooth, between
from tower import link, sheet, plate, STONE, HIDE, CLOTH, COAL, PITCH_, at
STOREYS = int(os.environ.get('STOREYS', 2)); X_ = STOREYS - 2; STEP = 1.465; D = X_*STEP
IR = (.105, .102, .105); FRAME, PALE_, DUSK, OLD = (.345, .245, .150), (.40, .29, .185), (.27, .19, .118), (.44, .33, .21)
FOOT = .62; FLOOR = 3.55 + D; WIDER = (.075*D, .06*D); LEVELS = [FOOT + STEP*i for i in range(STOREYS + 1)]; LEVELS[-1] = FLOOR
R = (.40, .47, .50)[X_]; AXLES = ((.792, -.792), (.86, -.86), (1.10, 0., -1.10))[X_]; WHEEL = dict(x=1.19 + WIDER[0] + .02*X_, z=AXLES[0], r=R, w=.062, axles=AXLES)
HINGE, RAMP, LEAN, HALF = (FLOOR + .07, 1.20), (2.05, 2.15, 2.25)[X_], 4*pi/180, .72
BAR = 1.08; BACK = -1.13 - WIDER[1] - .17*(X_ > 0); WIDE = (1., 1.72, 1.80)[X_]      # the bar the crew pushes: how high, how far back, half as long as it is
SIDE = (.72, -.62) if X_ > 1 else (); OUT = 2.32                                       # the two bars that stick out at its sides, and how far
HANDS = [(.5, BACK - .50), (-.5, BACK - .50), (.66, BACK - 1.25), (-.66, BACK - 1.25)] if not X_ else [(s*u, BACK - .50) for u in (.60, 1.36) for s in (1, -1)] + ([(s*.9, BACK - 1.25) for s in (1, -1)] if X_ == 1 else [(s*(WHEEL['x'] + .56), z - .50) for z in SIDE for s in (1, -1)])   # where they stand
hx = lambda y: .97 + WIDER[0]*max(0, FLOOR - y)/(FLOOR - FOOT + 1e-9) + .012*(FLOOR - y)
hz = lambda y: 1.07 + WIDER[1]*max(0, FLOOR - y)/(FLOOR - FOOT + 1e-9) + .012*(FLOOR - y)
I = [np.eye(4)]
def wide(f, y): return hx(y) if f in 'FB' else hz(y)
def on(face, u, y, out=0.):
    h = hz if face in 'FB' else hx; return T(ry=dict(F=0, R=pi/2, B=pi, L=-pi/2)[face]) @ T(u, y, h(y)) @ T(rx=-np.arctan((h(y - .05) - h(y + .05))/.1)) @ T(z=out)
def build(hi=True):
    P = []; k = 3 if hi else 1; sg = 4 if hi else 1; r = np.random.default_rng(5 + X_)
    def put(name, part, g, at_=I): P.append((name, part, g, at_))
    def timber(part, a, b, w, h, col=FRAME, up=(0, 1, 0), name='timber', bev=.014, by=.22): put(name, part, beam(a, b, w, h, tone(col, by), up=up, k=k, seg=sg, bev=bev, rough=.005 if hi else .002))
    def pelt(g): # a piece out of the picture of skins, half of them turned round, none mirrored: mirrored ones side by side draw a star
        lo, hi__ = g.G[:, :2].min(0), g.G[:, :2].max(0); q = (g.G[:, :2] - lo)/(hi__ - lo).max(); m = (hi__ - lo)/(hi__ - lo).max(); q = m - q if r.random() < .5 else q; g.G = np.c_[.03 + q*.56 + r.random(2)*(.93 - m*.56), g.G[:, 2]]; return g
    def pegs(M, pts, rad=.017): return [stud(at(M, *p), M[:3, 2], rad, hi) for p in pts]
    c = lambda sx, sz, y: np.array([sx*hx(y), y, sz*hz(y)])
    TOP = {(1, 1): FLOOR + 1.02, (-1, 1): FLOOR + 1.0, (1, -1): FLOOR + 1.08, (-1, -1): FLOOR + 1.04}; W = .165 + .02*X_
    # ---- four corner posts, in one length for every storey, an iron band where the floors are ----
    for (sx, sz), top in TOP.items():
        ys = [.36, *LEVELS[1:-1], FLOOR + .02]
        for i, (a, b) in enumerate(zip(ys, ys[1:])): timber('post', c(sx, sz, a), c(sx, sz, b), W - .004*i, W - .004*i, up=(0, 0, 1), bev=.018)
        timber('rail', c(sx, sz, FLOOR + .02), c(sx, sz, top), W - .015, W - .015, up=(0, 0, 1), bev=.018)
        for y in LEVELS:
            for d in (.17,) if y < FLOOR else (-.17,): p = c(sx, sz, y + d); w = W + .012; put('band', 'post', join([beam(p - [0, .034, 0], p + [0, .034, 0], w, w, IR, IRON, up=(0, 0, 1), k=1, bev=.005)] + [stud(p + np.array(n)*w/2, n, .015, hi) for n in ((sx, 0, 0), (0, 0, sz))]))
    # ---- floors, and the beams round them ----
    for i, y in enumerate(LEVELS):
        part = 'base' if i == 0 else 'deck' if i == STOREYS else 'floor%d' % min(i, 3); n = 8; X = np.linspace(-hx(y) + .10, hx(y) - .10, n)
        for x in X: timber(part, (x, y, -hz(y) - .03 + r.uniform(-.03, .02)), (x, y, hz(y) + .03 + r.uniform(-.02, .03)), 2*(hx(y) - .10)/(n - 1) - .012, .055, PALE_ if i == STOREYS else FRAME, name='board', bev=.007, by=.35)
        for z in np.linspace(-.75, .75, 3)*hz(y): timber(part, (-hx(y), y - .085, z), (hx(y), y - .085, z), .10, .11, DUSK)
        for f in 'LRFB': e = wide(f, y) + (.13 if f in 'FB' else .17) - .07*(i == 0 and f in 'FB'); h = .17 if 0 < i < STOREYS else .20; o_ = W/2 + (.035 if i or f in 'FB' else -.02); timber(part, at(on(f, -e, y - .05, o_)), at(on(f, e, y - .05, o_)), .085, h, DUSK if f in 'LR' else FRAME); put('peg', part, join(pegs(on(f, 0, y - .05, W/2 + .078), [(s*(wide(f, y) + q), 0, 0) for s in (-1, 1) for q in ((-.035, .035) if hi else (0,))])))
    # ---- each storey: knees and crosses, planks on the upper ones ----
    for i, (lo, up_) in enumerate(zip(LEVELS, LEVELS[1:])):
        a0, b0 = lo + .08, up_ - .17; part = lambda f: 'wall' + f + ('0' if i == 0 else '1' if i == 1 else '2')
        closed = i >= 1 and i >= STOREYS - 1 - (X_ > 1) and X_ > 0          # the storeys under the ramp are boarded up on the taller ones
        for f in 'LR':
            e = wide(f, lo) - .06
            if closed:
                n = 9; gap = 4; U_ = np.linspace(-1, 1, n)
                for j, u in enumerate(U_):
                    if j == gap: # an arrow slit between two boards
                        for q0, q1 in ((a0, a0 + .42), (b0 - .30, b0)): timber(part(f), at(on(f, 0, q0, .055)), at(on(f, 0, q1, .055)), .20, .04, DUSK, up=on(f, 0, lo)[:3, 2], name='board', bev=.006, by=.4)
                        continue
                    x0, x1 = u*(wide(f, lo) - .16), u*(wide(f, up_) - .16); timber(part(f), at(on(f, x0, a0 - .03 + r.uniform(-.03, .02), .055)), at(on(f, x1, b0 + r.uniform(-.01, .04), .055)), 2*(wide(f, lo) - .16)/(n - 1) - .012, .04, (FRAME, DUSK, PALE_)[int(r.integers(3))], up=on(f, 0, lo)[:3, 2], name='board', bev=.006, by=.3)
                for y in (a0 + .20, b0 - .16): timber(part(f), at(on(f, -wide(f, y) + .05, y, .098)), at(on(f, wide(f, y) - .05, y, .098)), .045, .10, DUSK); put('peg', part(f), join(pegs(on(f, 0, y, .122), [(u*(wide(f, y) - .16), 0, 0) for u in U_[::1 if hi else 2]], .013)))
            else:
                for s in (-1, 1): timber(part(f), at(on(f, -s*(wide(f, a0) - .05), a0 + .03, .035 + .045*(s > 0))), at(on(f, s*(wide(f, b0) - .05), b0 - .03, .035 + .045*(s > 0))), .10, .05, DUSK if s > 0 else FRAME, up=on(f, 0, lo)[:3, 2], name='brace', bev=.010)
                y = (a0 + b0)/2; put('peg', part(f), join(pegs(on(f, 0, y, .108), [(0, 0, 0)], .026)))
                if X_ and not i: # a rail for the hands and a board against stones, low down
                    timber(part(f), at(on(f, -wide(f, lo + .30), lo + .30, .08)), at(on(f, wide(f, lo + .30), lo + .30, .08)), .035, .34, FRAME, name='board')
        for f in 'FB': # knees under the floor above
            for s in (-1, 1):
                timber(part(f), at(on(f, s*(wide(f, b0) - .06), b0 - .50, -.01)), at(on(f, s*(wide(f, b0) - .52), b0 + .02, -.01)), .09, .085, FRAME, up=on(f, 0, lo)[:3, 2], name='brace', bev=.012)
                if i < STOREYS - 1 or True: timber(part(f), at(on(f, s*(wide(f, a0) - .06), a0 + .42, -.01)), at(on(f, s*(wide(f, a0) - .46), a0 - .02, -.01)), .08, .075, DUSK, up=on(f, 0, lo)[:3, 2], name='brace', bev=.012)
        # the front: boards all the way, with hides over them
        n = 7
        for u in np.linspace(-1, 1, n): timber(part('F'), at(on('F', u*(hx(lo) - .15), lo + .06, .045)), at(on('F', u*(hx(up_) - .15), up_ - .14, .045)), 2*(hx(lo) - .15)/(n - 1) - .014, .036, (FRAME, DUSK)[int(r.integers(2))], up=on('F', 0, lo)[:3, 2], name='board', bev=.006, by=.35)
        m, q = (11, 9) if hi else (4, 4); rows = 2
        for row in range(rows):
            for j in range(3): # three hides abreast, the upper row over the lower one like tiles
                y1 = lo + .13 + (up_ - lo - .10)*(row + 1)/rows - .05*(j % 2); y0 = y1 - (up_ - lo)/rows - .12; w = 2*(hx(lo) - .02)/3; u0 = (j - 1)*w + r.uniform(-.02, .02); z = .115 + .022*row + .014*(j % 2); ph = r.uniform(0, 6); tint = [(.50, .50, .50), (.40, .37, .34), (.62, .55, .47)][int(r.integers(3))]
                G = np.array([[at(on('F', u0 + (u - .5)*(w + .10)*(1 - .05*np.sin(pi*v)) + .016*np.sin(9*v + ph), y1 + (y0 - y1)*v - .035*np.sin(3*pi*u + ph)*v, z + .022*np.sin(pi*v)*np.sin(2.6*pi*u + ph) + .014*v)) for u in np.linspace(0, 1, q)] for v in np.linspace(0, 1, m)]); g = sheet(G, HIDE, tint, .016); put('hide', part('F'), pelt(g))
                put('peg', part('F'), join(pegs(on('F', 0, y1 - .035, z + .016), [(u0 + t*w*.46, 0, 0) for t in ((-1, -.33, .33, 1) if hi else (-1, 1))], .018)))
        for u in (-1, 0, 1): timber(part('F'), at(on('F', u*(hx(lo) - .04)*.98, lo + .02, .175)), at(on('F', u*(hx(up_) - .04)*.98, up_ - .10, .175)), .055, .022, DUSK, up=on('F', 0, lo)[:3, 2], name='batten', bev=.005)
    # ---- undercarriage ----
    for sx in (-1, 1): L_ = hz(FOOT) + .16 + .12*(X_ > 1); timber('base', (sx*(hx(FOOT) - .11), FOOT - .17, -L_), (sx*(hx(FOOT) - .11), FOOT - .17, L_), .15, .16, DUSK); put('cap', 'base', join([beam((sx*(hx(FOOT) - .11), FOOT - .17, s*(L_ - .07)), (sx*(hx(FOOT) - .11), FOOT - .17, s*(L_ + .004)), .162, .172, IR, IRON, k=1, bev=.006) for s in (-1, 1)]))
    for z in AXLES: timber('base', (-WHEEL['x'] + .10, R, z), (WHEEL['x'] - .10, R, z), .13, .13, DUSK)
    for z in AXLES: put('axle', 'base', rod((-WHEEL['x'] - .15, R, z), (WHEEL['x'] + .15, R, z), .036, 10 if hi else 6, OLD, WOOD))
    cart.WHEEL = dict(x=0, y=R, z=0); wh = cart.wheel(hi); wh.V = wh.V*[1.3, 1, 1]; wh.C = wh.C*np.where(wh.K == WOOD, .82, 1)[:, None]
    put('wheel', 'wheel', wh, [T(s*WHEEL['x'], R, z, ry=0 if s > 0 else pi) for s in (-1, 1) for z in AXLES])
    # ---- what they push at ----
    n = 9 if hi else 6
    put('bar', 'base', rod((-WIDE, BAR, BACK), (WIDE, BAR, BACK), .042, n, OLD, WOOD))
    if X_:
        for s in (-1, 1): # brackets that hold it clear of the frame, and stays to its ends
            y = BAR; x = s*(hx(y) - .02); timber('base', (x, y + .01, -hz(y) + .02), (x, y + .01, BACK - .10), .10, .11, FRAME); timber('base', (x, y - .42, -hz(y - .42) - .02), (x, y - .03, BACK + .06), .07, .07, DUSK, name='brace'); timber('base', (x, y, -hz(y) - .02), (s*(WIDE - .22), y, BACK + .03), .07, .07, DUSK, name='brace')
    for z in SIDE: put('bar', 'base', rod((-OUT, BAR, z), (OUT, BAR, z), .048, n, OLD, WOOD))
    def lash(p, axis_, rad, n_, part, rope_=.012): # turns of rope round a bar at p
        s_, u_, d_ = frame(axis_); m_ = (12 if hi else 5)*n_; put('lash', part, rope([p + d_*((t/(2*pi*n_) - .5)*n_*2.05*rope_) + (s_*cos(t) + u_*sin(t))*(rad + rope_) for t in np.linspace(0, 2*pi*n_, m_ + 1)], rope_, 6 if hi else 3))
    for s in (-1, 1):
        q = hx(BAR) - .02
        for o in (-.09, .09): lash(np.array([s*q + o, BAR, BACK]), (1, 0, 0), .046, 4 if hi else 2, 'base')
        for z in SIDE: timber('base', (s*(hx(BAR) + .02), BAR - .30, z), (s*(hx(BAR) + .02), BAR + .24, z - .085), .09, .07, DUSK, up=(0, 0, 1)); lash(np.array([s*(hx(BAR) + .02), BAR, z]), (1, 0, 0), .052, 4 if hi else 2, 'base')
    # ---- the ladder at the back ----
    foot, head = np.array([0, .16, -hz(FOOT) - .40]), np.array([0, FLOOR + .85, -hz(FLOOR) - .125]); lz = lambda y: foot[2] + (head[2] - foot[2])*(y - foot[1])/(head[1] - foot[1])
    for s in (-1, 1): put('ladder', 'ladder', beam((s*.245, foot[1], foot[2]), (s*.245, head[1], head[2]), .052, .062, tone(OLD), up=(0, 0, 1), k=k, seg=sg*2 if hi else 1, bev=.010, rough=.004 if hi else 0))
    y = .42
    while y < FLOOR + .05: put('rung', 'ladder', rod((-.30, y, lz(y)), (.30, y, lz(y)), .021, 8 if hi else 5, tone((.50, .38, .25)), WOOD)); y += .30
    for y in LEVELS[1:]:
        for s in (-1, 1): put('bracket', 'ladder', beam((s*.245, y - .05, -hz(y) - W/2 - .02), (s*.245, y - .05, lz(y) - .035), .045, .014, IR, IRON, k=1, bev=.003))
    # ---- the open deck: boarded sides, higher and lower by turns, and a gap in the back for the ladder ----
    G0 = FLOOR + .03; hi_ = .92 if X_ else .74
    for f in 'LRB':
        w = wide(f, FLOOR) - .02; n = 8 if f != 'B' else 7; us = (np.arange(n) + .5)/n*2 - 1
        for j, u in enumerate(us):
            if f == 'B' and abs(u) < .36: continue
            tall = hi_ + r.uniform(-.03, .03) if (j//2) % 2 or not X_ else hi_ - .34 + r.uniform(-.02, .02); timber('rail' + f, at(on(f, u*w, G0 - .10, .065)), at(on(f, u*w, G0 + tall, .065)), 2*w/n - .012, .042, (FRAME, PALE_, DUSK)[int(r.integers(3))], up=on(f, 0, FLOOR)[:3, 2], name='board', bev=.007, by=.3)
        for y in (G0 + .10, G0 + hi_ - .46): 
            for a, b in (((-w, -.34), (.34, w)) if f == 'B' else ((-w, w),)): timber('rail' + f, at(on(f, a, y, .02)), at(on(f, b, y, .02)), .055, .09, DUSK); put('peg', 'rail' + f, join(pegs(on(f, 0, y, .086), [(u*w, 0, 0) for u in us if not (f == 'B' and abs(u) < .36)][::1 if hi else 2], .013)))
        if X_ and f != 'B': # hides over the parapet of the taller ones
            for j, u0 in enumerate((-.48, .46)): ph = r.uniform(0, 6); m, q = (11, 9) if hi else (4, 4); G = np.array([[at(on(f, u0 + (u - .5)*.66, G0 + hi_ - .22 - .78*v - .03*np.sin(6*u + ph)*v, .098 + .018*np.sin(pi*v)*np.sin(7*u + ph) + .03*v)) for u in np.linspace(0, 1, q)] for v in np.linspace(0, 1, m)]); put('hide', 'rail' + f, pelt(sheet(G, HIDE, ((.46, .43, .40), (.58, .52, .45))[j], .016))); put('peg', 'rail' + f, join(pegs(on(f, 0, G0 + hi_ - .26, .116), [(u0 + t, 0, 0) for t in (-.28, 0, .28)], .018)))
    for s in (-1, 1): # two boards beside the ramp
        for u in (HALF + .10,): timber('rail', at(on('F', s*u, G0 - .08, .03)), at(on('F', s*u, G0 + hi_, .03)), .17, .045, FRAME, up=(0, 0, 1), name='board', bev=.007)
    for s in (-1, 1): put('mast', 'rail', rod(c(s, -1, FLOOR + .9) + [-s*.03, 0, .06], c(s, -1, FLOOR + 2.45) + [-s*.03, 0, .06], .026, 8 if hi else 5, DUSK, WOOD, .018))
    # ---- the ramp, about its hinge as it lies when it is down: +z away from the tower ----
    n = 7
    for i in range(n): x = -HALF + (i + .5)*2*HALF/n; put('board', 'bridge', beam((x, 0, .02), (x, 0, RAMP + r.uniform(-.05, .02)), 2*HALF/n - .010, .048, tone((PALE_, FRAME)[i % 2], .3), k=k, seg=sg, bev=.008, rough=.004))
    for z in (.18, RAMP*.5, RAMP - .20): put('batten', 'bridge', beam((-HALF - .03, -.042, z), (HALF + .03, -.042, z), .10, .045, tone(DUSK), k=k, bev=.008)); put('peg', 'bridge', join([stud((x, .024, z), (0, 1, 0), .013, hi) for x in np.linspace(-HALF + .1, HALF - .1, 7 if hi else 3)]))
    for z in (.62, 1.05, 1.48): put('batten', 'bridge', beam((-HALF + .06, .036, z), (HALF - .06, .036, z), .05, .026, tone(OLD), k=1, bev=.006))
    for s in (-1, 1): put('hook', 'bridge', join([beam((s*(HALF - .16), -.005, RAMP - .10), (s*(HALF - .16), -.005, RAMP + .10), .06, .062, IR, IRON, k=1, bev=.005), beam((s*(HALF - .16), .0, RAMP + .09), (s*(HALF - .16), -.15, RAMP + .12), .06, .022, IR, IRON, k=1, bev=.004)]))
    for s in (-1, 1): put('hinge', 'deck', join([rod((s*(HALF - .16) - .09, HINGE[0] - .02, HINGE[1] - .01), (s*(HALF - .16) + .09, HINGE[0] - .02, HINGE[1] - .01), .036, 9 if hi else 6, IR), beam((s*(HALF - .16), FLOOR + .032, .86), (s*(HALF - .16), FLOOR + .032, HINGE[1]), .06, .012, IR, IRON, k=1, bev=.003)]))
    m, q = (11, 7) if hi else (4, 3) # four skins under it, against fire
    for i in range(2):
        for j in range(2): G = np.array([[((i - .5 + (u - .5)*1.06)*2*HALF*.5, -.072 - .010*((i + j) % 2) - .012*np.sin(9*u + 5*v + i), .22 + (RAMP - .48)*(j + v*1.06)/2 + .03*np.sin(7*u + 2*j)) for u in np.linspace(0, 1, q)] for v in np.linspace(0, 1, m)]); put('hide', 'bridge', pelt(sheet(G, HIDE, (.5, .47, .44), .014)))
    return P
ANCHOR = [(s*(hx(FLOOR) - .02), FLOOR + .86, hz(FLOOR) + .02) for s in (1, -1)]; EYE = [(s*(HALF - .02), .05, RAMP - .28) for s in (1, -1)]
