"""Blender 5.2, offline. The Dornak and the zombie bear were modelled in mid step with a bent back.
This finds the skeleton in that stance, works out the skin weights, and then brings the body to a
straight, square stand, which becomes the rest shape. pack-beasts.mjs runs it:
    node scripts/pack-beasts.mjs dornak /path/to/dornak.glb
Joints are written x (left), height, z (forward) on the source model, which is 1 long. They carry the
same 32 names as the dog's and the bear's, so one solver (src/game/view/beastRig.ts) moves all four.
"""
import json
import sys
import bpy
import numpy as np
from mathutils import Vector

kind, source, dest = sys.argv[sys.argv.index('--')+1:]
raw = json.load(open(source))
P = np.array(raw['p'], float).reshape(-1, 3)
N = np.array(raw['n'], float).reshape(-1, 3)
UV = np.array(raw['uv'], float).reshape(-1, 2)
F = np.array(raw['i']).reshape(-1, 3)
dornak = kind == 'dornak'
SIZE = 7 if dornak else 2.5

# The middle of the body, seen from above: z, x
MIDDLE = np.array([(-.5, .048), (-.3, .049), (-.2, .04), (-.1, .02), (0, .004), (.1, -.01), (.2, -.022), (.3, -.036), (.42, -.034), (.5, .008)] if dornak else
                  [(-.5, -.056), (-.35, -.038), (-.25, -.012), (-.15, .02), (-.05, .055), (.05, .072), (.15, .082), (.25, .085), (.33, .055), (.375, .03), (.425, -.01), (.5, -.085)])
mid = lambda z: float(np.interp(z, *MIDDLE.T))
# height and z along the middle
trunk = {'pelvis': (.24, -.1), 'spine1': (.25, -.02), 'spine2': (.25, .07), 'chest': (.235, .17), 'neck1': (.245, .27), 'neck2': (.245, .32), 'head': (.24, .365), 'nose': (.19, .45),
         'tail1': (.25, -.19), 'tail2': (.21, -.27), 'tail3': (.15, -.345), 'tail4': (.107, -.42), 'tip': (.12, -.495)} if dornak else \
        {'pelvis': (.42, -.3), 'spine1': (.44, -.2), 'spine2': (.44, -.08), 'chest': (.42, .05), 'neck1': (.42, .2), 'neck2': (.4, .27), 'head': (.385, .33), 'nose': (.31, .485),
         'tail1': (.47, -.41), 'tail2': (.44, -.45), 'tail3': (.41, -.47), 'tail4': (.38, -.48), 'tip': (.35, -.488)}
S = {k: np.array((mid(z), h, z)) for k, (h, z) in trunk.items()}
PARENT = {'pelvis': None, 'spine1': 'pelvis', 'spine2': 'spine1', 'chest': 'spine2', 'neck1': 'chest', 'neck2': 'neck1', 'head': 'neck2', 'nose': 'head',
          'tail1': 'pelvis', 'tail2': 'tail1', 'tail3': 'tail2', 'tail4': 'tail3', 'tip': 'tail4'}
# The snout of the Dornak hangs where the others have a jaw.
S['jaw'], S['chin'] = (np.array(v) for v in (((-.018, .185, .425), (.01, .15, .495)) if dornak else ((.03, .3, .36), (-.045, .235, .43))))
EARS = {'L': ((.035, .265, .335), (.045, .3, .33)), 'R': ((-.1, .265, .335), (-.115, .285, .335))} if dornak else {'L': ((.04, .43, .41), (.045, .475, .42)), 'R': ((-.075, .43, .32), (-.105, .455, .32))}
# shoulder blade, shoulder, elbow, wrist, ball, toe; hip, knee, hock, ball, toe
LIMB = {'armL': [(.05, .3, .17), (.085, .235, .215), (.105, .14, .19), (.105, .06, .285), (.11, .02, .32), (.115, .01, .365)],
        'armR': [(-.09, .3, .17), (-.13, .235, .205), (-.145, .14, .18), (-.135, .06, .27), (-.135, .02, .305), (-.135, .01, .345)],
        'legL': [(.085, .22, -.08), (.1, .14, -.06), (.1, .06, -.14), (.103, .02, -.12), (.103, .01, -.085)],
        'legR': [(-.07, .22, -.06), (-.068, .14, -.03), (-.065, .06, -.095), (-.065, .02, -.075), (-.065, .01, -.035)]} if dornak else \
       {'armL': [(.17, .5, .11), (.2, .37, .19), (.215, .22, .13), (.21, .07, .235), (.2, .025, .31), (.195, .02, .365)],
        'armR': [(-.03, .5, .03), (-.085, .37, .09), (-.13, .22, .01), (-.13, .07, .045), (-.127, .025, .115), (-.125, .02, .165)],
        'legL': [(.13, .36, -.25), (.18, .22, -.19), (.19, .07, -.265), (.215, .025, -.2), (.22, .02, -.145)],
        'legR': [(-.17, .36, -.35), (-.215, .21, -.32), (-.22, .07, -.415), (-.235, .025, -.35), (-.24, .02, -.29)]}
