"""Quaternions, two-bone reach, keyed channels, hanging things, and the GLB writer."""
import json, struct
import numpy as np
from scipy.interpolate import PchipInterpolator
import mesh
from mesh import rig, ORDER, INDEX, HAND, SIDES, A, unit

def qm(a, b):
    w, x, y, z = a[3], a[0], a[1], a[2]; W, X, Y, Z = b[3], b[0], b[1], b[2]
    return np.array([w*X + x*W + y*Z - z*Y, w*Y - x*Z + y*W + z*X, w*Z + x*Y - y*X + z*W, w*W - x*X - y*Y - z*Z])
inv = lambda q: np.array([-q[0], -q[1], -q[2], q[3]])
def qr(q, v): u = q[:3]; t = 2 * np.cross(u, v); return v + q[3] * t + np.cross(u, t)
def ax(a, deg): h = np.radians(deg) / 2; return np.r_[unit(np.asarray(a, float)) * np.sin(h), np.cos(h)]
ID = np.array([0, 0, 0, 1.])
def eu(p=0, y=0, r=0): return qm(ax((0, 1, 0), y), qm(ax((1, 0, 0), p), ax((0, 0, 1), r)))  # pitch forward +, yaw left +, roll to its left -
def slerp(a, b, t):
    d = a @ b
    if d < 0: b = -b; d = -d
    if d > .9995: q = a + (b - a) * t; return q / np.linalg.norm(q)
    h = np.arccos(d); return (np.sin((1 - t) * h) * a + np.sin(t * h) * b) / np.sin(h)
def between(a, b):
    a, b = unit(a), unit(b); c = a @ b
    if c < -.9999: return ax(np.cross(a, (1, 0, .1)), 180)
    q = np.r_[np.cross(a, b), 1 + c]; return q / np.linalg.norm(q)
def frame(d0, n0, d1, n1):
    """The turn that takes d0 to d1 and n0 as near as it goes to n1."""
    def m(d, n): d = unit(d); n = unit(n - d * (n @ d)); return np.array([d, n, np.cross(d, n)]).T
    R = m(np.asarray(d1, float), np.asarray(n1, float)) @ m(np.asarray(d0, float), np.asarray(n0, float)).T
    t = np.trace(R)
    q = np.array([R[2,1] - R[1,2], R[0,2] - R[2,0], R[1,0] - R[0,1], 1 + t]) if t > -.5 else None
    if q is None:
        i = int(np.argmax(np.diag(R))); j, k = (i + 1) % 3, (i + 2) % 3; q = np.zeros(4); q[i] = 1 + R[i,i] - R[j,j] - R[k,k]; q[j] = R[j,i] + R[i,j]; q[k] = R[k,i] + R[i,k]; q[3] = R[k,j] - R[j,k]
    return q / np.linalg.norm(q)

