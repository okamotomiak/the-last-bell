"""Reads the CMU motion capture files (BVH, 120 frames a second)."""
import numpy as np
from core import axis
def load(path):
    head, body = open(path, errors='ignore').read().split('MOTION'); J, stack, order = {}, [], []
    for ln in head.splitlines():
        w = ln.split()
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): cur = w[1]; J[cur] = [stack[-1] if stack else None, None, 0]; order.append(cur)
        elif w[0] == 'End': cur = None
        elif w[0] == '{': stack.append(cur)
        elif w[0] == '}': stack.pop()
        elif w[0] == 'OFFSET' and cur: J[cur][1] = np.array(w[1:], float)
        elif w[0] == 'CHANNELS': J[cur][2] = int(w[1])
    rows = np.array([[float(x) for x in l.split()] for l in body.splitlines()[3:] if l.strip()]); R, P, c = {}, {}, 0
    for k in order:
        par, off, ch = J[k]
        if ch == 6: pos = rows[:, c:c + 3]; c += 3
        a = np.radians(rows[:, c:c + 3]); c += 3; l = axis('z', a[:, 0]) @ axis('y', a[:, 1]) @ axis('x', a[:, 2])
        if par is None: R[k], P[k] = l, pos
        else: R[k] = R[par] @ l; P[k] = P[par] + np.einsum('nij,j->ni', R[par], off)
    return R, P
