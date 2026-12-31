"""The Gargoyle's mesh on a proper skeleton. The sculpt, armour, face and horns are the ones build.py makes; what is new is what moves them:
a waist, a neck, wrists, claws, ankles, toes and a swinging bell, and wings with a shoulder, an elbow, a wrist and five fingers of two bones each,
so that the glass closes like a fan and bows under the air. Up to four joints hold a corner. Game axes: left +x, up +y, ahead +z."""
import sys, types, json, numpy as np
from pathlib import Path
from math import pi
HERE = Path(__file__).resolve().parent; ART = HERE.parent
ss = lambda x, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
def shapes():
    """The helpers of build.py: all of it up to the first figure."""
    text = (ART / 'build.py').read_text(); ns = {'__file__': str(ART / 'build.py'), '__name__': 'shapes'}
    exec(compile(text[:text.index('\nstart()\n')], 'build.py', 'exec'), ns); return ns
B = shapes(); SIDES = (-1, 1)
PEAK = np.array([.56 * 1.61, 1.38 + .77 * 1.12, -.38]); ROOT = np.array([.14 * 1.61, 1.38, -.1]); ELBOW = np.array([.38 * 1.61, 1.38 + .44 * 1.12, -.23])
TIPS = np.array([(x * 1.61, 1.38 + y * 1.12, z) for x, y, z in [(.38, -.58, -.36), (.69, -.43, -.56), (.91, -.34, -.65), (1, .05, -.71), (.85, .52, -.51)]])
MIDS = (PEAK + TIPS) / 2 + np.array([.07, .09, 0]); HALF = .5
THUMB = np.array([.51 * 1.61, 1.38 + .95 * 1.12, -.36])
def rig():
    J = {'base': ('', (0, .87, 0)), 'waist': ('base', (0, .98, -.02)), 'chest': ('waist', (0, 1.16, -.03)), 'neck': ('chest', (0, 1.44, .0)), 'head': ('neck', (0, 1.555, .07)), 'bell': ('chest', (0, 1.425, .275))}
    for s in SIDES:
        k = str(s); J.update({'hip' + k: ('base', (s * .17493, .872, 0)), 'knee' + k: ('hip' + k, (s * .20706, .478, .052)), 'foot' + k: ('knee' + k, (s * .2, .115, .0)), 'toe' + k: ('foot' + k, (s * .2, .045, .15)),
            'arm' + k: ('chest', (s * .32487, 1.396, 0)), 'elbow' + k: ('arm' + k, (s * .43911, 1.075, .012)), 'hand' + k: ('elbow' + k, (s * .447, .885, .085)), 'claw' + k: ('hand' + k, (s * .46, .785, .14))})
        m = np.array([s, 1, 1]); J['wing' + k] = ('chest', tuple(ROOT * m)); J['wingB' + k] = ('wing' + k, tuple(ELBOW * m)); J['wingC' + k] = ('wingB' + k, tuple(PEAK * m))
        for i in range(5): J[f'f{i}{k}'] = ('wingC' + k, tuple(PEAK * m))
        for i in range(5): J[f'g{i}{k}'] = (f'f{i}{k}', tuple(MIDS[i] * m))
    return J
