"""The Pit Lord's mesh and skeleton. Run node art/infernal/forms.mjs first.
Shapes come from the helpers in build.py. What differs is the skeleton: a bending
back, hands, feet, folding wings, a hanging tabard and an axe of its own.
Everything is in game coordinates: +Z forward, +Y up, his right hand at -X.
"""
import json, os, sys
from pathlib import Path
import numpy as np
from math import pi, sin, cos
try: import bpy  # brings mathutils along outside Blender
except ImportError: pass
from mathutils import Vector as V

HERE = Path(__file__).resolve().parents[1]
ROOT = HERE.parents[1]
src = (HERE / 'build.py').read_text()
code = src[src.index('skin, wing, horn'):src.index("start()\nsculpt('powderGoblin'")]
B = {'V': V, 'pi': pi, 'sin': sin, 'cos': cos, 'json': json}
exec(code, B)
B.update(vs=[], uv=[], fs=[], ids=[], rig={}, second=[], mix=[])

J = {}
def joint(name, p, parent=''):
    J[name] = (parent, tuple(float(c) for c in p))
joint('base', (0, .87, 0))
joint('spine', (0, 1.0, -.02), 'base')
joint('chest', (0, 1.19, -.02), 'spine')
joint('neck', (0, 1.5, .01), 'chest')
joint('head', (0, 1.6, .05), 'neck')
joint('office', (0, 1.337, .18), 'chest')
W, GRIP = .381, (-.48, .794, .16)
for s in (-1, 1):
    t = str(s)
    joint('hip'+t, (s*W*.49, .872, 0), 'base')
    joint('knee'+t, (s*W*.58, .478, .052), 'hip'+t)
    joint('foot'+t, (s*.222, .118, .01), 'knee'+t)
    joint('toe'+t, (s*.224, .05, .17), 'foot'+t)
    joint('clav'+t, (s*.09, 1.43, -.01), 'chest')
    joint('pad'+t, (s*.33, 1.4, 0), 'clav'+t)
    joint('arm'+t, (s*W*.91, 1.396, 0), 'clav'+t)
    joint('elbow'+t, (s*W*1.23, 1.063, .025), 'arm'+t)
    joint('hand'+t, (s*.477, .87, .115), 'elbow'+t)
joint('propAxe', GRIP, 'hand-1')
for i, y in enumerate((.94, .67, .4)):
    joint('tab'+str(i), (0, y, .245 + .049*(.94-y)/.81), 'tab'+str(i-1) if i else 'base')
SPAN, HIGH = 1.45, 1.083
def wp(s, x, y, z): return np.array((x*s*SPAN, 1.38+y*HIGH, z))
FINGERS = [(.38,-.58,-.36),(.69,-.43,-.56),(.91,-.34,-.65),(1,.05,-.71),(.85,.52,-.51)]
def wingpoints(s):
    return dict(root=wp(s,.14,0,-.1), elbow=wp(s,.38,.44,-.23), peak=wp(s,.56,.77,-.38), spike=wp(s,.51,.95,-.36), tips=[wp(s,*f) for f in FINGERS])
for s in (-1, 1):
    t, w = str(s), wingpoints(s)
    joint('wing'+t, w['root'], 'chest')
    joint('wingE'+t, w['elbow'], 'wing'+t)
    joint('wingW'+t, w['peak'], 'wingE'+t)
    for i, tip in enumerate(w['tips']):
        joint(f'f{i}{t}', w['peak'], 'wingW'+t)
        joint(f'g{i}{t}', w['peak']+(tip-w['peak'])*.5+np.array((s*.05,.06,0)), f'f{i}{t}')
NAMES = list(J)
IX = {n: i for i, n in enumerate(NAMES)}
PARENT = np.array([IX.get(J[n][0], -1) for n in NAMES])
REST = np.array([J[n][1] for n in NAMES])

weights = []
def part(f, w):
    """Runs a shape helper and weighs what it made: a joint, or a function of the point."""
    B['bone'] = 0
    n = len(B['vs'])
    f()
    for x, y, z in B['vs'][n:]:
        p = (x, z, -y)
        weights.append({w: 1.} if isinstance(w, str) else w(*p))
