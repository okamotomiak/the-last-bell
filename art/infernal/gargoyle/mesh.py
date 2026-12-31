"""The Gargoyle's own body (mesh, UVs and first weights as unpack.mjs writes them) on a finer skeleton: a waist and a neck between the joints it came with,
a jaw, ears, a tail of two links, three fingers and a thumb, toes, and wings that can close. A wing has a shoulder, an elbow, a wrist (the stone knob
at its top) and three ribs of two bones each that run down from the wrist, so the glass shuts like a fan. Up to four joints hold a corner.
Game axes: left +x, up +y, ahead +z.  First: node art/infernal/unpack.mjs gargoyle"""
import sys, json, numpy as np
from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.append(str(HERE.parent))
from kit import Model
SIDES = (-1, 1); ss = lambda x, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
ROOT, ELBOW, PEAK = np.array([[.27, 1.57, -.17], [.50, 1.70, -.29], [.70, 2.01, -.28]])
RIBS = np.array([[PEAK, [.655, 1.62, -.31], [.64, 1.31, -.33]], [PEAK, [.90, 1.58, -.24], [1.03, 1.02, -.21]], [PEAK, [1.33, 1.70, -.08], [1.56, .76, .0]]]); N = len(RIBS)
MIDS, TIPS = RIBS[:, 1], RIBS[:, 2]
CLAWS = [((1.05, .69, .32), (1.08, .45, .32)), ((1.12, .71, .34), (1.25, .50, .34)), ((1.12, .78, .37), (1.30, .65, .48))]; THUMB = ((.875, .70, .40), (.89, .52, .45))
def rig():
    J = {'base': ('', (0, .8215, 0)), 'waist': ('base', (0, .93, -.01)), 'chest': ('waist', (0, 1.08, -.01)), 'neck': ('chest', (0, 1.42, .10)), 'head': ('neck', (0, 1.52, .27)), 'jaw': ('head', (0, 1.53, .38)), 'bell': ('chest', (0, 1.254, .422)),
         'tail': ('base', (0, .82, -.24)), 'tailB': ('tail', (0, .78, -.44))}
    for s in SIDES:
        k = str(s); m = np.array([s, 1, 1]); at = lambda p: tuple(np.asarray(p, float) * m)
        J.update({'ear' + k: ('head', at((.20, 1.66, .27))), 'hip' + k: ('base', at((.231, .7885, .003))), 'knee' + k: ('hip' + k, at((.465, .587, .257))), 'foot' + k: ('knee' + k, at((.505, .208, -.02))), 'toe' + k: ('foot' + k, at((.555, .09, .20))),
            'arm' + k: ('chest', at((.366, 1.333, .05))), 'elbow' + k: ('arm' + k, at((.726, 1.046, .115))), 'hand' + k: ('elbow' + k, at((.966, .795, .244)))})
        for i, (a, _) in enumerate(CLAWS): J[f'claw{i}{k}'] = ('hand' + k, at(a))
        J['thumb' + k] = ('hand' + k, at(THUMB[0])); J['wing' + k] = ('chest', at(ROOT)); J['wingB' + k] = ('wing' + k, at(ELBOW)); J['wingC' + k] = ('wingB' + k, at(PEAK))
        for i in range(N): J[f'f{i}{k}'] = ('wingC' + k, at(PEAK))
        for i in range(N): J[f'g{i}{k}'] = (f'f{i}{k}', at(MIDS[i]))
    return J
