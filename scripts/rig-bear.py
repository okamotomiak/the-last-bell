"""Blender 5.2, offline. Supply extracted Clone1 FBX and a scratch directory
after --. The .blend contains the editable rig and one frame per pose.
Run pack-bear.mjs on the resulting bear-poses.glb to build the game asset.
"""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

source, out = map(lambda p: Path(p).resolve(), sys.argv[sys.argv.index('--')+1:])
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(source))
scene = bpy.context.scene
source_mesh, = [x for x in scene.objects if x.type == 'MESH']
assert len(source_mesh.data.vertices) == 4603, 'Expected the Clone1 brown bear'
# The FBX root and its head bone point backwards. Keep only the rest surface.
body = bpy.data.objects.new('Brown bear', source_mesh.data.copy())
scene.collection.objects.link(body)
body.data.transform(Matrix.Rotation(-math.pi/2,4,'Z') @
                    Matrix.Scale(1.5052/.6151,4) @ source_mesh.matrix_world)
for obj in list(scene.objects):
    if obj != body:
        bpy.data.objects.remove(obj, do_unlink=True)
body.select_set(True)
bpy.context.view_layer.objects.active = body
body.vertex_groups.clear()
if body.data.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
for face in body.data.polygons:
    face.use_smooth = True
for e in body.data.edges:
    e.use_edge_sharp = False

# Author pivots in game coordinates, +Z forward. Blender is Z up.
def xyz(x,h,z):
    return Vector((x,-z,h))

bones = bpy.data.armatures.new('Ursus')
rig = bpy.data.objects.new('Ursus', bones)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
bones.display_type = 'STICK'
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,parent,a,b):
    k=bones.edit_bones.new(name)
    k.head,k.tail=xyz(*a),xyz(*b)
    if parent:
        k.parent=bones.edit_bones[parent]
bone('hips',None,(0,.92,-.81),(0,1,-.32))
bone('spine','hips',(0,1,-.32),(0,1.1,.22))
bone('chest','spine',(0,1.1,.22),(0,1.21,.44))
bone('neck','chest',(0,1.21,.44),(0,1.16,.72))
bone('head','neck',(0,1.16,.72),(0,1,1.21))
bone('jaw','head',(0,.97,.87),(0,.88,1.13))
bone('tail','hips',(0,1.11,-1.11),(0,.86,-1.22))
legs={}
for side,d in [('L',1),('R',-1)]:
    for front in (True,False):
        name=('arm' if front else 'leg')+side
        x=d*(.245 if front else .274)
        z=.215 if front else -.895
        legs[name]=(d,front,z)
        a=(x,1.10,z)
        b=(x,.61,z+(-.073 if front else .118))
        c=(x,.145,z)
        bone(name,'chest' if front else 'hips',a,b)
        bone(name+'.lower',name,b,c)
        bone(name+'.paw',name+'.lower',c,(x,.06,z+.254))
bpy.ops.object.mode_set(mode='OBJECT')
for k in bones.bones:
    body.vertex_groups.new(name=k.name)
def smooth(t,a,b):
    u=max(0,min(1,(t-a)/(b-a)))
    return u*u*(3-2*u)

# Separate inner thighs from belly by height and width. Diffuse along
# mesh edges only, so weights cannot transfer across opposing legs.
weights=[]
near=[set() for v in body.data.vertices]
for e in body.data.edges:
    i,j=e.vertices
    near[i].add(j)
    near[j].add(i)
