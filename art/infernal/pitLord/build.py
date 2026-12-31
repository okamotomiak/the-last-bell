"""Builds the Pit Lord's GLB: body.py is his mesh and skeleton, motion.py the limbs and what trails, moves.py the moves."""
import sys
from multiprocessing import get_context
from pathlib import Path
import numpy as np
sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[1])]
import body as P, motion as K, moves
from kit import Model
m = P.mesh(); M = Model('pitLord', m['p'], m['n'], m['uv'], m['idx'].reshape(-1))
for n in P.NAMES: M.joint(n, P.J[n][0] or None, P.J[n][1])
w = np.zeros((len(m['p']), len(P.NAMES)))
for k in range(4): w[np.arange(len(w)), m['bones'][:, k]] += m['blend'][:, k]
M.bind(lambda p, _: w)
def bake(k): c = K.bake(moves.ALL[k]()); return c.name, [(s.q, s.o) for s in c.poses]
with get_context('fork').Pool(4) as pool: baked = pool.map(bake, range(len(moves.ALL)), 1)
for name, poses in baked:
    tracks = {}
    for i, n in enumerate(P.NAMES):
        q = np.round([a[i].as_quat() for a, _ in poses], 4); o = np.round([b[i] for _, b in poses], 4)
        t = {'q': q if np.ptp(q*np.sign((q@q[0])[:, None]+1e-9), axis=0).max() > 4e-4 else q[:1]}
        if np.abs(o).max() > 1e-4: t['p'] = o if np.ptp(o, axis=0).max() > 1e-4 else o[:1]
        tracks[n] = t
    M.clip(name, K.FPS, tracks)
M.save(Path(__file__).resolve().parents[3]/'public/actors/pitLord.glb')
