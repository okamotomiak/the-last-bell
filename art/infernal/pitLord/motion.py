"""Turns a table of key poses into joint rotations: feet and hands are placed,
the limbs follow, and whatever hangs or trails swings after the body."""
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.spatial.transform import Rotation as R
import body as P
from body import IX, NAMES, PARENT, REST

FPS = 30
I = R.identity()
def eul(x=0, y=0, z=0): return R.from_euler('YXZ', [y, x, z], degrees=True)
def rv(v): return R.from_rotvec(v)
def unit(v): return v/max(np.linalg.norm(v), 1e-9)
def between(a, b):
    a, b = unit(a), unit(b); c = np.cross(a, b); d = np.dot(a, b)
    if d < -.9999: return rv(np.pi*unit(np.cross(a, (1, .3, .2))))
    return R.from_quat([*c, 1+d])
def frame(a, n):
    a = unit(a); n = unit(n-a*np.dot(a, n)); return np.stack([a, n, np.cross(a, n)], 1)
def turn(a0, n0, a1, n1): return R.from_matrix(frame(a1, n1) @ frame(a0, n0).T)

class Pose:
    def __init__(s):
        s.q = [I]*len(NAMES); s.o = np.zeros((len(NAMES), 3)); s.W = [I]*len(NAMES); s.p = REST.copy()
    def fk(s, only=None):
        for i, a in enumerate(PARENT):
            if a < 0: s.W[i] = s.q[i]; s.p[i] = REST[i]+s.o[i]
            else: s.W[i] = s.W[a]*s.q[i]; s.p[i] = s.p[a]+s.W[a].apply(REST[i]-REST[a]+s.o[i])
        return s
    def one(s, n):
        i = IX[n]; a = PARENT[i]
        s.W[i] = s.W[a]*s.q[i] if a >= 0 else s.q[i]; s.p[i] = s.p[a]+s.W[a].apply(REST[i]-REST[a]+s.o[i]) if a >= 0 else REST[i]+s.o[i]
    def world(s, n, W):
        i = IX[n]; s.q[i] = s.W[PARENT[i]].inv()*W; s.one(n)
    def at(s, n, rest): i = IX[n]; return s.p[i]+s.W[i].apply(np.asarray(rest)-REST[i])

strain = {}
def limb(s, up, lo, end, target, pole, tag=''):
    """Two bones to a target; the joint between points along `pole`."""
    a, b, c = (REST[IX[n]] for n in (up, lo, end)); l1, l2 = np.linalg.norm(b-a), np.linalg.norm(c-b)
    s.one(up); o = s.p[IX[up]]; d = target-o; L = np.linalg.norm(d); m = (l1+l2)*.9985
    if L > m: strain[tag+end] = max(strain.get(tag+end, 0), L-m); d *= m/L; L = m
    L = max(L, abs(l1-l2)*1.05+.02); u = unit(d)
    w = unit(pole-u*np.dot(pole, u)); k = (l1*l1+L*L-l2*l2)/(2*L); h = np.sqrt(max(0, l1*l1-k*k))
    e = o+u*k+w*h; t = o+u*L; n0 = np.cross(b-a, c-b); n1 = np.cross(e-o, t-e)
    if np.linalg.norm(n1) < 1e-6: n1 = np.cross(u, w)*-1
    s.world(up, turn(b-a, n0, e-o, n1)); s.world(lo, turn(c-b, n0, t-e, n1)); s.one(end)
    return t

AX = np.array(P.GRIP); GR, GL = P.FIST[-1], P.FIST[1]; WR = REST[IX['hand-1']]; WL = REST[IX['hand1']]
LEFT = R.from_euler('Z', 90, degrees=True)  # the open left hand would hold a haft that lies across him
def rollto(axe, f0, f):
    """How far a fist turns about the haft so that its wrist meets the forearm."""
    g = axe.inv().apply(f); return np.arctan2(f0[2]*g[0]-f0[0]*g[2], f0[0]*g[0]+f0[2]*g[2])