for v in body.data.vertices:
    x,y,h=v.co
    z=-y
    fore=z>-.30
    lateral=smooth(abs(x),.045,.24)
    limb=(1-smooth(h,.43+.16*lateral,.58+.58*lateral))
    edge=smooth(z,-.19,.09)*(1-smooth(z,.39,.58)) if fore else 1-smooth(z,-.66,-.32)
    limb*=1-(1-edge)*smooth(h,.22,.54)
    name=('arm' if fore else 'leg')+('L' if x>0 else 'R')
    upper=smooth(h,.44,.78)
    foot=1-smooth(h,.09,.24)
    head=smooth(z,.54,.83)
    jaw=head*smooth(z,.87,1.12)*(1-smooth(h,.89,.968))
    neck=smooth(z,.24,.64)*(1-limb)
    chest=smooth(z,-.29,.26)
    hip=1-smooth(z,-.85,-.31)
    tail=1-smooth(z,-1.2,-1.095)
    w={name:upper*limb,name+'.lower':(1-upper-foot)*limb,name+'.paw':foot*limb,
       'jaw':jaw,'head':head-jaw,'neck':(1-head)*neck,
       'chest':(1-smooth(z,.24,.64))*chest*(1-limb),'spine':(1-chest-hip)*(1-limb),
       'hips':hip*(1-tail)*(1-limb),'tail':tail*(1-limb)}
    weights.append({k:a for k,a in w.items() if a>0})
for _ in range(3):
    nxt=[]
    for i,w in enumerate(weights):
        mixed=w.copy()
        for j in near[i]:
            for name,value in weights[j].items():
                mixed[name]=mixed.get(name,0)+value/len(near[i])
        total=sum(mixed.values())
        nxt.append({name:v/total for name,v in mixed.items() if v>.001})
    weights=nxt
for i,w in enumerate(weights):
    top=sorted(w.items(),key=lambda kv:-kv[1])[:4]
    total=sum(v for k,v in top)
    for name,value in top:
        body.vertex_groups[name].add([i],value/total,'REPLACE')
skin=body.modifiers.new('Anatomical skin','ARMATURE')
skin.object=rig
skin.use_deform_preserve_volume=True
body.parent=rig
surface=bpy.data.objects.new('Bear',body.data.copy())
scene.collection.objects.link(surface)
surface.shape_key_add(name='Basis')
names=[]

def clear():
    for b in rig.pose.bones:
        b.matrix_basis=Matrix.Identity(4)

def move(name,shift=(0,0,0),pitch=0,yaw=0,roll=0):
    # Parent-relative translation and rotations about the anatomical pivot.
    basis=bones.bones[name].matrix_local.to_3x3().to_4x4()
    rotation=(Matrix.Rotation(yaw,4,'Z') @ Matrix.Rotation(-roll,4,'Y')
              @ Matrix.Rotation(-pitch,4,'X'))
    rig.pose.bones[name].matrix_basis=basis.inverted() @ Matrix.Translation(xyz(*shift)) @ rotation @ basis

def plant(name,forward=0,lift=0,spread=0,drop=0,toe=0):
    # Solve shoulder/elbow and hip/knee in the sagittal plane. Keep the
    # paw level through stance, allow toe-off on the returning leg.
    d,front,z=legs[name]
    a,b=bones.bones[name].length,bones.bones[name+'.lower'].length
    length=math.hypot(.955-drop-lift,forward)
    sign=-1 if front else 1
    def bend(l,r,dist):
        return math.acos(max(-1,min(1,(l*l+dist*dist-r*r)/(2*l*dist))))
    tilt=math.atan2(forward,.955-drop-lift)
    hip=tilt+sign*(bend(a,b,length)-bend(a,b,.955))
    shin=tilt-sign*(bend(b,a,length)-bend(b,a,.955))
    move(name,pitch=hip,roll=spread*d)
    move(name+'.lower',pitch=shin-hip)
    move(name+'.paw',pitch=toe-shin,roll=-spread*d)

def bake(name):
    frame=len(names)+1
    names.append(name)
    scene.timeline_markers.new(name,frame=frame)
    for b in rig.pose.bones:
        for prop in ('location','rotation_quaternion'):
            b.keyframe_insert(data_path=prop,frame=frame,group=b.name)
    bpy.context.view_layer.update()
    posed=body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    key=surface.shape_key_add(name=name,from_mix=False)
    for dst,src in zip(key.data,posed.vertices):
        dst.co=src.co
    clear()

