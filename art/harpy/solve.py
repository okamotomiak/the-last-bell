"""From the numbers in clips.py to where every joint is and how it is turned from the bind pose (three.js axes: left +x, up +y, ahead +z)."""
import numpy as np, rig as R
from clips import CLIPS, FPS, pchip, seg
J, PAR, REST, TIP = R.J, R.PAR, R.REST, R.TIP; I = {j: i for i, j in enumerate(J)}; D2R = np.pi / 180
def rot(ax, a):
    c, s = np.cos(a), np.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
n = lambda v: np.asarray(v, float) / np.linalg.norm(v)
def basis(d, u): e = n(d); f = n(np.asarray(u, float) - np.dot(u, e) * e); return np.stack([e, f, np.cross(e, f)], 1)
HANG = np.array([0, -1, -.05]); REF = {}
for j in J:
    k = j.rstrip('LR') if j[-1] in 'LR' else j; d = TIP[I[j]] - REST[I[j]]
    REF[j] = basis(d, HANG if j.startswith('wing') else (0, 0, 1) if k in ('thigh', 'shin') else (0, 1, 1)).T
SPINE = R.REST[1] - R.REST[0]; MIDDLE = REST[0] + .8 * SPINE
# How the wings come down once she is dead, in the yard and not on her: (seconds, where the bone points, where its feathers trail). The right one is under her.
FELL = {
 'AR': [(.05, (-.75, .35, .1), (0, 0, -1)), (.16, (-.7, -.05, .5), (-.2, 0, -1)), (.3, (-.75, -.05, .5), (-.3, 0, -1)), (1.2, (-.75, -.05, .5), (-.3, 0, -1))],
 'BR': [(.05, (-.6, .7, .0), (0, 0, -1)), (.18, (-.9, .2, .35), (-.2, 0, -1)), (.3, (-.93, 0, .25), (-.3, 0, -1)), (1.2, (-.93, -.02, .2), (-.3, 0, -1))],
 'CR': [(.05, (-.4, .85, -.3), (0, 0, -1)), (.2, (-.8, .5, -.2), (-.2, 0, -1)), (.36, (-.9, 0, -.4), (-.4, 0, -1)), (1.2, (-.86, 0, -.5), (-.5, 0, -1))],
 'DR': [(.05, (-.3, .9, -.3), (0, 0, -1)), (.24, (-.6, .75, -.3), (-.2, 0, -1)), (.42, (-.8, 0, -.6), (-.5, 0, -1)), (1.2, (-.76, 0, -.65), (-.6, 0, -1))],
 'AL': [(.05, (.3, .9, .1), (0, 0, -1)), (.2, (-.1, .95, -.1), (.1, 0, -1)), (.42, (.35, .85, -.35), (.1, -.2, -1)), (.6, (.62, .3, -.5), (.2, -.4, -1)), (.72, (.6, .38, -.5), (.2, -.4, -1)), (.86, (.62, .27, -.5), (.2, -.45, -1)), (1.2, (.62, .27, -.5), (.2, -.45, -1))],
 'BL': [(.05, (.2, .95, 0), (0, 0, -1)), (.24, (-.15, .97, -.05), (.1, 0, -1)), (.44, (.45, .75, .25), (.1, -.1, -1)), (.64, (.85, -.42, .28), (.1, -.3, -1)), (.74, (.86, -.3, .28), (.1, -.3, -1)), (.9, (.84, -.45, .26), (.1, -.3, -1)), (1.2, (.84, -.45, .26), (.1, -.3, -1))],
 'CL': [(.05, (.15, .95, -.2), (0, 0, -1)), (.28, (-.25, .93, -.25), (.1, 0, -1)), (.48, (.3, .85, .0), (.2, .1, -1)), (.70, (.9, -.3, -.2), (.2, 0, -1)), (.80, (.88, -.16, -.3), (.1, .05, -1)), (.96, (.84, -.22, -.42), (.0, 0, -1)), (1.2, (.84, -.22, -.42), (.0, 0, -1))],
 'DL': [(.05, (.1, .95, -.3), (0, 0, -1)), (.32, (-.35, .88, -.35), (.1, 0, -1)), (.54, (.0, .97, -.1), (.2, .2, -1)), (.76, (.85, .15, -.4), (.1, .1, -1)), (.90, (.76, -.1, -.6), (0, .05, -1)), (1.04, (.68, -.06, -.7), (-.2, 0, -1)), (1.2, (.66, -.06, -.72), (-.2, 0, -1))]}