def about(a): return R.from_euler('Y', a)
def ease(a, loop, w=1.6):
    """A turn that jumps from one picture to the next is spread over its neighbours."""
    a = np.array(a); n = len(a); k = np.arange(-6, 7); W = np.exp(-(k/w)**2/2); W /= W.sum()
    if loop:
        b = a[:-1]; d = a[-1]-a[0]; m = n-1; out = np.array([sum(W[j]*(b[(i+k[j]) % m]+d*((i+k[j])//m)) for j in range(13)) for i in range(m)]); return np.append(out, out[0]+d)
    return np.convolve(np.pad(a, 6, mode='edge'), W, 'valid')

def bend(s, t):
    a, e, h = (s.p[IX[n+t]] for n in ('arm', 'elbow', 'hand')); u = unit(h-a); return unit(e-a-u*np.dot(e-a, u))
def eased(P, loop):
    v = np.array(P); out = [ease(v[:, j], loop) for j in range(v.shape[1])]; return np.stack(out, 1)
def shoulder(s, t, target):
    c = 'clav'+t; s.one(c); i = IX[c]; rest = REST[IX['arm'+t]]-REST[i]
    d = s.W[PARENT[i]].inv().apply(target-s.p[i]); d0 = np.array([int(t)*.55, -.45, .3])
    r = between(d0, d).as_rotvec()*.24; n = np.linalg.norm(r); r *= min(1, .5/max(n, 1e-6)); r[0] *= .4
    s.q[i] = rv(r); s.one(c)

FOOT = {t: REST[IX['foot'+t]] for t in ('-1', '1')}
WIDE = .1; BALL = .2  # how far ahead of the ankle the foot rolls over
def foot(s, t, x, z, y=0, yaw=0, heel=0, kd=0, pole=None):
    x += int(t)*WIDE
    """Ankle over (x, z), `heel` degrees up off the ball of the foot (minus: toes up off the heel)."""
    Y = eul(0, yaw); a0 = FOOT[t][1]; H = R.from_euler('X', heel, degrees=True)
    if heel >= 0: piv = np.array([0, .02, BALL])
    else: piv = np.array([0, .02, -.1])
    ank = np.array([x, y, z])+Y.apply(piv+H.apply(np.array([0, a0, 0])-piv))
    hip = s.p[IX['hip'+t]] if False else None
    k = Y.apply([0, 0, 1])*(1-kd)+np.array([int(t)*.18, -kd, 0])
    limb(s, 'hip'+t, 'knee'+t, 'foot'+t, ank, k if pole is None else pole, 'L')
    s.world('foot'+t, Y*H*eul(0, -P.HOOF[int(t)]))
def skirts(s):
    """The plates and cloth go with the thigh when it pushes them, and only a little when it leaves them."""
    for t in ('-1', '1'):
        rest = REST[IX['knee'+t]]-REST[IX['hip'+t]]; d = s.W[0].inv().apply(s.p[IX['knee'+t]]-s.p[IX['hip'+t]])
        v = between(rest, d).as_rotvec(); fwd = -v[0]
        s.q[IX['skF'+t]] = rv([-(.65*max(0, fwd)-.25*max(0, -fwd)), 0, v[2]*.6]); s.q[IX['skB'+t]] = rv([-(.2*max(0, fwd)-.8*max(0, -fwd)), 0, v[2]*.5])

DEF = dict(px=0, py=-.03, pz=0, prx=0, pry=0, prz=0, sx=0, sy=0, sz=0, cx=0, cy=0, cz=0, nx=0, ny=0, nz=0, hx=0, hy=0, hz=0,
    rx=-.21, rz=0, rh=0, ryaw=-10, rheel=0, lx=.21, lz=0, lh=0, lyaw=10, lheel=0,
    ax=-.5, ay=.8, az=.2, slide=0, two=0, ls=-.42, gx=.5, gy=.78, gz=.18, ghx=0, ghy=0, ghz=0,
    epx=-.9, epy=-.6, epz=-.15, elx=.9, ely=-.6, elz=-.15, fold=.45, wup=0, wback=0, wl=.6, kd=0, floor=0, office=0, grip=-1)
def edge(d, way):
    """Haft along `d`, the cutting edge toward `way`."""
    return axis(d, np.cross(np.negative(way), d))
def axis(d, face):
    """Haft along `d` toward the head, the seal's face toward `face`."""
    y = unit(np.array(d, float)); z = np.array(face, float); z = unit(z-y*np.dot(y, z)); return R.from_matrix(np.stack([np.cross(y, z), y, z], 1))

class Clip:
    """keys: {time: {name: value}}. A name keeps its own times, so parts can lead or lag."""
    def __init__(s, name, length, keys, loop=False, axe=None, lag=None, **kw):
        s.name, s.length, s.loop = name, length, loop; s.kw = kw
        s.n = int(round(length*FPS))+1; s.track = {}; s.keys = keys
        for k in DEF:
            pts = sorted((t+(lag or {}).get(k, 0), v[k]) for t, v in keys.items() if k in v)
            if not pts: s.track[k] = (lambda c: lambda t: c)(kw.get('base', {}).get(k, DEF[k])); continue
            s.track[k] = s.curve([a for a, _ in pts], np.array([b for _, b in pts], float))
        pts = sorted(axe.items()) if axe else [(0, ((0, 1, 0), (0, 0, 1)))]
        q = [(edge(v[0], np.negative(v[1])) if kw.get('edge') else axis(*v)).as_quat() for _, v in pts]
        for i in range(1, len(q)):
            if np.dot(q[i], q[i-1]) < 0: q[i] = -q[i]
        s.aq = s.curve([a for a, _ in pts], np.array(q), quat=True)
    def curve(s, t, v, quat=False):
        t = np.array(t, float)
        if s.loop:
            L = s.length; m = (t >= -1e-9) & (t < L-1e-6)
            t, v = t[m] if m.any() else t, v[m] if m.any() else v
            if quat and len(t) > 1:
                f = 1 if np.dot(v[0], v[-1]) >= 0 else -1
            else: f = 1
            t = np.concatenate([t-L, t, t+L]); v = np.concatenate([v*f, v, v*f]) if quat else np.concatenate([v, v, v])
        if len(t) == 1: return lambda x, c=v[0]: c
        f = PchipInterpolator(t, v, axis=0) if s.kw.get('sharp', True) else CubicSpline(t, v, axis=0)
        lo, hi = t[0], t[-1]; return lambda x: f(min(hi, max(lo, x)))
    def get(s, t): return {k: float(f(t)) for k, f in s.track.items()}

def solve(clip, t, mod=None, depth=0, pull=np.zeros(3), roll=None):
    if clip.loop: t = t % clip.length if t < 0 or t >= clip.length else t
    g = clip.get(t); 
    if mod: mod(g, t)
    s = Pose(); s.o[0] = [g['px'], g['py']+.02, g['pz']]
    for n, k in (('base', 'pr'), ('spine', 's'), ('chest', 'c'), ('neck', 'n'), ('head', 'h')):
        s.q[IX[n]] = eul(g[k+'x'], g[k+'y'], g[k+'z']); s.one(n)
    s.q[IX['office']] = eul(g['office'])
    foot(s, '-1', g['rx'], g['rz'], g['rh'], g['ryaw'], g['rheel'], g['kd']); foot(s, '1', g['lx'], g['lz'], g['lh'], g['lyaw'], g['lheel'], g['kd'])
    Q = R.from_quat(clip.aq(t)); G = np.array([g['ax'], g['ay'], g['az']])+pull
    # Right fist on the haft, `slide` toward the head.
    grip = G+Q.apply([0, g['slide'], 0])
    for _ in range(3):
        shoulder(s, '-1', grip); s.one('arm-1'); el = s.p[IX['elbow-1']] if _ else s.p[IX['arm-1']]
        ra = rollto(Q, REST[IX['elbow-1']]-GR, el-grip) if roll is None else roll[0]; H = Q*about(ra)
        got = limb(s, 'arm-1', 'elbow-1', 'hand-1', grip-H.apply(GR-WR), np.array([g['epx'], g['epy'], g['epz']]) if roll is None else roll[2], 'A')
    s.world('hand-1', H); i = IX['propAxe']; s.o[i] = H.inv().apply(grip-Q.apply([0, g['slide'], 0])-s.p[IX['hand-1']])-(REST[i]-REST[IX['hand-1']]); s.world('propAxe', Q)
    skirts(s)
    # The left fist takes the haft where it can reach it, and pulls the axe over if it cannot.
    if g['two'] > .5 and depth < 4:
        s.one('clav1'); s.one('arm1'); o = s.p[IX['arm1']]; reach = .64
        p0 = s.at('propAxe', AX); d = Q.apply([0, 1, 0]); m = np.dot(o-p0, d); near = p0+d*m; h = np.linalg.norm(o-near)
        r = np.sqrt(max(0, reach**2-h*h)); ls = np.clip(g['ls'], m-r, m+r); ls = np.clip(ls, -.66, min(.3, g['slide']-.17));  # and never on the other fist
        hp = p0+d*ls
        miss = np.linalg.norm(hp-o)-reach; clip.ls = ls
        if miss > .004:
            f = (o-hp)/np.linalg.norm(o-hp)*miss*.8*(g['two']*2-1); return solve(clip, t, mod, depth+1, pull+f, roll)
        g['ls'] = ls
    haft = s.at('propAxe', AX+[0, g['ls'], 0]); free = np.array([g['gx'], g['gy'], g['gz']]); k = g['two']
    aim = free+(haft-free)*k
    fq = eul(g['ghx'], g['ghy'], g['ghz']); HL = Q
    for _ in range(3):
        shoulder(s, '1', aim); s.one('arm1'); el = s.p[IX['elbow1']] if _ else s.p[IX['arm1']]
        la = rollto(Q, LEFT.apply(REST[IX['elbow1']]-GL), el-aim) if roll is None else roll[1]; HL = Q*about(la)*LEFT; F = s.W[IX['elbow1']]*fq if _ else fq
        H = R.from_rotvec((HL*F.inv()).as_rotvec()*k)*F
        limb(s, 'arm1', 'elbow1', 'hand1', aim-H.apply(GL-WL), np.array([g['elx'], g['ely'], g['elz']]) if roll is None else roll[3], 'A')
    s.world('hand1', H)
    c = g['grip'] if g['grip'] >= 0 else .25+.75*k
    s.q[IX['fingerA1']] = eul(-62*c+8); s.q[IX['fingerB1']] = eul(-70*c+8); s.q[IX['thumb1']] = eul(48*c-6)
    for a in ('-1', '1'): s.q[IX['pad'+a]] = rv(s.q[IX['arm'+a]].as_rotvec()*.3)
    s.roll = (ra, la, bend(s, '-1'), bend(s, '1')); wings(s, g); s.fk(); return s, g

BACK = {'-1': -5, '1': 34}  # the sculpt holds one wing further back than the other
def wings(s, g):
    e = g['fold']-.4; lean = (g['prx']+g['sx']+g['cx'])*g['wl']; turn = -(g['pry']+g['sy']+g['cy'])*.4*g['wl']
    for t in ('-1', '1'):
        d = int(t)
        s.q[IX['wing'+t]] = eul(-lean, turn+d*(40*e+g['wback']))*eul(0, d*abs(BACK[t]) if d > 0 else -BACK[t], d*(14*e+g['wup']))
        s.q[IX['wingE'+t]] = eul(0, -d*5*e, d*(22*e+g['wup']*.35)); s.q[IX['wingW'+t]] = eul(-6*e, d*6*e, d*(-36*e+g['wup']*.2))
        for i, a in enumerate((-12, -24, -52)): s.q[IX[f'f{i}{t}']] = eul(0, d*4*e, d*a*e); s.q[IX[f'g{i}{t}']] = eul(0, 0, -d*8*e)

# What trails: each point is a weight on a spring, pulled to where the pose wants it.
TRAIL = [(n, tip, k, c, w, 0) for n, tip, k, c, w in (('tab0', (.03, .78, .36), 60, 9, 1), ('tab1', (.03, .56, .37), 45, 8, 1), ('tab2', (.03, .32, .37), 40, 7, 1),
    ('man0', (0, .6, -.21), 60, 9, -1), ('man1', (0, .34, -.23), 45, 8, -1), ('man2', (0, .08, -.25), 40, 7, -1), ('bell', (-.215, .9, .3), 150, 9, 2))]
for _t in ('-1', '1'):
    for _n, _z in (('skf', .14), ('skb', -.13)): TRAIL.append((_n+_t, (int(_t)*.42, .3, _z), 90, 10, 2, 0))
    for _i, _tip in enumerate(P.wingpoints(int(_t))['tips']):
        TRAIL.append((f'f{_i}{_t}', REST[IX[f'g{_i}{_t}']], 420, 26, 0, 1)); TRAIL.append((f'g{_i}{_t}', _tip, 190, 17, 0, 1))
def trail(poses, loop, sub=8, turns=3):
    n = len(poses); dt = 1/FPS/sub; state = {}
    seq = list(range(n-1))*turns if loop else [0]*20+list(range(n))
    first = len(seq)-(n-1 if loop else n)
    out = {}
    for step, k in enumerate(seq):
        s = poses[k]
        for name, tip, kf, c, grav, wing in TRAIL:
            i = IX[name]; tip = np.asarray(tip, float); rest = tip-REST[i]; L = np.linalg.norm(rest)
            q0 = s.base.setdefault(i, s.q[i]); a = PARENT[i]
            s.q[i] = q0; s.one(name); p0 = s.p[i].copy(); want = p0+s.W[i].apply(rest)
            if grav: m = .65 if grav != 2 else .3; want = p0+unit((1-m)*(want-p0)+m*L*np.array([0, -1, .04*(grav == 1)]))*L
            if name not in state: state[name] = [want.copy(), np.zeros(3), want.copy(), p0.copy()]
            x, v, w0, o0 = state[name]
            for j in range(sub):
                w = w0+(want-w0)*(j+1)/sub; o = o0+(p0-o0)*(j+1)/sub
                v += ((w-x)*kf-c*(v-(want-w0)*FPS*(.8 if wing else .5)))*dt; x = x+v*dt
                d = unit(x-o); 
                if abs(grav) == 1: d = clothhit(s, o, d, L, grav)
                elif wing and o[1]+d[1]*L < .05:  # wings lie on the ground, not in it
                    y = np.clip((.05-o[1])/L, -1, 1); h = np.array([d[0], 0, d[2]-.02]); d = unit(h)*np.sqrt(1-y*y)+np.array([0, y, 0])
                nx = o+d*L; v += (nx-x)/dt*.6; x = nx
            state[name] = [x, v, want, p0]
            s.q[i] = s.W[a].inv()*between(s.W[i].apply(rest), x-p0)*s.W[i] ; s.one(name)
        if step >= first: out[k] = [s.q[IX[t[0]]] for t in TRAIL]
    for k, qs in out.items():
        for t, q in zip(TRAIL, qs): poses[k].q[IX[t[0]]] = q
    if loop:
        for t in TRAIL: poses[-1].q[IX[t[0]]] = poses[0].q[IX[t[0]]]
    for s in poses: s.fk()
def clothhit(s, o, d, L, side):
    """The tabard lies on whichever thigh or shin is in front of it, the cloth behind on whichever is behind it."""
    for f in (1., .6):
        p = o+d*L*f; need = -9
        for t in ('-1', '1'):
            for a, b, r in (('hip', 'knee', .15), ('knee', 'foot', .12)):
                A, C = s.p[IX[a+t]], s.p[IX[b+t]]; den = A[1]-C[1]
                k = np.clip((A[1]-p[1])/den, 0, 1) if abs(den) > .02 else .5
                q = A+(C-A)*k; w = max(0, 1-(max(0, abs(q[0]-p[0])-.05)/.17)**2)
                need = max(need, (q[2]*side+r)*w+(-9)*(1-w) if w > .05 else -9)
        if p[2]*side < need and need > -5 and s.p[0][1] > .5: p = np.array([p[0], p[1], need*side]); d = unit(p-o)
    if o[1]+d[1]*L < .03:
        y = np.clip((.03-o[1])/L, -1, 1); h = np.array([d[0], 0, d[2]+.25*side]); d = unit(h)*np.sqrt(1-y*y)+np.array([0, y, 0])
    return d

def bake(clip, mod=None, after=None):
    poses = [solve(clip, i/FPS, mod)[0] for i in range(clip.n)]
    if clip.loop: poses[-1] = solve(clip, 0, mod)[0]
    rolls = list(zip(*(ease(np.unwrap([p.roll[j] for p in poses]), clip.loop) for j in (0, 1)), *(eased([p.roll[j] for p in poses], clip.loop) for j in (2, 3)))); strain.clear()
    poses = [solve(clip, i/FPS, mod, roll=rolls[i])[0] for i in range(clip.n)]
    if clip.loop: poses[-1] = solve(clip, 0, mod, roll=rolls[0])[0]
    for s in poses: s.base = {}
    trail(poses, clip.loop)
    for s in poses: s.o[0, 1] -= .012; s.fk()  # the game's ground is a little uneven: better in it than over it
    clip.poses = poses; clip.strain = dict(strain); return clip
def matrices(s):
    M = np.zeros((len(NAMES), 4, 4)); M[:, 3, 3] = 1
    rot = R.concatenate(s.W).as_matrix(); M[:, :3, :3] = rot; M[:, :3, 3] = s.p-np.einsum('nij,nj->ni', rot, REST); return M
