"""Blender 5.2, offline. Fits the dog's or the bear's skeleton to its still mesh and
works out the skin weights. pack-beasts.mjs runs this and builds the game file:
    node scripts/pack-beasts.mjs dog /path/to/hunting-dog.glb
Joints are written x (left), height, z (forward), in metres at game size. Both animals
have the same 32 joints, so one solver (src/game/view/beastRig.ts) moves them both.
"""
import json
import sys
import bpy
import numpy as np
from mathutils import Vector

kind, source, dest = sys.argv[sys.argv.index('--')+1:]
raw = json.load(open(source))
P = np.array(raw['p'], float).reshape(-1, 3)
F = np.array(raw['i']).reshape(-1, 3)
dog = kind == 'dog'
# The dog was measured on a grid where it is 1.6 long, then brought to the size of the old one.
GRID, SHIFT = (.9375, -.05) if dog else (1, 0)

trunk = {
    'pelvis': [(0, .565, -.21), None], 'spine1': [(0, .585, -.08), 'pelvis'], 'spine2': [(0, .58, .06), 'spine1'],
    'chest': [(0, .55, .21), 'spine2'], 'neck1': [(0, .56, .42), 'chest'], 'neck2': [(0, .59, .51), 'neck1'],
    'head': [(0, .625, .6), 'neck2'], 'jaw': [(0, .545, .655), 'head'], 'earL': [(.1, .715, .625), 'head'], 'earR': [(-.1, .715, .625), 'head'],
    'tail1': [(0, .6, -.33), 'pelvis'], 'tail2': [(0, .535, -.44), 'tail1'], 'tail3': [(0, .425, -.53), 'tail2'], 'tail4': [(0, .365, -.65), 'tail3'],
} if dog else {
    'pelvis': [(0, 1.06, -.74), None], 'spine1': [(0, 1.12, -.5), 'pelvis'], 'spine2': [(0, 1.12, -.22), 'spine1'],
    'chest': [(0, 1.06, .08), 'spine2'], 'neck1': [(0, 1.12, .4), 'chest'], 'neck2': [(0, 1.15, .58), 'neck1'],
    'head': [(0, 1.18, .76), 'neck2'], 'jaw': [(0, 1.0, .84), 'head'], 'earL': [(.24, 1.33, .79), 'head'], 'earR': [(-.24, 1.33, .79), 'head'],
    'tail1': [(0, 1.18, -1.09), 'pelvis'], 'tail2': [(0, 1.09, -1.15), 'tail1'], 'tail3': [(0, 1.0, -1.19), 'tail2'], 'tail4': [(0, .92, -1.21), 'tail3'],
}
legs = {  # shoulder blade, shoulder, elbow, wrist, ball of the paw, toe; then hip, knee, hock, ball, toe
    'arm': [(.075, .655, .32), (.13, .475, .445), (.172, .345, .335), (.205, .105, .47), (.228, .03, .54), (.245, .015, .6)],
    'leg': [(.085, .53, -.25), (.14, .335, -.175), (.148, .19, -.36), (.2, .03, -.31), (.225, .015, -.25)],
} if dog else {
    'arm': [(.14, 1.36, .12), (.27, .98, .32), (.3, .66, .11), (.285, .15, .19), (.28, .05, .34), (.28, .03, .47)],
    'leg': [(.2, .98, -.8), (.29, .58, -.71), (.28, .15, -.95), (.28, .05, -.75), (.28, .03, -.63)],
}
NAMES = {'arm': ['blade', 'upper', 'fore', 'paw', 'toes'], 'leg': ['thigh', 'shin', 'hock', 'pad']}
joints = {k: [list(at), parent] for k, (at, parent) in trunk.items()}
ends = {'pelvis': 'spine1', 'spine1': 'spine2', 'spine2': 'chest', 'chest': 'neck1', 'neck1': 'neck2', 'neck2': 'head',
        'tail1': 'tail2', 'tail2': 'tail3', 'tail3': 'tail4'}
tails = {k: joints[v][0] for k, v in ends.items()}
tails['head'] = (0, .6, .78) if dog else (0, 1.06, 1.17)
tails['jaw'] = (0, .475, .74) if dog else (0, .95, 1.12)
tails['tail4'] = (0, .38, -.79) if dog else (0, .87, -1.21)
for s, d in (('L', 1), ('R', -1)):
    tails['ear'+s] = (d*.215, .675, .625) if dog else (d*.32, 1.4, .8)
    for limb, chain in legs.items():
        parent = 'chest' if limb == 'arm' else 'pelvis'
        for name, a, b in zip(NAMES[limb], chain, chain[1:]):
            joints[name+s] = [[a[0]*d, a[1], a[2]], parent]
            tails[name+s] = (b[0]*d, b[1], b[2])
            parent = name+s
