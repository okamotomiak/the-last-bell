"""The zombie bear's skeleton out of the game's own file, in Blender, with controls to animate it by.
Game space (x left, y up, z forward) becomes Blender's (x, -z, y). Every number given to a key is in game space: metres, radians, + pitch is nose or toes down."""
import bpy, json, struct, math, numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler
B = lambda v: Vector((v[0], -v[2], v[1]))
FPS = 30
def load(path):
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20+n]); o = 28+n
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}[a['componentType']]; k = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; s = o+v.get('byteOffset',0)+a.get('byteOffset',0)
        st = v.get('byteStride') or k*np.dtype(t).itemsize; raw = np.frombuffer(b, np.uint8, st*(a['count']-1)+k*np.dtype(t).itemsize, s)
        return np.lib.stride_tricks.as_strided(raw, (a['count'], k*np.dtype(t).itemsize), (st, 1)).copy().view(t).reshape(a['count'], k)
    m = j['meshes'][0]; p = m['primitives'][0]; g = p['attributes']; img = []
    for q in j['images']: v = j['bufferViews'][q['bufferView']]; s = o+v.get('byteOffset',0); img.append(b[s:s+v['byteLength']])
    J = next(k for k in g if 'JOINTS' in k or k.lower().startswith('_j')); W = next(k for k in g if 'WEIGHTS' in k or k.lower().startswith('_w'))
    return m['extras'], acc(g['POSITION']), acc(g['TEXCOORD_0']), acc(g[J]), acc(g[W])/255., acc(p['indices']).reshape(-1,3), img