REST = {k: A(*v[1]) for k, v in rig.items()}; PAR = {k: v[0] for k, v in rig.items()}
class Pose:
    def __init__(s): s.q = {k: ID for k in ORDER}; s.o = {k: np.zeros(3) for k in ORDER}; s.s = {}
    def world(s, k):
        """World turn and place of a joint."""
        if not k: return ID, np.zeros(3), np.zeros(3)
        Q, P, R = s.world(PAR[k]); p = P + qr(Q, REST[k] - R + s.o[k]); return qm(Q, s.q[k]), p, REST[k]
    def at(s, k, p=None): Q, P, R = s.world(k); return P if p is None else P + qr(Q, np.asarray(p) - R)
    def turn(s, k): return s.world(k)[0]
    def aim(s, k, Q): s.q[k] = qm(inv(s.turn(PAR[k])), Q)
    def two(s, a, b, c, to, pole):
        """Bend a and b so that c comes to `to`, with b pushed out towards pole."""
        P = s.at(a); l1, l2 = np.linalg.norm(REST[b] - REST[a]), np.linalg.norm(REST[c] - REST[b]); v = to - P; d = np.linalg.norm(v); s.miss = max(0, d - (l1 + l2) * .995)
        d = min(max(d, abs(l1 - l2) * 1.05), (l1 + l2) * .995); v = unit(v); n = unit(pole - v * (pole @ v)); x = (l1*l1 - l2*l2 + d*d) / (2 * d); h = max(l1*l1 - x*x, 0) ** .5
        B = P + v * x + n * h; C = P + v * d; r0 = unit(REST[b] - REST[a]); r1 = unit(REST[c] - REST[b])
        # keep the inside of the joint facing the pole
        f0 = s.front.get(a, A(0, 0, 1)); f1 = n if a[0] == 'h' else -n
        s.aim(a, frame(r0, f0, B - P, f1)); s.aim(b, frame(r1, f0, C - B, f1))
    front = {}; wound = {}; most = {}
    def leg(s, side, ankle, pitch=0, yaw=0, roll=0, toe=0, out=.12):
        t = str(side); y = qm(ax((0, 1, 0), yaw), eu(pitch, 0, roll)); ankle = np.array(ankle, float); X = REST['foot' + t]; B = REST['toe' + t] - X
        # nothing of the sole goes under the ground, however the foot is turned
        sole = [qr(y, v) for v in (A(-.12, -.13, -.17), A(.12, -.13, -.17), A(-.17, -.13, .16), A(.17, -.13, .16))] + [qr(y, B + qr(eu(-toe), v)) for v in (A(-.13, -.05, .2), A(.13, -.05, .2), A(0, -.05, .24))]
        ankle[1] = max(ankle[1], .004 - min(v[1] for v in sole)); s.two('hip' + t, 'knee' + t, 'foot' + t, np.asarray(ankle, float), qr(s.turn('base'), A(side * out + .3 * np.sin(np.radians(yaw)), .15, 1)))
        s.aim('foot' + t, y); s.q['toe' + t] = eu(-toe)
    def arm(s, side, wrist, pole, d=None, n=None, twist=.5):
        t = str(side); s.two('arm' + t, 'elbow' + t, 'hand' + t, np.asarray(wrist, float), np.asarray(pole, float)); W, D, N, F = HAND[side]
        if d is not None:
            Q = frame(D, N, d, n); s.aim('hand' + t, Q)
            # the forearm takes up half of the hand's twist about it
            q = s.q['hand' + t]; a = unit(REST['hand' + t] - REST['elbow' + t]); tw = np.r_[a * (q[:3] @ a), q[3]]; g = np.degrees(2 * np.arctan2(tw[:3] @ a, tw[3])); w = Pose.wound.get(side, 0); g += 360 * round((w - g) / 360); Pose.wound[side] = g; Pose.most[side] = max(Pose.most.get(side, 0), abs(g))
            tw = ax(a, g * twist); s.q['elbow' + t] = qm(s.q['elbow' + t], tw); s.q['hand' + t] = qm(inv(tw), q)
        s.q['pad' + t] = slerp(ID, s.q['arm' + t], .42)
    def fist(s, side, c, thumb=None, spread=0):
        t = str(side); W, D, N, F = HAND[side]; a = np.cross(D, N); th = c if thumb is None else thumb
        for k in range(3): s.q[f'f{k}a{t}'] = qm(ax(a, c * 82), ax(N, spread * (k - 1) * 14 * (1 if (np.cross(N, D) @ F) > 0 else -1))); s.q[f'f{k}b{t}'] = ax(a, c * 95)
        s.q['tha' + t] = qm(ax(D, (40 * th - 10) * (1 if np.cross(D, F) @ N > 0 else -1)), ax(a, 38 * th)); s.q['thb' + t] = ax(np.cross(F, N), (55 * th) * (1 if np.cross(np.cross(F, N), F) @ (D * 0 + N) > 0 else -1) )
    def copy(s): p = Pose(); p.q = dict(s.q); p.o = dict(s.o); p.s = dict(s.s); return p