NAMES = {'arm': ['blade', 'upper', 'fore', 'paw', 'toes'], 'leg': ['thigh', 'shin', 'hock', 'pad']}

tail_of = {'pelvis': 'spine1', 'spine1': 'spine2', 'spine2': 'chest', 'chest': 'neck1', 'neck1': 'neck2', 'neck2': 'head', 'head': 'nose', 'jaw': 'chin', 'tail1': 'tail2', 'tail2': 'tail3', 'tail3': 'tail4', 'tail4': 'tip'}
order, parents, head, tip = [], {}, {}, {}
def joint(name, parent, a, b):
    order.append(name); parents[name] = parent; head[name] = np.array(a, float); tip[name] = np.array(b, float)
for k in ['pelvis', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'head', 'jaw']:
    joint(k, 'head' if k == 'jaw' else PARENT[k], S[k], S[tail_of[k]])
for s in 'LR':
    joint('ear'+s, 'head', *EARS[s])
for k in ['tail1', 'tail2', 'tail3', 'tail4']:
    joint(k, PARENT[k], S[k], S[tail_of[k]])
for s in 'LR':
    for limb in NAMES:
        up = 'chest' if limb == 'arm' else 'pelvis'
        for name, a, b in zip(NAMES[limb], LIMB[limb+s], LIMB[limb+s][1:]):
            joint(name+s, up, a, b)
            up = name+s
col = order.index

# ---- skin ----
keys, first, inv = np.unique(np.round(P*20000).astype(int), axis=0, return_index=True, return_inverse=True)
inv = inv.ravel()
V = P[first]
tris = inv[F]
tris = tris[(tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 2] != tris[:, 0])]
bpy.ops.wm.read_factory_settings(use_empty=True)
xyz = lambda p: Vector((p[0], -p[2], p[1]))*10  # the heat solver works in single precision and likes a bigger model
def mesh(name, verts, faces):
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(v) for v in verts], [], faces.tolist())
    o = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(o)
    return o
body = mesh(kind, V, tris)
bones = bpy.data.armatures.new('Rig')
rig = bpy.data.objects.new('Rig', bones)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name in order:
    b = bones.edit_bones.new(name)
    b.head, b.tail = xyz(head[name]), xyz(tip[name])
    if parents[name]:
        b.parent = bones.edit_bones[parents[name]]
bpy.ops.object.mode_set(mode='OBJECT')
body.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
W = np.zeros((len(V), len(order)))
group = {g.index: col(g.name) for g in body.vertex_groups}
for v in body.data.vertices:
    for g in v.groups:
        W[v.index, group[g.group]] = g.weight
found = W.sum(1) > .01
print('skin found', round(found.mean(), 4))
assert found.mean() > .97, 'The heat solver missed part of the skin'
for i in np.where(~found)[0]:
    W[i] = W[np.where(found)[0][np.argmin(((V[found]-V[i])**2).sum(1))]]

def ss(t, a, b):
    u = np.clip((t-a)/(b-a), 0, 1)
    return u*u*(3-2*u)
x, h, z = V.T
off = x-np.interp(z, *MIDDLE.T)
for s, d in (('L', 1), ('R', -1)):  # a leg never pulls on the other side of the body
    for name in order:
        if name[-1] == s and name[:-1] in NAMES['arm']+NAMES['leg']:
            W[:, col(name)] *= ss(off*d, -.004, .035)
def give(name, share):
    W[:] = W*(1-share[:, None])
    W[:, col(name)] += share
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
ears = np.minimum(1, W[:, col('earL')]+W[:, col('earR')])
if dornak:
    # Skull, tusks and brow plate are one hard piece. The snout bends off the end of it.
    # The forefoot it had put forward stands right below, and is no part of either.
    skull = ss(z, .335, .375)*ss(h, .07, .1)
    give('head', skull*(1-ears*.8))
    give('jaw', ss(z+(.2-h)*.25, .43, .478)*ss(h, .07, .1))
    # The saddle keeps its shape across the back.
    saddle = ss(z, -.03, .0)*(1-ss(z, .14, .18))*ss(h, .24, .3)
    give('spine2', saddle*.85)
