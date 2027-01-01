"""The Chain Fiend's body for his clips: the sculpt as it is, with the joints they need. Reads build/infernal/chainFiend.json,
which unpack.mjs writes from the model as it was before it had clips (README.md).
What changes: a waist, hips level with each other, both yoke rings, the spurs' claws and two flaps of the kilt get joints;
the chain, one piece in the sculpt, becomes loose links."""
import json, sys, numpy as np
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from kit import Model
from seams import mend
LINKS = 26; PITCH = .083
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
SOURCE = HERE.parents[2] / 'build/infernal/chainFiend.json'

def hung(i):
    """Where a link rests and how it is turned there: a loop of 16 before him, the spare ones inside the first. chainFiend.ts knows this curve too."""
    t = (i % 16 + .5) / 16 - .5; a = np.arctan(2.2857 * t); c, s = np.cos(a), np.sin(a); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return (.075 + 1.05 * t, .62 + 1.2 * t * t, .28), R @ np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]]) if i % 2 else R
def joints(old):
    """name -> parent, place. Names as in the sculpt where there is one."""
    J = {'base': (None, (.02, 1.10, -.01)), 'spine': ('base', (.03, 1.19, -.005)), 'chest': ('spine', (.045, 1.31, -.005)), 'head': ('chest', old['head'])}
    hip = {-1: (-.175, .985, -.035), 1: (.195, .995, .035)}
    for s in (-1, 1):
        J[f'hip{s}'] = ('base', hip[s])
        for a, b in (('knee', 'hip'), ('ankle', 'knee')): J[f'{a}{s}'] = (f'{b}{s}', old[f'{a}{s}'])
    J['spur-1'] = ('ankle-1', (-.69, .165, -.315)); J['spur1'] = ('ankle1', (.262, .19, -.145))
    for s in (-1, 1):
        for a, b in (('arm', 'chest'), ('elbow', 'arm'), ('wrist', 'elbow')): J[f'{a}{s}'] = (b + (str(s) if b != 'chest' else ''), old[f'{a}{s}'])
    J['ring-1'] = ('chest', (-.515, 1.73, .02)); J['ring1'] = ('chest', (.812, 1.735, .025)); J['cage'] = ('ring1', old['cage'])
    J['bell'] = ('base', old['bell']); J['hemB'] = ('base', (.02, .90, -.13)); J['hemF'] = ('base', (.06, .93, .15))
    J['grip'] = ('wrist1', old['grip']); J['tooth'] = ('wrist1', old['tooth'])
    for i in range(LINKS): J[f'link{i}'] = (None, hung(i)[0])
    J['sway'] = (None, (0, 0, 0)); return J

def redness(p, uv, tri):
    """Skin and rags against iron, told by the colour round each corner."""
    from PIL import Image
    im = np.asarray(Image.open(HERE.parents[2] / 'public/actors/infernal/chainFiend.webp').convert('RGB')).astype(float); size = im.shape[0]; _, w = np.unique(p.round(5), axis=0, return_inverse=True); f = w.ravel()[tri]; n = f.max() + 1
    c = np.zeros(3)[None].repeat(len(tri), 0)
    for k in ((.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (1/3, 1/3, 1/3)): at = np.clip(((uv[tri] * np.array(k)[None, :, None]).sum(1) * size).astype(int), 0, size - 1); c += im[at[:, 1], at[:, 0]] / 4
    face = np.log((c[:, 0] + 8) / (c[:, 1] + 8)); m = np.zeros(n)
    for _ in range(2): m = np.bincount(f.ravel(), np.repeat(face, 3), n) / np.maximum(np.bincount(f.ravel(), minlength=n), 1); face = .5 * face + .5 * m[f].mean(1)
    return m[w.ravel()], face
def close(p, tri, lost):
    """Skin where the old chain lay on him: the edges left open by the lost faces, sewn up with as little cloth as will do."""
    _, w, first = (lambda r: (r[0], r[2].ravel(), r[1]))(np.unique(p.round(5), axis=0, return_index=True, return_inverse=True)); q = p[first].astype(float); f, g = w[tri], w[lost]
    pairs = lambda f: np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); have = {(a, b): i for i, (a, b) in enumerate(map(tuple, pairs(f)))}; corner = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    nxt = {}; at = {}
    for a, b in map(tuple, pairs(g)):                       # an edge the lost face shared with one that stays, run the lost face's way
        if (b, a) in have: nxt.setdefault(a, []).append(b); c = corner[have[(b, a)]]; at[b], at[a] = c[0], c[1]
    out = []
    while nxt:
        a = next(iter(nxt)); loop = [a]
        while loop[-1] in nxt:
            v = nxt[loop[-1]]; b = v.pop(); 
            if not v: del nxt[loop[-1]]
            if b in loop: loop = loop[loop.index(b):]; break
            loop.append(b)
        n = len(loop)
        if n < 3 or n > 90: continue
        P = q[loop]; area = lambda i, j, k: np.linalg.norm(np.cross(P[j] - P[i], P[k] - P[i])); cost = np.zeros((n, n)); cut = np.zeros((n, n), int)
        for d in range(2, n):
            for i in range(n - d): j = i + d; v = [cost[i, k] + cost[k, j] + area(i, k, j) for k in range(i + 1, j)]; k = int(np.argmin(v)); cost[i, j] = v[k]; cut[i, j] = i + 1 + k
        todo = [(0, n - 1)]
        while todo:
            i, j = todo.pop()
            if j - i < 2: continue
            k = cut[i, j]; out.append([at[loop[i]], at[loop[k]], at[loop[j]]]); todo += [(i, k), (k, j)]
    return np.array(out, int).reshape(-1, 3)