class Skin:
    """The lowest point of some of the body, for keeping it out of the ground."""
    def __init__(s, pick, every=2):
        P, N, U, F, J, W = mesh.finish(); own = J[np.arange(len(J)), W.argmax(1)]; ids = {INDEX[k] for k in ORDER if pick(k)}; v = np.where(np.isin(own, list(ids)))[0][::every]; s.P, s.J, s.W = P[v].astype(float), J[v], W[v]; s.use = np.unique(s.J)
    def low(s, p):
        y = np.zeros((len(ORDER), 4))
        for i in s.use: k = ORDER[i]; Q, T, R = p.world(k); r = np.array([qr(Q, e)[1] for e in np.eye(3)]); y[i] = [*r, T[1] - r @ R]
        return ((s.P @ y[s.J][:, :, :3].transpose(0, 2, 1).swapaxes(1, 2)[..., None]).sum() if False else (np.einsum('vkc,vc->vk', y[s.J][:, :, :3], s.P) + y[s.J][:, :, 3]) * s.W).sum(1).min()
def keys(rows, loop=False):
    """rows: [(time, {channel: number or tuple})]. Every channel runs smoothly through the rows that name it."""
    ch = {}
    for t, r in rows:
        for k, v in r.items(): ch.setdefault(k, []).append((t, np.atleast_1d(np.array(v, float))))
    F = {}
    for k, l in ch.items():
        t = np.array([a for a, _ in l]); v = np.array([b for _, b in l])
        if len(t) == 1: F[k] = lambda x, v=v[0]: v
        elif loop: t = np.r_[t[-1] - 1 if t[-1] < 1 else t[-2] - 1, t, 1 + t[0] if t[0] > 0 or t[-1] < 1 else 1 + t[1]]; v = np.r_[v[-1:] if l[-1][0] < 1 else v[-2:-1], v, v[:1] if l[0][0] > 0 or l[-1][0] < 1 else v[1:2]]; F[k] = PchipInterpolator(t, v)
        else: g = PchipInterpolator(t, v); F[k] = lambda x, g=g, a=t[0], b=t[-1]: g(min(max(x, a), b))
    def at(x, **shift): return {k: (lambda r: float(r[0]) if len(r) == 1 else r)(f(x - shift.get(k, 0) if not loop else (x - shift.get(k, 0)) % 1)) for k, f in F.items()}
    return at

FPS = 30
def bake(f, seconds, loop=False, hang=True, stretch=1):
    n = max(2, round(seconds * FPS)); Pose.wound.clear(); Pose.most.clear(); [f(0) for _ in range(1)]; return [f(i / n) for i in range(n + (0 if loop else 1))]