else:
    f = S['nose']-S['head']
    f = np.array((f[0], 0, f[2]))/np.hypot(f[0], f[2])
    along = (x-S['head'][0])*f[0]+(z-S['head'][2])*f[2]
    give('head', ss(along, -.015, .045)*(1-ears*.7)*ss(h, .2, .24))
    give('jaw', ss(along, .035, .085)*(1-ss(h, .272, .292)))
hard = np.maximum(W[:, col('head')], W[:, col('spine2')]*(h > .3) if dornak else 0)
edges = np.unique(np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), axis=1), axis=0)
count = np.maximum(np.bincount(edges.ravel(), minlength=len(V)), 1)[:, None]
for _ in range(5):
    near = np.zeros_like(W)
    np.add.at(near, edges[:, 0], W[edges[:, 1]])
    np.add.at(near, edges[:, 1], W[edges[:, 0]])
    keep = np.maximum(.5, hard**4)[:, None]
    W = W*keep+near/count*(1-keep)

# ---- a straight, square stand ----
FLIP = np.array((-1, 1, 1))
T, U = {}, {}  # joints and tips in the new stance
def length(a, b):
    return np.hypot(b[0]-a[0], b[2]-a[2])*np.sign(b[2]-a[2])
T['pelvis'] = np.array((0, head['pelvis'][1], head['pelvis'][2]))
for k in order:
    p = parents[k]
    if k[:-1] in NAMES['arm']+NAMES['leg']+['ear'] or k in ('pelvis', 'jaw'):
        continue
    T[k] = np.array((0, head[k][1], T[p][2]+length(head[p], head[k])))
for k in order:
    if k in T and k not in ('head',):
        U[k] = np.array((0, tip[k][1], T[k][2]+length(head[k], tip[k])))
U['head'] = np.array((0, tip['head'][1], T['head'][2]+length(head['head'], tip['head'])))
def spin(a, b):
    """The shortest turn from one direction to another."""
    a, b = a/np.linalg.norm(a), b/np.linalg.norm(b)
    c = np.cross(a, b)
    K = np.array(((0, -c[2], c[1]), (c[2], 0, -c[0]), (-c[1], c[0], 0)))
    return np.eye(3)+K+K@K/(1+a@b)
R = {k: spin(tip[k]-head[k], U[k]-T[k]) for k in U}
R['jaw'] = R['head']
T['jaw'] = T['head']+R['head']@(head['jaw']-head['head'])
U['jaw'] = T['jaw']+R['head']@(tip['jaw']-head['jaw'])
T['jaw'][0] = U['jaw'][0] = 0
for limb in NAMES:
    up = 'chest' if limb == 'arm' else 'pelvis'
    chains = {s: [head[n+s] for n in NAMES[limb]]+[tip[NAMES[limb][-1]+s]] for s in 'LR'}
    roots = {s: R[up]@(chains[s][0]-head[up]) for s in 'LR'}
    # Halfway between the leg that is ahead and the leg that is behind.
    at = [T[up]+(roots['L']+roots['R']*FLIP)/2]
    for i in range(len(chains['L'])-1):
        at.append(at[-1]+((chains['L'][i+1]-chains['L'][i])+(chains['R'][i+1]-chains['R'][i])*FLIP)/2)
    for i, n in enumerate(NAMES[limb]):
        for s, m in (('L', np.ones(3)), ('R', FLIP)):
            T[n+s], U[n+s] = at[i]*m, at[i+1]*m
            R[n+s] = spin(tip[n+s]-head[n+s], U[n+s]-T[n+s])
            if n in ('paw', 'toes', 'hock', 'pad'):  # soles stay flat: only the heading may change
                a, b = tip[n+s]-head[n+s], U[n+s]-T[n+s]
                R[n+s] = spin(np.array((a[0], 0, a[2])), np.array((b[0], 0, b[2])))
for s in 'LR':
    R['ear'+s] = R['head']
    T['ear'+s] = T['head']+R['head']@(head['ear'+s]-head['head'])
    U['ear'+s] = T['ear'+s]+R['head']@(tip['ear'+s]-head['ear'+s])

top = np.argsort(-W, axis=1)[:, :4]
w4 = np.take_along_axis(W, top, 1)
w4 /= w4.sum(1, keepdims=True)
skin, weight = top[inv], w4[inv]
def move(p, n):
    q, m = np.zeros_like(p), np.zeros_like(n)
    for k in range(4):
        for j, name in enumerate(order):
            on = skin[:, k] == j
            if on.any():
                w = weight[on, k][:, None]
                q[on] += w*(T[name]+(p[on]-head[name])@R[name].T)
                m[on] += w*(n[on]@R[name].T)
    return q, m/np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