def fist(p, red, W):
    """Half of the hook hand had been given to the hook. Skin goes back to the hand."""
    skin = (red > .55) & (p[:, 1] > .84); q = (W['tooth'] > .5) & skin; W['wrist1'][q] = 1; W['tooth'][q] = 0
    q = (W['wrist1'] > .5) & (red < .45) & (p[:, 2] > .33) & (p[:, 0] > .6); W['tooth'][q] = 1; W['wrist1'][q] = 0
    for k in ('tooth', 'bell'):
        on = W[k] > .5
        for j in W: W[j][on] = j == k
        W[k][~on] = 0
def loosen(tri, R, k, mine):
    """No face is shared by a thing that swings (joint k) and what it hangs before: each goes with one of them, corners and all."""
    r = R[tri]; on = r[:, :, k] > .5; mixed = on.any(1) & ~on.all(1); r = r[mixed]; on = on[mixed]; to = mine(on, mixed); out = r.copy(); out[to] = 0; out[to, :, k] = 1
    rest = r * ~on[:, :, None]; rest = np.where(on[:, :, None], rest.sum(1, keepdims=True) / np.maximum((~on).sum(1), 1)[:, None, None], r); out[~to] = rest[~to]; return mixed, out.reshape(-1, R.shape[1])

def link():
    """One link, upright and closed, lying along X. Its picture is the bare steel of the hook."""
    R, r, half = .0235, .0152, .028; n, k = 14, 6; P, N, U, F = [], [], [], []
    for i in range(n):
        a = 2 * np.pi * i / n; mid = np.array([np.cos(a) * R + np.sign(np.round(np.cos(a), 6)) * half, np.sin(a) * R, 0]); out = np.array([np.cos(a), np.sin(a), 0])
        for j in range(k):
            b = 2 * np.pi * j / k; d = out * np.cos(b) + np.array([0, 0, np.sin(b)]); P.append(mid + d * r); N.append(d); U.append([.5 + .5 * np.cos(b), abs(i / n * 2 - 1)])
    for i in range(n):
        for j in range(k): a, b, c, d = i * k + j, (i + 1) % n * k + j, (i + 1) % n * k + (j + 1) % k, i * k + (j + 1) % k; F += [[a, c, b], [a, d, c]]
    F = np.array(F); P, N = np.array(P), np.array(N); f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    if (f * N[F[:, 0]]).sum() < 0: F = F[:, ::-1]
    return P, N, np.array(U), F
STEEL = np.array([[496.6, 293.4], [-3.6, -4.8], [3.0, -2.8]]) / 1536      # one turn of the coil on the winch: from its dark side to its bright, and along it

