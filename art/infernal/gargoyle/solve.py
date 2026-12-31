"""From the numbers of a pose to how every joint is turned from the way it is modelled (three.js axes: left +x, up +y, ahead +z).
A pose is a dict of degrees and model units (he is 2 tall). Anything left out is 0, or as in STAND below. An L or an R at the end is one side only.
  up, ahead, across: where his hips are, from where they are modelled. pitch: leaning ahead. yaw: turned to his left. roll: over to his right.
  pr: forearm rolled in, 0 shows the palm ahead and 120 lets the claws hang.
  waist, chest: bent ahead. twist: chest turned to his left, half of it in the waist. side: bent to his right. gaze, look, tip: where his face points, in the world: down, to his left, tilted.
  Arms: af ahead, ao out, at turned in, el elbow, hb wrist ahead, claw how far the claws close, cs wrist aside.
  Legs, in the air: th thigh ahead, sp apart, tt turned out, kn knee, ft toes down, toe toes curled down.  On the ground: stand 1, then fx, fy, fz where the ankle is, fp heel up, fo toes out, kn_out knee out.
  Wings, joint by joint A shoulder, B elbow to wrist, C hand: e towards his back, s towards his feet, w hem towards his back. open: fan of the fingers, 0 shut 1 spread. cup: finger ends bent towards his back; cup0..cup4 one finger. tilt: the way they beat, against the chest.
  bell, bellz: how the collar bell hangs, in the world."""
import numpy as np
from mesh import NAMES, I, PAR, REST, TIPS, MIDS, PEAK, ROOT, ELBOW, SIDES
D = np.pi / 180
def rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
unit = lambda v: np.asarray(v, float) / max(np.linalg.norm(v), 1e-9)
def basis(d, n): d = unit(d); n = unit(np.asarray(n) - d * (np.asarray(n) @ d)); return np.stack([d, n, np.cross(d, n)], 1)
def turnto(a, b):
    a, b = unit(a), unit(b); c = np.cross(a, b); k = a @ b
    if k < -.9999: return -np.eye(3)
    K = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]]); return np.eye(3) + K + K @ K / (1 + k)
def quat(m):
    t = np.trace(m)
    if t > 0: s = np.sqrt(t + 1) * 2; q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1 + m[i, i] - m[j, j] - m[k, k], 1e-12)) * 2; q = [0] * 4; q[i] = s / 4; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s; q[3] = (m[k, j] - m[j, k]) / s
    return np.array(q) / np.linalg.norm(q)
def mat(q): x, y, z, w = q; return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
def slerp(a, b, t):
    qa, qb = quat(a), quat(b); d = qa @ qb
    if d < 0: qb, d = -qb, -d
    if d > .9995: q = qa + (qb - qa) * t; return mat(q / np.linalg.norm(q))
    o = np.arccos(d); return mat((np.sin((1 - t) * o) * qa + np.sin(t * o) * qb) / np.sin(o))
