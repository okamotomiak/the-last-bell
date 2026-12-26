"""python3 build_knight.py <knight-animated.glb> <out.glb> [knight.blend]     (bpy 5, the Blender module)
Puts our own knight in the saddle with a spear and writes his clips: metres, facing +Z, in place, 30 frames a second. Only the angles of his joints go into the game
(scripts/pack-griffin-knight.mjs); the body here is the one the clips were made on."""
import bpy, sys, numpy as np
from mathutils import Matrix, Vector
from knight import *
SRC, OUT = sys.argv[1:3]; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.fps = FPS; bpy.ops.import_scene.gltf(filepath=SRC)
B = np.array([[1., 0, 0], [0, 0, -1], [0, 1, 0]]); body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Knight')); world = body.matrix_world.copy(); body.parent = None; body.matrix_world = world
for o in list(bpy.data.objects):
    if o is not body: bpy.data.objects.remove(o)
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
rig = bpy.data.objects.new('Griffin_Knight', bpy.data.armatures.new('Griffin_Knight')); S.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT'); kids = {n: [k for k in BONES if UP[k] == n and not k.startswith('skirt')] for n in BONES}
for n in BONES + ['spear']:
    b = rig.data.edit_bones.new(n); h = B @ REST[n] if n in REST else V(-.5, 0, 1); b.head = h; c = kids.get(n) or []; t = B @ REST[c[0]] if c else h + (V(0, 0, .12) if n in ('head', 'spear') else V(0, 0, -.2) if n.startswith('skirt') else V(0, -.08, 0) if n.startswith('toe') else (B @ (REST[n] - REST[UP[n]])) * .6); b.tail = t if np.linalg.norm(t - h) > .01 else h + V(0, 0, .05)
    if n in UP and UP[n] in rig.data.edit_bones: b.parent = rig.data.edit_bones[UP[n]]
bpy.ops.object.mode_set(mode='OBJECT'); body.parent = rig; [body.modifiers.remove(m) for m in list(body.modifiers)]; body.modifiers.new('Armature', 'ARMATURE').object = rig
# the spear: its own origin is where the hand has it, and it points along +Z of the game
def lathe(name, rings, colour, metal):
    v, f, n = [], [], 10
    for z, r in rings: v += [(r * np.cos(a), -z, r * np.sin(a)) for a in np.linspace(0, 2 * PI, n, endpoint=False)]
    for i in range(len(rings) - 1): f += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    m = bpy.data.meshes.new(name); m.from_pydata(v, [], f); m.polygons.foreach_set('use_smooth', [True] * len(f)); o = bpy.data.objects.new(name, m); S.collection.objects.link(o); a = bpy.data.materials.new(name); a.use_nodes = True; p = a.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*colour, 1); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = .5; m.materials.append(a); return o
for o in (lathe('Spear_Shaft', [(-1.0, .001), (-1.0, .016), (.0, .019), (LONG - .30, .015), (LONG - .30, .001)], (.23, .13, .06), 0), lathe('Spear_Head', [(LONG - .36, .001), (LONG - .36, .021), (LONG - .22, .017), (LONG - .17, .034), (LONG, .001)], (.55, .56, .58), 1)):
    o.data.transform(Matrix.Translation(Vector(rig.data.bones['spear'].head_local))); g = o.vertex_groups.new(name='spear'); g.add(range(len(o.data.vertices)), 1, 'REPLACE'); o.parent = rig; o.modifiers.new('Armature', 'ARMATURE').object = rig
BIND = {n: np.array(rig.data.bones[n].matrix_local.to_3x3()) for n in BONES + ['spear']}; ad = rig.animation_data_create()
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
for name in CLIPS:
    act = bpy.data.actions.new(name); ad.action = act; act.use_fake_user = True; rows, last = {}, {}
    if not ad.action_slot: ad.action_slot = act.slots.new('OBJECT', 'Griffin_Knight')
    for p in frames(name):
        G = {n: B @ p.R[n] @ B.T @ BIND[n] for n in BONES}; at, d = p.spear; G['spear'] = B @ between(Z, d) @ B.T @ BIND['spear']
        for n in BONES + ['spear']:
            u = UP.get(n) if UP.get(n) in BIND else None; q = Matrix((BIND[u].T @ BIND[n]).T @ (G[u].T @ G[n]) if u else BIND[n].T @ G[n]).to_quaternion()
            if n in last and last[n].dot(q) < 0: q.negate()
            last[n] = q; rows.setdefault((n, 'rotation_quaternion'), []).append(tuple(q))
        rows.setdefault(('pelvis', 'location'), []).append(tuple(BIND['pelvis'].T @ B @ (p.root - REST['pelvis']))); rows.setdefault(('spear', 'location'), []).append(tuple(BIND['spear'].T @ (B @ (at + d * p.hold) - np.array(rig.data.bones['spear'].head_local))))
    for (n, what), v in rows.items():
        v = np.array(v)
        for c in range(v.shape[1]): fc = act.fcurve_ensure_for_datablock(rig, f'pose.bones["{n}"].{what}', index=c); fc.keyframe_points.add(len(v)); fc.keyframe_points.foreach_set('co', np.stack([np.arange(len(v)), v[:, c]], 1).ravel()); fc.keyframe_points.foreach_set('interpolation', [1] * len(v)); fc.update()
    t = ad.nla_tracks.new(); t.name = name; t.strips.new(name, 0, act); t.mute = True
ad.action = None
if len(sys.argv) > 3: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=sys.argv[3])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=False, export_yup=True, export_skins=True, export_rest_position_armature=True)