for k_ in 'ABCD': FELL[k_ + 'L'] = [(.05 + (q[0] - .05) * .46 if q[0] < 1.2 else 1.2, *q[1:]) for q in FELL[k_ + 'L']]   # the upper one stands no longer than a moment
def pose(name, t):
    """Turns from the bind pose, and where each joint is."""
    d = CLIPS[name][2](t); g = lambda k, s='': (d.get(k, 0) + (d.get(k + s, 0) if s else 0)) * D2R; Q = [None] * len(J)
    whole = rot('y', g('yaw')) @ rot('z', g('roll')) @ rot('x', np.pi / 2 - g('pitch')); Q[0] = whole; Q[1] = whole @ rot('x', g('chest'))
    face = rot('y', g('yaw')) @ rot('z', g('roll') + g('headroll')) @ rot('x', -g('gaze')) if name not in ('Robbed',) else whole @ rot('x', -(np.pi / 2 - g('pitch')) * .8 - g('gaze') * .6)
    # as far as a neck goes: chin up by no more than 78 degrees, down by 50
    rel = Q[1].T @ face; a = np.arctan2(rel[2, 1], rel[1, 1]); a = np.clip(a, -78 * D2R, 50 * D2R); side = rot('x', -np.arctan2(rel[2, 1], rel[1, 1])) @ rel; Q[3] = Q[1] @ rot('x', a) @ side; Q[2] = Q[1] @ rot('x', a * .55)
    def turn(j, dr, u): Q[I[j]] = basis(dr, u) @ REF[j]
    for s, k in ('L', 1), ('R', -1):
        for j, key, sp in ('thigh', 'th', 1), ('shin', 'sh', .5), ('pad', 'pd', .3):
            a = g(key, s); o = k * np.tan(g('sp', s)) * sp + k * .03; Q[I[j + s]] = whole @ basis((o, -np.cos(a), np.sin(a)), (0, np.sin(a), np.cos(a))) @ REF[j + s]
        c = g('curl', s); Q[I['toe1' + s]] = Q[I['pad' + s]] @ rot('x', c); Q[I['toe3' + s]] = Q[I['pad' + s]] @ rot('x', -c * .9)
        W = Q[1] @ rot('x', -g('chest') * .6 + g('tilt'))
        for j in 'ABCD':
            e, b, w = g('e' + j, s), g('s' + j, s), g('w' + j, s); span = np.array((k * np.cos(b) * np.cos(e), -np.sin(b), -np.cos(b) * np.sin(e))); tr = np.array((-k * np.sin(b) * np.cos(e), -np.cos(b), np.sin(b) * np.sin(e))); up = np.array((-k * np.sin(e), 0, -np.cos(e)))
            span, tr = W @ span, W @ (tr * np.cos(w) + up * np.sin(w))
            if name == 'Death_Land':
                keys = FELL[j + s]; f = seg(t, 0, .1); at = lambda m: np.array([pchip([q[0] for q in keys], [n(q[m])[i] for q in keys], max(t, .05)) for i in range(3)]); span, tr = n(span) * (1 - f) + n(at(1)) * f, n(tr) * (1 - f) + n(at(2)) * f
            turn('wing' + j + s, span, tr)
    Q[I['skirt']] = whole @ rot('x', -g('skirt'))
    A = np.zeros((len(J), 3)); A[0] = MIDDLE + (0, d.get('up', 0), d.get('ahead', 0)) - Q[0] @ SPINE * .8
    place(A, Q); 
    if name == 'Death_Land': ground(A, Q, t)
    return Q, A
def place(A, Q):
    for i in range(1, len(J)): A[i] = A[PAR[i]] + Q[PAR[i]] @ (REST[i] - REST[PAR[i]])
main = R.W.argmax(1); TRUNK = np.isin(main, [I[j] for j in ('pelvis', 'chest', 'neck1')])
def skin(A, Q, pick=slice(None)):
    P, W = R.P[pick], R.W[pick]; out = np.zeros_like(P)
    for i in range(len(J)): out += W[:, i:i+1] * ((P - REST[i]) @ Q[i].T + A[i])
    return out
def lay(A, Q, i, tip, need):
    """Turns a bone up so far that its end is not under the ground."""
    v = Q[i] @ (tip - REST[i]); l = np.linalg.norm(v); y = A[i][1] + v[1]
    if y >= need: return
    h = np.clip(need - A[i][1], -l * .98, l * .98); f = np.hypot(v[0], v[2]); w = np.array([v[0], 0, v[2]]) / max(f, 1e-6) * np.sqrt(l * l - h * h); w[1] = h; a, b = v / l, w / l; c = np.cross(a, b); s = np.linalg.norm(c)
    if s < 1e-6: return
    c /= s; an = np.arctan2(s, a @ b); K = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]]); T = np.eye(3) + np.sin(an) * K + (1 - np.cos(an)) * K @ K; on = {i}
    for k in range(i, len(J)):
        if k == i or PAR[k] in on: on.add(k); Q[k] = T @ Q[k]
    place(A, Q)
def ground(A, Q, t):
    f = seg(t, 0, .12); low = skin(A, Q, TRUNK)[:, 1].min(); bounce = .05 * np.sin(np.pi * np.clip((t - .17) / .2, 0, 1)); A += (0, bounce + .0 - low, 0)
    for s in 'RL':
        for a, b, h in ('thigh', 'shin', .07), ('shin', 'pad', .05), ('pad', 'toe1', .04): lay(A, Q, I[a + s], REST[I[b + s]], h * f + (1 - f) * -1)
        lay(A, Q, I['toe1' + s], TIP[I['toe1' + s]], .015)
        for a, b, h in ('A', 'B', .07), ('B', 'C', .06), ('C', 'D', .045): lay(A, Q, I['wing' + a + s], REST[I['wing' + b + s]], h)
        lay(A, Q, I['wingD' + s], TIP[I['wingD' + s]], .03)
    lay(A, Q, 2, REST[3], .11); lay(A, Q, 3, TIP[3], .12)
def frames(name):
    sec, loop, _ = CLIPS[name]; k = round(sec * FPS); return [pose(name, min(i / FPS, sec)) for i in range(k + 1)]