# how the wings are modelled: every bone's own way, and the side of the glass towards his back
_pts = np.array([ROOT, ELBOW, PEAK, *TIPS]); NORMAL = np.linalg.svd(_pts - _pts.mean(0))[2][2]; NORMAL *= -np.sign(NORMAL[2])
OPEN = np.array([126, 98, 71, 45, 19.]) ; SHUT = np.array([130, 124.5, 119, 113.5, 108.])
THIGH = np.linalg.norm(REST[I['knee1']] - REST[I['hip1']]); SHANK = np.linalg.norm(REST[I['foot1']] - REST[I['knee1']])
ANKLE = REST[I['foot1']][1]
STAND = dict(stand=0, open=1, pr=120)
def pose(d):
    if callable(d.get('_')): return d['_']()
    M = d.get('take') or {}; d = {**STAND, **d}; Q = [np.eye(3)] * len(NAMES); g = lambda k, s='': (d.get(k, 0) + (d.get(k + s, 0) if s else 0)); a = lambda k, s='': g(k, s) * D
    at = np.zeros((len(NAMES), 3)); hub = REST[0] + (g('across'), g('up'), g('ahead')); at[0] = hub
    def put(n, q):
        i = I[n]; Q[i] = q; p = PAR[i]; at[i] = at[p] + Q[p] @ (REST[i] - REST[p]); return q
    own = lambda n, other: M[n] if n in M else other
    Q[0] = base = ry(a('yaw')) @ rz(-a('roll')) @ own('base', np.eye(3)) @ rx(a('pitch'))
    w = put('waist', own('waist', base) @ ry(a('twist') / 2) @ rz(-a('side') / 2) @ rx(a('waist'))); c = put('chest', own('chest', w) @ ry(a('twist') / 2) @ rz(-a('side') / 2) @ rx(a('chest')))
    face = own('head', np.eye(3)) @ ry(a('look')) @ rx(a('gaze')) @ rz(-a('tip')); rel = c.T @ face; q = quat(rel); q *= np.sign(q[3]) or 1; ang = 2 * np.arccos(np.clip(q[3], -1, 1)); far = min(1, 82 * D / max(ang, 1e-6))
    rel = slerp(np.eye(3), rel, far); put('neck', c @ slerp(np.eye(3), rel, .45)); put('head', c @ rel); put('bell', slerp(c, ry(a('yaw')) @ rx(a('bell')) @ rz(a('bellz')), .8))
    for s in SIDES:
        k, S = str(s), 'L' if s > 0 else 'R'
        A, E, X = rz(s * a('ao', S)) @ rx(-a('af', S)) @ ry(-s * a('at', S)), rx(-a('el', S)), rx(-a('hb', S)) @ rz(s * a('cs', S)); free = g('arms', S)     # arms 1: the take's, with the numbers on top
        q = put('arm' + k, slerp(c @ A, M['arm' + k], free) if free else c @ A); q = put('elbow' + k, (slerp(q @ E, M['elbow' + k], free) if free else q @ E) @ ry(-s * a('pr', S) / 2)); q = put('hand' + k, q @ ry(-s * a('pr', S) / 2) @ X)
        put('claw' + k, q @ rx(a('claw', S)))
        # legs
        h = 'hip' + k; hip = base @ rz(s * a('sp', S)) @ rx(-a('th', S)) @ ry(s * a('tt', S)); knee = hip @ rx(a('kn', S)); foot = knee @ rx(a('ft', S)); stand = float(np.clip(g('stand', S), 0, 1)); put(h, hip)
        if stand > 0:
            H = at[I[h]]; f = M['foot' + k] if 'foot' + k in M else ry(a('yaw') + s * a('fo', S)) @ rx(a('fp', S)); target = np.array([REST[I['foot1']][0] * s + s * g('fx', S), ANKLE + g('fy', S), g('fz', S)])
            v = target - H; l = np.linalg.norm(v); l1 = np.clip(l, abs(THIGH - SHANK) + .01, (THIGH + SHANK) * .9985); e = v / l; pole = ry(s * (a('fo', S) * .6 + a('kn_out', S))) @ base @ np.array([0, .15, 1]); pole = M['pole' + k] if 'pole' + k in M else pole; pole = unit(pole - e * (pole @ e))
            x = (THIGH ** 2 - SHANK ** 2 + l1 * l1) / (2 * l1); y = np.sqrt(max(THIGH ** 2 - x * x, 0)); K = H + e * x + pole * y; A = H + e * l1; out = np.cross(pole, e); out = unit(out)
            t0, s0 = REST[I['knee' + k]] - REST[I[h]], REST[I['foot' + k]] - REST[I['knee' + k]]; X = np.array([1, 0, 0]); ip = basis(K - H, out) @ basis(t0, X).T; kp = basis(A - K, out) @ basis(s0, X).T
            hip, knee, foot = slerp(hip, ip, stand), slerp(knee, kp, stand), slerp(foot, f, stand)
        put(h, hip); put('knee' + k, knee); put('foot' + k, foot); put('toe' + k, foot @ rx(a('toe', S)))
        # wings
        # most of a twist of the trunk goes through the shoulders and not into the wings, or a swing of the arm would throw them about
        W = (c if 'waist' in M or 'chest' in M else base @ ry(a('twist') * .06) @ rz(-a('side') * .06) @ rx(a('waist')) @ ry(a('twist') * .06) @ rz(-a('side') * .06) @ rx(a('chest'))) @ rx(a('tilt')); m = np.array([s, 1, 1]); n0 = NORMAL * m
        def seg(j):
            e, b, t = a('e' + j, S), a('s' + j, S), a('w' + j, S); dr = np.array([s * np.cos(b) * np.cos(e), -np.sin(b), -np.cos(b) * np.sin(e)]); tr = np.array([-s * np.sin(b) * np.cos(e), -np.cos(b), np.sin(b) * np.sin(e)]); up = np.array([-s * np.sin(e), 0, -np.cos(e)])
            return W @ dr, W @ (tr * np.cos(t) + up * np.sin(t)), W @ (up * np.cos(t) - tr * np.sin(t))
        for j, n, v in ('A', 'wing', ELBOW - ROOT), ('B', 'wingB', PEAK - ELBOW): dr, tr, up = seg(j); put(n + k, basis(dr, up) @ basis(v * m, n0).T)
        dr, tr, up = seg('C'); fan = SHUT + (OPEN - SHUT) * g('open', S); put('wingC' + k, basis(dr, up) @ basis((PEAK - ELBOW) * m, n0).T)
        for i in range(5):
            x = (fan[i] + g(f'fan{i}', S)) * D; fd = dr * np.cos(x) + tr * np.sin(x); q = put(f'f{i}{k}', basis(fd, up) @ basis((MIDS[i] - PEAK) * m, n0).T); cup = a('cup', S) + a(f'cup{i}', S); gd = unit(fd * np.cos(cup) + up * np.sin(cup)); gu = up * np.cos(cup) - fd * np.sin(cup)
            put(f'g{i}{k}', basis(gd, gu) @ basis((TIPS[i] - MIDS[i]) * m, n0).T)
    return Q, at
def local(Q): return [quat(Q[i] if p < 0 else Q[p].T @ Q[i]) for i, p in enumerate(PAR)]
def skin(M, Q, at, pick=slice(None)):
    P, J, W = M['P'][pick], M['J'][pick], M['W'][pick]; out = np.zeros_like(P); R = np.array(Q)
    for k in range(4): j = J[:, k]; out += W[:, k:k+1] * (np.einsum('nij,nj->ni', R[j], P - REST[j]) + at[j])
    return out
