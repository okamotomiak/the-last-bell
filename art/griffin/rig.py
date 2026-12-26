"""The griffin's skeleton as the game has it, and how a pose is worked out from where every bone is to point and where the feet are.
x is its left, y up, z the way it faces, metres. A pose is, for every joint, where it is and how far it has turned from the sculpt."""
import json, numpy as np
from pathlib import Path
from scipy.interpolate import PchipInterpolator, CubicSpline
HERE = Path(__file__).parent
V = lambda *a: np.array(a, float)
unit = lambda v: np.asarray(v, float) / max(1e-9, np.linalg.norm(v))
mix = lambda a, b, t: a + (b - a) * t
def seg(x, a, b): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def keys(t, k):
    """A value at t from (moment, value) pairs: no overshoot, still before the first and after the last."""
    x = [a for a, _ in k]; y = np.array([v for _, v in k], float); return PchipInterpolator(x, y)(np.clip(t, x[0], x[-1]))
def loop(u, k):
    """The same round and round: u and the moments from 0 to 1, as smooth over the seam as anywhere."""
    x = [a for a, _ in k]; y = [v for _, v in k]; return CubicSpline(x + [x[0] + 1], np.array(y + [y[0]], float), bc_type='periodic')((u - x[0]) % 1 + x[0])
wave = lambda u, at=0: np.cos(2 * np.pi * (u - at))
def rot(axis, a):
    x, y, z = unit(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[x*x*C+c, x*y*C-z*s, x*z*C+y*s], [y*x*C+z*s, y*y*C+c, y*z*C-x*s], [z*x*C-y*s, z*y*C+x*s, z*z*C+c]])
X, Y, Z = np.eye(3)
def frame(d, u):
    """A turn that lays x along d with u as near to y as it goes."""
    a = unit(d); b = np.asarray(u, float) - a * np.dot(u, a)
    if b @ b < 1e-6: b = np.cross(a, [a[1], a[2], a[0]])
    b = unit(b); return np.stack([a, b, np.cross(a, b)], 1)
def turned(pitch=0, yaw=0, roll=0):
    """Nose up, round to its left, and over on to its right side."""
    return rot(Y, yaw) @ rot(X, -pitch) @ rot(Z, roll)

E = json.loads((HERE / 'skeleton.json').read_text())
NAMES, UP = E['joints'], E['parents']; ID = {n: i for i, n in enumerate(NAMES)}
REST = np.array(E['rest']).reshape(-1, 3); TIPS = np.array(E['tips']).reshape(-1, 3); LEN = np.linalg.norm(TIPS - REST, axis=1); HANG = np.array(E['hang'], float)
LEGS = {'F': ['upper', 'fore', 'shank', 'foot'], 'H': ['thigh', 'shin', 'hock', 'pad']}
def ahead(d): return V(0, d[2], -d[1])  # what is in front of a bone of a leg, whichever way it points: no twist as it swings past level
def _up(n, d): return HANG if n.startswith('wing') else ahead(d) if n[:-1] in LEGS['F'] + LEGS['H'] else Y
HOME = [frame(TIPS[i] - REST[i], _up(n, TIPS[i] - REST[i])).T for i, n in enumerate(NAMES)]
# Where a foot stands when it stands square.
STAND = {'FL': V(REST[ID['upperL']][0] * 1.15, .03, .42), 'FR': V(REST[ID['upperR']][0] * 1.15, .03, .42), 'HL': V(REST[ID['thighL']][0] * 1.15, .03, -.70), 'HR': V(REST[ID['thighR']][0] * 1.15, .03, -.70)}

