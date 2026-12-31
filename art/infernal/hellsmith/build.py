"""The Hellsmith: node art/infernal/unpack.mjs hellsmith, then python3 art/infernal/hellsmith/build.py. See README.md."""
import sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from kit import Model
from core import FPS, P, NAMES, quat
from model import S, A
import clips, model

OUT = {'propHammer': 'hammer'}; NAME = {n: next((k for k, v in OUT.items() if v == n), n) for n in NAMES}
#  our name -> the game's, and every how many pictures one is kept
CLIPS = dict(idle=('Idle', 3), rest=('Rest', 3), walk=('Walk', 1), march=('March', 1), flee=('Run', 1), smash=('Strike', 1), smashlow=('StrikeLow', 1), swipe=('Swipe', 1), wall=('Wall', 1), walltop=('WallTop', 1), wallhigh=('WallHigh', 1),
    mend=('Repair', 1), hit=('Hit', 1), fall=('Fall', 1), rise=('Rise', 1), death=('Death', 1), ring=('Ring', 1), climb=('Climb', 1), crawl=('Crawl', 1), crouch=('Crouch', 1), cover=('Cover', 3), vault=('Roll', 1), push=('Push', 3))
TORSO = {'spine', 'chest', 'neck', 'head', 'clav-1', 'clav1', 'bellows'}

V, UV, F, J, W, N0 = model.cached()
m = Model('hellsmith', V, N0, UV, F.ravel())
used = {NAMES[i] for i in np.unique(J[W > 0])}
for n in reversed(NAMES):
    if n in used and P[n][0]: used.add(P[n][0])
keep = [n for n in NAMES if n in used]
for n in keep: m.joint(NAME[n], NAME[P[n][0]] if P[n][0] else None, S[n])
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
        up = P[n][0]; R, p = s.R[n] @ A[n], s.p[n]
        if up:                               # the sculpt's own stride is what the joints rest in
            U = T(s.R[up] @ A[up]); R = U @ R; p = np.einsum('nij,nj->ni', U, p - s.p[up]) - (S[n] - S[up])
        else:
            if o.get('tip'):                # made lying on the ground, played by a body the game has tipped over: its front is .318 above that
                Q = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]]); R = Q @ R; p = p @ Q.T + [0, 0, .318]
            p = p - S[n]
        q = quat(R)[rows]; q *= np.sign((q * q[:1]).sum(1, keepdims=True) + 1e-9); t_ = {}
        if np.abs(q - q[0]).max() > 1e-4 or np.abs(q[0] - [0, 0, 0, 1]).max() > 1e-4: t_['q'] = q if np.abs(q - q[0]).max() > 1e-4 else q[:1]
        if p is not None and np.abs(p).max() > 1e-4: p = np.asarray(p)[rows]; t_['p'] = p if np.abs(p - p[0]).max() > 1e-4 else p[:1]
        if n in s.big: t_['s'] = np.broadcast_to(s.big[n], (s.N, 3))[rows]
        if t_: tracks[NAME[n]] = t_
    m.clip(name, FPS / step, tracks)
    if o['loop'] and 'stride' in t: print(name, 'covers', round(float(t['stride']) * 1.07, 3), 'm a loop')
m.save(HERE.parents[2] / 'public/actors/hellsmith.glb')