J = rig(); NAMES = list(J); I = {n: i for i, n in enumerate(NAMES)}; PAR = [I.get(J[n][0], -1) for n in NAMES]; REST = np.array([J[n][1] for n in NAMES], float)
def wing(p):
    """How the joints of a left wing hold a point of it: around the wrist it belongs to the two ribs on either side, or to the arm and the first rib."""
    w = {}; add = lambda n, x: w.__setitem__(n, w.get(n, 0) + float(x)); q = p[:2]; c = PEAK[:2]; v = q - c; r = np.hypot(*v); turn = lambda d: np.degrees(np.arctan2(-d[0], -d[1]))     # 0 straight down, more towards the arm
    def rib(i):
        a, b, e = RIBS[i][:, :2]; l1, l2 = np.hypot(*(b - a)), np.hypot(*(e - a)); t = [0, .25, .5, .75, 1, 1.15]; ctrl = 2 * b - (a + e) / 2; line = [a * (1 - x) ** 2 + ctrl * 2 * x * (1 - x) + e * x * x for x in t]
        return np.interp(r, [np.hypot(*(z - a)) for z in line[1:]], [turn(z - a) for z in line[1:]]), l1, l2
    R = [rib(i) for i in range(N)]; me = turn(v) if r > 1e-6 else 0; arm = turn(ELBOW[:2] - c)
    def bones(i, x): b = ss(r / R[i][1], .72, 1.28); add(f'f{i}', x * (1 - b)); add(f'g{i}', x * b)
    if me >= R[0][0]:
        t = ss((me - R[0][0]) / max(arm - 4 - R[0][0], 6), .12, .9); bones(0, 1 - t)
        a, b, e = ROOT[:2], ELBOW[:2], c; k = np.clip((q - a) @ (e - a) / ((e - a) @ (e - a)), 0, 1); m = (b - a) @ (e - a) / ((e - a) @ (e - a)); b1 = ss(k, m - .2, m + .2); add('wing', t * (1 - b1)); add('wingB', t * b1)
    else:
        i = next((i for i in range(1, N) if me >= R[i][0]), N)
        if i == N: bones(N - 1, 1)
        else: t = ss((R[i - 1][0] - me) / max(R[i - 1][0] - R[i][0], 1e-6), .08, .92); bones(i - 1, 1 - t); bones(i, t)
    near = float(1 - ss(r, .10, .26)) * (1 if q[1] > c[1] - .1 else .8)                       # the knob itself turns with the wrist
    return {**{n: x * (1 - near) for n, x in w.items()}, 'wingC': near}