order = list(joints)

# UV seams split corners. Weigh each place once.
keys, first, inv = np.unique(np.round(P*(20000 if dog else 8000)).astype(int), axis=0, return_index=True, return_inverse=True)
inv = inv.ravel()
if dog:
    P = P*1.6
V = P[first]
tris = inv[F]
tris = tris[(tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 2] != tris[:, 0])]

bpy.ops.wm.read_factory_settings(use_empty=True)
UP = 10 if dog else 5  # the heat solver works in single precision and likes a bigger model
xyz = lambda p: Vector((p[0], -p[2], p[1]))*UP
data = bpy.data.meshes.new(kind)
data.from_pydata([xyz(v) for v in V], [], tris.tolist())
body = bpy.data.objects.new(kind, data)
bpy.context.scene.collection.objects.link(body)
bones = bpy.data.armatures.new('Rig')
rig = bpy.data.objects.new('Rig', bones)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name in order:
    at, parent = joints[name]
    b = bones.edit_bones.new(name)
    b.head, b.tail = xyz(at), xyz(tails[name])
    if parent:
        b.parent = bones.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
body.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
W = np.zeros((len(V), len(order)))
group = {g.index: order.index(g.name) for g in body.vertex_groups}
for v in data.vertices:
    for g in v.groups:
        W[v.index, group[g.group]] = g.weight
assert (W.sum(1) > .01).mean() > .97, 'The heat solver missed part of the skin'

col = order.index
x, h, z = V.T
def ss(t, a, b):
    u = np.clip((t-a)/(b-a), 0, 1)
    return u*u*(3-2*u)
# A leg never pulls on the other side of the body.
for s, d in (('L', 1), ('R', -1)):
    for name in order:
        if name[-1] == s and name[:-1] in NAMES['arm']+NAMES['leg']+['ear']:
            W[:, col(name)] *= ss(x*d, -.012, .03) if dog else ss(x*d, -.03, .09)
def give(name, share):
    W[:] = W*(1-share[:, None])
    W[:, col(name)] += share
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
if dog:
    # The jaw drops from the hinge. The upper lip, the nose and the skull are one hard piece.
    face = ss(z, .6, .655)
    low = face*(1-ss(h-(.535-.10*(z-.7)), -.018, .012))*ss(z, .615, .69)
    ears = W[:, col('earL')]+W[:, col('earR')]
    give('head', face*(1-ears*ss(np.abs(x), .085, .13)))
    give('jaw', low)
    # The leather keeps its shape: everything between its two edges rides on one joint.
    along = z-(.455+(.70-h)*.42)  # metres in front of its back edge, which leans forward lower down
    collar = ss(along, -.022, .0)*(1-ss(along, .062, .085))*ss(z, .43, .45)*(1-face)
    give('neck2', collar)
else:
    skull = ss(z, .62, .86)
    ears = W[:, col('earL')]+W[:, col('earR')]
    give('head', skull*(1-ears*.8))
    give('jaw', ss(z, .87, 1.12)*(1-ss(h, .89, .968)))
hard = np.maximum(W[:, col('head')], W[:, col('neck2')]*(collar if dog else 0))

# Let bends spread a little over the skin, but only through the skin, never across a gap.
edges = np.unique(np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), axis=1), axis=0)
count = np.bincount(edges.ravel(), minlength=len(V))[:, None]
for _ in range(6 if dog else 3):
    near = np.zeros_like(W)
    np.add.at(near, edges[:, 0], W[edges[:, 1]])
    np.add.at(near, edges[:, 1], W[edges[:, 0]])
    keep = np.maximum(.5, hard**4)[:, None]
    W = W*keep+near/count*(1-keep)
top = np.argsort(-W, axis=1)[:, :4]
w4 = np.take_along_axis(W, top, 1)
w4 /= w4.sum(1, keepdims=True)
place = lambda p: [round(p[0]*GRID, 5), round(p[1]*GRID, 5), round(p[2]*GRID+SHIFT, 5)]
out = {'grid': GRID*(1.6 if dog else 1), 'shift': SHIFT, 'joints': order, 'parents': [order.index(joints[n][1]) if joints[n][1] else -1 for n in order],
       'rest': [c for n in order for c in place(joints[n][0])], 'tips': [c for n in order for c in place(tails[n])],
       'skin': top[inv].ravel().tolist(), 'weight': w4[inv].round(5).ravel().tolist()}
json.dump(out, open(dest, 'w'))
print(kind, len(V), 'places', len(order), 'joints')
