"""The Hellsmith: node --experimental-strip-types art/infernal/forms.mjs, then python3 art/infernal/hellsmith/build.py. See README.md."""
import sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from kit import Model
from core import FPS, P, NAMES, quat
import clips, model

OUT = {'propHammer': 'hammer'}; NAME = {n: next((k for k, v in OUT.items() if v == n), n) for n in NAMES}
#  our name -> the game's, and every how many pictures one is kept
CLIPS = dict(idle=('Idle', 3), rest=('Rest', 3), walk=('Walk', 1), march=('March', 1), flee=('Run', 1), smash=('Strike', 1), smashlow=('StrikeLow', 1), swipe=('Swipe', 1), wall=('Wall', 1), walltop=('WallTop', 1), wallhigh=('WallHigh', 1),
    mend=('Repair', 1), hit=('Hit', 1), fall=('Fall', 1), rise=('Rise', 1), death=('Death', 1), ring=('Ring', 1), climb=('Climb', 1), crawl=('Crawl', 1), crouch=('Crouch', 1), cover=('Cover', 3), vault=('Roll', 1), push=('Push', 3))
TORSO = {'spine', 'chest', 'neck', 'head', 'clav-1', 'clav1', 'bellows', 'braid-1', 'braid1', 'ring-1', 'ring1'}

def normals(V, F, body):
    n = np.zeros_like(V); c = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for i in range(3): np.add.at(n, F[:, i], c)
    unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
    # the sculpt is cut along the seams of its texture: corners that meet share a normal, unless they face apart
    key = np.unique(np.round(V[:body], 4), axis=0, return_inverse=True)[1].ravel(); s = np.zeros((key.max() + 1, 3)); np.add.at(s, key, n[:body])
    one, all_ = unit(n), unit(s)[key]; same = (one[:body] * all_).sum(1) > .3; one[:body][same] = all_[same]; return one

V, UV, F, J, W, _ = model.cached(); uv = UV.copy(); uv[:, 1] = 1 - uv[:, 1]
m = Model('hellsmith', V, normals(V, F, 15906), uv, F.ravel())
used = {NAMES[i] for i in np.unique(J[W > 0])}
for n in reversed(NAMES):
    if n in used and P[n][0]: used.add(P[n][0])
keep = [n for n in NAMES if n in used]
for n in keep: m.joint(NAME[n], NAME[P[n][0]] if P[n][0] else None, P[n][1])
ix = {n: i for i, n in enumerate(keep)}
for k in range(4):
    on = W[:, k] > 0; m.w[np.flatnonzero(on), [ix[NAMES[j]] for j in J[on, k]]] += W[on, k]
T = lambda a: np.swapaxes(a, -1, -2)
for ours, (name, step) in CLIPS.items():
    s, t, o = clips.make({ours})[ours]; rows = np.arange(0, s.N, step)
    if o['loop']: rows = np.r_[rows, 0]
    elif rows[-1] != s.N - 1: rows = np.r_[rows, s.N - 1]
    tracks = {}
    for n in keep:
        if o.get('torso') and n not in TORSO: continue
        up = P[n][0]; R = s.R[n] if not up else T(s.R[up]) @ s.R[n]; p = s.move.get(n)
        if not up:
            p = s.p[n] - P[n][1]
            if o.get('tip'):                # made lying on the ground, played by a body the game has tipped over: its front is .318 above that
                Q = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]]); R = Q @ R; p = s.p[n] @ Q.T + [0, 0, .318] - P[n][1]
        q = quat(R)[rows]; q *= np.sign((q * q[:1]).sum(1, keepdims=True) + 1e-9); t_ = {}
        if np.abs(q - q[0]).max() > 1e-4 or np.abs(q[0] - [0, 0, 0, 1]).max() > 1e-4: t_['q'] = q if np.abs(q - q[0]).max() > 1e-4 else q[:1]
        if p is not None and np.abs(p).max() > 1e-4: p = np.asarray(p)[rows]; t_['p'] = p if np.abs(p - p[0]).max() > 1e-4 else p[:1]
        if t_: tracks[NAME[n]] = t_
    m.clip(name, FPS / step, tracks)
    if o['loop'] and 'stride' in t: print(name, 'covers', round(float(t['stride']) * 1.07, 3), 'm a loop')
m.save(HERE.parents[2] / 'public/actors/hellsmith.glb')