class Pose:
    def __init__(s):
        n = len(NAMES); s.R = [np.eye(3) for _ in range(n)]; s.at = REST.copy(); s.root = REST[0].copy(); s.shut = 0.; s.lie = np.eye(3); s.done = set(); s.wingshut = {}
    def aim(s, n, d, u=Y): i = ID[n]; s.R[i] = frame(d, u) @ HOME[i]; s.put(n)
    def put(s, n): i = ID[n]; p = UP[i]; s.at[i] = s.root if p < 0 else s.at[p] + s.R[p] @ (REST[i] - REST[p])
    def line(s, n, pitch, yaw=0, roll=0):
        """A bone of the back or the neck: nose up, to the left, rolled to the right."""
        M = turned(pitch, yaw, roll); s.aim(n, M @ Z, M @ Y); return M
    def leg(s, k, end, foot, shank, pole=None):
        """The leg k ('FL'..'HR') with its toes at `end`, foot and shank pointing as told, the rest found."""
        a, b, c, f = [n + k[1] for n in LEGS[k[0]]]; s.put(a); hip = s.at[ID[a]]; fl, sh = unit(foot), unit(shank)
        end = np.asarray(end, float); l1, l2 = LEN[ID[a]], LEN[ID[b]]; line = unit(end - hip)
        # what is out of its reach it reaches with the paw as well: the lower joints straighten towards it, the toes last
        for w in np.linspace(0, 1, 21):
            fl1, sh1 = unit(mix(fl, line, .55 * w)), unit(mix(sh, line, w)); K = end - fl1 * LEN[ID[f]] - sh1 * LEN[ID[c]]
            if np.linalg.norm(K - hip) <= (l1 + l2) * .985: break
        fl, sh = fl1, sh1; w = K - hip; far = np.linalg.norm(w); d = np.clip(far, abs(l1 - l2) + .01, (l1 + l2) * .998); n = w / far
        pole = V(0, 0, -1 if k[0] == 'F' else 1) if pole is None else pole; p = unit(pole - n * (pole @ n)); c1 = np.clip((l1*l1 + d*d - l2*l2) / (2*l1*d), -1, 1); A = n * c1 + p * np.sqrt(1 - c1*c1)
        B = n * d - A * l1; [s.aim(m, v, ahead(v)) for m, v in ((a, A), (b, B), (c, sh), (f, fl))]; s.over = max(getattr(s, 'over', 0), far - (l1 + l2) * .998)
    def limb(s, k, dirs, w=1.):
        """The leg k hanging or folded: where each of its four bones points."""
        for n, d in zip(LEGS[k[0]], dirs): s.aim(n + k[1], d, ahead(d))
    def finish(s):
        for i, n in enumerate(NAMES): s.put(n)
        if not np.allclose(s.lie, np.eye(3)):
            r = s.at[0].copy(); s.at = (s.at - r) @ s.lie.T + r; s.R = [s.lie @ R for R in s.R]
        if s.ground: s.above()
        return s
    ground = False
    CLEAR = dict(wing=.17, tail=.13, neck=.2, head=.17, upper=.17, fore=.13, shank=.2, foot=.13, thigh=.17, shin=.14, hock=.12, pad=.12)
    def above(s):
        """Nothing of it goes into the ground it lies on: a bone whose end would is turned up until it does not."""
        for i, n in enumerate(NAMES):
            if i: p = UP[i]; s.at[i] = s.at[p] + s.R[p] @ (REST[i] - REST[p])
            c = next((v for k, v in s.CLEAR.items() if n.startswith(k)), None)
            if c is None: continue
            c = c * s.ground - .06 * (1 - s.ground)
            d = s.R[i] @ unit(TIPS[i] - REST[i]); lo = np.clip((c - s.at[i][1]) / LEN[i], -.99, .99)
            if d[1] < lo: h = V(d[0], 0, d[2]) - Z * (.45 * (n[:5] in ("shank", "hockL", "hockR"))); e = unit(h) * np.sqrt(1 - lo * lo) + V(0, lo, 0); x = np.cross(d, e); s.R[i] = rot(x, np.arctan2(np.linalg.norm(x), d @ e)) @ s.R[i]
def blend(a, b, w):
    """Between two poses, joint by joint."""
    o = Pose(); o.root = mix(a.root, b.root, w); o.shut = mix(a.shut, b.shut, w)
    for i in range(len(NAMES)): D = b.R[i] @ a.R[i].T; o.R[i] = power(D, w) @ a.R[i]
    return o.finish()
def power(D, w):
    a = np.arccos(np.clip((np.trace(D) - 1) / 2, -1, 1))
    if a < 1e-6: return np.eye(3)
    ax = V(D[2, 1] - D[1, 2], D[0, 2] - D[2, 0], D[1, 0] - D[0, 1]); return rot(ax, a * w) if np.linalg.norm(ax) > 1e-6 else np.eye(3)
