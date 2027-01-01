"""The basalt Golem's body on a full skeleton. The sculpt itself is left as it is: more joints, new weights, and
the belfry cut free of the shoulders so that it can come apart.
Game coordinates in model units: +Z forward, +Y up, feet on Y=0. Needs build/infernal/infernalGolem.json, see README."""
import sys
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from kit import Model
SIDES = (-1, 1)
A = lambda *v: np.array(v, float)
unit = lambda v: v / np.linalg.norm(v)
def step(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
old = Model.old('infernalGolem'); old.mend(); X = old.p.astype(float); OW = {k: old.w[:, i] for i, k in enumerate(old.names)}; FACES = old.idx.reshape(-1, 3).astype(int)
at = old.at; rig = {}
def joint(key, p, parent): rig[key] = [parent, [float(round(c, 5)) for c in p]]
joint('base', (0, .88, .03), ''); joint('spine', (.01, 1.0, .03), 'base'); joint('chest', (.02, 1.2, .04), 'spine'); joint('neck', (.09, 1.4, .24), 'chest'); joint('head', (.098, 1.42, .34), 'neck'); joint('jaw', (.1, 1.33, .36), 'head')
# fingers, each from its tip as the crow does not fly but along the stone. Right: three and a claw of a thumb above them. Left: three and a thumb
u, inv = np.unique(X.round(4), axis=0, return_inverse=True); inv = inv.ravel(); T = inv[FACES]; e = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = e[e[:, 0] != e[:, 1]]
G = coo_matrix((np.linalg.norm(u[e[:, 0]] - u[e[:, 1]], axis=1), (e[:, 0], e[:, 1])), (len(u),) * 2).tocsr(); G = G.maximum(G.T); near = cKDTree(u)
TIPS = {-1: [[(-.945, .697, .759)], [(-.839, .666, .712)], [(-.758, .737, .577)], [(-.96, .939, .737)]], 1: [[(.635, .124, .675)], [(.808, .138, .626), (.765, .11, .554)], [(.844, .149, .434)], [(.549, .289, .568)]]}
REACH = {s: np.array([dijkstra(G, indices=[near.query(t)[1] for t in f], min_only=True)[inv] for f in TIPS[s]]) for s in SIDES}
HAND = {-1: [at['wrist-1'], A(0, -.98, .16), A(.63, .1, .77), A(-.77, 0, .63)], 1: [at['wrist1'], A(0, -.92, .39), A(-.8, -.2, -.5), A(-.7, 0, .7)]}
for s, h in HAND.items(): h[1] = unit(h[1]); h[2] = unit(h[2] - h[1] * (h[2] @ h[1])); f = np.cross(h[1], h[2]); h[3] = f * np.sign(f @ h[3])
for s in SIDES:
    t = str(s); sh = at['arm' + t]
    joint('clav' + t, (s * .24 + .03, 1.36, .05), 'chest'); joint('pad' + t, sh, 'clav' + t); joint('arm' + t, sh, 'clav' + t); joint('elbow' + t, at['elbow' + t], 'arm' + t); joint('hand' + t, at['wrist' + t], 'elbow' + t)
    for k in range(4):
        d = REACH[s][k]; own = REACH[s].argmin(0) == k; mid = lambda a, b: X[own & (d >= a) & (d < b)].mean(0); n = ('f%d' % k if k < 3 else 'th')
        joint(f'{n}a{t}', mid(.24, .31), 'hand' + t); joint(f'{n}b{t}', mid(.12, .18), f'{n}a{t}')
    joint('hip' + t, {-1: (-.31, .85, .13), 1: (.3, .85, -.05)}[s], 'base'); joint('knee' + t, at['knee' + t], 'hip' + t); joint('foot' + t, at['ankle' + t], 'knee' + t)
# the way each foot points on the sculpt, in degrees, and where its toes begin
YAW = {-1: -5., 1: 40.}; WAY = {s: A(np.sin(np.radians(YAW[s])), 0, np.cos(np.radians(YAW[s]))) for s in SIDES}
for s in SIDES: joint(f'toe{s}', at[f'ankle{s}'] * A(1, 0, 1) + WAY[s] * .27 + A(0, .06, 0), f'foot{s}')
joint('bell', at['bell'], 'base')
joint('rag0', (.02, .86, -.27), 'base'); joint('rag1', (.02, .7, -.33), 'rag0'); joint('flap', (.06, .87, .36), 'base')
joint('basket', (.12, 1.7, .2), 'chest')
TUB = [(at[f'rider{i}'][0], at[f'rider{i}'][2]) for i in range(3)]; LEAN = np.radians(22)
for i in range(3): joint(f'tub{i}', at[f'rider{i}'] + A(0, .1, 0), 'basket')
joint('post1', (.5, 1.95, .2), 'basket'); joint('post-1', (-.1, 1.95, .2), 'basket'); joint('roof', (.2, 2.42, .2), 'basket'); joint('toll', at['toll'], 'basket')
for i in range(3): joint(f'rider{i}', at[f'rider{i}'], f'tub{i}')
ORDER = list(rig); INDEX = {k: i for i, k in enumerate(ORDER)}
def shade():
    """The picture's colour at every corner, to tell bronze and leather from stone."""
    from PIL import Image
    im = np.asarray(Image.open(HERE.parents[2] / 'public/actors/infernal/infernalGolem.webp').convert('RGB'), float) / 255; h, w = im.shape[:2]; q = old.uv % 1; return im[np.minimum((q[:, 1] * h).astype(int), h - 1), np.minimum((q[:, 0] * w).astype(int), w - 1)]
def bed(F, U, side=.075):
    """A square of plain rock in the picture, from the broad back, for the places the sculpt left black or open."""
    n = 768; full = np.zeros((n, n), bool); v = U[F] * n
    for t in v:
        lo, hi = np.floor(t.min(0)).astype(int), np.ceil(t.max(0)).astype(int); gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); q = np.stack([gx.ravel(), gy.ravel()], 1); d = np.roll(t, -1, 0) - t; e = [d[k, 0] * (q[:, 1] - t[k, 1]) - d[k, 1] * (q[:, 0] - t[k, 0]) for k in range(3)]
        q = q[(np.min(e, 0) > -.5) | (np.max(e, 0) < .5)]; q = q[(q >= 0).all(1) & (q < n).all(1)]; full[q[:, 1], q[:, 0]] = True
    I = np.pad(full.astype(int).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    for side in (.09, .075, .06, .05, .04):
        k = int(side * n); S = I[k:, k:] - I[:-k, k:] - I[k:, :-k] + I[:-k, :-k]
        if S.max() > .985 * k * k: break
    j = np.unravel_index(S.argmax(), S.shape); return np.array([j[1], j[0]]) / n + side * .04, side * .92, (side, S.max() / k / k)
def patch(P, N, U, M, own, F):
    """Rock under the feet, which are black on the sculpt, and over the holes where the belfry stood."""
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); m = P[F].mean(1); body = own[F[:, 0]] < 0
    at0, size, good = bed(F[body & (m[:, 2] < .1) & (m[:, 1] > .25) & (m[:, 1] < 1.9)], U)
    sole = body & (fn[:, 1] < -.55) & (P[F][:, :, 1].max(1) < .07); new = {}; add = []; F = F.copy()
    for f in np.where(sole)[0]:
        for k in range(3):
            i = F[f, k]
            if i not in new: new[i] = len(P) + len(add); add.append(i)
            F[f, k] = new[i]
    add = np.array(add, int); left = P[add, 0] < 0; q = P[add][:, [0, 2]]; uv = np.zeros((len(add), 2))
    for w in (left, ~left): v = q[w]; uv[w] = at0 + size * (v - v.min(0)) / (v.max(0) - v.min(0)).max()
    P = np.vstack([P, P[add]]); N = np.vstack([N, N[add]]); U = np.vstack([U, uv]); M = np.vstack([M, M[add]]); own = np.r_[own, own[add]]
    # holes: every edge of the body with stone on one side only
    G2 = F[own[F[:, 0]] < 0]; w = np.unique(P.round(4), axis=0, return_inverse=True)[1].ravel(); rep = {}; nxt = {}; edges = {(w[a], w[b]) for t in G2 for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}
    for i in np.unique(G2): rep.setdefault(w[i], i)
    for a, b in edges:
        if a != b and (b, a) not in edges: nxt.setdefault(a, []).append(b)
    PP, NN, UU, MM, FF = [], [], [], [], []; n = len(P)
    while nxt:
        a = next(iter(nxt)); loop = [a]
        while loop[-1] in nxt:
            b = nxt[loop[-1]].pop()
            if not nxt[loop[-1]]: del nxt[loop[-1]]
            if b == a: break
            loop.append(b)
        if len(loop) < 3 or np.ptp(P[[rep[k] for k in loop]], 0).max() > .45: continue  # through the wide one the stone inside shows, and that looks right
        r = [rep[k] for k in loop]; v = P[r].astype(float); c = v.mean(0); nn = np.cross(v - c, np.roll(v, -1, 0) - c).sum(0); nn = -unit(nn + 1e-9); v = np.vstack([v, c - nn * .035]); a1 = unit(np.cross(nn, A(.3, .2, 1))); a2 = np.cross(nn, a1); t = np.stack([v @ a1, v @ a2], 1); t = (t - t.min(0)) / max((t.max(0) - t.min(0)).max(), .5)
        k = len(r); PP.append(v); NN.append(np.tile(nn, (k + 1, 1))); UU.append(at0 + size * t); w0 = M[r]; MM.append(np.vstack([w0, w0.mean(0)])); FF += [(n + (i + 1) % k, n + i, n + k) for i in range(k)]; n += k + 1
    print('patched', good, sole.sum(), 'sole triangles', len(PP), 'holes'); return np.vstack([P, *PP]), np.vstack([N, *NN]), np.vstack([U, *UU]), np.vstack([M, *MM]), np.r_[own, -np.ones(n - len(P), int)], np.vstack([F, FF])