def build():
    old = Model.old('gargoyle'); old.mend(); P = old.p.astype(float); T = old.idx.reshape(-1, 3).astype(int); w0 = {n: old.w[:, i] / old.w.sum(1) for i, n in enumerate(old.names)}; W = np.zeros((len(P), len(NAMES)))
    # the wings are whatever hangs together outside a cut close to the shoulder blades
    _, first, same = np.unique(P.round(4), axis=0, return_index=True, return_inverse=True); same = same.ravel(); U = P[first]; near = [set() for _ in U]
    for a, b, c in same[T]: near[a] |= {b, c}; near[b] |= {a, c}; near[c] |= {a, b}
    x, y, z = P.T; X = abs(x); is_wing = np.zeros(len(P), bool)
    for s in SIDES:
        a = int(np.argmin(np.linalg.norm(U - [s * 1.56, .76, 0], axis=1))); seen = {a}; todo = [a]
        while todo:
            for b in near[todo.pop()]:
                if b not in seen and U[b][0] * s > .36: seen.add(b); todo.append(b)
        is_wing |= np.isin(same, list(seen))
    def put(n, v, pick=None): W[:, I[n]] += np.where(pick, v, 0) if pick is not None else v
    body = ~is_wing
    for s in SIDES:
        k = str(s); mine = is_wing & (x * s > 0)
        for i in np.where(mine)[0]:
            for n, v in wing(P[i] * [s, 1, 1]).items(): W[i, I[n + k]] += v
    # near the cut the wing still grows out of the back
    grow = np.zeros(len(P)); blade = body & (X > .16) & (y > 1.42) & (z < -.06) & (z < -.02 - .2 * (X - .16)); grow[blade] = ss(X[blade], .18, .34) * ss(y[blade], 1.42, 1.5)
    for s in SIDES: put('wing' + str(s), grow, body & (x * s > 0))
    rest = np.where(body, 1 - grow, 0)
    # what came with a wing's weight and is no wing is back or arm
    stray = sum(w0[n] for n in ('wing1', 'tip1', 'wing-1', 'tip-1')); trunk = w0['chest'] + np.where(X < .55, stray, 0)
    limb = {n + str(s): w0[o + str(s)].copy() for s in SIDES for n, o in (('hip', 'hip'), ('knee', 'knee'), ('foot', 'ankle'), ('arm', 'arm'), ('elbow', 'elbow'), ('hand', 'wrist'))}
    for s in SIDES: limb['arm' + str(s)] += np.where((X >= .55) & (x * s > 0), stray, 0); far = (x * s > .62) & body & (y < 1.2); limb['elbow' + str(s)] += np.where(far, trunk, 0); trunk = np.where(far, 0, trunk)
    # trunk: hips, waist, ribs
    t = (w0['base'] + trunk) * rest; a, b = ss(y, .84, 1.0), ss(y, 1.0, 1.18); low = (y < .84) | (w0['base'] > .97) & (y < .95); a = np.where(low, np.minimum(a, .25), a); put('base', t * (1 - a)); put('waist', t * a * (1 - b)); h = w0['head']
    chin = ss(z, .40, .52) * ss(y, 1.30, 1.34) * (X < .3) * (w0['bell'] < .5); h, t = h + (1 - h) * chin, t * (1 - chin)      # his chin came with the chest's weight
    for n in ('base', 'waist'): W[:, I[n]] *= 1 - chin
    # throat: the middle of the old blend between chest and head
    up = t * a * b; both = np.maximum(h * rest + up, 1e-9); r = h * rest / both; m = 1 - abs(2 * r - 1); m = np.maximum(m, 0); put('chest', both * np.maximum(1 - 2 * r, 0), both > 1e-8); put('neck', both * m, both > 1e-8); top = np.where(both > 1e-8, both * np.maximum(2 * r - 1, 0), 0)
    line = 1.54 - (z - .36) * .175; wide = .018 + np.clip(.60 - z, 0, 1) * .22; jaw = ss(line - y, -wide, wide) * ss(z, .36, .47); put('jaw', top * jaw); top = top * (1 - jaw)
    ear = ss(X, .19, .27) * (1 - ss(z, .34, .44)) * ss(y, 1.5, 1.58)
    for s in SIDES: put('ear' + str(s), top * ear, x * s > 0)
    put('head', top * (1 - ear)); link = (1 - ss(y, 1.22, 1.33)) * (z > .37) * (X < .055) * (w0['bell'] < .5) * (y > 1.19); W[body] *= 1 - link[body, None]; put('bell', np.maximum(w0['bell'] * rest, link * body)); tb = ss(-z, .38, .52); put('tail', w0['tail'] * rest * (1 - tb)); put('tailB', w0['tail'] * rest * tb)
    for s in SIDES:
        k = str(s); m = np.array([s, 1, 1]); q = P * m
        for n in ('hip', 'knee', 'arm', 'elbow'): put(n + k, limb[n + k] * rest)
        f = limb['foot' + k] * rest; t = ss(q[:, 2], .14, .25) * (1 - ss(y, .16, .22)); put('foot' + k, f * (1 - t)); put('toe' + k, f * t)
        hand = limb['hand' + k] * rest; far, who = [], []
        for a, b in (*CLAWS, THUMB):
            a, b = np.array(a), np.array(b); d = (b - a) / np.linalg.norm(b - a); u = (q - a) @ d; off = np.linalg.norm(q - a - np.clip(u, 0, 9)[:, None] * d, axis=1); far.append(off); who.append(ss(u, -.05, .05))
        far = np.array(far); best = far.argmin(0); left = hand.copy()
        for i, n in enumerate([f'claw{i}' for i in range(3)] + ['thumb']): v = hand * who[i] * (best == i) * (1 - ss(far[i], .09, .13)); put(n + k, v); left -= v
        put('hand' + k, left)
    # soften the joins a little along the surface, so no edge is torn between two joints
    M = np.zeros((len(U), len(NAMES))); cnt = np.zeros(len(U)); np.add.at(M, same, W); np.add.at(cnt, same, 1); M /= cnt[:, None]; keep = I['bell']; bell = M[:, keep] > .05
    e = np.unique(np.sort(np.concatenate([same[T][:, [0, 1]], same[T][:, [1, 2]], same[T][:, [2, 0]]]), 1), axis=0); e = e[(e[:, 0] != e[:, 1]) & ~(bell[e[:, 0]] | bell[e[:, 1]])]
    for _ in range(3):
        S = M.copy(); n = np.ones(len(U))
        for a, b in (e.T, e.T[::-1]): np.add.at(S, a, M[b]); np.add.at(n, a, 1)
        M = .5 * M + .5 * S / n[:, None]
    W = M[same]; order = np.argsort(-W, 1)[:, :4]; wt = np.take_along_axis(W, order, 1); wt[wt < .01] = 0; wt /= wt.sum(1, keepdims=True); order[wt == 0] = 0
    return dict(P=P, N=old.n, UV=old.uv, T=T, J=order, W=wt)
if __name__ == '__main__':
    M = build(); out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    json.dump(dict(names=NAMES, parents=PAR, rest=REST.tolist(), p=M['P'].round(5).ravel().tolist(), n=np.round(M['N'].astype(float), 4).ravel().tolist(), uv=np.round(M['UV'].astype(float), 5).ravel().tolist(), idx=M['T'].ravel().tolist(), j=M['J'].ravel().tolist(), w=M['W'].round(4).ravel().tolist()), open(out / 'mesh.json', 'w'))
    print(len(M['P']), 'corners', len(M['T']), 'triangles', len(NAMES), 'joints', M['P'].min(0), M['P'].max(0))