def whole(p, tri):
    """leaves out the crumbs that hang in the air once the old chain is gone"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, w = np.unique(p.round(5), axis=0, return_inverse=True); f = w.ravel()[tri]; n = len(f); e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    _, e = np.unique(e, axis=0, return_inverse=True); c = connected_components(coo_matrix((np.ones(3 * n), (np.tile(np.arange(n), 3), n + e.ravel())), (n + e.max() + 1,) * 2), False)[1][:n]; many = np.bincount(c); mid = p[tri].mean(1)
    if '-v' in sys.argv:
        for k in np.where((many > 0) & (many < 5000))[0]: print('piece', many[k], mid[c == k].mean(0).round(2))
    return many[c] > 150

def body():
    m = Model.old('chainFiend'); m.mend(); p = m.p; tri = m.idx.reshape(-1, 3); names = m.names; w = {k: m.w[:, i].copy() for i, k in enumerate(names)}; old = m.at
    # two toes and some rags had been given to the hook
    x, y, z = p.T; low = y < .13; w['ankle1'] += w['tooth'] * low; w['tooth'] *= ~low
    tip = (x > .44) & (x < .53) & (y > .36) & (y < .54) & (z > .31)
    for v in w.values(): v[tip] = 0
    w['tooth'][tip] = 1                              # and the point of the hook to his knee
    # the drum turned as one with the cuff it is strapped to
    w['elbow-1'] += w.pop('drum'); loose = sum(w.pop(f'link{i}') for i in range(9)); w['elbow-1'] += w.pop('feed')
    J = joints(old); W = {k: np.zeros(len(p)) for k in J}
    for k, v in w.items(): W[k] = v
    # hips, waist, ribs: one bend over three joints
    trunk = W['base'] + W['chest']; mid = y < 1.45; up = smooth(1.12, 1.24, y); top = smooth(1.22, 1.40, y)
    for k, v in (('base', 1 - up), ('spine', up * (1 - top)), ('chest', up * top)): W[k] = np.where(mid, trunk * v, W[k])
    # rings
    for s, (a, b, c) in ((-1, (-.6, -.44, .06)), (1, (.72, .905, .075))):
        r = (x > a) & (x < b) & (z > -.02) & (z < c) & (y < 1.728) & (y > (1.55 if s < 0 else 1.6)); W[f'ring{s}'] = np.where(r, W['chest'], 0); W['chest'] = np.where(r, 0, W['chest'])
    # the bell with all of its chain, without the rags behind it
    mine = (x > -.16) & (x < -.082) & (z > .20) & (y > 1.0) & (y < 1.15) | (np.hypot(x + .102, z - .285) < np.interp(y, [.73, .82, .92, .98, 1.02], [.108, .098, .076, .05, .035])) & (y > .7) & (y < 1.02)
    W['base'] += W['bell'] * ~mine; W['bell'][:] = 0
    for k in W: W[k][mine] = k == 'bell'
    # claws of the spurs
    for s, k in ((-1, smooth(-.295, -.325, z) * (y < .3) * (x < -.6)), (1, smooth(-.135, -.16, z) * (y < .235) * (x < .3) * (x > .15))):
        for a in (f'ankle{s}', f'knee{s}', 'base', f'hip{s}'): m_ = W[a] * k; W[f'spur{s}'] += m_; W[a] -= m_
    # the kilt hangs free front and back, more so toward its hem
    kb = smooth(.92, .55, y) * smooth(-.02, -.10, z); kf = smooth(.92, .6, y) * smooth(.04, .12, z)
    for k, v in (('hemB', kb), ('hemF', kf)): a = W['base'] * v; W[k] += a; W['base'] -= a
    # some of his thigh and kilt had gone to the chain that lay on them: back to whatever is beside them
    red, face = redness(p, m.uv, tri); his = (loose > .5) & (red > .62); sure = np.where(loose < .01)[0]; from scipy.spatial import cKDTree
    d, i = cKDTree(p[sure]).query(p[his], 6); d = 1 / (d + .004) ** 2; d /= d.sum(1, keepdims=True)
    for v in W.values(): v[his] = (v[sure][i] * d).sum(1)
    for k in ('wrist1', 'wrist-1', 'elbow1', 'elbow-1', 'tooth'): W[k][his & (y < .84)] = 0
    loose = np.where(his, 0, loose)
    gone = loose > .5; keep = ~gone[tri].any(1); tri, face = tri[keep], face[keep]; ok = whole(p, tri); tri, face = tri[ok], face[ok]
    all_ = m.idx.reshape(-1, 3); lost = all_[~np.isin(np.arange(len(all_)), np.where(keep)[0][ok])]; patch = close(p, tri, lost)
    if '-v' in sys.argv: print(len(patch), 'faces sewn in')
    tri = np.concatenate([tri, patch])
    fist(p, red, W)
    W['base'] += np.where(gone, 0, loose)           # what is left of it where it touched him
    p, u, tri, nrm, rows = mend(p, m.uv, tri, m.n, np.stack([W[k] for k in J], 1)); _, face = redness(p, u, tri)      # a picture for the new skin
    for k, mine in (('tooth', lambda on, mixed: face[mixed] < .55), ('bell', lambda on, mixed: on.sum(1) >= 2)):
        mixed, r = loosen(tri, rows, list(J).index(k), mine); c = tri[mixed].ravel(); tri[mixed] = np.arange(len(c)).reshape(-1, 3) + len(p); p, u, nrm, rows = (np.concatenate(v) for v in ((p, p[c]), (u, u[c]), (nrm, nrm[c]), (rows, r)))
    P, U, N, R, at, n = [p], [u], [nrm], [rows], [tri], len(p)
    a, b, u, f = link()
    for i in range(LINKS):
        R_ = hung(i)[1]; P.append(a @ R_.T + J[f'link{i}'][1]); N.append(b @ R_.T); U.append(STEEL[0] + u @ STEEL[1:]); r = np.zeros((len(a), len(J))); r[:, list(J).index(f'link{i}')] = 1; R.append(r); at.append(f + n); n += len(a)
    P, N, U, R, at = (np.concatenate(v) for v in (P, N, U, R, at)); used = np.unique(at); new = np.full(n, -1); new[used] = np.arange(len(used))
    out = Model('chainFiend', P[used], N[used], U[used], new[at].ravel())
    for k, (up, v) in J.items(): out.joint(k, up, v)
    out.w = R[used] / np.maximum(R[used].sum(1, keepdims=True), 1e-9); return out
if __name__ == '__main__':
    m = body(); m.clip('Idle', 1, {'base': {'q': np.array([[0, 0, 0, 1.]])}}); m.save(sys.argv[1])
