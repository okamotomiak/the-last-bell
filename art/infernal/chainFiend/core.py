"""Rotations, the Chain Fiend's skeleton, two-bone reach, keyed controls and hanging weights.
Game coordinates: +Y up, +Z forward, +X is his left. Lengths are model units, 1.3 m each."""
import json, numpy as np
from pathlib import Path
from scipy.interpolate import PchipInterpolator, CubicSpline
HERE = Path(__file__).resolve().parent
FPS = 30
G = 9.81 / 1.3

def norm(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def axis(a, t):
    """rotation matrices about x, y or z, t in radians"""
    t = np.asarray(t, float); c, s, o, l = np.cos(t), np.sin(t), np.zeros_like(t), np.ones_like(t)
    m = {'x': [l, o, o, o, c, -s, o, s, c], 'y': [c, o, s, o, l, o, -s, o, c], 'z': [c, -s, o, s, c, o, o, o, l]}[a]
    return np.stack(m, -1).reshape(t.shape + (3, 3))
def euler(deg):
    """turn y (left), then lean x (forward), then tilt z, in degrees: R = Y X Z"""
    d = np.radians(np.asarray(deg, float)); return axis('y', d[..., 1]) @ axis('x', d[..., 0]) @ axis('z', d[..., 2])
T = lambda m: np.swapaxes(m, -1, -2)
def quat(m):
    """matrices to quaternions x, y, z, w, kept on one side from frame to frame"""
    from scipy.spatial.transform import Rotation as R
    q = R.from_matrix(m.reshape(-1, 3, 3)).as_quat().reshape(m.shape[:-2] + (4,))
    for i in range(1, len(q)):
        flip = np.sum(q[i] * q[i - 1], -1) < 0; q[i][flip] *= -1
    return q
def slerp(a, b, k):
    from scipy.spatial.transform import Rotation as R
    v = R.from_matrix(T(a) @ b).as_rotvec(); return a @ R.from_rotvec(v * np.asarray(k)[..., None]).as_matrix()

def pivots(): return {k: (up, at) for k, up, *at in json.loads((HERE.parents[2] / 'build/infernal/chainFiend.json').read_text())['joints']}
RIG = {k: (p, np.array(v)) for k, (p, v) in pivots().items()}
O = {k: v for k, (_, v) in RIG.items()}
BODY = [k for k in RIG if not k.startswith(('link', 'drum', 'prisoner', 'sway'))]

def world(local, base):
    """global rotations and joint positions from local rotations {name: (n,3,3)} and the base's offset (n,3)"""
    n = len(base); R, P = {}, {}
    for k in BODY:
        parent, o = RIG[k]; l = local.get(k, np.eye(3)[None].repeat(n, 0))
        if not parent: R[k] = l; P[k] = o + base
        else: R[k] = R[parent] @ l; P[k] = P[parent] + np.einsum('nij,j->ni', R[parent], o - O[parent])
    return R, P

def frame(u, h): u = norm(u); h = norm(h - np.sum(h * u, -1, keepdims=True) * u); return np.stack([u, h, np.cross(u, h)], -1)
def reach(S, W, pole, names, p0, slack=.998):
    """Global rotations of the two bones from S so that the end meets W, the middle joint pushed toward pole."""
    a, b, c = (O[k] for k in names); L1, L2 = np.linalg.norm(b - a), np.linalg.norm(c - b)
    d = W - S; D = np.linalg.norm(d, axis=-1, keepdims=True); full = (L1 + L2) * slack; k0 = .965 * full; far = np.where(D < k0, D, k0 + (full - k0) * (1 - np.exp(-(D - k0) / (full - k0)))); far = np.maximum(far, abs(L1 - L2) * 1.05); u = d / np.maximum(D, 1e-6)
    e = norm(pole - np.sum(pole * u, -1, keepdims=True) * u); k = (L1**2 - L2**2 + far**2) / (2 * far); m = S + u * k + e * np.sqrt(np.maximum(L1**2 - k**2, 0)); w = S + u * far
    h = np.cross(pole, d); h0 = np.cross(np.asarray(p0, float), c - a)
    return frame(m - S, h) @ T(frame(b - a, h0)), frame(w - m, h) @ T(frame(c - b, h0)), w
KNEE, ELBOW = {s: (.12 * s, 0, 1) for s in (-1, 1)}, {s: (.45 * s, 0, -1) for s in (-1, 1)}

def keys(t, table, loop=False, kind='pchip'):
    """{time: value} to values at times t. pchip never overshoots, spline flows."""
    x = np.array(sorted(table)); y = np.array([np.atleast_1d(np.asarray(table[k], float)) for k in x])
    if kind == 'spline': f = CubicSpline(x, y, bc_type='periodic' if loop else 'clamped')
    elif loop:
        T0 = x[-1] - x[0]; f = PchipInterpolator(np.concatenate([x[:-1] - T0, x, x[1:] + T0]), np.concatenate([y[:-1], y, y[1:]]))
    else: f = PchipInterpolator(x, y)
    v = f(np.clip(t, x[0], x[-1])); return v[:, 0] if v.shape[1] == 1 else v

class Pose:
    """A clip as controls. Everything may be left out and then stays as he stands.
    pelvis (n,3) offset and turn; spine, chest, head turns in degrees; hand and foot goals in the world; poles."""
    def __init__(s, n): s.n = n; s.base = np.zeros((n, 3)); s.R = {}; s.hand = {}; s.pole = {}; s.foot = {}; s.sole = {}; s.wrist = {}; s.kpole = {}; s.space = {}
def solve(c):
    n = c.n; I = np.eye(3)[None].repeat(n, 0); L = {k: c.R.get(k, I) for k in ('base', 'spine', 'chest', 'head')}
    R, P = world(L, c.base); 
    for s in (-1, 1):
        hip = P['hip%d' % s]; A, B, _ = reach(hip, c.foot[s], c.kpole.get(s, np.array([[.16 * s, 0, 1.]]).repeat(n, 0)), ['hip%d' % s, 'knee%d' % s, 'foot%d' % s], KNEE[s])
        L['hip%d' % s] = T(R['base']) @ A; L['knee%d' % s] = T(A) @ B; L['foot%d' % s] = T(B) @ c.sole.get(s, I)
        sh = P['arm%d' % s]; W = c.hand[s]
        if c.space.get(s) == 'chest': W = P['chest'] + np.einsum('nij,nj->ni', R['chest'], W - O['chest'])
        pole = np.einsum('nij,nj->ni', R['chest'], c.pole.get(s, np.array([ELBOW[s]]).repeat(n, 0)))
        A, B, _ = reach(sh, W, pole, ['arm%d' % s, 'elbow%d' % s, 'hand%d' % s], ELBOW[s])
        L['arm%d' % s] = T(R['chest']) @ A; L['elbow%d' % s] = T(A) @ B; L['hand%d' % s] = c.wrist.get(s, I)
        # the plate rides up about half as far as the arm, and never into the mask
        from scipy.spatial.transform import Rotation as Q
        v = Q.from_matrix(L['arm%d' % s]).as_rotvec(); a = np.linalg.norm(v, axis=1, keepdims=True); L['pad%d' % s] = Q.from_rotvec(v / np.maximum(a, 1e-6) * .62 * np.tanh(a * .8)).as_matrix()
    return L

def hang(L, base, loop, extra=None, dt=1 / 30, sub=16, damp=6., still=8., ground=None):
    """ground: (up, height), so that nothing swings through it.
    Adds the swing of everything that hangs: the yoke's give, both rings, the cage and the hook on its bit of chain.
    Weights on strings, driven by the moving body. A loop is run until it meets itself."""
    n = len(base); R, P = world(L, base)
    def at(j, p): return P[j] + np.einsum('nij,j->ni', R[j], np.asarray(p, float) - O[j])
    grav = np.array([[0, -G, 0]]).repeat(n, 0) if extra is None else extra
    out = {}
    def swing(root, parentR, pts, names, damp, stiff=0., mass=None):
        """pts: rest points of the string from its root down. Rotations are of each piece against the one above."""
        pts = [np.asarray(p, float) for p in pts]; len_ = [np.linalg.norm(pts[i + 1] - pts[i]) for i in range(len(pts) - 1)]; m = len(len_)
        w = np.array(mass or [1.] * m)
        x = np.array([root[0] + parentR[0] @ (pts[i + 1] - pts[0]) for i in range(m)]) if not loop else np.array([root[0] + (pts[i + 1] - pts[0]) for i in range(m)])
        if not loop:
            g = norm(grav[0]); x = np.array([root[0] + g * sum(len_[:i + 1]) for i in range(m)])
        v = np.zeros_like(x); h = dt / sub; rec = np.zeros((n, m, 3)); laps = 8 if loop else 1
        for lap in range(laps):
            for i in range(n):
                rec[i] = x
                j = (i + 1) % n if loop else min(i + 1, n - 1)
                for q in range(sub):
                    k = (q + 1) / sub; r = root[i] * (1 - k) + root[j] * k; g = grav[i] * (1 - k) + grav[j] * k
                    v += g * h; v *= np.exp(-damp * h); new = x + v * h
                    for _ in range(6):
                        prev, pw = r, 0.
                        for a in range(m):
                            d = new[a] - prev; D = np.linalg.norm(d) + 1e-9; wa = 1 / w[a]; corr = d / D * (D - len_[a])
                            new[a] = new[a] - corr * wa / (wa + pw)
                            if a: new[a - 1] = new[a - 1] + corr * pw / (wa + pw)
                            if ground is not None: low = (.17 if names[a] == 'cage' else .05) - new[a] @ ground[0] + ground[1]; new[a] = new[a] + ground[0] * max(0., low)
                            prev, pw = new[a], 1 / w[a]
                    v = (new - x) / h; x = new
        above = parentR; prev = root
        for a, name in enumerate(names):
            d = norm(rec[:, a] - prev); u0 = norm(pts[a + 1] - pts[a])
            # carry the rest frame round by the shortest way, seen from the piece above
            dl = np.einsum('nji,nj->ni', above, d); c = np.cross(u0, dl); w_ = 1 + dl @ u0; w_ = np.maximum(w_, 1e-3)
            K = np.zeros((n, 3, 3)); K[:, 0, 1], K[:, 0, 2], K[:, 1, 0], K[:, 1, 2], K[:, 2, 0], K[:, 2, 1] = -c[:, 2], c[:, 1], c[:, 2], -c[:, 0], -c[:, 1], c[:, 0]
            l = np.eye(3) + K + K @ K / w_[:, None, None]; out[name] = l; above = above @ l; prev = rec[:, a]
    for s in (-1, 1):
        r = at('yoke', O['ring%d' % s]); pr = R['yoke']
        if s < 0: swing(r, pr, [O['ring-1'], [-.695, 1.3, -.226]], ['ring-1'], damp)
        else: swing(r, pr, [O['ring1'], O['cage'], [.695, 1.0, -.226]], ['ring1', 'cage'], still, mass=[.35, 1])
    swing(at('hand1', O['dangle0']), R['hand1'], [O['dangle0'], O['dangle1'], O['tooth'], [.52, .3, .19]], ['dangle0', 'dangle1', 'tooth'], damp, mass=[.4, .4, 1.6])
    L.update(out); return L
