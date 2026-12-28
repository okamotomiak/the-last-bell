"""The harpy in Blender: her light model on her own 16 joints, with seven more: wing tips, toes, hind toes and the skirt.
The first 16 keep their names, order and rest places, because her fight with the eagle uses them."""
import json, numpy as np
from pathlib import Path
HERE = Path(__file__).parent; SRC = HERE / 'src'
E = json.loads((SRC / 'extras.json').read_text())
J = list(E['joints'][:16]); PAR = list(E['parents'][:16]); REST = np.array(E['rest']).reshape(-1, 3)[:16]; TIP = np.array(E['tips']).reshape(-1, 3)[:16]
P = np.fromfile(SRC / 'POSITION.bin', '<f4').reshape(-1, 3).astype(float); N = np.fromfile(SRC / 'NORMAL.bin', '<f4').reshape(-1, 3).astype(float)
UV = np.fromfile(SRC / 'TEXCOORD_0.bin', '<f4').reshape(-1, 2); IDX = np.fromfile(SRC / 'INDEX.bin', '<u2').reshape(-1, 3)
_j = np.fromfile(SRC / 'JOINTS_0.bin', 'u1').reshape(-1, 4); _w = np.fromfile(SRC / 'WEIGHTS_0.bin', 'u1').reshape(-1, 4) / 255.
W = np.zeros((len(P), 23)); np.add.at(W, (np.arange(len(P))[:, None], _j), _w)
ss = lambda x, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))

def add(name, parent, rest, tip):
    global REST, TIP
    J.append(name); PAR.append(J.index(parent)); REST = np.vstack([REST, rest]); TIP = np.vstack([TIP, tip])
def give(name, frm, share):
    a, b = J.index(frm), J.index(name); m = W[:, a] * share; W[:, a] -= m; W[:, b] += m
for s in 'LR':                                   # the outer half of the hand: the long feathers bend
    c = J.index('wingC' + s); a, b = REST[c], TIP[c]; add('wingD' + s, 'wingC' + s, a + .5 * (b - a), b)
    ax = (b - a) / np.dot(b - a, b - a); give('wingD' + s, 'wingC' + s, ss((P - a) @ ax, .38, .74))
for s in 'LR':                                   # three toes in front, one behind
    p = J.index('pad' + s); a, b = REST[p], TIP[p]; f = b - a; f[1] = 0; f /= np.linalg.norm(f); up = np.array([0, 1, 0])
    root = a + np.array([0, -.085, 0]) + f * .035
    q = P - root; ahead = q @ f; low = 1 - ss(P[:, 1], root[1] - .01, root[1] + .06)
    add('toe1' + s, 'pad' + s, root + f * .015, b + f * .02 - up * .02); give('toe1' + s, 'pad' + s, low * ss(ahead, .0, .05))
    add('toe3' + s, 'pad' + s, root - f * .03, root - f * .13 - up * .05); give('toe3' + s, 'pad' + s, low * ss(-ahead, .02, .06))
# the red cloth and the scales below the belt: what hung on the hips hangs on a joint of its own, behind the hips
add('skirt', 'pelvis', np.array([0, .84, -.02]), np.array([0, .42, -.10])); give('skirt', 'pelvis', (1 - ss(P[:, 1], .55, .86)))
W[W < .004] = 0; W /= W.sum(1, keepdims=True)
# no corner on more than four joints
o = np.argsort(-W, 1); 
for i in range(len(W)): W[i, o[i, 4:]] = 0
W /= W.sum(1, keepdims=True); K = len(J)
