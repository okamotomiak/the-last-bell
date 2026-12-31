"""Reads a take of the CMU motion capture data (BVH; free to use, mocap.cs.cmu.edu) as poses of the Gargoyle's body: turns of hips, trunk, head and limbs as they are, his own bone lengths, and feet put where the actor's were."""
import numpy as np
from mesh import I, REST, SIDES
import solve as S
def read(path):
    lines = open(path).read().split('\n'); names, off, par, chan = [], [], [], []; stack = []; end = False; i = 0
    while 'MOTION' not in lines[i]:
        w = lines[i].split(); i += 1
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): names.append(w[1]); par.append(stack[-1] if stack else -1); off.append(None); chan.append(0); cur = len(names) - 1
        elif w[0] == 'End': end = True
        elif w[0] == '{': stack.append(-9 if end else cur)
        elif w[0] == '}': end = False if stack.pop() == -9 else end
        elif w[0] == 'OFFSET' and stack[-1] >= 0: off[stack[-1]] = [float(x) for x in w[1:]]
        elif w[0] == 'CHANNELS': chan[stack[-1]] = int(w[1])
    data = np.array([[float(x) for x in l.split()] for l in lines[i + 3:] if l.strip()]); return names, np.array(off), par, chan, data
def world(take, f):
    names, off, par, chan, data = take; row = data[f]; k = 0; R, P = [], []
    for i, n in enumerate(names):
        p = off[i].copy()
        if chan[i] == 6: p = row[k:k+3].copy(); k += 3
        z, y, x = np.radians(row[k:k+3]); k += 3; r = S.rz(z) @ S.ry(y) @ S.rx(x)
        if par[i] >= 0: R.append(R[par[i]] @ r); P.append(P[par[i]] + R[par[i]] @ p)
        else: R.append(r); P.append(p)
    return R, P
MAP = {'arm': ('Arm', 'ForeArm'), 'elbow': ('ForeArm', 'Hand'), 'hip': ('UpLeg', 'Leg'), 'knee': ('Leg', 'Foot')}
def frame(take, f, heading):
    """World turns of his joints, where his hips are (in the length of a leg, from the ground) and his ankles and feet, all with the way the actor goes turned to straight ahead."""
    names, off = take[0], take[1]; R, P = world(take, f); H = S.ry(-heading); n = names.index; turn = lambda x: H @ R[n(x)]; leg = np.linalg.norm(off[n('LeftLeg')]) + np.linalg.norm(off[n('LeftFoot')])
    out = {'base': turn('Hips'), 'waist': turn('Spine'), 'chest': turn('Spine1'), 'neck': turn('Neck1'), 'head': turn('Head')}
    for s, side in (1, 'Left'), (-1, 'Right'):
        k = str(s)
        for j, (a, b) in MAP.items(): ours = REST[I[{'arm': 'elbow', 'elbow': 'hand', 'hip': 'knee', 'knee': 'foot'}[j] + k]] - REST[I[j + k]]; out[j + k] = turn(side + a) @ S.turnto(ours, off[n(side + b)])
        out['foot' + k] = turn(side + 'Foot'); out['toe' + k] = turn(side + 'ToeBase'); out['hand' + k] = turn(side + 'Hand') @ S.turnto([0, -1, .35], [s, 0, 0])
        out['ankle' + k] = H @ P[n(side + 'Foot')] / leg
    out['hips'] = H @ P[0] / leg; out['mid'] = (H @ (P[n('LeftUpLeg')] + P[n('RightUpLeg')])) / 2 / leg; return out
