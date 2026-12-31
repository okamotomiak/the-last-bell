"""Rotations, the Chain Fiend's skeleton, two-bone reach, keyed controls and hanging weights.
Game coordinates: +Y up, +Z forward, +X is his left. The moves are written for a fiend with legs .75 long; the sculpt
is S times that, and everything is made larger on its way into the GLB. One length here is therefore 1.56 m."""
import json, numpy as np
from pathlib import Path
from scipy.interpolate import PchipInterpolator, CubicSpline
HERE = Path(__file__).resolve().parent
FPS = 30
S = 1.2
G = 9.81 / 1.3 / S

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

from rig import joints, SOURCE
RIG = {k: (up, np.array(v, float) / S) for k, (up, v) in joints({k: v for k, _, *v in json.loads(SOURCE.read_text())['joints']}).items()}
O = {k: v for k, (_, v) in RIG.items()}
BODY = [k for k in RIG if not k.startswith(('link', 'sway'))]
# He was sculpted in a wide stance, half turned and bent. These turns set hips, waist, back and feet straight; the moves are written from there.
YAW = {-1: -3, 1: 25}
B = {'base': euler([0, 8, 0]), 'spine': euler([-4, 4, 0]), 'chest': euler([-9, 0, 0]), 'head': euler([-9, 0, 0]), **{f'ankle{s}': axis('x', np.radians(-6)) @ axis('y', np.radians(-YAW[s])) for s in (-1, 1)}}
HIPS = np.array([0, .872, -.012]); BASE0 = HIPS - B['base'] @ ((O['hip-1'] + O['hip1']) / 2 - O['base'])
SOLE = {-1: .137, 1: .149}                                                  # ankle above the sole
ARM, SHOULDER = 1.13, {s: np.array([.345 * s, 1.385, -.02]) for s in (-1, 1)}  # holds are given as from this shoulder
KNEE = {-1: (-.12, 0, 1), 1: (.42, 0, 1)}
def bend(a, b, c): u = norm(O[c] - O[a]); v = O[b] - O[a]; return norm(v - v @ u * u)
ELBOW = {s: bend(f'arm{s}', f'elbow{s}', f'wrist{s}') for s in (-1, 1)}

def world(local, base):
    """global rotations and joint positions from local rotations {name: (n,3,3)} and the base's offset (n,3)"""
    n = len(base); R, P = {}, {}
    for k in BODY:
        parent, o = RIG[k]; l = local.get(k, np.eye(3)[None].repeat(n, 0))
        if not parent: R[k] = l; P[k] = BASE0 + base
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
    n = c.n; I = np.eye(3)[None].repeat(n, 0); L, was = {}, np.eye(3)
    for k in ('base', 'spine', 'chest', 'head'): L[k] = was.T @ c.R.get(k, I) @ B[k]; was = B[k]
    R, P = world(L, c.base); chest = R['chest'] @ B['chest'].T
    for s in (-1, 1):
        sole = c.sole.get(s, I); goal = c.foot[s] + sole[:, :, 1] * (SOLE[s] - .125); hip, knee, ankle = (f'{k}{s}' for k in ('hip', 'knee', 'ankle'))
        A, Z, _ = reach(P[hip], goal, c.kpole.get(s, np.array([[.16 * s, 0, 1.]]).repeat(n, 0)), [hip, knee, ankle], KNEE[s])
        L[hip] = T(R['base']) @ A; L[knee] = T(A) @ Z; L[ankle] = T(Z) @ sole @ B[ankle]
        arm, elbow, wrist = (f'{k}{s}' for k in ('arm', 'elbow', 'wrist')); W = c.hand[s]
        if c.space.get(s) == 'chest': W = P[arm] + np.einsum('nij,nj->ni', chest, (W - SHOULDER[s]) * ARM)
        pole = np.einsum('nij,nj->ni', chest, c.pole.get(s, np.array([ELBOW[s]]).repeat(n, 0)))
        A, Z, _ = reach(P[arm], W, pole, [arm, elbow, wrist], ELBOW[s])
        L[arm] = T(R['chest']) @ A; L[elbow] = T(A) @ Z; L[wrist] = c.wrist.get(s, I)
    return L

def hang(L, base, loop, extra=None, dt=1 / 30, sub=16, damp=6., still=8., ground=None):
    """ground: (up, height), so that nothing swings through it.
    Adds the swing of everything that hangs: both rings, the cage, the hook, the bell and the two flaps of the kilt.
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
                            if ground is not None: low = {'cage': .1, 'hemB': .015, 'hemF': .015}.get(names[a], .04) - new[a] @ ground[0] + ground[1]; new[a] = new[a] + ground[0] * max(0., low)
                            prev, pw = new[a], 1 / w[a]
                    v = (new - x) / h; x = new
        above = parentR; prev = root
        for a, name in enumerate(names):
            d = norm(rec[:, a] - prev); u0 = norm(pts[a + 1] - pts[a])
            # carry the rest frame round by the shortest way, seen from the piece above
            dl = np.einsum('nji,nj->ni', above, d); c = np.cross(u0, dl); w_ = 1 + dl @ u0; w_ = np.maximum(w_, 1e-3)
            K = np.zeros((n, 3, 3)); K[:, 0, 1], K[:, 0, 2], K[:, 1, 0], K[:, 1, 2], K[:, 2, 0], K[:, 2, 1] = -c[:, 2], c[:, 1], c[:, 2], -c[:, 0], -c[:, 1], c[:, 0]
            l = np.eye(3) + K + K @ K / w_[:, None, None]; out[name] = l; above = above @ l; prev = rec[:, a]
    q = lambda *v: np.array(v) / S
    swing(at('ring-1', O['ring-1']), R['chest'], [O['ring-1'], q(-.515, 1.56, .02)], ['ring-1'], damp)
    swing(at('ring1', O['ring1']), R['chest'], [O['ring1'], O['cage'], q(.812, 1.28, .02)], ['ring1', 'cage'], still, mass=[.35, 1])
    swing(at('tooth', O['tooth']), R['wrist1'], [O['tooth'], q(.70, .25, .45)], ['tooth'], damp)
    swing(at('bell', O['bell']), R['base'], [O['bell'], q(-.10, .74, .28)], ['bell'], damp * .7)
    # cloth: slower than a weight, and never through the leg behind it
    lean = [np.arctan2(v[:, 2], np.maximum(-v[:, 1], .2)) for s in (-1, 1) for v in [np.einsum('nji,nj->ni', R['base'], P[f'knee{s}'] - P[f'hip{s}'])]]; rest = [np.arctan2(v[2], -v[1]) for s in (-1, 1) for v in [O[f'knee{s}'] - O[f'hip{s}']]]
    ahead, behind = (f([a - r for a, r in zip(lean, rest)], axis=0) for f in (np.max, np.min))
    for k, end, sign, edge in (('hemF', q(.06, .34, .20), 1, .62 * ahead), ('hemB', q(.02, .14, -.20), -1, .66 * behind)):
        swing(at(k, O[k]), R['base'], [O[k], end], [k], 11.)
        from scipy.spatial.transform import Rotation as Q
        v = Q.from_matrix(out[k]).as_rotvec(); a = -v[:, 0] * sign; e = edge * sign   # how far it stands off to its own side
        a = e + np.logaddexp(0, (a - e) * 14) / 14; a = .8 * np.tanh(a / .8); out[k] = Q.from_rotvec(np.stack([-a * sign, v[:, 1] * .5, v[:, 2] * .6], 1)).as_matrix()
    L.update(out); return L