def swing(ps, loop, dt=1 / FPS, own=None):
    """Belfry, chains, bells and riders follow what the body does. Runs a loop three times so that it closes."""
    n = len(ps); laps = 4 if loop else 1; base = [p.copy() for p in ps]; pend = [('charm', .12, A(0, -1, 0), 5), ('toll', .16, A(0, -1, 0), 7)] + [(f'link{k}{s}', .37, A(0, -1, .3), 9) for s in SIDES for k in range(3)]
    st = {}; sway = {}; sub = 6; h = dt / sub; prev = None; out = [None] * n
    for lap in range(laps):
        for i in range(n):
            p = base[i].copy(); nxt = base[(i + 1) % n] if loop or i + 1 < n else base[i]
            # belfry: a stiff mast on the back, thrown by the chest's speeding and slowing
            c = p.at('chest', (0, 2.3, -.35)); key = 'b'
            if key not in sway: sway[key] = [c.copy(), np.zeros(3), c.copy()]
            X, V, last = sway[key]
            for u in range(sub):
                g = last + (c - last) * (u + 1) / sub; V += (-(X - g) * 210 - V * 9) * h; X += V * h
            sway[key][2] = c.copy(); d = qr(inv(p.turn('chest')), X - c); d = np.clip(d, -.12, .12)
            B0, O = p.turn('basket'), p.at('basket'); p.q['basket'] = qm(p.q['basket'], eu(np.degrees(d[2] / .75), 0, -np.degrees(d[0] / .75))); B1 = inv(p.turn('basket'))
            for k, w in p.s.get('free', {}).items():  # one that has left its tub does not sway with it
                X = O + qr(B0, REST[k] - REST['basket'] + p.o[k]); o = qr(B1, X - O) + REST['basket'] - REST[k]; p.o[k] = p.o[k] * (1 - w) + o * w; p.q[k] = slerp(p.q[k], qm(B1, qm(B0, p.q[k])), w)
            for r in range(3):
                k = f'rider{r}'
                if k in p.s.get('free', ()): continue
                c = p.at('basket', REST[k] + A(0, .2, 0))
                if k not in sway: sway[k] = [c.copy(), np.zeros(3), c.copy()]
                X, V, last = sway[k]; w = 130 + 30 * r
                for u in range(sub): g = last + (c - last) * (u + 1) / sub; V += (-(X - g) * w - V * 8) * h; X += V * h
                sway[k][2] = c.copy(); d = np.clip(qr(inv(p.turn('basket')), X - c), -.09, .09)
                p.q[k] = qm(eu(np.degrees(d[2] / .3), 0, -np.degrees(d[0] / .3)), p.q[k]); p.q[k + 'head'] = qm(eu(-np.degrees(d[2] / .3) * .7, 0, np.degrees(d[0] / .3) * .7), p.q[k + 'head'])
            for k, L, rest, damp in pend:
                Q = p.turn(PAR[k]); o = p.at(k)
                if k not in st: st[k] = [o + qr(Q, unit(rest)) * L, np.zeros(3), o.copy()]
                X, V, last = st[k]
                for u in range(sub):
                    g = last + (o - last) * (u + 1) / sub; V += (A(0, -9.81 / 2.35, 0) - V * damp) * h; Y = X + V * h; Y = g + unit(Y - g) * L; V = (Y - X) / h; X = Y
                    if k[:4] in ('link', 'char') and X[1] < .06: X[1] = .06; V *= .6
                V = np.clip(V, -6, 6); st[k] = [X, V, o.copy()]; d = qr(inv(Q), unit(X - o))
                if k == 'charm': d = unit(A(d[0] * .8, d[1], max(d[2], .12)))
                if k[:4] == 'link': s = int(k[5:]); d = unit(A(d[0] if d[0] * s > 0 else 0, d[1], d[2]))
                lim = {'charm': .75, 'toll': .36}.get(k, .8 if k[:5] == 'link0' else 1.0); down = qr(inv(Q), A(0, -1, 0)); a = np.arccos(np.clip(d @ down, -1, 1))
                if k[:4] in ('link', 'char') and qr(p.turn('base'), A(0, 1, 0))[1] < .6: lim = 2.2
                if a > lim: d = unit(np.sin(a - lim) * down + np.sin(lim) * d) if a < 3.1 else down; st[k][0] = o + qr(Q, d) * L; st[k][1] *= .5
                p.q[k] = between(unit(rest) if k != 'charm' else A(0, -1, .12), d)
            p.q['toll'] = qm(p.q['toll'], base[i].q['toll']); out[i] = p
    return out