def ramp(x, a, b):
    t = min(1, max(0, (x-a)/(b-a)))
    return t*t*(3-2*t)
def torso(x, y, z):
    a, b, c = ramp(y, .9, 1.08), ramp(y, 1.06, 1.28), ramp(y, 1.47, 1.6)
    return {'base': 1-a, 'spine': a*(1-b), 'chest': a*b*(1-c), 'neck': a*b*c}
def prune(w):
    w = sorted(((k, v) for k, v in w.items() if v > .004), key=lambda a: -a[1])[:4]
    n = sum(v for _, v in w)
    return {k: v/n for k, v in w}

def body():
    data = json.loads((ROOT / 'build/infernal/orc.json').read_text())
    tags = ['T', 'T', 'arm-1', 'elbow-1', 'hip-1', 'knee-1', 'arm1', 'elbow1', 'hip1', 'knee1', 'elbow-1', 'elbow1', 'elbow-1', 'elbow1']
    first = len(B['vs'])
    P = np.array(data['p']).reshape(-1, 3); U = np.array(data['uv']).reshape(-1, 2)
    BN = np.array(data['bones']).reshape(-1, 4); BW = np.array(data['blend']).reshape(-1, 4)/255
    for (x, y, z), (u, v), bn, bw in zip(P, U, BN, BW):
        w = {}
        for b, k in zip(bn, bw): w[tags[b]] = w.get(tags[b], 0)+k
        arm = sum(k for n, k in w.items() if n[:3] in ('arm', 'elb'))
        k = min(1, max(0, (.75-y)/.25))*arm
        x = x*(W/.145)*(1-k*.365); y = y*1.87-k*.158; z = z*2.02*1.17
        t = min(1, max(0, (y-1.46)/.16))
        x *= 1-.81*t; z *= 1-.78*t; y -= .23*t
        out = {}
        def add(n, k): out[n] = out.get(n, 0)+k
        for n, k in w.items():
            if n == 'T':
                for m, q in torso(x, y, z).items(): add(m, q*k)
            elif n.startswith('elbow'):
                h = 1-ramp(y, .83, .9); add(n, k*(1-h)); add(n.replace('elbow', 'hand'), k*h)
            elif n.startswith('knee'):
                h = 1-ramp(y, .1, .19); q = h*ramp(z, .13, .21)
                add(n, k*(1-h)); add(n.replace('knee', 'foot'), k*(h-q)); add(n.replace('knee', 'toe'), k*q)
            elif n.startswith('arm'):
                h = ramp(y, 1.36, 1.5)*(1-ramp(abs(x), .3, .42))*.7
                add(n, k*(1-h)); add(n.replace('arm', 'clav'), k*h)
            else: add(n, k)
        B['vs'].append((x, -z, y)); B['uv'].append((.5+(1+u)*.25, 1-v*.25)); weights.append(out)
    ii = data['idx']
    B['fs'].extend(tuple(first+j for j in ii[t:t+3]) for t in range(0, len(ii), 3))
g = B
plate, iron, bronze, gold, seal, trim, hide, fire, king, wing, horn, fur = (g[k] for k in 'plate iron bronze gold seal trim hide fire king wing horn fur'.split())
sweep, ball, pole, disc, quad = (g[k] for k in ('sweep', 'ball', 'pole', 'disc', 'quad'))
body()
for s in (-1, 1):
    t = str(s); x = s*.206; w = .131
    part(lambda: sweep(plate, [(x,.13,.013,w*.77,w*.82),(x,.26,.022,w*.92,w),(x,.47,.054,w*.99,w*.96),(x,.515,.052,w*.76,w*.89)], 12), 'knee'+t)
    part(lambda: pole(bronze, (x,.395,.043), (x,.436,.05), w*1.09, n=12), 'knee'+t)
    part(lambda: ball(iron, x,.098,.096,w*1.11,.106,w*1.62, n=12), lambda x, y, z: {'toe'+t: ramp(z,.13,.21), 'foot'+t: 1-ramp(z,.13,.21)})
    part(lambda: ball(plate, x,.474,w*.92,w*.81,w*.78,w*.48), 'knee'+t)
    X, Y, Z, r = s*.48, .794, .16, .096
    part(lambda: ball(iron, X, Y, Z, r, r*1.13, r), 'hand'+t)
    for k in (-1, 0, 1): part(lambda: ball(iron, X+s*.02, Y+k*r*.49, Z+r*.64, r*.84, r*.34, r*.48, n=7), 'hand'+t)
    part(lambda: pole(bronze, (X,Y+r*.89,Z-.03), (X,Y+r*1.24,Z-.057), r*1.12, r*1.22, n=10), 'elbow'+t)
    part(lambda: ball(plate, .387*s,1.443,0,.17,.16,.204, n=12), 'pad'+t)
    part(lambda: pole(gold, (.387*s,1.401,0), (.387*s,1.438,0), .199,.21, 12), 'pad'+t)