J = rig(); NAMES = list(J); I = {n: i for i, n in enumerate(NAMES)}; PAR = [I.get(J[n][0], -1) for n in NAMES]; REST = np.array([J[n][1] for n in NAMES], float)
def build():
    P, UV, F, W = [], [], [], []
    def take(weigh, a=0):
        """Moves what the helpers have made so far over here, with joints from `weigh(point, old joint)`."""
        base = len(P) - a; v = B['vs']; names = list(B['rig'])
        for i in range(a, len(v)): p = np.array([v[i][0], v[i][2], -v[i][1]]); P.append(p); UV.append(B['uv'][i]); W.append(weigh(p, names[B['ids'][i]], i))
        F.extend(tuple(base + k for k in f) for f in B['fs']); B['start'](); return len(P)
    side = lambda x: '1' if x > 0 else '-1'
    def shin(p, k):
        f = float(1 - ss(p[1], .09, .2)); t = float(ss(p[2], .1, .2)) * f; return {'knee' + k: 1 - f, 'foot' + k: f - t, 'toe' + k: t}
    # the body: the orc's own weights, taken apart further
    B['start'](); B['sculpt']('orc', 5, .357, 1.18); d = json.loads((ART.parents[1] / 'build/infernal/orc.json').read_text()); bones = np.array(d['bones']).reshape(-1, 4); blend = np.array(d['blend']).reshape(-1, 4) / 255.
    to = {2: 'arm-1', 3: 'elbow-1', 4: 'hip-1', 6: 'arm1', 7: 'elbow1', 8: 'hip1', 10: 'hand-1', 11: 'hand1', 12: 'claw-1', 13: 'claw1'}
    def body(p, _, i):
        w = {}
        def add(n, x): w[n] = w.get(n, 0) + float(x)
        for b, x in zip(bones[i], blend[i]):
            if x <= 0: continue
            if b == 0: a, c = ss(p[1], .9, 1.06), ss(p[1], 1.08, 1.26); add('base', x * (1 - a)); add('waist', x * (a - a * c)); add('chest', x * a * c)
            elif b == 1: a = ss(p[1], 1.42, 1.52); add('chest', x * (1 - a)); add('neck', x * a)
            elif b in (5, 9): [add(n, x * y) for n, y in shin(p, '-1' if b == 5 else '1').items()]
            else: add(to[int(b)], x)
        return w
    take(body)
    # armour
    def armour(names, x=.357): B['joint'] and [B['joint'](n, (0, 0, 0), 'base') for n in names]
    armour(['knee-1', 'knee1']); B['greaves'](.198, .116, B['stone'], B['stone']); take(lambda p, n, i: shin(p, side(p[0])))
    armour(['arm-1', 'arm1']); B['pad'](.317, B['stone']); take(lambda p, n, i: {n: .62, 'chest': .38})
    for s in SIDES:
        for k in (-1, 0, 1): B['sweep'](B['stone'], [(.46*s+k*.039, .809, .125, .051), (.48*s+k*.051, .663, .178, .042), (.49*s+k*.061, .601, .277, .004)], 6)
        take(lambda p, n, i: (lambda a: {'hand' + str(s): 1 - a, 'claw' + str(s): a})(float(1 - ss(p[1], .73, .80))))
    # head, horns, bell
    B['face'](B['garg'], .247, 1.678, .183, .246, False); B['ball'](B['ice'], -.093, 1.72, .392, .046); B['horns'](1.804, .13, .215, .22, B['stone']); take(lambda p, n, i: {'head': 1})
    B['bell'](0, 1.322, .291, .106); take(lambda p, n, i: {'bell': 1})
    # wings
    for s in SIDES:
        m = np.array([s, 1, 1]); k = str(s); along = lambda p, a, b: float((np.asarray(p) * m - a) @ (b - a) / ((b - a) @ (b - a)))
        def arm(q):
            """along the arm, 0 shoulder, 1 elbow, 2 wrist"""
            b, c = ss(q, .72, 1.28), ss(q, 1.8, 2.0); return {'wing' + k: 1 - b, 'wingB' + k: b * (1 - c), 'wingC' + k: b * c}
        def finger(i, q): b = float(ss(q, HALF - .2, HALF + .2)); return {f'f{i}{k}': 1 - b, f'g{i}{k}': b}
        def both(a, b, t): return {n: a.get(n, 0) * (1 - t) + b.get(n, 0) * t for n in {*a, *b}}
        curve = lambda a, b, c, t: a * (1 - t) ** 2 + b * 2 * t * (1 - t) + c * t * t        # through b's side, not b
        # the arm, with more rings than before so that the elbow bends round
        path = [(ROOT, .082), (ROOT * .6 + ELBOW * .4, .075), (ROOT * .25 + ELBOW * .75, .07), (ELBOW, .067), (ELBOW * .75 + PEAK * .25, .064), (ELBOW * .4 + PEAK * .6, .062), (PEAK, .06), (THUMB, .006)]
        B['sweep'](B['stone'], [(*(p * m), r) for p, r in path])
        def armw(p, n, i):
            ring = i // 9; return {'wingC' + k: 1} if ring >= 6 else arm([0, .4, .75, 1, 1.25, 1.6][ring])
        take(armw)
        for i, tip in enumerate(TIPS):
            thick = i == 4; ctrl = 2 * MIDS[i] - (PEAK + tip) / 2 if not thick else MIDS[i]; T = [0, .2, .38, .5, .62, .8, 1]
            r = lambda t: (.061 + (.030 - .061) * t if thick else .047 + (.029 - .047) * t / .5 if t < .5 else .029 + (.011 - .029) * (t - .5) / .5)
            B['sweep'](B['stone'], [(*(curve(PEAK, ctrl, tip, t) * m), r(t)) for t in T], 6); take(lambda p, n, j: finger(i, T[min(j // 7, 6)]))
        # the glass: between the arm and the first finger, then from finger to finger
        def pane(corner, hold, sag, N=6, M=7):
            """A sheet from the wrist, between two edges a (t=0) and b (t=1); q runs from the wrist out."""
            B['start'](); at = {}
            for a in range(N + 1):
                for b in range(M + 1):
                    t, q = a / N, b / M; p = corner(t, q); mid = 4 * t * (1 - t) * q * q
                    # the picture on the quad was: wrist (0,1), last tip (1,1), middle of the hem (1,0), this tip (0,0)
                    h = 1 - abs(2 * t - 1); u, v = (q * (1 if t < .5 else 2 - 2 * t), 1 - q * (2 * t if t < .5 else 1)); at[a, b] = (B['vert'](B['glass'], tuple(p * m), float(u), float(v)), t, q); del mid, h
            for a in range(N):
                for b in range(M):
                    f = [at[a, b][0], at[a + 1, b][0], at[a + 1, b + 1][0], at[a, b + 1][0]]; f = f if s > 0 else f[::-1]
                    B['fs'].append(tuple(f[1:]) if b == 0 else tuple(f))
            back = {i: (t, q) for i, t, q in at.values()}; take(lambda p, n, i: hold(*back[i]))
        def edge(i):
            tip = TIPS[i]; ctrl = 2 * MIDS[i] - (PEAK + tip) / 2 if i < 4 else MIDS[i]; return lambda q: curve(PEAK, ctrl, tip, q)
        hem = lambda a, b, t: a * (1 - t) + b * t + 4 * t * (1 - t) * np.array([0, .14 * 1.12, -.035])
        def cell(ea, eb):
            def corner(t, q): flat = ea(q) * (1 - t) + eb(q) * t; return flat + (hem(ea(1), eb(1), t) - ea(1) * (1 - t) - eb(1) * t) * q ** 3
            return corner
        inner = lambda q: PEAK + (ELBOW - PEAK) * 2 * q if q < .5 else ELBOW + (ROOT - ELBOW) * (2 * q - 1)
        pane(cell(inner, edge(0)), lambda t, q: both(arm(2 - 2 * q) if q > .02 else {'wingC' + k: 1}, finger(0, q), t), 0, 7, 8)
        for i in range(1, 5): pane(cell(edge(i - 1), edge(i)), lambda t, q, i=i: both(finger(i - 1, q), finger(i, q), t), 0, 5, 7)
        if s > 0:                                   # the iron staples across the crack
            for y in (1.65, 1.76): B['sweep'](B['iron'], [(1.31, y, -.555, .024), (1.405, y, -.49, .021), (1.46, y, -.53, .022), (1.46, y, -.67, .022)])
            take(lambda p, n, i: {'f31': .5, 'f41': .5} if 0 else both(finger(3, .62), finger(4, .62), .5))
    W4 = np.zeros((len(P), len(NAMES)))
    for i, w in enumerate(W):
        for n, x in w.items(): W4[i, I[n]] += x
    P = np.array(P); order = np.argsort(-W4, 1)[:, :4]; wt = np.take_along_axis(W4, order, 1); wt[wt < .01] = 0; wt /= wt.sum(1, keepdims=True); order[wt == 0] = 0
    tris = []
    for f in F: tris += [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]
    T = np.array(tris); a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; n = np.cross(b - a, c - a); keep = np.linalg.norm(n, axis=1) > 1e-9; T, n = T[keep], n[keep]; N = np.zeros_like(P)
    for k in range(3): np.add.at(N, T[:, k], n)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    return dict(P=P, N=N, UV=np.array(UV), T=T, J=order, W=wt)
if __name__ == '__main__':
    M = build(); out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    json.dump(dict(names=NAMES, parents=PAR, rest=REST.tolist(), p=M['P'].round(5).ravel().tolist(), n=M['N'].round(4).ravel().tolist(), uv=M['UV'].round(5).ravel().tolist(), idx=M['T'].ravel().tolist(), j=M['J'].ravel().tolist(), w=M['W'].round(4).ravel().tolist()), open(out / 'mesh.json', 'w'))
    print(len(M['P']), 'corners', len(M['T']), 'triangles', len(NAMES), 'joints', M['P'].min(0), M['P'].max(0))