def write(path, clips, texture=None, material='Host'):
    P, N, U, F, J, W = mesh.finish(); blob = bytearray(); views, acc = [], []
    def put(a, kind, target=None, mm=False, norm=False):
        while len(blob) % 4: blob.append(0)
        a = np.ascontiguousarray(a); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, **({'target': target} if target else {})}); blob.extend(a.tobytes())
        acc.append({'bufferView': len(views) - 1, 'componentType': {'f': 5126, 'H': 5123, 'I': 5125, 'h': 5122, 'B': 5121}[a.dtype.char], **({'normalized': True} if a.dtype.char == 'h' or norm else {}), 'count': len(a), 'type': kind, **({'min': np.atleast_1d(a.min(0)).tolist(), 'max': np.atleast_1d(a.max(0)).tolist()} if mm else {})}); return len(acc) - 1
    at = {'POSITION': put(P, 'VEC3', 34962, True), 'NORMAL': put(N, 'VEC3', 34962), 'TEXCOORD_0': put(U, 'VEC2', 34962), 'JOINTS_0': put(J.astype('u2'), 'VEC4', 34962), 'WEIGHTS_0': put(np.round(W * 65535).astype('u2'), 'VEC4', 34962, norm=True)}; ix = put(F.astype('u2').ravel(), 'SCALAR', 34963)
    nodes = []
    for k in ORDER: r = PAR[k]; nodes.append({'name': k, 'translation': (REST[k] - (REST[r] if r else 0)).tolist(), 'children': [INDEX[c] for c in ORDER if PAR[c] == k]})
    for n in nodes:
        if not n['children']: del n['children']
    ib = np.tile(np.eye(4, dtype='f4'), (len(ORDER), 1, 1))
    for i, k in enumerate(ORDER): ib[i, 3, :3] = -REST[k]
    skin = {'joints': list(range(len(ORDER))), 'inverseBindMatrices': put(ib.reshape(-1, 16), 'MAT4'), 'skeleton': 0}; nodes += [{'name': 'InfernalGolem', 'mesh': 0, 'skin': 0}]; anims = []; MOVED = {k for ps, _ in clips.values() for p in ps for k in ORDER if np.abs(p.o[k]).max() > 1e-6}
    for name, (ps, loop) in clips.items():
        ps = ps + ps[:1] if loop else ps; T = put(np.arange(len(ps), dtype='f4') / FPS, 'SCALAR', None, True); sm, ch = [], []
        T2 = put(np.array([0, (len(ps) - 1) / FPS], 'f4'), 'SCALAR', None, True)
        def track(node, path, a, kind):
            flat = np.abs(a - a[0]).max() < 1e-5; a = a[[0, -1]] if flat else a
            sm.append({'input': T2 if flat else T, 'output': put(np.round(np.clip(a, -1, 1) * 32767).astype('i2') if path == 'rotation' else a.astype('f4'), kind), 'interpolation': 'LINEAR'}); ch.append({'sampler': len(sm) - 1, 'target': {'node': node, 'path': path}})
        for i, k in enumerate(ORDER):
            q = np.array([p.q[k] for p in ps]); 
            for t in range(1, len(q)):
                if q[t] @ q[t - 1] < 0: q[t] = -q[t]
            track(i, 'rotation', q, 'VEC4'); o = np.array([p.o[k] for p in ps])
            if np.abs(o).max() > 1e-6 or k in MOVED: track(i, 'translation', o + np.array(nodes[i]['translation']), 'VEC3')
        anims.append({'name': name, 'samplers': sm, 'channels': ch})
    doc = {'asset': {'version': '2.0', 'generator': 'art/infernal/golem'}, 'scene': 0, 'scenes': [{'nodes': [0, len(ORDER)]}], 'nodes': nodes, 'skins': [skin], 'animations': anims, 'materials': [{'name': 'Host', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .78, 'baseColorFactor': [1, 1, 1, 1]}}],
           'meshes': [{'name': 'InfernalGolem', 'primitives': [{'attributes': at, 'indices': ix, 'material': 0}]}]}
    if texture:
        while len(blob) % 4: blob.append(0)
        b = open(texture, 'rb').read(); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b)}); blob.extend(b)
        doc['images'] = [{'bufferView': len(views) - 1, 'mimeType': 'image/jpeg'}]; doc['samplers'] = [{'magFilter': 9729, 'minFilter': 9987}]; doc['textures'] = [{'source': 0, 'sampler': 0}]; doc['materials'][0]['pbrMetallicRoughness']['baseColorTexture'] = {'index': 0}
    while len(blob) % 4: blob.append(0)
    doc.update(accessors=acc, bufferViews=views, buffers=[{'byteLength': len(blob)}]); js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(blob), len(js), 0x4e4f534a) + js + struct.pack('<II', len(blob), 0x4e4942) + bytes(blob))