part(lambda: sweep(plate, [(0,.965,0,.253,.192),(0,1.04,.002,.262,.21),(0,1.114,.005,.286,.239),(0,1.25,.008,.335,.256),(0,1.381,.011,.379,.266),(0,1.521,.017,.308,.181)], 16),
     lambda x, y, z: {'spine': 1-ramp(y,1.0,1.25), 'chest': ramp(y,1.0,1.25)})
part(lambda: pole(bronze, (0,.916,0), (0,1,0), .277,.27, n=14), 'base')
part(lambda: disc(seal, 0,.946,.291,.082,.08), 'base')

def tabard():
    n = 10; base = len(B['vs'])
    for i in range(n+1):
        k = i/n
        for j in range(5):
            u = j/4; half = .148+(.112-.148)*k
            g['vert'](trim, ((u*2-1)*half, .946-.813*k, .241+.049*k-.018*(2*u-1)**2), u, k)
    for i in range(n):
        for j in range(4):
            a = base+i*5+j; B['fs'].append((a, a+5, a+6, a+1))
def hang(x, y, z):
    a, b = ramp(y, .6, .74), ramp(y, .33, .47)
    return {'tab0': a, 'tab1': (1-a)*b, 'tab2': (1-a)*(1-b)}
part(tabard, hang)
for s in (-1, 1):
    part(lambda: sweep(gold, [(.302*s,1.337,.18,.071),(.236*s,1.145,.256,.052),(.059*s,1.226,.34,.049),(.037*s,1.374,.33,.025)]), 'office')
    part(lambda: ball(gold, s*.031,1.329,.332,.034,.091,.048), 'office')

# The head as the shared face helper makes it, all on one joint.
g['joint'] = lambda *a, **k: None
part(lambda: g['face'](king, .191, 1.726, .083, .251, False), 'head')
part(lambda: g['horns'](1.781, .021, .277, .357), 'head')
part(lambda: sweep(gold, [(-.376,2.03,-.043,.032),(-.215,2.165,-.06,.034),(0,2.195,-.06,.035),(.215,2.165,-.06,.034),(.376,2.03,-.043,.032)]), 'head')
for i in range(5):
    x = (i-2)*.111
    part(lambda: pole(gold, (x,1.958,-.06), (x,2.26-abs(x)*.31,-.06), .029,.002), 'head')

x = GRIP[0]
part(lambda: pole(hide, (x,.076,.16), (x,1.682,.16), .039), 'propAxe')
part(lambda: pole(gold, (x,1.327,.16), (x,1.709,.16), .054), 'propAxe')
part(lambda: pole(bronze, (x,1.567,.085), (x,1.567,.405), .121,.162, 10), 'propAxe')
part(lambda: disc(seal, x,1.567,.41,.154,.156), 'propAxe')
part(lambda: sweep(iron, [(x,1.355,-.313,.003),(x,1.489,-.194,.11),(x,1.572,.006,.156),(x,1.756,-.135,.111),(x,1.937,-.212,.005)], 9,.48), 'propAxe')
part(lambda: sweep(fire, [(x,1.355,-.313,.009),(x,1.532,-.229,.028),(x,1.756,-.194,.025),(x,1.937,-.212,.005)]), 'propAxe')

