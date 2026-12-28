"""Builds her in Blender, sets every joint of every picture as a key, and saves harpy.blend and harpy-animated.glb.   python blend.py <out folder>"""
import sys, bpy, numpy as np
from mathutils import Matrix, Quaternion, Vector
import rig as R, solve as S
from clips import CLIPS, FPS
out = sys.argv[1]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.fps = FPS
C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]])          # three.js to Blender
arm = bpy.data.armatures.new('Harpy'); ob = bpy.data.objects.new('Harpy', arm); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT')
for i, j in enumerate(R.J):
    b = arm.edit_bones.new(j); b.head = C @ R.REST[i]; b.tail = C @ R.TIP[i]; b.roll = 0
    if R.PAR[i] >= 0: b.parent = arm.edit_bones[R.J[R.PAR[i]]]
bpy.ops.object.mode_set(mode='OBJECT')
me = bpy.data.meshes.new('harpy'); me.from_pydata((R.P @ C.T).tolist(), [], R.IDX.tolist()); uv = me.uv_layers.new(name='UVMap'); loops = R.IDX.reshape(-1); co = R.UV[loops].copy(); co[:, 1] = 1 - co[:, 1]; uv.data.foreach_set('uv', co.astype('f4').ravel())
me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.normals_split_custom_set_from_vertices((R.N @ C.T).tolist()); mo = bpy.data.objects.new('harpy', me); sc.collection.objects.link(mo); mo.parent = ob; mod = mo.modifiers.new('Armature', 'ARMATURE'); mod.object = ob
for i, j in enumerate(R.J):
    g = mo.vertex_groups.new(name=j); w = R.W[:, i]
    for k in np.nonzero(w)[0]: g.add([int(k)], float(w[k]), 'REPLACE')
img = bpy.data.images.load(str(R.SRC / 'image.jpg')); img.pack(); mat = bpy.data.materials.new('harpy'); mat.use_nodes = True; nt = mat.node_tree; tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; bs = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); nt.links.new(tex.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .84; mat.use_backface_culling = False; me.materials.append(mat)
rest = [np.array(arm.bones[j].matrix_local.to_3x3()) for j in R.J]; ob.animation_data_create()
for b in ob.pose.bones: b.rotation_mode = 'QUATERNION'
for name, (sec, loop, _) in CLIPS.items():
    act = bpy.data.actions.new(name); ob.animation_data.action = act; was = {}
    for f, (Q, A) in enumerate(S.frames(name)):
        M = [C @ q @ C.T @ r for q, r in zip(Q, rest)]
        for i, j in enumerate(R.J):
            p = R.PAR[i]; b = ob.pose.bones[j]; own = rest[i].T @ (M[i] if p < 0 else rest[p] @ M[p].T @ M[i]); q = Matrix(own.tolist()).to_quaternion()
            if j in was and was[j].dot(q) < 0: q.negate()
            was[j] = q.copy(); b.rotation_quaternion = q; b.keyframe_insert('rotation_quaternion', frame=f, group=j)
            if p < 0: b.location = Vector((rest[i].T @ (C @ (A[i] - R.REST[i]))).tolist()); b.keyframe_insert('location', frame=f, group=j)
    act.use_fake_user = True; act.use_cyclic = loop; act.use_frame_range = True; act.frame_start = 0; act.frame_end = round(sec * FPS)
    ob.animation_data.action = None; tr = ob.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 0, act); tr.mute = True
sc.frame_start = 0; bpy.ops.wm.save_as_mainfile(filepath=f'{out}/harpy.blend', compress=True)
bpy.ops.export_scene.gltf(filepath=f'{out}/harpy-animated.glb', export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=False, export_optimize_animation_size=False, export_image_format='AUTO', export_yup=True, export_skins=True, export_def_bones=False)
