"""The sapper on bones, with every move as a clip: python3 art/sapper/animate.py <folder with the .bvh files named in moves.py> <folder with body.json from body.mjs> <out.glb>   (needs bpy, numpy and scipy 1.15)
Then node scripts/pack-sapper.mjs <out.glb> gives them to the game. In the GLB he faces +z. The pick is a bone and an object of its own."""
import json, os, sys, bpy, numpy as np
from mathutils import Matrix
from scipy.spatial.transform import Rotation as R
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import moves as M, retarget as r
DATA, BODY, OUT = sys.argv[-3:]
C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float) # y up to Blender's z up
NAMES = dict(pelvis='pelvis', spine1='spine', spine2='spine2', chest='chest', neck='neck', head='head')
for s in 'RL': NAMES.update({k + s: v + '_' + s for k, v in dict(clav='clavicle', ua='upperarm', fa='forearm', ha='hand', th='thigh', sh='shin', ft='foot', to='toe').items()})
rest = {s: r.POS[s] + [0, M.TH + M.SH - .01 + M.ANKLE, 0] for s in r.SEGS}; END = {'head': (0, .2, 0), 'haR': (0, -.09, .0), 'haL': (0, -.09, 0), 'toR': (0, 0, .07), 'toL': (0, 0, .07)}
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; scene.render.fps = M.FPS
arm = bpy.data.armatures.new('Sapper'); rig = bpy.data.objects.new('Sapper', arm); scene.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
def bone(name, head, tail, parent=None):
  b = arm.edit_bones.new(name); b.head = C @ head; b.tail = C @ tail
  if parent: b.parent = arm.edit_bones[parent]
kids = {}
for s in r.SEGS: kids.setdefault(r.REST[s][0], []).append(s)
bone('root', np.zeros(3), np.array([0, 0, .2]))
for s in r.SEGS:
  p = r.REST[s][0]; nxt = {'pelvis': 'spine1', 'chest': 'neck'}.get(s) or (kids.get(s) or [None])[0]; tail = rest[nxt] if nxt else rest[s] + END[s]
  bone(NAMES[s], rest[s], tail if np.linalg.norm(tail - rest[s]) > .01 else rest[s] + [0, .1, 0], NAMES[p] if p else 'root')
for s in 'RL': bone('fingers_' + s, rest['ha' + s] + [0, -.045, 0], rest['ha' + s] + [0, -.12, 0], 'hand_' + s)
bone('pick', np.zeros(3), np.array([0, 0, .3]), 'root'); bpy.ops.object.mode_set(mode='OBJECT')

# his body, taken out of the pose it was fitted in and hung on these bones
b = json.load(open(os.path.join(BODY, 'body.json'))); SLOTS = ['chest', 'head', 'uaR', 'faR', 'thR', 'shR', 'uaL', 'faL', 'thL', 'shL', 'faR', 'faL', 'faR', 'faL', 'ftR', 'ftL']; FROM = ['pelvis'] + SLOTS[1:]
at = np.array(b['at']).reshape(-1, 3); ids = np.array(b['bones'], int).reshape(-1, 4); w = np.array(b['blend']).reshape(-1, 4); hung = np.zeros((len(at), 16, 3))
binds = [np.array(x).reshape(4, 4).T for x in b['binds']]; binds += [binds[i] for i in (5, 9)][:16 - len(binds)]; w /= w.sum(1)[:, None]; pos = np.zeros_like(at)
off = {12: 0, 13: 0, 10: -M.FA, 11: -M.FA, 14: 0, 15: 0}; local = [(at @ m[:3, :3].T + m[:3, 3]) for m in binds]
place = lambda i: rest['pelvis'] if i == 0 else rest['sh' + 'RL'[i - 14]] if i > 13 else rest['fa' + 'RL'[i % 2]] + [0, -M.FA - (.045 if i > 11 else 0), 0] if i > 9 else rest[SLOTS[i]]
for i in range(16): pos += (local[i] + place(i)) * (w * (ids == i)).sum(1)[:, None]
mesh = bpy.data.meshes.new('Sapper_Body'); tris = np.array(b['tris']).reshape(-1, 3); mesh.from_pydata([tuple(C @ p) for p in pos], [], tris.tolist()); uv = np.array(b['uv']).reshape(-1, 2); layer = mesh.uv_layers.new(name='UVMap')
layer.data.foreach_set('uv', np.stack([uv[tris.ravel(), 0], 1 - uv[tris.ravel(), 1]], 1).ravel()); mesh.shade_smooth(); body = bpy.data.objects.new('Sapper_Body', mesh); scene.collection.objects.link(body); body.parent = rig; body.modifiers.new('Armature', 'ARMATURE').object = rig
share = {}; ss = lambda x, a, z: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (z - a), 0, 1)); y = pos[:, 1] - rest['pelvis'][1]
for i in range(16):
  k = (w * (ids == i)).sum(1)
  if i: share[NAMES[SLOTS[i]] if i < 10 else ['hand', 'fingers', 'foot'][(i - 10) // 2] + '_' + 'RL'[i % 2]] = k
  else: a = ss(y, .04, .17); c, d = a * ss(y, .17, .31), a * ss(y, .17, .31) * ss(y, .3, .43); share.update(pelvis=k * (1 - a), spine=k * (a - c), spine2=k * (c - d), chest=k * d)
for s, x in share.items():
  g = body.vertex_groups.new(name=s)
  for v in np.flatnonzero(x > .004): g.add([int(v)], float(x[v]), 'REPLACE')
def paint(name, color=None, image=None, metal=0):
  m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes['Principled BSDF']; n.inputs['Roughness'].default_value = .8; n.inputs['Metallic'].default_value = metal
  if image: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(image); m.node_tree.links.new(t.outputs['Color'], n.inputs['Base Color'])
  else: n.inputs['Base Color'].default_value = (*color, 1)
  return m
mesh.materials.append(paint('Sapper', image=os.path.abspath(os.path.join(BODY, 'body.jpg'))))
# the pick as the game has it: a metre of ash, held at 0, with the iron at .67
def solid(rows, mat): # rows: rings of points along it
  k = len(rows[0]); v = [tuple(C @ np.array(p)) for ring in rows for p in ring]; f = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(rows) - 1) for j in range(k)] + [tuple(range(k))[::-1], tuple(range(len(v) - k, len(v)))]; return v, f, mat