clear()
move('chest',(0,.026,.01))
move('neck',pitch=.024)
bake('breath')
for i in range(12):
    phase=i*math.pi/6
    for name,(side,front,z) in legs.items():
        angle=phase+(math.pi if side>0 else 0)+(0 if front else math.pi*.74)
        lift=max(0,math.cos(angle))
        plant(name,.322*math.sin(angle),.18*lift**2,.04*lift,toe=-.23*lift)
    move('spine',(.046*math.sin(phase),.021*math.cos(2*phase),0))
    move('neck',pitch=.064*math.sin(2*phase-.75))
    bake('step'+str(i))
move('jaw',pitch=-.39)
bake('gape')
move('neck',yaw=.14)
move('head',yaw=.21)
move('tail',roll=.37)
bake('look')
move('chest',(.072,-.055,-.12))
for side in 'LR':
    plant('arm'+side,.12,drop=.055)
move('neck',pitch=.21)
move('head',pitch=.15)
bake('flinch')
for name in legs:
    plant(name,-.08,.14,.06,toe=-.25)
    bake(name)

# Each motion uses the same contact key names as AnimalMotion. The tug
# is an additive delta on the low pin, never another full-body drop.
def chest(drop,forward=0,side=0):
    move('spine',(side*.45,-drop*.43,forward*.4))
    move('chest',(side*.55,-drop*.57,forward*.6))

chest(.175,-.105)
for side in 'LR':
    plant('arm'+side,.105,drop=.175)
move('neck',pitch=-.16)
bake('gather')
chest(-.115,.14)
for side in 'LR':
    move('arm'+side,pitch=.89)
    move('arm'+side+'.lower',pitch=.18)
    move('arm'+side+'.paw',pitch=-.48)
move('neck',pitch=-.18)
move('head',pitch=-.08)
bake('drive')
chest(.395,.10)
for side in 'LR':
    plant('arm'+side,.53,spread=.18,drop=.395,toe=-.045)
move('neck',pitch=-.24)
move('head',pitch=-.18)
bake('pin')
move('neck',(0,.055,-.112),pitch=.115,yaw=.13)
move('head',yaw=.08)
bake('tug')
chest(-.08,-.135)
move('neck',pitch=.18)
move('armL',pitch=.46)
move('armR',pitch=.18)
bake('withdraw')
for side,d in [('L',1),('R',-1)]:
    for key,shoulder,elbow,spread,yaw,shift,rise in [
        ('wind',.35,.86,.86,.14,-.11,.105),
        ('reach',1.08,.50,.60,.15,.015,.13),
        ('strike',1.26,.24,.06,-.23,.13,.012),
        ('follow',.56,.16,-.39,-.28,.14,-.11),
    ]:
        chest(-rise,shift,-d*(.108 if key=='wind' else .063))
        plant('arm'+('L' if side=='R' else 'R'),-shift,drop=-rise)
        move('arm'+side,pitch=shoulder,roll=spread*d,yaw=yaw*d)
        move('arm'+side+'.lower',pitch=elbow)
        move('arm'+side+'.paw',pitch=-.56)
        move('neck',yaw=d*(.16 if key=='wind' else -.18))
        bake(key+side)
for late in [False,True]:
    chest(.41 if late else .23)
    for name,(d,front,z) in legs.items():
        move(name,pitch=(1.13 if late else .74) if front else (-.86 if late else -.37),roll=d*.27)
        move(name+'.lower',pitch=.35 if front else -.24)
        move(name+'.paw',pitch=-.63 if front else .41)
    move('neck',pitch=-.38 if late else -.22,yaw=.22 if late else 0)
    bake('rest' if late else 'fold')

assert len(names)==35
scene.frame_end=len(names)
scene.frame_set(1)
surface.hide_set(True)
surface.hide_render=True
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Brown-bear.blend'))
surface.hide_set(False)
surface.hide_render=False
bpy.ops.object.select_all(action='DESELECT')
surface.select_set(True)
bpy.context.view_layer.objects.active=surface
bpy.ops.export_scene.gltf(filepath=str(out/'bear-poses.glb'),use_selection=True,export_format='GLB',
                          export_animations=False,export_morph=True,export_morph_normal=True,
                          export_image_format='AUTO')
print(len(bones.bones),'bones',len(names),'poses')