_done = None
def finish():
    global _done
    if _done is not None: return _done
    x, y, z = X.T; W = {k: np.zeros(len(X)) for k in ORDER}; C = shade()
    # torso: pelvis, waist and ribs one after the other
    T = OW['base'] + OW['chest'] + OW['head']; up = OW['chest'] + OW['head']; a = step(.9, 1.06, y); b = step(1.04, 1.28, y); a = np.maximum(a, step(.5, 1, up / np.maximum(T, 1e-6)) * step(.86, .98, y)); W['base'] += T * (1 - a); W['spine'] += T * a * (1 - b); ribs = T * a * b
    # face: the front of the hood, let go of softly towards the straps, the tubs and the belly
    h = step(.25, .13, abs(x - .095)) * step(.26, .42, z) * step(1.7, 1.56, y) * step(1.1, 1.2, y); full = step(.35, 1, h); W['head'] += ribs * full; W['neck'] += ribs * (h - full).clip(0) ; ribs = ribs * (1 - np.maximum(h, full))
    j = step(1.33, 1.26, y) * step(.36, .44, z); W['jaw'] += W['head'] * j; W['head'] *= 1 - j
    for s in SIDES:
        t = str(s); k = ribs * step(.26, .55, s * x) * step(1.12, 1.34, y) * .85; W['clav' + t] += k; ribs = ribs - k; ar = OW['arm' + t].copy()
        if s > 0:  # the bronze plate moves as one piece, half with the arm
            bronze = (C[:, 0] > .3) & (C[:, 0] - C[:, 2] > .08); hits = near.query_ball_point(X, .05); frac = np.zeros(len(u)); cnt = np.bincount(inv); frac = np.bincount(inv, bronze) / cnt; tan = np.array([frac[q].mean() for q in hits]); plate = (tan > .42) & (x > .56) & (y > 1.1) & (y < 1.68) & (z > -.2)
            # the stone round it gives way over a hand's breadth, or the edge would tear
            core = np.unique(inv[plate]); far = dijkstra(G, indices=core, min_only=True, limit=.3)[inv]; plate = step(.17, .0, far)
            W['pad1'] += plate; keep = 1 - plate; ribs = ribs * keep; ar = ar * keep; OW['elbow1'] = OW['elbow1'] * keep
            for k in ORDER:
                if k != 'pad1': W[k] *= keep
        else: q = ar * step(1.42, 1.62, y) * .7; W['pad-1'] += q; ar -= q
        W['arm' + t] += ar; W['elbow' + t] += OW['elbow' + t]
        hd = OW['wrist' + t] + (OW['palm'] if s < 0 else 0); D = REACH[s]; g = np.exp(-(D - D.min(0)) / .02); g /= g.sum(0)
        for k in range(4):
            n = 'f%d' % k if k < 3 else 'th'; far = step(.32, .23, D[k]) * g[k] * step(.4, .8, hd); tip = step(.185, .11, D[k]); W[f'{n}b{t}'] += hd * far * tip; W[f'{n}a{t}'] += hd * far * (1 - tip)
        W['hand' + t] += hd * (1 - sum(step(.32, .23, D[k]) * g[k] for k in range(4)) * step(.4, .8, hd))
        for k in ('hip', 'knee'): W[k + t] += OW[k + t]
        an = OW['ankle' + t]; toe = step(-.06, .06, (X - A(*rig['toe' + t][1])) @ WAY[s]) * step(.3, .2, y); W['toe' + t] += an * toe; W['foot' + t] += an * (1 - toe)
    W['chest'] += ribs
    # leather: tatters behind, flaps in front
    k = step(-.14, -.2, z) * step(.86, .74, y) * step(.36, .26, abs(x - .02)) * step(.42, .5, y); v = W['base'] + .8 * (W['hip1'] + W['hip-1']); w0 = step(.74, .6, y)
    for n in ('base', 'hip1', 'hip-1'): W[n] *= 1 - k
    W['rag0'] += k * (1 - w0); W['rag1'] += k * w0
    k = step(.34, .4, z) * step(.87, .74, y) * step(.24, .17, abs(x - .06)) * (OW['bell'] < .5)
    for n in ('base', 'hip1', 'hip-1'): W[n] *= 1 - k
    W['flap'] += k; W['bell'] += OW['bell']; W['toll'] += OW['toll']
    # the belfry: every corner of it belongs to one piece
    B = OW['basket'] > .5; ax = A(0, np.cos(LEAN), np.sin(LEAN)); piece = np.full(len(X), -1); 
    for i in range(3): r = X - A(*rig[f'rider{i}'][1]); h = r @ ax; d = np.linalg.norm(r - h[:, None] * ax, axis=1); piece[B & (d < .205) & (h > -.14) & (h < .34) & (piece < 0)] = i
    rest = B & (piece < 0); piece[rest & (y > 2.4)] = 5; piece[rest & (y <= 2.4) & (x > .2)] = 3; piece[rest & (y <= 2.4) & (x <= .2)] = 4; NAMES = ['tub0', 'tub1', 'tub2', 'post1', 'post-1', 'roof', 'toll', 'bell']; piece[OW['toll'] > .5] = 6; piece[OW['bell'] > .5] = 7
    M = np.stack([W[k] for k in ORDER], 1); M[piece >= 0] = 0
    for i, n in enumerate(NAMES): M[piece == i, INDEX[n]] = 1
    # cut: a triangle between two pieces goes whole to one of them, on corners of its own
    F = FACES.copy(); p3 = piece[F]; new, src, own = {}, [], []; body = M.copy(); hold = np.where(piece < 0)[0]; kd = cKDTree(X[hold])
    for f in np.where((p3 != p3[:, :1]).any(1))[0]:
        v, c = np.unique(p3[f], return_counts=True); g = v[c.argmax()] if c.max() > 1 else v.max()
        for k in range(3):
            i = F[f, k]
            if piece[i] == g: continue
            if (i, g) not in new: new[i, g] = len(X) + len(src); src.append(i); own.append(g)
            F[f, k] = new[i, g]
    add = np.zeros((len(src), len(ORDER)))
    for r, (i, g) in enumerate(zip(src, own)):
        if g >= 0: add[r, INDEX[NAMES[g]]] = 1
        else: add[r] = M[hold[kd.query(X[i])[1]]]
    src = np.array(src, int); P = np.vstack([X, X[src]]); N = np.vstack([old.n, old.n[src]]); U = np.vstack([old.uv, old.uv[src]]); M = np.vstack([M, add]); assert (M.sum(1) > .2).all()
    P, N, U, M, own2, F = patch(P, N, U, M, np.r_[piece, own].astype(int), F)
    # the same weights on both sides of a seam in the picture
    key = np.unique(P.round(4), axis=0, return_inverse=True)[1].ravel() * 10 + own2 + 1; _, q = np.unique(key, return_inverse=True); q = q.ravel(); S = np.zeros((q.max() + 1, M.shape[1])); np.add.at(S, q, M); M = S[q]
    J = np.argsort(-M, axis=1)[:, :4]; V = np.take_along_axis(M, J, 1); V /= V.sum(1, keepdims=True); V = np.where(V > .004, V, 0); V /= V.sum(1, keepdims=True); J = np.where(V > 0, J, 0)
    _done = P.astype('f4'), N.astype('f4'), U.astype('f4'), F.astype('i4'), J.astype('u2'), V.astype('f4'); return _done
def soles():
    """What each foot stands on, from its ankle, with the foot turned straight ahead: the back part and the toes."""
    P, N, U, F, J, W = finish(); own = J[np.arange(len(J)), W.argmax(1)]; out = {}
    for s in SIDES:
        c, S = np.cos(np.radians(-YAW[s])), np.sin(np.radians(-YAW[s])); R = np.array([[c, 0, S], [0, 1, 0], [-S, 0, c]]); O = A(*rig[f'foot{s}'][1])
        for k in ('foot', 'toe'):
            v = P[(own == INDEX[f'{k}{s}']) & (P[:, 1] < .09)].astype(float); v = (v - O) @ R.T; b = np.stack([(v @ A(np.sin(a), -.35, np.cos(a))).argmax() for a in np.arange(0, 6.28, .4)]); out[k, s] = v[np.unique(b)]
    return out
if __name__ == '__main__':
    P, N, U, F, J, W = finish(); print(len(P), 'corners', len(F), 'triangles', len(rig), 'joints', P.min(0), P.max(0)); own = J[np.arange(len(J)), W.argmax(1)]
    for k in ORDER: print(k, rig[k][1], (own == INDEX[k]).sum())
