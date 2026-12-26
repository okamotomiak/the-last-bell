"""python3 build.py <mesh.json> <texture.jpeg> <out.glb> [griffin.blend]     (bpy 5, the Blender module)
Builds the griffin in Blender, its skeleton and its clips, and writes the animated GLB: metres, facing +Z, in place, 30 frames a second.
mesh.json is what unpack.mjs reads out of public/actors/griffin.glb. Each part of a wing has its feathers on a bone of their own ('..._vane'),
which draws them together across the wing when it is shut."""
import bpy, json, sys, numpy as np
from mathutils import Matrix, Quaternion, Vector
from clips import *
MESH, TEX, OUT = sys.argv[1:4]; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.fps = FPS
B = np.array([[1., 0, 0], [0, 0, -1], [0, 1, 0]])  # the game's y up and z ahead, in Blender's z up and -y ahead
SHUT = {'A': .3, 'B': .5, 'C': .62}; VANES = [n for n in NAMES if n.startswith('wing')]
rig = bpy.data.objects.new('Griffin', bpy.data.armatures.new('Griffin')); S.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for i, n in enumerate(NAMES):
    b = rig.data.edit_bones.new(n); b.head = B @ REST[i]; b.tail = B @ TIPS[i]; b.align_roll(Vector(B @ HOME[i].T[:, 1])); b.parent = rig.data.edit_bones[NAMES[UP[i]]] if UP[i] >= 0 else None
for n in VANES:  # y along the bone, z the way its feathers hang
    p = rig.data.edit_bones[n]; b = rig.data.edit_bones.new(n + '_vane'); b.head, b.tail, b.roll = p.head, p.tail, p.roll; b.parent = p
bpy.ops.object.mode_set(mode='OBJECT')
m = json.load(open(MESH)); P = np.array(m['position']).reshape(-1, 3) @ B.T; N = np.array(m['normal']).reshape(-1, 3) @ B.T; F = np.array(m['index']).reshape(-1, 3); UV = np.array(m['uv']).reshape(-1, 2)
me = bpy.data.meshes.new('Griffin'); me.from_pydata(P.tolist(), [], F.tolist()); uv = me.uv_layers.new(name='UVMap'); L = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', L); uv.data.foreach_set('uv', (np.array([[0, 1]]) + UV[L] * [1, -1]).ravel()); me.validate(clean_customdata=False); me.normals_split_custom_set_from_vertices((N / np.linalg.norm(N, axis=1, keepdims=True)).tolist())
o = bpy.data.objects.new('GriffinMesh', me); S.collection.objects.link(o); o.parent = rig; J = np.array(m['skinIndex']).reshape(-1, 4); W = np.array(m['skinWeight'], float).reshape(-1, 4); W /= W.sum(1, keepdims=True)
for i, n in enumerate(NAMES):
    w = (W * (J == i)).sum(1); g = o.vertex_groups.new(name=n + '_vane' if n in VANES else n)
    for v in np.nonzero(w)[0]: g.add([int(v)], float(w[v]), 'REPLACE')
o.modifiers.new('Armature', 'ARMATURE').object = rig; mat = bpy.data.materials.new('Griffin'); mat.use_nodes = True; bsdf = mat.node_tree.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = .9; tex = mat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(TEX); tex.image.pack(); mat.node_tree.links.new(bsdf.inputs['Base Color'], tex.outputs['Color']); me.materials.append(mat)
BIND = [np.array(rig.data.bones[n].matrix_local.to_3x3()) for n in NAMES]; ad = rig.animation_data_create()
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
for name in CLIPS:
    act = bpy.data.actions.new(name); ad.action = act; act.use_fake_user = True; FR = frames(name); last = {}
    if not ad.action_slot: ad.action_slot = act.slots.new('OBJECT', 'Griffin')
    rows = {}
    for f, p in enumerate(FR):
        G = [B @ p.R[i] @ B.T @ BIND[i] for i in range(len(NAMES))]
        for i, n in enumerate(NAMES):
            q = Matrix((BIND[UP[i]].T @ BIND[i]).T @ (G[UP[i]].T @ G[i]) if UP[i] >= 0 else BIND[i].T @ G[i]).to_quaternion()
            if n in last and last[n].dot(q) < 0: q.negate()
            last[n] = q; rows.setdefault((n, 'rotation_quaternion'), []).append(tuple(q))
        rows.setdefault(('pelvis', 'location'), []).append(tuple(BIND[0].T @ B @ (p.at[0] - REST[0])))
        for n in VANES: rows.setdefault((n + '_vane', 'scale'), []).append((1, 1, 1 - p.shut * SHUT[n[4]]))
    for (n, what), v in rows.items():
        v = np.array(v)
        for c in range(v.shape[1]):
            fc = act.fcurve_ensure_for_datablock(rig, f'pose.bones["{n}"].{what}', index=c); fc.keyframe_points.add(len(v)); fc.keyframe_points.foreach_set('co', np.stack([np.arange(len(v)), v[:, c]], 1).ravel()); fc.keyframe_points.foreach_set('interpolation', [1] * len(v)); fc.update()
    t = ad.nla_tracks.new(); t.name = name; t.strips.new(name, 0, act); t.mute = True
ad.action = None
if len(sys.argv) > 4: bpy.ops.wm.save_as_mainfile(filepath=sys.argv[4])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=False, export_yup=True, export_image_format='AUTO', export_skins=True, export_rest_position_armature=True)