SIDE = {'L':1,'R':-1}
class Bear:
    def __init__(s, path, tmp='/tmp/bl'):
        import os; os.makedirs(tmp, exist_ok=True)
        bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.fps = FPS
        x, P, UV, JN, WT, F, img = load(path); s.x = x; N = x['joints']; R = s.rest = {n: np.array(x['rest'][i*3:i*3+3]) for i, n in enumerate(N)}
        s.hip = R['thighL'][1]; f, h = R['upperL'][2], R['thighL'][2]
        s.home = {'armL':(.31,0,f+.06),'armR':(-.31,0,f+.06),'legL':(.35,0,h+.06),'legR':(-.35,0,h+.06)}
        arm = bpy.data.armatures.new('Zombear'); ob = s.ob = bpy.data.objects.new('Zombear_Rig', arm); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT')
        E = arm.edit_bones; chain = {}
        for S in 'LR': chain.update({'upper'+S:'fore'+S,'fore'+S:'paw'+S,'thigh'+S:'shin'+S,'shin'+S:'hock'+S})
        def bone(n, at, parent=None, to=None, deform=True):
            e = E.new(n); e.head = B(at); e.tail = B(to) if to is not None else e.head+Vector((0,.12,0)); e.roll = 0; e.use_deform = deform
            if parent: e.parent = E[parent]
            return e
        bone('root', (0,0,0))
        for i, n in enumerate(N): p = x['parents'][i]; bone(n, R[n], N[p] if p >= 0 else 'root', R[chain[n]] if n in chain else None)
        for c, n in dict(c_hips='pelvis', c_chest='chest', c_neck='neck1', c_head='head').items(): bone(c, R[n], 'root', deform=False)
        for leg, h in s.home.items():
            S = leg[3]; fr = leg[0] == 'a'; ball = R[('toes' if fr else 'pad')+S]; wrist = R[('paw' if fr else 'hock')+S]
            bone('c_'+leg, ball, 'root', deform=False); bone('m_'+leg, wrist, 'c_'+leg, deform=False); bone('t_'+leg, ball, 'c_'+leg, deform=False)
            top, mid = R[('upper' if fr else 'thigh')+S], R[('fore' if fr else 'shin')+S]
            bone('p_'+leg, mid+np.array([SIDE[S]*.12, 0, -.9 if fr else .9]), 'chest' if fr else 'pelvis', deform=False)
        bpy.ops.object.mode_set(mode='POSE'); PB = ob.pose.bones
        for b in PB: b.rotation_mode = 'YXZ'
        def copy(b, c, w=1, kind='COPY_ROTATION', mix='REPLACE'):
            k = PB[b].constraints.new(kind); k.target = ob; k.subtarget = c; k.influence = w
            if kind == 'COPY_ROTATION': k.mix_mode = mix
            k.target_space = k.owner_space = 'POSE' if mix == 'REPLACE' else 'POSE'
        copy('pelvis','c_hips',kind='COPY_TRANSFORMS')
        for b, w in (('spine1',.3),('spine2',.7)): copy(b,'c_hips'); copy(b,'c_chest',w)
        copy('chest','c_chest')
        for b, w in (('neck1',.35),('neck2',.68)): copy(b,'c_chest'); copy(b,'c_head',w); copy(b,'c_neck',1 if b=='neck1' else .8, mix='BEFORE')
        copy('head','c_head')
        for leg in s.home:
            S = leg[3]; fr = leg[0]=='a'; low = ('fore' if fr else 'shin')+S; k = PB[low].constraints.new('IK'); k.target = ob; k.subtarget = 'm_'+leg; k.chain_count = 2; k.use_stretch = False
            k.pole_target = ob; k.pole_subtarget = 'p_'+leg; k.pole_angle = s.pole(leg)
            copy(('paw' if fr else 'hock')+S,'c_'+leg); copy(('toes' if fr else 'pad')+S,'t_'+leg)
        bpy.ops.object.mode_set(mode='OBJECT')
        me = bpy.data.meshes.new('Zombear'); me.from_pydata([B(v) for v in P.tolist()], [], F.tolist()); uv = me.uv_layers.new(); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); U = UV[li].copy(); U[:,1] = 1-U[:,1]; uv.data.foreach_set('uv', U.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.update()
        mo = s.mesh = bpy.data.objects.new('Zombear', me); sc.collection.objects.link(mo); mo.parent = ob; mo.modifiers.new('Rig','ARMATURE').object = ob
        for i, n in enumerate(N):
            g = mo.vertex_groups.new(name=n)
            for k in range(4):
                sel = np.nonzero((JN[:,k]==i)&(WT[:,k]>0))[0]
                for w in np.unique(WT[sel,k]): g.add(sel[WT[sel,k]==w].tolist(), float(w), 'ADD')
        open(tmp+'/base.jpg','wb').write(img[0]); mt = bpy.data.materials.new('zombear'); mt.use_nodes = True; t = mt.node_tree; q = t.nodes['Principled BSDF']; q.inputs['Roughness'].default_value = .84; im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(tmp+'/base.jpg'); t.links.new(im.outputs[0], q.inputs['Base Color']); me.materials.append(mt)
        ob.animation_data_create(); s.acts = []
    def pole(s, leg):
        """The turn that leaves the leg as it was modelled when its paw is where it was modelled."""
        S = leg[3]; fr = leg[0]=='a'; b = s.ob.data.bones[('upper' if fr else 'thigh')+S]; A, C = b.head_local, B(s.rest[('paw' if fr else 'hock')+S]); P = s.ob.data.bones['p_'+leg].head_local; ax = b.tail_local-A
        n = (C-A).cross(P-A); proj = n.cross(ax); xa = b.x_axis; a = xa.angle(proj); return -a if xa.cross(proj).angle(ax) < 1 else a
    def begin(s, name, frames, loop):
        a = bpy.data.actions.new(name); s.ob.animation_data.action = a; s.frames, s.loop, s.act = frames, loop, a; s.acts.append((name, frames, loop, a))
        for b in s.ob.pose.bones: b.location = (0,0,0); b.rotation_euler = (0,0,0); b.scale = (1,1,1)
    def key(s, bone, f, loc=None, rot=None, ease=None):
        b = s.ob.pose.bones[bone]
        if loc is not None: b.location = B(loc); b.keyframe_insert('location', frame=f, group=bone)
        if rot is not None: p, y, r = rot; b.rotation_euler = (p, -r, y); b.keyframe_insert('rotation_euler', frame=f, group=bone)
    def paw(s, leg, f, x=0, y=0, z=0, heel=0, toes=0, yaw=0):
        """Offsets from where the paw stands: x outward."""
        h = s.home[leg]; S = SIDE[leg[3]]; r = s.rest[('toes' if leg[0]=='a' else 'pad')+leg[3]]
        s.key('c_'+leg, f, loc=(h[0]+S*x-r[0], y, h[2]+z-r[2]), rot=(heel, S*yaw, 0)); s.key('t_'+leg, f, rot=(toes-heel, 0, 0))
    def finish(s):
        fc = [c for l in s.act.layers for st in l.strips for bag in st.channelbags for c in bag.fcurves]
        for c in fc:
            for k in c.keyframe_points: k.interpolation = 'BEZIER'; k.handle_left_type = k.handle_right_type = 'AUTO_CLAMPED'
            if s.loop: c.modifiers.new('CYCLES')
            c.update()
        # The shoulder blade swings with its leg.
        for S in 'LR':
            for f in range(0, s.frames+1): 
                l = s.at(f, 'c_arm'+S); g = l-B(s.home['arm'+S]) ; z = (-l.y-s.home['arm'+S][2])/s.hip; y = max(0, l.z-s.rest['toes'+S][1])/s.hip; b = s.ob.pose.bones['blade'+S]; b.rotation_euler = (-max(-.3, min(.5, z*.62+y*.55)), 0, 0); b.keyframe_insert('rotation_euler', frame=f, group='blade'+S)
    def at(s, f, bone): bpy.context.scene.frame_set(f); return (s.ob.pose.bones['root'].matrix.inverted() @ s.ob.pose.bones[bone].matrix).translation.copy()
    def verts(s, f):
        bpy.context.scene.frame_set(f); d = bpy.context.evaluated_depsgraph_get(); e = s.mesh.evaluated_get(d); m = e.to_mesh(); v = np.empty(len(m.vertices)*3, np.float32); m.vertices.foreach_get('co', v); e.to_mesh_clear(); return v.reshape(-1,3)[:,[0,2,1]]*[1,1,-1]
    def save(s, glb, blend):
        ad = s.ob.animation_data; ad.action = None
        for name, n, loop, a in s.acts: t = ad.nla_tracks.new(); t.name = name; st = t.strips.new(name, 0, a); st.name = name; st.action_frame_start, st.action_frame_end = 0, n
        bpy.context.scene.frame_start = 0; bpy.context.scene.frame_end = max(a[1] for a in s.acts)
        bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
        bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_def_bones=True, export_yup=True, export_optimize_animation_size=False, export_image_format='JPEG', export_jpeg_quality=85, export_anim_slide_to_zero=True)