ring = lambda z, d: [(d * np.cos(a), d * np.sin(a), z) for a in np.arange(8) * np.pi / 4]; wide = lambda yy, dx, dz, bend: [(-dx, yy, .67 - dz - bend), (dx, yy, .67 - dz - bend), (dx, yy, .67 + dz - bend), (-dx, yy, .67 + dz - bend)]
parts = [solid([ring(-.3, .026), ring(.7, .02)], 0), solid([wide(q * .25, .025 * (1 - .75 * abs(q)), .03 * (1 - .6 * abs(q)), .03 * q * q) for q in np.linspace(-1, 1, 9)], 1)]; v, f, mats = [], [], []
for a, q, m in parts: f += [tuple(i + len(v) for i in t) for t in q]; mats += [m] * len(q); v += a
pm = bpy.data.meshes.new('Pick'); pm.from_pydata(v, [], f); pm.materials.append(paint('Ash', (.42, .27, .13))); pm.materials.append(paint('Iron', (.16, .16, .17), metal=.7)); pm.polygons.foreach_set('material_index', mats); pm.update(); pm.validate()
pick = bpy.data.objects.new('Pick', pm); scene.collection.objects.link(pick); pick.parent = rig; pick.modifiers.new('Armature', 'ARMATURE').object = rig; pick.vertex_groups.new(name='pick').add(list(range(len(v))), 1, 'REPLACE')

# ---- the clips ----
back = {n: s for s, n in NAMES.items()}; home = {x.name: np.array(x.matrix_local) for x in arm.bones}; up = {x.name: x.parent and x.parent.name for x in arm.bones}; rig.animation_data_create()
for x in rig.pose.bones: x.rotation_mode = 'QUATERNION'
def world(name, m, P, i):
  if name == 'root': T = np.eye(4); T[:3, :3] = C @ m['base'][i].as_matrix() @ C.T; return T @ home[name] # it tips over with him as he falls
  if name == 'pick': q, p, o = m['pick'][1][i], m['pick'][0][i], np.zeros(3)
  else: s = back.get(name) or 'ha' + name[-1]; q, p, o = m['Q'][s][i], P[s][i], rest[s]
  T = np.eye(4); T[:3, :3] = C @ q.as_matrix() @ C.T; T[:3, 3] = C @ p - T[:3, :3] @ (C @ o); return T @ home[name]
for name, (m, t, hold) in M.all_moves(DATA).items():
  m.setdefault('base', R.identity(len(t))); act = bpy.data.actions.new(name); rig.animation_data.action = act; P = r.fk(m['root'], m['Q']); n = len(t); val = {x: ([], []) for x in home}
  for i in range(n):
    W = {x: world(x, m, P, i) for x in home}
    for x in home:
      rel = np.linalg.inv(home[up[x]]) @ home[x] if up[x] else home[x]; now = np.linalg.inv(W[up[x]]) @ W[x] if up[x] else W[x]; loc, q, _ = Matrix(np.linalg.inv(rel) @ now).decompose(); q = np.array(q)
      if val[x][1] and val[x][1][-1] @ q < 0: q = -q
      val[x][0].append(loc); val[x][1].append(q)
  frames = t * M.FPS
  for x, (loc, q) in val.items():
    if x == 'root' and name != 'Death': continue
    for path, data, k in (('location', loc, 3), ('rotation_quaternion', q, 4)):
      if k == 3 and x not in ('pelvis', 'pick'): continue
      for c in range(k):
        fc = act.fcurve_ensure_for_datablock(rig, f'pose.bones["{x}"].{path}', index=c); fc.keyframe_points.add(n); fc.keyframe_points.foreach_set('co', np.stack([frames, np.array(data)[:, c]], 1).ravel()); fc.keyframe_points.foreach_set('interpolation', [1] * n); fc.update()
  act.use_fake_user = True; act['hold'] = json.dumps(np.round(hold, 3).tolist()); track = rig.animation_data.nla_tracks.new(); track.name = name; track.strips.new(name, 0, act).name = name; track.mute = True; print(name, n, round(float(t[-1]), 3))
rig.animation_data.action = None
for x in rig.pose.bones: x.matrix_basis.identity()
bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=False, export_frame_range=False, export_extras=True, export_skins=True, export_optimize_animation_size=False, export_image_format='AUTO', export_yup=True)
