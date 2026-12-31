"""The Pit Lord's mesh and skeleton: the fitted sculpt with joints of its own.
The sculpt is one skin all over. Here the axe comes loose from the glove, the left
hand can close, the wings get fingers and the cloth hangs in links.
Game coordinates: +Z forward, +Y up, his right hand at -X.
"""
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix, diags

HERE = Path(__file__).resolve().parent
D = np.load(HERE/'sculpt.npz')                               # see sculpt.py
NM = list(D['names']); p, nrm, uv, tri, O = (D[k].astype(t) for k, t in (('p', float), ('n', float), ('uv', float), ('f', int), ('w', float)))
O /= O.sum(1, keepdims=True); dom = O.argmax(1)
def was(*n): return np.isin(dom, [NM.index(a) for a in n])
x, y, z = p.T
def ramp(v, a, b): t = np.clip((v-a)/(b-a), 0, 1); return t*t*(3-2*t)

J = {}
def joint(name, at, parent=''): J[name] = (parent, tuple(float(c) for c in at))
joint('base', (0, .95, .03)); joint('spine', (0, 1.1, .02), 'base'); joint('chest', (0, 1.27, 0), 'spine')
joint('neck', (0, 1.52, .04), 'chest'); joint('head', (0, 1.63, .1), 'neck'); joint('office', (0, 1.45, .24), 'chest')
HAFT = np.array((-.71, 0, .29)); GRIP = (-.71, .84, .29)   # .77 below the seal, .83 above the butt
FIST = {-1: np.array((-.71, 1.31, .29)), 1: np.array((.612, 1.145, .405))}
LEG = {-1: ((-.222, .89, .05), (-.319, .589, .15), (-.385, .175, .08)), 1: ((.222, .89, 0), (.316, .594, .05), (.4, .183, -.03))}
ARM = {-1: ((-.345, 1.44, .04), (-.435, 1.22, .05), (-.625, 1.305, .24)), 1: ((.345, 1.42, .05), (.43, 1.18, .05), (.56, 1.115, .235))}
WING = {-1: dict(root=(-.12, 1.55, -.2), elbow=(-.4, 1.62, -.33), peak=(-.76, 2.08, -.27), f=[((-.4, 1.62, -.33), (-.33, 1.32, -.48), (-.23, 1.01, -.49)), ((-.76, 2.08, -.27), (-.84, 1.45, -.44), (-.67, .82, -.6)), ((-.76, 2.08, -.27), (-1.2, 1.35, -.5), (-1., .46, -.56))]),
    1: dict(root=(.12, 1.55, -.2), elbow=(.38, 1.62, -.16), peak=(.66, 2.17, .06), f=[((.38, 1.62, -.16), (.38, 1.32, -.27), (.34, 1.01, -.33)), ((.66, 2.17, .06), (.9, 1.5, -.02), (.79, .82, -.29)), ((.66, 2.17, .06), (1.28, 1.35, .1), (1.17, .44, .02))])}
def wingpoints(s): return dict(tips=[f[2] for f in WING[s]['f']])
for s in (-1, 1):
    t = str(s); L, A, W = LEG[s], ARM[s], WING[s]
    joint('hip'+t, L[0], 'base'); joint('knee'+t, L[1], 'hip'+t); joint('foot'+t, L[2], 'knee'+t)
    joint('clav'+t, (s*.08, 1.47, .0), 'chest'); joint('arm'+t, A[0], 'clav'+t); joint('pad'+t, A[0], 'clav'+t)
    joint('elbow'+t, A[1], 'arm'+t); joint('hand'+t, A[2], 'elbow'+t)
    joint('skF'+t, (s*.2, .97, .14), 'base'); joint('skB'+t, (s*.2, .97, -.08), 'base'); joint('skf'+t, (s*.33, .62, .17), 'skF'+t); joint('skb'+t, (s*.33, .62, -.1), 'skB'+t)
    joint('wing'+t, W['root'], 'chest'); joint('wingE'+t, W['elbow'], 'wing'+t); joint('wingW'+t, W['peak'], 'wingE'+t)
    for i, f in enumerate(W['f']): joint(f'f{i}{t}', f[0], ('wing' if i == 0 else 'wingW')+t); joint(f'g{i}{t}', f[1], f'f{i}{t}')