# Wings: a jointed spar, five fingers that spread from its peak, and skin that is
# shared out between the two fingers it hangs from.
for s in (-1, 1):
    t, w = str(s), wingpoints(s)
    root, elb, peak, spike, tips = (w[k] for k in ('root', 'elbow', 'peak', 'spike', 'tips'))
    spar = peak-root
    def along(p): return float(np.dot(np.array(p)-root, spar)/np.dot(spar, spar))
    def sparw(x, y, z):
        k = ramp(along((x,y,z)), .36, .56); return {'wing'+t: 1-k, 'wingE'+t: k}
    mid1, mid2 = (root+elb)/2+np.array((s*-.01,.03,0)), (elb+peak)/2
    part(lambda: sweep(wing, [(*root,.082),(*mid1,.074),(*elb,.07),(*mid2,.062),(*peak,.06),(*spike,.006)]), sparw)
    bend = [np.array((s*.07,.09,0)) for _ in tips]
    def rib(i, v):  # the finger's own line, which the skin follows
        a, b = peak, tips[i]
        return a+(b-a)*v+bend[i]*4*v*(1-v)*.8
    for i, tip in enumerate(tips):
        L = lambda x, y, z, i=i, tip=tip: (lambda k: {f'f{i}{t}': 1-k, f'g{i}{t}': k})(ramp(float(np.dot(np.array((x,y,z))-peak, tip-peak)/np.dot(tip-peak, tip-peak)), .4, .6))
        part(lambda: sweep(wing, [(*rib(i,k), r) for k, r in ((0,.047),(.3,.036),(.5,.029),(.75,.02),(1,.008))], 6), L)
    nu, nv = 5, 7
    for i in range(5):
        base = len(B['vs'])
        for a in range(nv+1):
            v = a/nv
            for b in range(nu+1):
                u = b/nu
                left = peak+(root-peak)*v if i == 0 else rib(i-1, v)
                right = rib(i, v)
                p = left+(right-left)*u+np.array((0,.15*HIGH,-.03))*4*u*(1-u)*v**2+np.array((0,0,-.07))*4*u*(1-u)*sin(pi*v*.8)
                g['vert'](wing, tuple(p), u, v)
                k = ramp(v, .4, .6)
                if i == 0:
                    q = ramp(1-v, .36, .56); lw = {'wing'+t: 1-q, 'wingE'+t: q}
                else: lw = {f'f{i-1}{t}': 1-k, f'g{i-1}{t}': k}
                m = {n: c*(1-u) for n, c in lw.items()}
                for n, c in ((f'f{i}{t}', 1-k), (f'g{i}{t}', k)): m[n] = m.get(n, 0)+c*u
                weights.append(m)
        for a in range(nv):
            for b in range(nu):
                q = base+a*(nu+1)+b; B['fs'].append((q, q+nu+1, q+nu+2, q+1))

def mesh():
    P = np.array(B['vs'], float); P = np.stack([P[:,0], P[:,2], -P[:,1]], 1)
    T = np.array([(f[0], f[i], f[i+1]) for f in B['fs'] for i in range(1, len(f)-1)], np.uint32)
    U = np.array(B['uv'], float); U[:,1] = 1-U[:,1]
    n = np.cross(P[T[:,1]]-P[T[:,0]], P[T[:,2]]-P[T[:,0]])
    N = np.zeros_like(P)
    # Seams share a place, not a vertex: let their normals agree.
    _, key = np.unique(np.round(P, 5), axis=0, return_inverse=True); key = key.reshape(-1)
    S = np.zeros((key.max()+1, 3))
    for k in range(3): np.add.at(S, key[T[:,k]], n)
    N = S[key]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    keep = np.linalg.norm(n, axis=1) > 1e-10
    bones = np.zeros((len(P), 4), int); blend = np.zeros((len(P), 4))
    for i, w in enumerate(weights):
        for k, (name, v) in enumerate(prune(w).items()): bones[i,k] = IX[name]; blend[i,k] = v
    return dict(p=P, n=N, uv=U, idx=T[keep], bones=bones, blend=blend)