Q, M = move(P, N)

extra = {}
if dornak:
    # The platform sits crooked. Cut it off along its own floor, level it, centre it and give it room for a crew.
    A, BX, BZ = .3795, -.275, -.235
    height = P[:, 1]-(A+BX*P[:, 0]+BZ*P[:, 2])
    up = np.array((-BX, 1, -BZ))/np.linalg.norm((BX, 1, BZ))
    level = spin(up, np.array((0., 1, 0)))
    c = np.array((.024, 0, .122))
    c[1] = A+BX*c[0]+BZ*c[2]
    local = (P-c)@level.T
    box = (np.abs(local[:, 0]) < .098) & (np.abs(local[:, 2]) < .105) & (height > -.001)
    # its sides are the edges of the smallest box round it
    pts = local[box][:, [0, 2]]
    best = min(np.linspace(-.3, .3, 121), key=lambda t: np.ptp(pts@np.array((np.cos(t), -np.sin(t))))*np.ptp(pts@np.array((np.sin(t), np.cos(t)))))
    ca, sa = np.cos(best), np.sin(best)
    square = np.array(((ca, 0, -sa), (0, 1, 0), (sa, 0, ca)))
    local = local@square.T
    # the mane grows into the front of it
    lo, hi = local[box].min(0), local[box].max(0)
    hi[2] = lo[2]+(hi[2]-lo[2])*.885
    box &= local[:, 2] < hi[2]
    def shells(faces):
        """Connected pieces, as one number per corner. Seams split corners, so places count."""
        up = np.arange(len(V))
        def root(i):
            while up[i] != i:
                up[i] = up[up[i]]
                i = up[i]
            return i
        for a, b, d in inv[faces]:
            up[root(a)] = root(b)
            up[root(b)] = root(d)
        return np.array([root(i) for i in range(len(V))])[inv]
    # The cut leaves scraps of the old underside on both parts. Keep the platform and the animal.
    under = (local[:, 0] > lo[0]-.004) & (local[:, 0] < hi[0]+.004) & (local[:, 2] > lo[2]-.02) & (local[:, 2] < hi[2]+.004) & (height > -.022)
    F = F[box[F].all(1) | ~under[F].any(1)]
    for part in (True, False):
        mine = box[F].all(1) == part
        piece = shells(F[mine])[F[:, 0]]
        most = np.bincount(piece[mine]).argmax()
        F = F[~mine | (piece == most)]
    used = np.zeros(len(P), bool)
    used[F] = True
    box &= used
    lo, hi = local[box].min(0), local[box].max(0)
    centre = np.array(((lo[0]+hi[0])/2, 0, (lo[2]+hi[2])/2))
    GROW, SEAT = np.array((1.45, 1.25, 1.45)), np.array((0, .343, T['spine2'][2]+.012))
    Q[box] = (local[box]-centre)*GROW+SEAT
    n = N[box]@level.T@square.T/GROW
    M[box] = n/np.linalg.norm(n, axis=1, keepdims=True)
    skin[box] = [col('spine2'), 0, 0, 0]
    weight[box] = [1, 0, 0, 0]
    half = (hi-lo)/2*GROW
    # Floor boards, for the slab underneath and the two bearers it rests on.
    face = np.where((box[F].all(1)) & (np.abs(M[F][:, :, 1]).min(1) > .97) & (Q[F][:, :, 1].max(1) < SEAT[1]+.045))[0]
    area = np.linalg.norm(np.cross(Q[F[face, 1]]-Q[F[face, 0]], Q[F[face, 2]]-Q[F[face, 0]]), axis=1)
    big = F[face[np.argmax(area)]]
    floor = float(np.median(Q[F[face]][:, :, 1]))
    print('platform', box.sum(), 'corners, turned', round(best, 3), 'half', (half*SIZE).round(2), 'floor', round(floor*SIZE, 3), 'board', area.max())
    # A leather pad over the back closes the cut. It moves with the skin beside it.
    saddle = np.where((P[F][:, :, 1].min(1) > .29) & (P[F][:, :, 2].min(1) > .0) & (P[F][:, :, 2].max(1) < .13) & (P[F][:, :, 0].max(1) < -.05) & ~box[F].any(1))[0]
    area = np.linalg.norm(np.cross(P[F[saddle, 1]]-P[F[saddle, 0]], P[F[saddle, 2]]-P[F[saddle, 0]]), axis=1)
    hide = UV[F[saddle[np.argmax(area)]]]
    back = np.where(~box & used)[0]
    COLS, ROWS = 14, 10
    across, down = np.linspace(-.118, .118, COLS+1), np.linspace(-.035, .272, ROWS+1)
    pad, start = [], len(Q)
    for zz in down:
        for xx in across:
            near = back[(np.abs(Q[back, 0]-xx) < .02) & (np.abs(Q[back, 2]-zz) < .025) & (Q[back, 1] > .2)]
            crown = .335-3.6*xx*xx-.03*max(0, (zz-.2)/.07)**2
            pad.append((xx, max(crown, Q[near, 1].max()+.002 if len(near) else 0) if abs(xx) < .1 and zz < .24 else crown, zz))
    pad = np.array(pad)
    grid = pad.reshape(ROWS+1, COLS+1, 3)
    grid[1:-1, 1:-1, 1] = (grid[1:-1, 1:-1, 1]*2+grid[:-2, 1:-1, 1]+grid[2:, 1:-1, 1]+grid[1:-1, :-2, 1]+grid[1:-1, 2:, 1])/6
    pad = grid.reshape(-1, 3)
    n = np.stack([7.2*pad[:, 0], np.ones(len(pad)), np.zeros(len(pad))], 1)
    beside = [back[np.argmin(((Q[back]-q)**2).sum(1))] for q in pad]
    Q, M = np.vstack([Q, pad]), np.vstack([M, n/np.linalg.norm(n, axis=1, keepdims=True)])
    UV = np.vstack([UV, [hide[(r+c) % 3] for r in range(ROWS+1) for c in range(COLS+1)]])
    skin, weight = np.vstack([skin, skin[beside]]), np.vstack([weight, weight[beside]])
    for r in range(ROWS):
        for c in range(COLS):
            i = start+r*(COLS+1)+c
            F = np.vstack([F, [[i, i+COLS+1, i+COLS+2], [i, i+COLS+2, i+1]]])
    def slab(at, size):
        global Q, M, UV, F, skin, weight
        for axis in range(3):
            for sign in (1, -1):
                a, b = [(1, 2), (2, 0), (0, 1)][axis]
                corner = []
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    p = np.zeros(3); p[axis], p[a], p[b] = sign, u, v
                    corner.append(at+p*size)
                i = len(Q)
                Q = np.vstack([Q, corner])
                m = np.zeros(3); m[axis] = sign
                M = np.vstack([M, np.tile(m, (4, 1))])
                t = UV[big]
                UV = np.vstack([UV, [t[0], t[1], t[2], t[0]+(t[2]-t[1])*.5]]) if sign > 0 else np.vstack([UV, [t[0], t[1], t[2], t[0]]])
                skin = np.vstack([skin, np.tile([col('spine2'), 0, 0, 0], (4, 1))])
                weight = np.vstack([weight, np.tile([1., 0, 0, 0], (4, 1))])
                quad = [[i, i+1, i+2], [i, i+2, i+3]] if sign > 0 else [[i, i+2, i+1], [i, i+3, i+2]]
                F = np.vstack([F, quad])
    slab(SEAT+np.array((0, .002, 0)), np.array((half[0]*.97, .006, half[2]*.97)))
    for d in (-1, 1):
        for e in (-1, 1):
            slab(SEAT+np.array((d*.066, -.022, e*half[2]*.62)), np.array((.011, .024, .012)))
    extra = {'deck': [round(float(v)*SIZE, 4) for v in (*(SEAT*(1, 0, 1)+(0, floor, 0)), half[0], half[2])]}
Q[:, 1] -= np.quantile(Q[np.unique(F), 1], .001)
place = lambda p: [round(float(c)*SIZE, 5) for c in p]
json.dump({'joints': order, 'parents': [col(parents[n]) if parents[n] else -1 for n in order],
           'rest': [c for n in order for c in place(T[n])], 'tips': [c for n in order for c in place(U[n])],
           'skin': skin.ravel().tolist(), 'weight': weight.round(5).ravel().tolist(), 'p': (Q*SIZE).round(5).ravel().tolist(), 'n': M.round(4).ravel().tolist(),
           'uv': UV.round(6).ravel().tolist(), 'i': F.ravel().tolist(), 'extra': extra}, open(dest, 'w'))
print(kind, len(V), 'places', len(order), 'joints', 'size', (np.ptp(Q, axis=0)*SIZE).round(2))
for k in ('thighL', 'upperL', 'toesL', 'padL', 'head'):
    print(k, (T[k]*SIZE).round(3))