joint('fingerA1', (.62, 1.05, .385), 'hand1'); joint('fingerB1', (.63, 1.075, .465), 'fingerA1'); joint('thumb1', (.6, 1.15, .33), 'hand1')
joint('propAxe', GRIP, 'hand-1'); joint('bell', (-.215, 1.08, .24), 'skF-1')
for i, (a, b) in enumerate((((.03, 1., .33), (0, .9, -.2)), ((.03, .78, .36), (0, .6, -.21)), ((.03, .56, .37), (0, .34, -.23)))):
    joint(f'tab{i}', a, f'tab{i-1}' if i else 'base'); joint(f'man{i}', b, f'man{i-1}' if i else 'base')
NAMES = list(J); IX = {n: i for i, n in enumerate(NAMES)}
PARENT = np.array([IX.get(J[n][0], -1) for n in NAMES]); REST = np.array([J[n][1] for n in NAMES])

G = np.zeros((len(p), len(NAMES)))                                  # new weights
def add(who, n, v): G[who, IX[n]] += np.broadcast_to(v, len(p))[who]

def seg(q, a, b):
    """Distance to a stretch of bone, and how far along it."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b-a; k = np.clip((q-a)@d/(d@d), 0, 1); return np.linalg.norm(q-a-k[:, None]*d, axis=1), k

# ---- which part each corner belongs to
r = np.hypot(x-HAFT[0], z-HAFT[2])
arm = {s: was(f'arm{s}', f'elbow{s}', f'wrist{s}') for s in (-1, 1)}
wing = {s: (was(f'wing{s}', f'tip{s}') & ~((y < .82) & (abs(x) < .6)) | was('chest') & (y > 1.75) & (s*x > .45)) for s in (-1, 1)}
for s in (-1, 1):  # the sculpt's own weights gave the back of each elbow to the belt and the wing
    S, E, H = (np.array(a) for a in ARM[s]); e1, _ = seg(p, E-(H-E)*.25, H); e0, _ = seg(p, S, E)
    lost = ~arm[s] & (s*x > .385) & ((e1 < .14) & (y > 1.02) | (e0 < .115) & (y > 1.2) & (y < 1.36)) & ~was('wrist-1') & ~was(f'tip{s}') & (z > -.12);
    # Between arm and side the surface that looks away from the arm's bones is the arm's.
    for a, b, wide, top in ((E-(H-E)*.1, H, .16, 1.32), (S, E, .15, 1.34)):
        dist, k = seg(p, a, b); q = a+k[:, None]*(b-a); out = ((p-q)*nrm).sum(1)/np.maximum(dist, 1e-6)
        lost |= ~arm[s] & (dist < wide) & (out > .25) & (s*x > .27) & (s*x < .5) & (y > 1.02) & (y < top) & (z < .3) & (z > -.14) & was('base', 'chest', f'hip{s}')
    arm[s] |= lost; wing[s] &= ~lost
glove = was('wrist-1', 'elbow-1') & (y > 1.205) & (y < 1.415) & (x > -.83) & (r < .16) & ~((r < .052) & ((y < 1.225) | (y > 1.395)))
axe = was('wrist-1') & ~glove & ((r < .09) | (x < -.72) | (y > 1.42) & (x < -.5)) 
arm[-1] &= ~axe
leg = {s: was(f'hip{s}', f'knee{s}', f'ankle{s}') & ~arm[s] for s in (-1, 1)}
office, bell, head = was('office') & ~arm[1] & ~arm[-1], was('bell'), was('head')
rest = ~(axe | arm[-1] | arm[1] | wing[-1] | wing[1] | leg[-1] | leg[1] | office | bell | head)
skirt = rest & (y < 1.02)
tab = skirt & (abs(x-.03) < .135) & (z > .2)
man = skirt & (was('mantle') | (abs(x) < .16) & (z < -.05))
skirt &= ~(tab | man); torso = rest & (y >= 1.02)

add(axe, 'propAxe', 1); add(office, 'office', 1); add(bell, 'bell', ramp(-y, -1.1, -1.04)); add(bell, 'base', 1-ramp(-y, -1.1, -1.04))
hk = O[:, NM.index('head')]; add(head, 'head', 1)
k = ramp(y, 1.04, 1.16); q = ramp(y, 1.17, 1.32); add(torso, 'base', 1-k); add(torso, 'spine', k*(1-q)); add(torso, 'chest', k*q)
for s in (-1, 1):
    t = str(s); S, E, H = (np.array(a) for a in ARM[s]); a = arm[s]
    fore = (H-E)/np.linalg.norm(H-E); u = (p-E)@fore; L = np.linalg.norm(H-E)
    d0, _ = seg(p, S, E); d1, _ = seg(p, E-fore*.07, H+(H-E)*.8)
    plate = a & (y > (1.345 if s < 0 else 1.335)) & (u < .14) & ~(glove & (s < 0))
    low = a & ~plate; f = np.maximum(1-ramp(d1, *((.112, .15) if s < 0 else (.145, .175))), ramp(u, L*.35, L*.6)); h = ramp(u, L-.03, L+.02)
    add(plate, 'pad'+t, 1); add(low, 'arm'+t, 1-f); add(low, 'elbow'+t, f*(1-h)); 
    if s > 0:
        th = low & (y > 1.165) & (z > .325); fi = low & ~th
        fa = ramp(z, .375, .41); fb = ramp(z, .455, .48); add(th, 'thumb1', f*h*ramp(y, 1.165, 1.2)); add(th, 'hand1', f*h*(1-ramp(y, 1.165, 1.2)))
        add(fi, 'hand1', f*h*(1-fa)); add(fi, 'fingerA1', f*h*fa*(1-fb)); add(fi, 'fingerB1', f*h*fa*fb)
    else: add(low, 'hand-1', f*h)
    # collar plates over the shoulder
    m = torso & (y > 1.33) & (s*x > .2); v = ramp(s*x, .2, .33); G[m] *= (1-v[m])[:, None]; add(m, 'pad'+t, v)
    m = leg[s]; hp, kn, an = LEG[s]
    k1 = 1-ramp(y, kn[1]-.05, kn[1]+.05); k2 = 1-ramp(y, an[1]+.0, an[1]+.07); add(m, 'hip'+t, 1-k1); add(m, 'knee'+t, k1*(1-k2)); add(m, 'foot'+t, k1*k2)
    m = skirt; side = ramp(s*x, -.1, .1); down = ramp(-y, -1., -.86); fr = ramp(z, -.03, .15); lo = ramp(-y, -.72, -.52)
    for n, c in ((('skF', 'skf'), fr), (('skB', 'skb'), 1-fr)): add(m, n[0]+t, side*down*c*(1-lo)); add(m, n[1]+t, side*down*c*lo)
    add(m, 'base', (1-down)*side)
    W = WING[s]; Q = p[:]; segs = [('wing', W['root'], W['elbow']), ('wingE', W['elbow'], W['peak'])]
    for i, f3 in enumerate(W['f']): segs += [(f'f{i}', f3[0], f3[1]), (f'g{i}', f3[1], f3[2])]
    if True:
        m = wing[s]; T = np.zeros((len(p), len(segs)))
        for i, (n, a0, b0) in enumerate(segs): T[:, i] = 1/(seg(p, a0, b0)[0]+.02)**3
        T /= T.sum(1, keepdims=True)
        for i, (n, *_) in enumerate(segs): add(m, n+t, T[:, i])
        hook = m & (y > W['peak'][1]-.02); G[hook] *= .3; add(hook, 'wingW'+t, .7)
a, b = 1-ramp(-y, -1.02, -.94), None
for n, m, cut in (('tab', tab, ((.98, .9), (.82, .74), (.6, .52))), ('man', man, ((.98, .82), (.66, .54), (.4, .28)))):
    c = [ramp(-y, -u, -v) for u, v in cut]; add(m, 'base', 1-c[0]); add(m, n+'0', c[0]*(1-c[1])); add(m, n+'1', c[0]*c[1]*(1-c[2])); add(m, n+'2', c[0]*c[1]*c[2])
G /= G.sum(1, keepdims=True)

# ---- part the axe from the glove: a shared triangle goes to the glove, and the haft gets its own surface under the fist
mix = axe[tri].any(1) & ~axe[tri].all(1); P, N, U, X, WT = [p], [nrm], [uv], [tri[~mix]], [G]; extra = tri[mix].copy(); at = len(p)
near = np.where(~axe)[0]
for row in extra:
    others = [v for v in row if not axe[v]]
    for j, v in enumerate(row):
        if axe[v]:
            o = p[others].mean(0); dv = p[v]-o; P.append((o+dv*min(1, .025/np.linalg.norm(dv)))[None]); N.append(nrm[v:v+1]); U.append(uv[v:v+1]); WT.append(G[others].mean(0, keepdims=True)); row[j] = at; at += 1
X.append(extra)
# The sculpt is fused where the forearms rest against his sides. There the shared triangles go to the arm, or they stretch when he lifts it.
ARMS = [IX[n+t] for t in ('1', '-1') for n in ('elbow', 'hand')]; onarm = G[:, ARMS].sum(1) > .5; flank = G[:, [IX[n] for n in ('base', 'spine', 'skF1', 'skB1', 'skF-1', 'skB-1', 'hip1', 'hip-1')]].sum(1) > .3
kept = X[0]; fused = onarm[kept].any(1) & flank[kept].any(1); X[0] = kept[~fused]; extra = kept[fused].copy(); FUSED = len(extra)
for row in extra:
    mine = [v for v in row if onarm[v]]
    for j, v in enumerate(row):
        if not onarm[v]:
            o = p[mine].mean(0); dv = p[v]-o; P.append((o+dv*min(1, .02/np.linalg.norm(dv)))[None]); N.append(nrm[v:v+1]); U.append(uv[mine[:1]]); WT.append(G[mine].mean(0, keepdims=True)); row[j] = at; at += 1
X.append(extra)
strip = axe & (r < .055) & (y > .9) & (y < 1.13); ts = tri[strip[tri].all(1)]; vs = np.unique(ts); q = p[vs].copy()
q[:, 1] = 1.15+(q[:, 1]-q[:, 1].min())*(1.45-1.15)/np.ptp(q[:, 1]); q[:, [0, 2]] = HAFT[[0, 2]]+(q[:, [0, 2]]-HAFT[[0, 2]])*.97
P.append(q); N.append(nrm[vs]); U.append(uv[vs]); WT.append(G[vs]); X.append(np.searchsorted(vs, ts)+at)
P, N, U, WT = (np.concatenate(a) for a in (P, N, U, WT)); X = np.concatenate(X)

# ---- soften the borders between parts, never into the axe
key = np.unique(np.round(P, 4), axis=0, return_inverse=True)[1].reshape(-1); isaxe = WT[:, IX['propAxe']] > .5; key = key*2+isaxe; key = np.unique(key, return_inverse=True)[1].reshape(-1); n = key.max()+1
def even(M): S = np.zeros((n, M.shape[1])); np.add.at(S, key, M); return S/np.bincount(key, minlength=n)[:, None]
e = np.concatenate([key[X[:, [0, 1]]], key[X[:, [1, 2]]], key[X[:, [2, 0]]]]); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = ((A+A.T) > 0).astype(float)
rigid = np.zeros(n); rigid[key[isaxe]] = 1
A = diags(1/np.maximum(np.asarray(A.sum(1)).ravel(), 1))@A; S = even(WT); keep = S.copy()
for _ in range(3): S = .5*S+.5*(A@S)
S[rigid > 0] = keep[rigid > 0]; WT = S[key]

HOOF = {s: float(np.degrees(np.arctan2(*(p[was(f'ankle{s}') & (z > LEG[s][2][2]+.1) & (y < .12)].mean(0)-np.array(LEG[s][2]))[[0, 2]]))) for s in (-1, 1)}
def mesh():
    order = np.argsort(-WT, axis=1)[:, :4]; w = np.take_along_axis(WT, order, 1); w = np.where(w > .01, w, 0); w /= w.sum(1, keepdims=True)
    return dict(p=P, n=N, uv=U, idx=X.astype(np.uint32), bones=order, blend=w)
if __name__ == '__main__':
    m = mesh(); print(HOOF, len(P), 'corners', len(X), 'triangles', len(NAMES), 'joints'); d0 = m['bones'][:, 0]
    for i, nn in enumerate(NAMES): print(nn, (d0 == i).sum(), end='; ')
